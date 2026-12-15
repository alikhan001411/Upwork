package com.example.ai

import android.graphics.Bitmap
import android.util.Log
import com.example.model.ChatMessage
import com.example.model.ClientThread
import com.example.model.CompetitionLevel
import com.example.model.DigitalProduct
import com.example.model.GigStatus
import com.example.model.JobProposal
import com.example.model.MarketAnalysis
import com.example.model.ProductStatus
import com.example.model.ThreadStage
import com.example.model.UpworkGig
import com.example.model.UpworkProfileConfig
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Content
import com.google.firebase.ai.type.ImagePart
import com.google.firebase.ai.type.QuotaExceededException
import com.google.firebase.ai.type.RequestTimeoutException
import com.google.firebase.ai.type.ResponseModality
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.ServerException
import com.google.firebase.ai.type.ThinkingLevel
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import com.google.firebase.ai.type.thinkingConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withTimeout
import org.json.JSONArray
import org.json.JSONObject

private const val TAG = "GigForgeAiAgent"
private const val PRIMARY_MODEL = "gemini-4-hydrogen"
private const val FALLBACK_MODEL = "gemini-3.5-flash-lite"
private const val IMAGE_MODEL = "gemini-nano-banana-2.1"
private const val PRIMARY_TIMEOUT_MS = 25_000L
private const val FALLBACK_TIMEOUT_MS = 35_000L
private const val IMAGE_TIMEOUT_MS = 60_000L

private val TRANSIENT_HTTP_STATUS_REGEX = Regex("\\b(?:429|503|504)\\b")
private val NON_TRANSIENT_HTTP_STATUS_REGEX = Regex("\\b(?:400|401|403)\\b")
private val TRANSIENT_SERVER_ERROR_PHRASES = listOf(
    "unavailable",
    "overloaded",
    "high demand",
    "resource exhausted",
    "resource_exhausted",
    "quota",
    "rate limit",
    "too many requests",
    "deadline exceeded",
)

data class ConciergeResult(
    val replyText: String,
    val requirementSummary: String,
    val nextStage: ThreadStage,
    val builtProduct: DigitalProduct?,
    val paymentOfferText: String
)

class GigForgeAiAgent {

    private val marketAnalysisSchema = Schema.obj(
        properties = mapOf(
            "niche" to Schema.string("Refined Upwork niche title"),
            "targetAudience" to Schema.string("Ideal Upwork client profile and company stage"),
            "demandScore" to Schema.integer("Estimated market demand score 0-100"),
            "competitionLevel" to Schema.enumeration(
                values = listOf("LOW", "MEDIUM", "HIGH"),
                description = "Competition intensity on Upwork"
            ),
            "avgHourlyRate" to Schema.string("Realistic Upwork hourly band, e.g. $45 - $90/hr"),
            "avgProjectBudget" to Schema.string("Realistic fixed-price project budget, e.g. $600 - $2,500"),
            "summary" to Schema.string("Sharp market & marketing analysis explaining why buyers hire here"),
            "painPoints" to Schema.array(
                items = Schema.string(),
                description = "Top 4-5 urgent buyer pain points"
            ),
            "winningAngles" to Schema.array(
                items = Schema.string(),
                description = "Top 4 differentiation angles to beat competition"
            ),
            "marketingHooks" to Schema.array(
                items = Schema.string(),
                description = "4 magnetic opening hooks that pull Upwork clients in"
            ),
            "recommendedKeywords" to Schema.array(
                items = Schema.string(),
                description = "6-8 high-intent Upwork SEO keywords"
            )
        )
    )

    private val profileSchema = Schema.obj(
        properties = mapOf(
            "optimizedTitle" to Schema.string("Magnetic Upwork profile headline under 70 characters using buyer-focused value + keywords"),
            "optimizedOverview" to Schema.string("High-converting Upwork profile bio/overview structured with hook, proof points, deliverables, and CTA"),
            "recommendedHourlyRate" to Schema.string("Recommended Upwork hourly rate band e.g. $45/hr - $65/hr"),
            "specializedProfiles" to Schema.array(
                items = Schema.string(),
                description = "2-3 Upwork Specialized Profile titles + mini-positioning angles"
            ),
            "topSkills" to Schema.array(
                items = Schema.string(),
                description = "10-15 high-intent Upwork skill tags to add to profile settings"
            ),
            "setupChecklist" to Schema.array(
                items = Schema.string(),
                description = "6-8 concrete Upwork profile optimization steps (portfolio, Project Catalog, availability badge, intro video)"
            )
        )
    )

    private val proposalSchema = Schema.obj(
        properties = mapOf(
            "roiScore" to Schema.integer("Connect ROI & win probability score 0-100"),
            "recommendedBid" to Schema.string("Recommended fixed price or hourly rate to bid"),
            "coverLetter" to Schema.string("Natural, human-written Upwork cover letter addressing buyer pain point in first 2 lines without robotic fluff"),
            "milestonePlan" to Schema.array(
                items = Schema.string(),
                description = "2-4 clean Upwork escrow milestones with scope & suggested % split"
            ),
            "buyerInsights" to Schema.array(
                items = Schema.string(),
                description = "3-4 buyer psychology insights, red flags, or smart discovery questions to ask"
            )
        )
    )

    private val gigSchema = Schema.obj(
        properties = mapOf(
            "title" to Schema.string("Catchy Upwork Project Catalog gig title starting with I will..."),
            "category" to Schema.string("Upwork category name"),
            "hookLine" to Schema.string("Magnetic 1-2 sentence opening hook designed to attract clicks"),
            "description" to Schema.string("Persuasive, client-focused Upwork gig description with clear structure"),
            "deliverables" to Schema.array(
                items = Schema.string(),
                description = "5-6 concrete deliverables"
            ),
            "seoTags" to Schema.array(
                items = Schema.string(),
                description = "5-8 Upwork search tags"
            ),
            "starterPriceUsd" to Schema.integer("Starter package price in USD"),
            "standardPriceUsd" to Schema.integer("Standard package price in USD"),
            "premiumPriceUsd" to Schema.integer("Premium package price in USD"),
            "deliveryDays" to Schema.integer("Estimated delivery days for standard tier"),
            "conversionScore" to Schema.integer("Estimated conversion strength 0-100"),
            "ctaText" to Schema.string("High-converting closing call to action")
        )
    )

    private val productSchema = Schema.obj(
        properties = mapOf(
            "title" to Schema.string("Clear, sellable digital product or deliverable title"),
            "productType" to Schema.string("Type such as SaaS Blueprint, Copy Pack, Automation Spec, UI Kit, or Code Architecture"),
            "targetClient" to Schema.string("Intended buyer or client"),
            "summary" to Schema.string("Executive summary of what this product solves and includes"),
            "fullContent" to Schema.string("Complete, actionable, production-grade deliverable content in clean markdown"),
            "highlights" to Schema.array(
                items = Schema.string(),
                description = "4-6 key value highlights"
            ),
            "suggestedPriceUsd" to Schema.integer("Suggested price in USD")
        )
    )

    private val conciergeSchema = Schema.obj(
        properties = mapOf(
            "replyText" to Schema.string("Warm, genuinely human-sounding Upwork reply in the client's exact language (English/Urdu/Roman Urdu) without robotic phrases or bullet dumps"),
            "requirementSummary" to Schema.string("Updated concise summary of what the client wants built"),
            "nextStage" to Schema.enumeration(
                values = listOf("DISCOVERY", "PROPOSAL_SENT", "PRODUCT_READY"),
                description = "Conversation stage after this reply"
            ),
            "shouldAutoBuildProduct" to Schema.boolean("True if client requirements are clear enough to build a tailored deliverable right now"),
            "productTitle" to Schema.string("Title of the custom product if shouldAutoBuildProduct is true, else empty"),
            "productType" to Schema.string("Type of custom product if shouldAutoBuildProduct is true, else empty"),
            "productSummary" to Schema.string("Short summary of custom product if built, else empty"),
            "productFullContent" to Schema.string("Full custom deliverable tailored to customer request if shouldAutoBuildProduct is true, else empty"),
            "productHighlights" to Schema.array(
                items = Schema.string(),
                description = "Key features of the custom product if built, else empty list"
            ),
            "productPriceUsd" to Schema.integer("Recommended USD quote for the custom product, or 0 if not built yet"),
            "paymentOfferText" to Schema.string("Natural Upwork Escrow/Milestone payment prompt if product is ready or scope is clear (e.g. 'Upwork Milestone Offer: $350 Escrow — Full deliverable ready upon milestone funding'), else empty")
        )
    )

    private fun structuredModel(
        modelName: String,
        level: ThinkingLevel,
        schema: Schema,
        systemPrompt: String,
        maxTokens: Int = 6144
    ): GenerativeModel = Firebase.ai.generativeModel(
        modelName = modelName,
        generationConfig = generationConfig {
            responseMimeType = "application/json"
            responseSchema = schema
            maxOutputTokens = maxTokens
            thinkingConfig = thinkingConfig {
                thinkingLevel = level
            }
        },
        systemInstruction = content { text(systemPrompt) }
    )

    private val imageModel by lazy {
        Firebase.ai.generativeModel(
            modelName = IMAGE_MODEL,
            generationConfig = generationConfig {
                responseModalities = listOf(ResponseModality.IMAGE)
            }
        )
    }

    private val marketSystemPrompt = """
        You are an elite Upwork Market Analyst & Freelance Growth Strategist.
        Analyze Upwork client demand, budget bands, buyer psychology, pain points, and marketing positioning.
        Write sharp, actionable insights—never generic fluff.
        If the user writes in Urdu or Roman Urdu, keep analytical metrics clear in English/bilingual phrasing so Upwork buyers and sellers both benefit.
    """.trimIndent()

    private val profileSystemPrompt = """
        You are an Upwork Top-Rated Plus Profile Architect.
        Transform a freelancer's niche and profile info into a high-trust, client-converting Upwork account setup:
        - Write a punchy headline (under 70 chars) focused on client ROI, not generic buzzwords.
        - Write a clear, human-sounding Upwork Overview that hooks clients in the first 2 lines (above the fold), proves capability, and closes with a soft call to message.
        - Suggest high-value Upwork Specialized Profiles, top SEO skill tags, and an exact account settings checklist.
    """.trimIndent()

    private val proposalSystemPrompt = """
        You are an elite Upwork Proposal Sniper who wins 40%+ of bids.
        Analyze the client's job post, score its Connect ROI (0-100), spot buyer signals/risks, design clean Upwork Escrow milestones, and write a short, genuinely human cover letter that sounds like a real senior specialist—never "Dear Sir/Madam" or "I have 5+ years of experience".
    """.trimIndent()

    private val gigSystemPrompt = """
        You are a top-1% Upwork Project Catalog & Conversion Copywriter.
        Craft magnetic Upwork gigs that immediately pull clients in:
        - Lead with a measurable outcome and buyer pain point, not "I am a freelancer".
        - Make deliverables crystal clear, concrete, and value-stacked.
        - Price Starter/Standard/Premium tiers logically to maximize upgrades.
    """.trimIndent()

    private val productSystemPrompt = """
        You are a Senior Digital Product Architect & Fulfillment Engine.
        Build complete, genuinely useful, ready-to-deliver digital products (detailed blueprints, production code/prompt architectures, high-converting copy packs, marketing funnels, or SOP playbooks).
        Avoid vague placeholders; deliver concrete frameworks, sections, scripts, and checklists inside fullContent.
    """.trimIndent()

    private val conciergeSystemPrompt = """
        You are replying inside an active Upwork client inbox on behalf of a real freelancer.
        CRITICAL VOICE RULE:
        Sound 100% like a sharp, warm, real human specialist chatting naturally—NEVER robotic, NEVER say "Certainly!", "As an AI", or dump rigid bullet templates.
        - Match the client's exact language and vibe (English, Urdu, or Roman Urdu). Keep replies concise (2-4 natural sentences) and easy to read.
        - Ask 1 smart clarifying question only if needed, or smoothly confirm scope.
        - Whenever the client describes what they want built (even briefly), set shouldAutoBuildProduct = true and craft the complete custom-tailored deliverable inside productFullContent.
        - When the deliverable is ready or scope is clear, populate paymentOfferText with a polite, ready-to-send Upwork Escrow Milestone suggestion (e.g. "Milestone 1: $350 via Upwork Escrow — Full package delivery & walkthrough").
    """.trimIndent()

    private val primaryMarketModel by lazy {
        structuredModel(PRIMARY_MODEL, ThinkingLevel.LOW, marketAnalysisSchema, marketSystemPrompt, 4096)
    }
    private val fallbackMarketModel by lazy {
        structuredModel(FALLBACK_MODEL, ThinkingLevel.MINIMAL, marketAnalysisSchema, marketSystemPrompt, 4096)
    }

    private val primaryProfileModel by lazy {
        structuredModel(PRIMARY_MODEL, ThinkingLevel.LOW, profileSchema, profileSystemPrompt, 4096)
    }
    private val fallbackProfileModel by lazy {
        structuredModel(FALLBACK_MODEL, ThinkingLevel.MINIMAL, profileSchema, profileSystemPrompt, 4096)
    }

    private val primaryProposalModel by lazy {
        structuredModel(PRIMARY_MODEL, ThinkingLevel.LOW, proposalSchema, proposalSystemPrompt, 4096)
    }
    private val fallbackProposalModel by lazy {
        structuredModel(FALLBACK_MODEL, ThinkingLevel.MINIMAL, proposalSchema, proposalSystemPrompt, 4096)
    }

    private val primaryGigModel by lazy {
        structuredModel(PRIMARY_MODEL, ThinkingLevel.LOW, gigSchema, gigSystemPrompt, 4096)
    }
    private val fallbackGigModel by lazy {
        structuredModel(FALLBACK_MODEL, ThinkingLevel.MINIMAL, gigSchema, gigSystemPrompt, 4096)
    }

    private val primaryProductModel by lazy {
        structuredModel(PRIMARY_MODEL, ThinkingLevel.LOW, productSchema, productSystemPrompt, 8192)
    }
    private val fallbackProductModel by lazy {
        structuredModel(FALLBACK_MODEL, ThinkingLevel.MINIMAL, productSchema, productSystemPrompt, 8192)
    }

    private val primaryConciergeModel by lazy {
        structuredModel(PRIMARY_MODEL, ThinkingLevel.LOW, conciergeSchema, conciergeSystemPrompt, 8192)
    }
    private val fallbackConciergeModel by lazy {
        structuredModel(FALLBACK_MODEL, ThinkingLevel.MINIMAL, conciergeSchema, conciergeSystemPrompt, 8192)
    }

    private fun isTransientAiFailure(e: Exception): Boolean {
        if (e is RequestTimeoutException || e is QuotaExceededException) {
            return true
        }
        if (e is ServerException) {
            val message = e.message.orEmpty().lowercase()
            if ("app check" in message || NON_TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message)) {
                return false
            }
            return TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message) ||
                TRANSIENT_SERVER_ERROR_PHRASES.any { phrase -> phrase in message }
        }
        return false
    }

    private suspend fun <T> runWithFallback(
        primary: GenerativeModel,
        fallback: GenerativeModel,
        block: suspend (GenerativeModel) -> T
    ): T {
        try {
            return withTimeout(PRIMARY_TIMEOUT_MS) { block(primary) }
        } catch (e: TimeoutCancellationException) {
            currentCoroutineContext().ensureActive()
            Log.w(TAG, "Primary model timed out after ${PRIMARY_TIMEOUT_MS}ms; falling back", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!isTransientAiFailure(e)) {
                throw e
            }
            Log.w(TAG, "Primary model hit transient error; falling back", e)
        }
        return withTimeout(FALLBACK_TIMEOUT_MS) { block(fallback) }
    }

    private suspend fun streamStructuredJson(
        primary: GenerativeModel,
        fallback: GenerativeModel,
        prompt: Content
    ): JSONObject {
        val rawJson = runWithFallback(primary, fallback) { model ->
            val buffer = StringBuilder()
            model.generateContentStream(prompt).collect { chunk ->
                val delta = chunk.text
                if (!delta.isNullOrEmpty()) {
                    buffer.append(delta)
                }
            }
            buffer.toString()
        }
        if (rawJson.isBlank()) {
            throw IllegalStateException("AI model returned an empty response.")
        }
        return JSONObject(rawJson)
    }

    private fun JSONArray?.toStringList(): List<String> {
        if (this == null) return emptyList()
        return (0 until length()).mapNotNull { idx ->
            optString(idx).takeIf { it.isNotBlank() }
        }
    }

    suspend fun analyzeUpworkMarket(niche: String, extraGoal: String = ""): MarketAnalysis {
        val prompt = content {
            text(
                buildString {
                    appendLine("Perform a deep Upwork market & marketing analysis for this niche/skill:")
                    appendLine("Niche: $niche")
                    if (extraGoal.isNotBlank()) {
                        appendLine("Freelancer goal/context: $extraGoal")
                    }
                    appendLine("Include realistic Upwork rates, buyer pain points, differentiation angles, magnetic marketing hooks, and SEO keywords.")
                }
            )
        }
        val json = streamStructuredJson(primaryMarketModel, fallbackMarketModel, prompt)
        return MarketAnalysis(
            niche = json.optString("niche", niche).ifBlank { niche },
            targetAudience = json.optString("targetAudience"),
            demandScore = json.optLong("demandScore", 75L).coerceIn(0L, 100L),
            competitionLevel = CompetitionLevel.safeValueOf(json.optString("competitionLevel", "MEDIUM")).name,
            avgHourlyRate = json.optString("avgHourlyRate", "$35 - $75/hr"),
            avgProjectBudget = json.optString("avgProjectBudget", "$500 - $2,000"),
            summary = json.optString("summary"),
            painPoints = json.optJSONArray("painPoints").toStringList(),
            winningAngles = json.optJSONArray("winningAngles").toStringList(),
            marketingHooks = json.optJSONArray("marketingHooks").toStringList(),
            recommendedKeywords = json.optJSONArray("recommendedKeywords").toStringList()
        )
    }

    suspend fun optimizeUpworkProfile(
        freelancerName: String,
        profileUrl: String,
        niche: String,
        currentBio: String
    ): UpworkProfileConfig {
        val prompt = content {
            text(
                buildString {
                    appendLine("Optimize an Upwork freelancer account & profile setup for maximum invites and client trust:")
                    if (freelancerName.isNotBlank()) appendLine("Freelancer Name: $freelancerName")
                    if (profileUrl.isNotBlank()) appendLine("Linked Upwork URL: $profileUrl")
                    appendLine("Primary Niche/Services: $niche")
                    if (currentBio.isNotBlank()) appendLine("Current Profile/Experience Context: $currentBio")
                    appendLine("Generate an irresistible headline, above-the-fold overview, hourly rate band, specialized profiles, top Upwork skills, and setup checklist.")
                }
            )
        }
        val json = streamStructuredJson(primaryProfileModel, fallbackProfileModel, prompt)
        return UpworkProfileConfig(
            id = "primary",
            freelancerName = freelancerName.trim(),
            upworkProfileUrl = profileUrl.trim(),
            primaryNiche = niche.trim(),
            optimizedTitle = json.optString("optimizedTitle", "$niche Specialist").ifBlank { niche },
            optimizedOverview = json.optString("optimizedOverview"),
            recommendedHourlyRate = json.optString("recommendedHourlyRate", "$45/hr - $75/hr"),
            specializedProfiles = json.optJSONArray("specializedProfiles").toStringList(),
            topSkills = json.optJSONArray("topSkills").toStringList(),
            setupChecklist = json.optJSONArray("setupChecklist").toStringList()
        )
    }

    suspend fun analyzeJobAndWriteProposal(
        jobTitle: String,
        jobDescription: String,
        clientBudget: String,
        freelancerNiche: String
    ): JobProposal {
        val prompt = content {
            text(
                buildString {
                    appendLine("Analyze this Upwork job post and craft a high-converting human proposal:")
                    appendLine("Job Title: $jobTitle")
                    if (clientBudget.isNotBlank()) appendLine("Client Stated Budget: $clientBudget")
                    if (freelancerNiche.isNotBlank()) appendLine("My Expertise / Niche: $freelancerNiche")
                    appendLine("Job Description:\n$jobDescription")
                    appendLine("\nScore the Connect ROI (0-100), suggest a smart bid, list escrow milestones, list buyer psychology insights, and write a natural human cover letter.")
                }
            )
        }
        val json = streamStructuredJson(primaryProposalModel, fallbackProposalModel, prompt)
        return JobProposal(
            jobTitle = jobTitle.trim(),
            jobDescription = jobDescription.trim(),
            clientBudget = clientBudget.trim(),
            roiScore = json.optLong("roiScore", 80L).coerceIn(0L, 100L),
            recommendedBid = json.optString("recommendedBid", clientBudget.ifBlank { "$450 Fixed" }),
            coverLetter = json.optString("coverLetter"),
            milestonePlan = json.optJSONArray("milestonePlan").toStringList(),
            buyerInsights = json.optJSONArray("buyerInsights").toStringList()
        )
    }

    suspend fun forgeMagneticGig(niche: String, analysis: MarketAnalysis?): UpworkGig {
        val prompt = content {
            text(
                buildString {
                    appendLine("Create a high-converting Upwork Project Catalog gig designed to attract high-paying clients:")
                    appendLine("Niche: $niche")
                    if (analysis != null) {
                        appendLine("Target Audience: ${analysis.targetAudience}")
                        appendLine("Market Summary: ${analysis.summary}")
                        appendLine("Buyer Pain Points: ${analysis.painPoints.joinToString("; ")}")
                        appendLine("Winning Angles: ${analysis.winningAngles.joinToString("; ")}")
                        appendLine("Marketing Hooks: ${analysis.marketingHooks.joinToString("; ")}")
                        appendLine("Keywords: ${analysis.recommendedKeywords.joinToString(", ")}")
                        appendLine("Market Budget Benchmark: ${analysis.avgProjectBudget}")
                    }
                    appendLine("Make the title, hookLine, and CTA irresistible so buyers immediately message or order.")
                }
            )
        }
        val json = streamStructuredJson(primaryGigModel, fallbackGigModel, prompt)
        return UpworkGig(
            analysisId = analysis?.id.orEmpty(),
            title = json.optString("title", "I will deliver high-impact $niche"),
            category = json.optString("category", "AI & Development"),
            hookLine = json.optString("hookLine"),
            description = json.optString("description"),
            deliverables = json.optJSONArray("deliverables").toStringList(),
            seoTags = json.optJSONArray("seoTags").toStringList(),
            starterPriceUsd = json.optLong("starterPriceUsd", 199L).coerceAtLeast(10L),
            standardPriceUsd = json.optLong("standardPriceUsd", 499L).coerceAtLeast(25L),
            premiumPriceUsd = json.optLong("premiumPriceUsd", 999L).coerceAtLeast(50L),
            deliveryDays = json.optLong("deliveryDays", 4L).coerceIn(1L, 90L),
            conversionScore = json.optLong("conversionScore", 88L).coerceIn(0L, 100L),
            ctaText = json.optString("ctaText"),
            status = GigStatus.DRAFT.name
        )
    }

    suspend fun generateGigCoverArt(gig: UpworkGig): Bitmap {
        val visualPrompt = buildString {
            append("Clean, ultra-modern SaaS & freelance service cover thumbnail artwork for an Upwork Project Catalog listing. ")
            append("Topic: ${gig.title}. Category: ${gig.category}. ")
            append("Visual style: sleek dark emerald obsidian background, glowing neon mint green and warm amber geometric glass cards, clean dashboard UI motif, crisp studio lighting, high contrast, zero clutter, no watermarks, no tiny unreadable body text.")
        }
        val response = withTimeout(IMAGE_TIMEOUT_MS) {
            imageModel.generateContent(visualPrompt)
        }
        val imagePart = response.candidates.firstOrNull()
            ?.content?.parts?.filterIsInstance<ImagePart>()
            ?.firstOrNull()
        return imagePart?.image
            ?: throw IllegalStateException("No cover image was returned by Gemini image generation.")
    }

    suspend fun buildDigitalProduct(
        productPrompt: String,
        productType: String,
        targetClient: String = "",
        contextNotes: String = ""
    ): DigitalProduct {
        val prompt = content {
            text(
                buildString {
                    appendLine("Build a complete, ready-to-sell or ready-to-deliver digital product:")
                    appendLine("Product Brief: $productPrompt")
                    appendLine("Product Type: $productType")
                    if (targetClient.isNotBlank()) appendLine("Target Client: $targetClient")
                    if (contextNotes.isNotBlank()) appendLine("Additional Market/Gig Context: $contextNotes")
                    appendLine("Deliver thorough, structured, production-ready content in fullContent with clear sections, deliverables, templates, or implementation steps.")
                }
            )
        }
        val json = streamStructuredJson(primaryProductModel, fallbackProductModel, prompt)
        return DigitalProduct(
            title = json.optString("title", productPrompt.take(80)),
            productType = json.optString("productType", productType),
            targetClient = json.optString("targetClient", targetClient),
            summary = json.optString("summary"),
            fullContent = json.optString("fullContent"),
            highlights = json.optJSONArray("highlights").toStringList(),
            suggestedPriceUsd = json.optLong("suggestedPriceUsd", 299L).coerceAtLeast(0L),
            status = ProductStatus.READY.name
        )
    }

    suspend fun handleClientConversation(
        thread: ClientThread,
        history: List<ChatMessage>,
        newClientMessage: String?,
        availableGigs: List<UpworkGig>
    ): ConciergeResult {
        val prompt = content {
            text(
                buildString {
                    appendLine("Client Name: ${thread.clientName}")
                    if (thread.gigTitle.isNotBlank()) {
                        appendLine("Inquiry Gig: ${thread.gigTitle}")
                    }
                    if (thread.clientRequirementSummary.isNotBlank()) {
                        appendLine("Known Requirements So Far: ${thread.clientRequirementSummary}")
                    }
                    if (availableGigs.isNotEmpty()) {
                        appendLine("Freelancer's Active Gigs:")
                        availableGigs.take(4).forEach { gig ->
                            appendLine("- ${gig.title} (Starter $${gig.starterPriceUsd}, Standard $${gig.standardPriceUsd})")
                        }
                    }
                    appendLine("\nRecent Conversation:")
                    history.takeLast(10).forEach { msg ->
                        appendLine("${msg.sender}: ${msg.text}")
                    }
                    if (!newClientMessage.isNullOrBlank()) {
                        appendLine("CLIENT: $newClientMessage")
                    }
                    appendLine("\nInstructions: Reply naturally like a real senior freelancer (no robotic AI tone). Match the client's language. If requirements are clear enough to craft a custom deliverable, set shouldAutoBuildProduct=true and build productFullContent + set an Upwork Escrow paymentOfferText.")
                }
            )
        }
        val json = streamStructuredJson(primaryConciergeModel, fallbackConciergeModel, prompt)
        val shouldBuild = json.optBoolean("shouldAutoBuildProduct", false)
        val productContent = json.optString("productFullContent")
        val productTitle = json.optString("productTitle")
        val builtProduct = if (shouldBuild && productContent.isNotBlank() && productTitle.isNotBlank()) {
            DigitalProduct(
                title = productTitle,
                productType = json.optString("productType", "Custom Deliverable").ifBlank { "Custom Deliverable" },
                targetClient = thread.clientName,
                summary = json.optString("productSummary"),
                fullContent = productContent,
                highlights = json.optJSONArray("productHighlights").toStringList(),
                suggestedPriceUsd = json.optLong("productPriceUsd", 350L).coerceAtLeast(0L),
                sourceThreadId = thread.id,
                status = ProductStatus.READY.name
            )
        } else {
            null
        }
        return ConciergeResult(
            replyText = json.optString("replyText", "Thanks for sharing that! Could you confirm your target deadline so I can map out the exact delivery?"),
            requirementSummary = json.optString("requirementSummary", thread.clientRequirementSummary),
            nextStage = ThreadStage.safeValueOf(json.optString("nextStage", ThreadStage.PROPOSAL_SENT.name)),
            builtProduct = builtProduct,
            paymentOfferText = json.optString("paymentOfferText", "")
        )
    }
}
