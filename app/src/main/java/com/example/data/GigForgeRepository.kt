package com.example.data

import android.content.Context
import com.example.R
import com.example.firebase.OperationType
import com.example.firebase.handleFirestoreError
import com.example.model.ChatMessage
import com.example.model.ClientThread
import com.example.model.CompetitionLevel
import com.example.model.ControlMode
import com.example.model.DigitalProduct
import com.example.model.GigStatus
import com.example.model.JobProposal
import com.example.model.MarketAnalysis
import com.example.model.MessageSender
import com.example.model.ProductStatus
import com.example.model.ThreadStage
import com.example.model.UpworkGig
import com.example.model.UpworkProfileConfig
import com.google.firebase.Firebase
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

class GigForgeRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth
) {
    constructor(context: Context) : this(
        FirebaseFirestore.getInstance(
            context.applicationContext.getString(R.string.firestore_database_id)
        )
    )

    private fun requireUserId(): String {
        return auth.currentUser?.uid
            ?: throw IllegalStateException("User must be signed in with Google before accessing Firestore.")
    }

    private fun <T> observeUserCollection(
        collectionName: String,
        clazz: Class<T>,
        timestampSelector: (T) -> Timestamp?
    ): Flow<List<T>> = flow {
        val uid = requireUserId()
        val path = "users/$uid/$collectionName"
        emitAll(
            db.collection("users").document(uid).collection(collectionName)
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(clazz, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        .sortedByDescending { timestampSelector(it) ?: Timestamp(0, 0) }
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    fun observeAnalyses(): Flow<List<MarketAnalysis>> =
        observeUserCollection("market_analyses", MarketAnalysis::class.java) { it.createdAt }

    fun observeProposals(): Flow<List<JobProposal>> =
        observeUserCollection("proposals", JobProposal::class.java) { it.createdAt }

    fun observeGigs(): Flow<List<UpworkGig>> =
        observeUserCollection("gigs", UpworkGig::class.java) { it.createdAt }

    fun observeProducts(): Flow<List<DigitalProduct>> =
        observeUserCollection("products", DigitalProduct::class.java) { it.createdAt }

    fun observeClientThreads(): Flow<List<ClientThread>> =
        observeUserCollection("client_threads", ClientThread::class.java) { it.updatedAt ?: it.createdAt }

    fun observeProfileConfig(): Flow<UpworkProfileConfig?> = flow {
        val uid = requireUserId()
        val path = "users/$uid/profile_config/primary"
        emitAll(
            db.collection("users").document(uid)
                .collection("profile_config").document("primary")
                .snapshots()
                .map { snapshot ->
                    if (snapshot.exists()) {
                        snapshot.toObject(UpworkProfileConfig::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    } else {
                        null
                    }
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.GET, path)
                    }
                    throw error
                }
        )
    }

    fun observeMessages(threadId: String): Flow<List<ChatMessage>> = flow {
        val uid = requireUserId()
        require(threadId.isNotBlank()) { "Thread ID must not be blank" }
        val path = "users/$uid/client_threads/$threadId/messages"
        emitAll(
            db.collection("users").document(uid)
                .collection("client_threads").document(threadId)
                .collection("messages")
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(ChatMessage::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        .sortedBy { it.createdAt ?: Timestamp(0, 0) }
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    suspend fun saveProfileConfig(config: UpworkProfileConfig): Result<Unit> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/profile_config/primary"
        return try {
            val uid = requireUserId()
            val docRef = db.collection("users").document(uid)
                .collection("profile_config").document("primary")
            docPath = docRef.path
            val niche = config.primaryNiche.trim().take(120)
            require(niche.isNotEmpty()) { "Primary niche cannot be empty" }
            val title = config.optimizedTitle.trim().take(160).ifEmpty { niche }
            val overview = config.optimizedOverview.trim().take(6000).ifEmpty { title }

            val exists = docRef.get().await().exists()
            if (exists) {
                docRef.update(
                    mapOf(
                        "freelancerName" to config.freelancerName.trim().take(120),
                        "upworkProfileUrl" to config.upworkProfileUrl.trim().take(400),
                        "primaryNiche" to niche,
                        "optimizedTitle" to title,
                        "optimizedOverview" to overview,
                        "recommendedHourlyRate" to config.recommendedHourlyRate.trim().take(60),
                        "specializedProfiles" to config.specializedProfiles.take(8).map { it.take(200) },
                        "topSkills" to config.topSkills.take(20).map { it.take(80) },
                        "setupChecklist" to config.setupChecklist.take(12).map { it.take(300) },
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            } else {
                docRef.set(
                    mapOf(
                        "userId" to uid,
                        "freelancerName" to config.freelancerName.trim().take(120),
                        "upworkProfileUrl" to config.upworkProfileUrl.trim().take(400),
                        "primaryNiche" to niche,
                        "optimizedTitle" to title,
                        "optimizedOverview" to overview,
                        "recommendedHourlyRate" to config.recommendedHourlyRate.trim().take(60),
                        "specializedProfiles" to config.specializedProfiles.take(8).map { it.take(200) },
                        "topSkills" to config.topSkills.take(20).map { it.take(80) },
                        "setupChecklist" to config.setupChecklist.take(12).map { it.take(300) },
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, docPath)
            Result.failure(e)
        }
    }

    suspend fun saveProposal(proposal: JobProposal): Result<String> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/proposals"
        return try {
            val uid = requireUserId()
            val docRef = db.collection("users").document(uid).collection("proposals").document()
            docPath = docRef.path
            val title = proposal.jobTitle.trim().take(200)
            require(title.isNotEmpty()) { "Job title cannot be empty" }
            val desc = proposal.jobDescription.trim().take(8000).ifEmpty { title }
            val letter = proposal.coverLetter.trim().take(8000).ifEmpty { title }
            val payload = mapOf(
                "userId" to uid,
                "jobTitle" to title,
                "jobDescription" to desc,
                "clientBudget" to proposal.clientBudget.trim().take(80),
                "roiScore" to proposal.roiScore.coerceIn(0L, 100L),
                "recommendedBid" to proposal.recommendedBid.trim().take(80),
                "coverLetter" to letter,
                "milestonePlan" to proposal.milestonePlan.take(10).map { it.take(300) },
                "buyerInsights" to proposal.buyerInsights.take(10).map { it.take(300) },
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            docRef.set(payload).await()
            Result.success(docRef.id)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun deleteProposal(proposalId: String): Result<Unit> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/proposals/$proposalId"
        return try {
            val uid = requireUserId()
            require(proposalId.isNotBlank())
            val docRef = db.collection("users").document(uid).collection("proposals").document(proposalId)
            docPath = docRef.path
            docRef.delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, docPath)
            Result.failure(e)
        }
    }

    suspend fun saveMarketAnalysis(analysis: MarketAnalysis): Result<String> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/market_analyses"
        return try {
            val uid = requireUserId()
            val docRef = db.collection("users").document(uid).collection("market_analyses").document()
            docPath = docRef.path
            val niche = analysis.niche.trim().take(120)
            require(niche.isNotEmpty()) { "Niche cannot be empty" }
            val payload = mapOf(
                "userId" to uid,
                "niche" to niche,
                "targetAudience" to analysis.targetAudience.trim().take(240),
                "demandScore" to analysis.demandScore.coerceIn(0L, 100L),
                "competitionLevel" to CompetitionLevel.safeValueOf(analysis.competitionLevel).name,
                "avgHourlyRate" to analysis.avgHourlyRate.trim().take(60),
                "avgProjectBudget" to analysis.avgProjectBudget.trim().take(60),
                "summary" to analysis.summary.trim().take(2000).ifEmpty { "Market opportunity analyzed." },
                "painPoints" to analysis.painPoints.take(10).map { it.take(300) },
                "winningAngles" to analysis.winningAngles.take(10).map { it.take(300) },
                "marketingHooks" to analysis.marketingHooks.take(10).map { it.take(300) },
                "recommendedKeywords" to analysis.recommendedKeywords.take(15).map { it.take(80) },
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            docRef.set(payload).await()
            Result.success(docRef.id)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun deleteMarketAnalysis(analysisId: String): Result<Unit> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/market_analyses/$analysisId"
        return try {
            val uid = requireUserId()
            require(analysisId.isNotBlank())
            val docRef = db.collection("users").document(uid).collection("market_analyses").document(analysisId)
            docPath = docRef.path
            docRef.delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, docPath)
            Result.failure(e)
        }
    }

    suspend fun saveGig(gig: UpworkGig): Result<String> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/gigs"
        return try {
            val uid = requireUserId()
            val docRef = db.collection("users").document(uid).collection("gigs").document()
            docPath = docRef.path
            val title = gig.title.trim().take(160)
            require(title.length >= 3) { "Gig title must be at least 3 characters" }
            val payload = mapOf(
                "userId" to uid,
                "analysisId" to gig.analysisId.take(128),
                "title" to title,
                "category" to gig.category.trim().take(100).ifEmpty { "AI & Development" },
                "hookLine" to gig.hookLine.trim().take(400).ifEmpty { title },
                "description" to gig.description.trim().take(6000).ifEmpty { title },
                "deliverables" to gig.deliverables.take(12).map { it.take(300) },
                "seoTags" to gig.seoTags.take(15).map { it.take(60) },
                "starterPriceUsd" to gig.starterPriceUsd.coerceIn(0L, 100000L),
                "standardPriceUsd" to gig.standardPriceUsd.coerceIn(0L, 100000L),
                "premiumPriceUsd" to gig.premiumPriceUsd.coerceIn(0L, 100000L),
                "deliveryDays" to gig.deliveryDays.coerceIn(1L, 365L),
                "conversionScore" to gig.conversionScore.coerceIn(0L, 100L),
                "ctaText" to gig.ctaText.trim().take(400),
                "status" to GigStatus.safeValueOf(gig.status).name,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            docRef.set(payload).await()
            Result.success(docRef.id)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun updateGigStatus(gigId: String, status: GigStatus): Result<Unit> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/gigs/$gigId"
        return try {
            val uid = requireUserId()
            require(gigId.isNotBlank())
            val docRef = db.collection("users").document(uid).collection("gigs").document(gigId)
            docPath = docRef.path
            docRef.update(
                mapOf(
                    "status" to status.name,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun deleteGig(gigId: String): Result<Unit> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/gigs/$gigId"
        return try {
            val uid = requireUserId()
            require(gigId.isNotBlank())
            val docRef = db.collection("users").document(uid).collection("gigs").document(gigId)
            docPath = docRef.path
            docRef.delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, docPath)
            Result.failure(e)
        }
    }

    suspend fun saveProduct(product: DigitalProduct): Result<String> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/products"
        return try {
            val uid = requireUserId()
            val docRef = db.collection("users").document(uid).collection("products").document()
            docPath = docRef.path
            val title = product.title.trim().take(180)
            require(title.length >= 2) { "Product title must be at least 2 characters" }
            val payload = mapOf(
                "userId" to uid,
                "title" to title,
                "productType" to product.productType.trim().take(80).ifEmpty { "Digital Deliverable" },
                "targetClient" to product.targetClient.trim().take(200),
                "summary" to product.summary.trim().take(1000),
                "fullContent" to product.fullContent.trim().take(40000).ifEmpty { title },
                "highlights" to product.highlights.take(12).map { it.take(300) },
                "suggestedPriceUsd" to product.suggestedPriceUsd.coerceIn(0L, 100000L),
                "sourceThreadId" to product.sourceThreadId.take(128),
                "status" to ProductStatus.safeValueOf(product.status).name,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            docRef.set(payload).await()
            Result.success(docRef.id)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun markProductDelivered(productId: String): Result<Unit> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/products/$productId"
        return try {
            val uid = requireUserId()
            require(productId.isNotBlank())
            val docRef = db.collection("users").document(uid).collection("products").document(productId)
            docPath = docRef.path
            docRef.update(
                mapOf(
                    "status" to ProductStatus.DELIVERED.name,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun deleteProduct(productId: String): Result<Unit> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/products/$productId"
        return try {
            val uid = requireUserId()
            require(productId.isNotBlank())
            val docRef = db.collection("users").document(uid).collection("products").document(productId)
            docPath = docRef.path
            docRef.delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, docPath)
            Result.failure(e)
        }
    }

    suspend fun createClientThread(
        clientName: String,
        gigTitle: String,
        initialMessage: String,
        controlMode: ControlMode = ControlMode.AI_AUTO
    ): Result<String> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/client_threads"
        return try {
            val uid = requireUserId()
            val cleanName = clientName.trim().take(120)
            require(cleanName.isNotEmpty()) { "Client name cannot be empty" }
            val threadRef = db.collection("users").document(uid).collection("client_threads").document()
            docPath = threadRef.path
            val payload = mapOf(
                "userId" to uid,
                "clientName" to cleanName,
                "gigTitle" to gigTitle.trim().take(180),
                "clientRequirementSummary" to "Gathering requirements...",
                "lastMessage" to initialMessage.trim().take(1200),
                "stage" to ThreadStage.DISCOVERY.name,
                "controlMode" to controlMode.name,
                "autoBuildTriggered" to false,
                "linkedProductId" to "",
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            threadRef.set(payload).await()
            Result.success(threadRef.id)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun toggleThreadControlMode(threadId: String, mode: ControlMode): Result<Unit> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/client_threads/$threadId"
        return try {
            val uid = requireUserId()
            require(threadId.isNotBlank())
            val docRef = db.collection("users").document(uid).collection("client_threads").document(threadId)
            docPath = docRef.path
            docRef.update(
                mapOf(
                    "controlMode" to mode.name,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun updateThreadLastMessage(threadId: String, lastMessage: String): Result<Unit> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/client_threads/$threadId"
        return try {
            val uid = requireUserId()
            require(threadId.isNotBlank())
            val docRef = db.collection("users").document(uid).collection("client_threads").document(threadId)
            docPath = docRef.path
            docRef.update(
                mapOf(
                    "lastMessage" to lastMessage.trim().take(1200),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun appendMessage(
        threadId: String,
        sender: MessageSender,
        text: String,
        generatedProductId: String = "",
        generatedProductTitle: String = "",
        paymentOfferText: String = ""
    ): Result<String> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/client_threads/$threadId/messages"
        return try {
            val uid = requireUserId()
            require(threadId.isNotBlank())
            val cleanText = text.trim().take(12000)
            require(cleanText.isNotEmpty())
            val msgRef = db.collection("users").document(uid)
                .collection("client_threads").document(threadId)
                .collection("messages").document()
            docPath = msgRef.path
            val payload = mapOf(
                "userId" to uid,
                "threadId" to threadId,
                "sender" to sender.name,
                "text" to cleanText,
                "generatedProductId" to generatedProductId.take(128),
                "generatedProductTitle" to generatedProductTitle.trim().take(180),
                "paymentOfferText" to paymentOfferText.trim().take(1000),
                "createdAt" to FieldValue.serverTimestamp()
            )
            msgRef.set(payload).await()
            Result.success(msgRef.id)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun updateClientThreadState(
        threadId: String,
        requirementSummary: String,
        lastMessage: String,
        stage: ThreadStage,
        autoBuildTriggered: Boolean? = null,
        linkedProductId: String? = null
    ): Result<Unit> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/client_threads/$threadId"
        return try {
            val uid = requireUserId()
            require(threadId.isNotBlank())
            val docRef = db.collection("users").document(uid).collection("client_threads").document(threadId)
            docPath = docRef.path
            val updates = mutableMapOf<String, Any>(
                "clientRequirementSummary" to requirementSummary.trim().take(1200),
                "lastMessage" to lastMessage.trim().take(1200),
                "stage" to stage.name,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (autoBuildTriggered != null && linkedProductId != null) {
                updates["autoBuildTriggered"] = autoBuildTriggered
                updates["linkedProductId"] = linkedProductId.take(128)
            }
            docRef.update(updates).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun closeClientThread(threadId: String): Result<Unit> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/client_threads/$threadId"
        return try {
            val uid = requireUserId()
            require(threadId.isNotBlank())
            val docRef = db.collection("users").document(uid).collection("client_threads").document(threadId)
            docPath = docRef.path
            docRef.update(
                mapOf(
                    "stage" to ThreadStage.CLOSED.name,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun deleteClientThread(threadId: String): Result<Unit> {
        var docPath = "users/${auth.currentUser?.uid ?: "unauthenticated"}/client_threads/$threadId"
        return try {
            val uid = requireUserId()
            require(threadId.isNotBlank())
            val threadRef = db.collection("users").document(uid).collection("client_threads").document(threadId)
            docPath = threadRef.path
            val messages = threadRef.collection("messages").get().await()
            for (doc in messages.documents) {
                doc.reference.delete().await()
            }
            threadRef.delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, docPath)
            Result.failure(e)
        }
    }
}
