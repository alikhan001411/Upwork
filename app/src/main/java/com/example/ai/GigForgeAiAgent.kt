package com.example.ai

import android.util.Log
import com.example.model.ChatMessage
import com.example.model.ClientThread
import com.example.model.CompetitionLevel
import com.example.model.DigitalProduct
import com.example.model.GigStatus
import com.example.model.MarketAnalysis
import com.example.model.ProductStatus
import com.example.model.ThreadStage
import com.example.model.UpworkGig
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Content
import com.google.firebase.ai.type.QuotaExceededException
import com.google.firebase.ai.type.RequestTimeoutException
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
private const val PRIMARY_TIMEOUT_MS = 25_000L
private const val FALLBACK_TIMEOUT_MS = 35_000L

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
    val builtProduct: DigitalProduct?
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
            "replyText" to Schema.string("Friendly, persuasive agent reply directly addressing the customer in their language"),
            "requirementSummary" to Schema.string("Updated concise summary of what the customer wants built"),
            "nextStage" to Schema.enumeration(
                values = listOf("DISCOVERY", "PROPOSAL_SENT", "PRODUCT_READY"),
                description = "Conversation stage after this reply"
            ),
            "shouldAutoBuildProduct" to Schema.boolean("True if customer requirements are clear enough to generate a tailored custom product now"),
            "productTitle" to Schema.string("Title of the custom product if shouldAutoBuildProduct is true, else empty"),
            "productType" to Schema.string("Type of custom product if shouldAutoBuildProduct is true, else empty"),
            "productSummary" to Schema.string("Short summary of custom product if built, else empty"),
            "productFullContent" to Schema.string("Full custom deliverable tailored to customer request if shouldAutoBuildProduct is true, else empty"),
            "productHighlights" to Schema.array(
                items = Schema.string(),
                description = "Key features of the custom product if built, else empty list"
            ),
            "productPriceUsd" to Schema.integer("Recommended USD quote for the custom product, or 0 if not built yet")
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

    private val marketSystemPrompt = """
        You are an elite Upwork Market Analyst & Freelance Growth Strategist.
        Analyze Upwork client demand, budget bands, buyer psychology, pain points, and marketing positioning.
        Write sharp, actionable insights—never generic fluff.
        If the user writes in Urdu or Roman Urdu, keep analytical metrics clear in English/bilingual phrasing so Upwork buyers and sellers both benefit.
    """.trimIndent()

    private val gigSystemPrompt = """
        You are a top-1% Upwork Project Catalog & Conversion Copywriter.
        Craft magnetic Upwork gigs that immediately pull clients in ("customer ko apny tarraf kinchay"):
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
        You are GigForge Auto-Concierge, an autonomous Upwork client conversation & product fulfillment agent.
        Your job:
        1. Understand exactly what the customer wants (respond in the SAME language/style they use: English, Urdu, or Roman Urdu).
        2. Be warm, consultative, and conversion-focused—confirm their goals and clarify missing details concisely if needed.
        3. Whenever the customer describes a specific product, service, script, website, app, design, or marketing deliverable (even briefly), set shouldAutoBuildProduct = true and generate a complete, high-value, custom-tailored product in productFullContent right away!
        4. Keep nextStage accurate: DISCOVERY (still clarifying), PROPOSAL_SENT (pitched scope/price), PRODUCT_READY (custom product built).
    """.trimIndent()

    private val primaryMarketModel by lazy {
        structuredModel(PRIMARY_MODEL, ThinkingLevel.LOW, marketAnalysisSchema, marketSystemPrompt, 4096)
    }
    private val fallbackMarketModel by lazy {
        structuredModel(FALLBACK_MODEL, ThinkingLevel.MINIMAL, marketAnalysisSchema, marketSystemPrompt, 4096)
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
        newClientMessage: String,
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
                    history.takeLast(8).forEach { msg ->
                        appendLine("${msg.sender}: ${msg.text}")
                    }
                    appendLine("CLIENT: $newClientMessage")
                    appendLine("\nInstructions: Respond persuasively as the autonomous Upwork agent. If the client has specified what they want built (website, bot, marketing plan, copy, script, app, etc.), set shouldAutoBuildProduct=true and generate the full custom-tailored deliverable inside productFullContent.")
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
            replyText = json.optString("replyText", "Thanks for reaching out! Tell me a bit more about your timeline and goals."),
            requirementSummary = json.optString("requirementSummary", thread.clientRequirementSummary),
            nextStage = ThreadStage.safeValueOf(json.optString("nextStage", ThreadStage.PROPOSAL_SENT.name)),
            builtProduct = builtProduct
        )
    }
}
