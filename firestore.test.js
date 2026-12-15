const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_123";
const BOB_UID = "bob_456";

const [emulatorHost, emulatorPortStr] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085").split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

test("Unauthenticated user: denied across all collections including profile_config & proposals", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauthDb.collection(`users/${ALICE_UID}/profile_config`).get());
  await assertFails(unauthDb.collection(`users/${ALICE_UID}/proposals`).get());
  await assertFails(unauthDb.collection(`users/${ALICE_UID}/market_analyses`).get());
  await assertFails(unauthDb.collection(`users/${ALICE_UID}/gigs`).get());
  await assertFails(unauthDb.collection(`users/${ALICE_UID}/products`).get());
  await assertFails(unauthDb.collection(`users/${ALICE_UID}/client_threads`).get());
});

test("ProfileConfig & JobProposal: owner create/update succeeds; cross-user denied", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const now = new Date(Date.now() - 2000);

  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/profile_config`).doc("primary").set({
      userId: ALICE_UID,
      freelancerName: "Ali Khan",
      upworkProfileUrl: "https://www.upwork.com/freelancers/~01abc",
      primaryNiche: "AI Agents & SaaS Automation",
      optimizedTitle: "AI Agent Architect | Shopify & SaaS Automation Specialist",
      optimizedOverview: "I help SaaS and ecommerce teams cut support time by 60%.",
      recommendedHourlyRate: "$65/hr",
      specializedProfiles: ["AI Chatbots", "n8n Automation"],
      topSkills: ["OpenAI", "Gemini", "Shopify", "n8n"],
      setupChecklist: ["Add 2 case studies", "Enable Specialized Profile"],
      createdAt: now,
      updatedAt: now,
    })
  );

  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/proposals`).doc("prop_1").set({
      userId: ALICE_UID,
      jobTitle: "Need Shopify AI Chatbot",
      jobDescription: "Looking for someone to integrate an AI assistant into our skincare Shopify store.",
      clientBudget: "$800",
      roiScore: 89,
      recommendedBid: "$750",
      coverLetter: "Hi there — I noticed your skincare store needs automated order help...",
      milestonePlan: ["Milestone 1: Flow Setup ($350)", "Milestone 2: Launch ($400)"],
      buyerInsights: ["Values fast turnaround", "Wants skincare quiz upsells"],
      createdAt: now,
      updatedAt: now,
    })
  );

  await assertFails(bobDb.collection(`users/${ALICE_UID}/profile_config`).doc("primary").get());
  await assertFails(bobDb.collection(`users/${ALICE_UID}/proposals`).get());
});

test("ClientThread: controlMode AI_AUTO <-> HUMAN_MANUAL toggle, HUMAN message, and terminal CLOSED lock", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const now = new Date(Date.now() - 5000);

  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/client_threads`).doc("thr_1").set({
      userId: ALICE_UID,
      clientName: "Sarah Jenkins",
      gigTitle: "AI Shopify Agent",
      clientRequirementSummary: "Needs 24/7 order tracking bot",
      lastMessage: "Hi! Are you available?",
      stage: "DISCOVERY",
      controlMode: "AI_AUTO",
      autoBuildTriggered: false,
      linkedProductId: "",
      createdAt: now,
      updatedAt: now,
    })
  );

  // Switch to HUMAN_MANUAL
  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/client_threads`).doc("thr_1").update({
      controlMode: "HUMAN_MANUAL",
      updatedAt: new Date(Date.now() - 3000),
    })
  );

  // Append HUMAN reply with paymentOfferText
  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/client_threads/thr_1/messages`).doc("msg_h1").set({
      userId: ALICE_UID,
      threadId: "thr_1",
      sender: "HUMAN",
      text: "Hey Sarah! Yes I am right here — happy to jump on this today.",
      paymentOfferText: "Upwork Milestone 1: $350 (Architecture & Bot Flow)",
      createdAt: new Date(Date.now() - 2000),
    })
  );

  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/client_threads`).doc("thr_1").update({
      lastMessage: "Hey Sarah! Yes I am right here...",
      updatedAt: new Date(Date.now() - 1500),
    })
  );

  // Close thread & confirm locked
  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/client_threads`).doc("thr_1").update({
      stage: "CLOSED",
      updatedAt: new Date(Date.now() - 1000),
    })
  );
  await assertFails(
    aliceDb.collection(`users/${ALICE_UID}/client_threads`).doc("thr_1").update({
      controlMode: "AI_AUTO",
      updatedAt: new Date(Date.now() - 500),
    })
  );
});
