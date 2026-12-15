package com.example.model

import android.graphics.Bitmap
import androidx.annotation.Keep
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp

sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}

sealed interface ImageGenUiState {
    data object Idle : ImageGenUiState
    data class Loading(val gigId: String) : ImageGenUiState
    data class Success(val gigId: String, val bitmap: Bitmap) : ImageGenUiState
    data class Error(val gigId: String, val message: String) : ImageGenUiState
}

enum class CompetitionLevel {
    LOW, MEDIUM, HIGH;

    companion object {
        fun safeValueOf(raw: String): CompetitionLevel =
            entries.firstOrNull { it.name == raw.uppercase() } ?: MEDIUM
    }
}

enum class GigStatus {
    DRAFT, PUBLISHED, ARCHIVED;

    companion object {
        fun safeValueOf(raw: String): GigStatus =
            entries.firstOrNull { it.name == raw.uppercase() } ?: DRAFT
    }
}

enum class ProductStatus {
    READY, DELIVERED;

    companion object {
        fun safeValueOf(raw: String): ProductStatus =
            entries.firstOrNull { it.name == raw.uppercase() } ?: READY
    }
}

enum class ThreadStage {
    DISCOVERY, PROPOSAL_SENT, PRODUCT_READY, CLOSED;

    companion object {
        fun safeValueOf(raw: String): ThreadStage =
            entries.firstOrNull { it.name == raw.uppercase() } ?: DISCOVERY
    }
}

enum class ControlMode {
    AI_AUTO, HUMAN_MANUAL;

    companion object {
        fun safeValueOf(raw: String): ControlMode =
            entries.firstOrNull { it.name == raw.uppercase() } ?: AI_AUTO
    }
}

enum class MessageSender {
    CLIENT, AGENT, HUMAN, SYSTEM;

    companion object {
        fun safeValueOf(raw: String): MessageSender =
            entries.firstOrNull { it.name == raw.uppercase() } ?: CLIENT
    }
}

@Keep
@IgnoreExtraProperties
data class MarketAnalysis(
    @DocumentId val id: String = "",
    val userId: String = "",
    val niche: String = "",
    val targetAudience: String = "",
    val demandScore: Long = 0L,
    val competitionLevel: String = CompetitionLevel.MEDIUM.name,
    val avgHourlyRate: String = "",
    val avgProjectBudget: String = "",
    val summary: String = "",
    val painPoints: List<String> = emptyList(),
    val winningAngles: List<String> = emptyList(),
    val marketingHooks: List<String> = emptyList(),
    val recommendedKeywords: List<String> = emptyList(),
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class UpworkProfileConfig(
    @DocumentId val id: String = "",
    val userId: String = "",
    val freelancerName: String = "",
    val upworkProfileUrl: String = "",
    val primaryNiche: String = "",
    val optimizedTitle: String = "",
    val optimizedOverview: String = "",
    val recommendedHourlyRate: String = "",
    val specializedProfiles: List<String> = emptyList(),
    val topSkills: List<String> = emptyList(),
    val setupChecklist: List<String> = emptyList(),
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class JobProposal(
    @DocumentId val id: String = "",
    val userId: String = "",
    val jobTitle: String = "",
    val jobDescription: String = "",
    val clientBudget: String = "",
    val roiScore: Long = 0L,
    val recommendedBid: String = "",
    val coverLetter: String = "",
    val milestonePlan: List<String> = emptyList(),
    val buyerInsights: List<String> = emptyList(),
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class UpworkGig(
    @DocumentId val id: String = "",
    val userId: String = "",
    val analysisId: String = "",
    val title: String = "",
    val category: String = "",
    val hookLine: String = "",
    val description: String = "",
    val deliverables: List<String> = emptyList(),
    val seoTags: List<String> = emptyList(),
    val starterPriceUsd: Long = 0L,
    val standardPriceUsd: Long = 0L,
    val premiumPriceUsd: Long = 0L,
    val deliveryDays: Long = 3L,
    val conversionScore: Long = 0L,
    val ctaText: String = "",
    val status: String = GigStatus.DRAFT.name,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class DigitalProduct(
    @DocumentId val id: String = "",
    val userId: String = "",
    val title: String = "",
    val productType: String = "",
    val targetClient: String = "",
    val summary: String = "",
    val fullContent: String = "",
    val highlights: List<String> = emptyList(),
    val suggestedPriceUsd: Long = 0L,
    val sourceThreadId: String = "",
    val status: String = ProductStatus.READY.name,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class ClientThread(
    @DocumentId val id: String = "",
    val userId: String = "",
    val clientName: String = "",
    val gigTitle: String = "",
    val clientRequirementSummary: String = "",
    val lastMessage: String = "",
    val stage: String = ThreadStage.DISCOVERY.name,
    val controlMode: String = ControlMode.AI_AUTO.name,
    val autoBuildTriggered: Boolean = false,
    val linkedProductId: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class ChatMessage(
    @DocumentId val id: String = "",
    val userId: String = "",
    val threadId: String = "",
    val sender: String = MessageSender.CLIENT.name,
    val text: String = "",
    val generatedProductId: String = "",
    val generatedProductTitle: String = "",
    val paymentOfferText: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null
)
