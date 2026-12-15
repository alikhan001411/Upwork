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

test("Unauthenticated user: denied across all user subcollections", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauthDb.collection(`users/${ALICE_UID}/market_analyses`).get());
  await assertFails(unauthDb.collection(`users/${ALICE_UID}/gigs`).get());
  await assertFails(unauthDb.collection(`users/${ALICE_UID}/products`).get());
  await assertFails(unauthDb.collection(`users/${ALICE_UID}/client_threads`).get());
  await assertFails(
    unauthDb.collection(`users/${ALICE_UID}/gigs`).doc("gig_1").set({
      userId: ALICE_UID,
      title: "Unauthorized Gig",
      category: "AI",
      hookLine: "Hook",
      description: "Desc",
      starterPriceUsd: 100,
      standardPriceUsd: 250,
      premiumPriceUsd: 500,
      deliveryDays: 3,
      conversionScore: 90,
      status: "DRAFT",
      createdAt: new Date(Date.now() - 1000),
      updatedAt: new Date(Date.now() - 1000),
    })
  );
});

test("Cross-user isolation: Bob cannot read or write Alice's collections", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const now = new Date(Date.now() - 2000);

  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/market_analyses`).doc("ana_1").set({
      userId: ALICE_UID,
      niche: "AI Chatbots for Shopify",
      targetAudience: "Ecommerce Founders",
      demandScore: 88,
      competitionLevel: "MEDIUM",
      avgHourlyRate: "$50-$90/hr",
      avgProjectBudget: "$800-$3000",
      summary: "Strong growing demand for custom RAG bots.",
      painPoints: ["Slow support"],
      winningAngles: ["48h MVP delivery"],
      marketingHooks: ["Cut support tickets by 60%"],
      recommendedKeywords: ["shopify ai", "chatbot"],
      createdAt: now,
      updatedAt: now,
    })
  );

  await assertFails(bobDb.collection(`users/${ALICE_UID}/market_analyses`).get());
  await assertFails(bobDb.collection(`users/${ALICE_UID}/market_analyses`).doc("ana_1").get());
  await assertFails(
    bobDb.collection(`users/${ALICE_UID}/market_analyses`).doc("ana_2").set({
      userId: ALICE_UID,
      niche: "Spoof",
      demandScore: 50,
      competitionLevel: "LOW",
      summary: "Spoof",
      createdAt: now,
      updatedAt: now,
    })
  );
});

test("MarketAnalysis & UpworkGig: Kotlin-aligned payloads, updates, and archived terminal lock", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const now = new Date(Date.now() - 5000);

  // Create gig matching Kotlin map (no @DocumentId `id` field)
  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/gigs`).doc("gig_1").set({
      userId: ALICE_UID,
      analysisId: "ana_1",
      title: "I will build a conversion-focused AI Shopify support agent",
      category: "AI & Automation",
      hookLine: "Automate 70% of store tickets in 72 hours.",
      description: "Full setup with prompt engineering, catalog sync, and analytics.",
      deliverables: ["Custom AI Agent", "Catalog Sync", "Handover Guide"],
      seoTags: ["ai chatbot", "shopify", "automation"],
      starterPriceUsd: 299,
      standardPriceUsd: 599,
      premiumPriceUsd: 1199,
      deliveryDays: 4,
      conversionScore: 92,
      ctaText: "Message me with your store URL for a free flow audit.",
      status: "DRAFT",
      createdAt: now,
      updatedAt: now,
    })
  );

  // Reject ghost field `id`
  await assertFails(
    aliceDb.collection(`users/${ALICE_UID}/gigs`).doc("gig_ghost").set({
      id: "gig_ghost",
      userId: ALICE_UID,
      title: "Ghost ID Gig",
      category: "AI",
      hookLine: "Hook",
      description: "Desc",
      starterPriceUsd: 100,
      standardPriceUsd: 200,
      premiumPriceUsd: 400,
      deliveryDays: 3,
      conversionScore: 80,
      status: "DRAFT",
      createdAt: now,
      updatedAt: now,
    })
  );

  // Publish gig (action 1)
  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/gigs`).doc("gig_1").update({
      status: "PUBLISHED",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Reject immutable createdAt mutation
  await assertFails(
    aliceDb.collection(`users/${ALICE_UID}/gigs`).doc("gig_1").update({
      createdAt: new Date(Date.now() - 500),
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Archive gig (terminal state) and confirm subsequent updates fail
  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/gigs`).doc("gig_1").update({
      status: "ARCHIVED",
      updatedAt: new Date(Date.now() - 500),
    })
  );
  await assertFails(
    aliceDb.collection(`users/${ALICE_UID}/gigs`).doc("gig_1").update({
      status: "PUBLISHED",
      updatedAt: new Date(Date.now() - 200),
    })
  );
});

test("DigitalProduct, ClientThread & Messages: creation, parent-exists check, and closed lock", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const now = new Date(Date.now() - 5000);

  // Orphaned message without thread must fail
  await assertFails(
    aliceDb.collection(`users/${ALICE_UID}/client_threads/missing_thread/messages`).doc("msg_0").set({
      userId: ALICE_UID,
      threadId: "missing_thread",
      sender: "CLIENT",
      text: "Hello",
      createdAt: now,
    })
  );

  // Create client thread
  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/client_threads`).doc("thr_1").set({
      userId: ALICE_UID,
      clientName: "Sarah Jenkins",
      gigTitle: "AI Shopify Agent",
      clientRequirementSummary: "Needs 24/7 order tracking bot",
      lastMessage: "Hi! Can you build this for my skincare store?",
      stage: "DISCOVERY",
      autoBuildTriggered: false,
      linkedProductId: "",
      createdAt: now,
      updatedAt: now,
    })
  );

  // Add messages inside existing thread
  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/client_threads/thr_1/messages`).doc("msg_1").set({
      userId: ALICE_UID,
      threadId: "thr_1",
      sender: "CLIENT",
      text: "Hi! Can you build this for my skincare store?",
      createdAt: now,
    })
  );

  // Create product & link to thread
  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/products`).doc("prod_1").set({
      userId: ALICE_UID,
      title: "Skincare Store AI Concierge Blueprint",
      productType: "Custom Deliverable",
      targetClient: "Sarah Jenkins",
      summary: "Tailored prompt architecture + Shopify webhook flow.",
      fullContent: "# Deliverable Spec\n1. Order lookup flow\n2. Skincare quiz",
      highlights: ["24/7 order tracking", "Quiz upsell"],
      suggestedPriceUsd: 599,
      sourceThreadId: "thr_1",
      status: "READY",
      createdAt: now,
      updatedAt: now,
    })
  );

  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/client_threads`).doc("thr_1").update({
      clientRequirementSummary: "Skincare Shopify store order + quiz bot",
      lastMessage: "I've built your custom blueprint!",
      stage: "PRODUCT_READY",
      autoBuildTriggered: true,
      linkedProductId: "prod_1",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Mark thread CLOSED and verify terminal lock
  await assertSucceeds(
    aliceDb.collection(`users/${ALICE_UID}/client_threads`).doc("thr_1").update({
      stage: "CLOSED",
      updatedAt: new Date(Date.now() - 500),
    })
  );
  await assertFails(
    aliceDb.collection(`users/${ALICE_UID}/client_threads`).doc("thr_1").update({
      stage: "DISCOVERY",
      updatedAt: new Date(Date.now() - 200),
    })
  );
});
