package com.example.viewmodel

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.ai.GigForgeAiAgent
import com.example.data.GigForgeRepository
import com.example.model.ChatMessage
import com.example.model.ClientThread
import com.example.model.ControlMode
import com.example.model.DigitalProduct
import com.example.model.GigStatus
import com.example.model.ImageGenUiState
import com.example.model.JobProposal
import com.example.model.MarketAnalysis
import com.example.model.MessageSender
import com.example.model.ThreadStage
import com.example.model.UiState
import com.example.model.UpworkGig
import com.example.model.UpworkProfileConfig
import com.google.firebase.ai.type.QuotaExceededException
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

sealed interface AgentTaskState {
    data object Idle : AgentTaskState
    data class Running(val stepLabel: String) : AgentTaskState
    data class Success(val message: String) : AgentTaskState
    data class Error(val message: String) : AgentTaskState
}

class GigForgeViewModel(
    private val repository: GigForgeRepository,
    private val aiAgent: GigForgeAiAgent,
    private val currentUserId: String
) : ViewModel() {

    private fun <T> Flow<List<T>>.toUiStateFlow(label: String): StateFlow<UiState<List<T>>> =
        this.map<List<T>, UiState<List<T>>> { UiState.Success(it) }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                val rootError = firestoreError ?: error
                Log.w(TAG, "Error observing $label for $currentUserId", rootError)
                emit(UiState.Error(rootError.localizedMessage ?: "Failed to load $label"))
            }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
                initialValue = UiState.Loading
            )

    val analysesState: StateFlow<UiState<List<MarketAnalysis>>> =
        repository.observeAnalyses().toUiStateFlow("market analyses")

    val proposalsState: StateFlow<UiState<List<JobProposal>>> =
        repository.observeProposals().toUiStateFlow("proposals")

    val gigsState: StateFlow<UiState<List<UpworkGig>>> =
        repository.observeGigs().toUiStateFlow("gigs")

    val productsState: StateFlow<UiState<List<DigitalProduct>>> =
        repository.observeProducts().toUiStateFlow("products")

    val threadsState: StateFlow<UiState<List<ClientThread>>> =
        repository.observeClientThreads().toUiStateFlow("client chats")

    val profileConfigState: StateFlow<UiState<UpworkProfileConfig?>> =
        repository.observeProfileConfig()
            .map<UpworkProfileConfig?, UiState<UpworkProfileConfig?>> { UiState.Success(it) }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                val rootError = firestoreError ?: error
                Log.w(TAG, "Error observing profile config", rootError)
                emit(UiState.Error(rootError.localizedMessage ?: "Failed to load profile"))
            }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
                initialValue = UiState.Loading
            )

    private val _selectedThreadId = MutableStateFlow<String?>(null)
    val selectedThreadId: StateFlow<String?> = _selectedThreadId.asStateFlow()

    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    val activeMessagesState: StateFlow<UiState<List<ChatMessage>>> = _selectedThreadId
        .flatMapLatest { threadId ->
            if (threadId.isNullOrBlank()) {
                flowOf<UiState<List<ChatMessage>>>(UiState.Success(emptyList()))
            } else {
                repository.observeMessages(threadId)
                    .map<List<ChatMessage>, UiState<List<ChatMessage>>> { UiState.Success(it) }
                    .catch { error ->
                        val firestoreError = generateSequence(error) { it.cause }
                            .filterIsInstance<FirebaseFirestoreException>()
                            .firstOrNull()
                        if (firestoreError == null && error is CancellationException) throw error
                        val rootError = firestoreError ?: error
                        Log.w(TAG, "Error observing chat messages", rootError)
                        emit(UiState.Error(rootError.localizedMessage ?: "Failed to load messages"))
                    }
            }
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
            initialValue = UiState.Success(emptyList())
        )

    private val _agentTaskState = MutableStateFlow<AgentTaskState>(AgentTaskState.Idle)
    val agentTaskState: StateFlow<AgentTaskState> = _agentTaskState.asStateFlow()

    private val _chatBusy = MutableStateFlow(false)
    val chatBusy: StateFlow<Boolean> = _chatBusy.asStateFlow()

    private val _gigCoverImageState = MutableStateFlow<ImageGenUiState>(ImageGenUiState.Idle)
    val gigCoverImageState: StateFlow<ImageGenUiState> = _gigCoverImageState.asStateFlow()

    fun clearAgentBanner() {
        _agentTaskState.value = AgentTaskState.Idle
    }

    fun clearGigCoverImage() {
        _gigCoverImageState.value = ImageGenUiState.Idle
    }

    fun selectThread(threadId: String?) {
        _selectedThreadId.value = threadId
    }

    fun optimizeUpworkProfile(
        freelancerName: String,
        profileUrl: String,
        niche: String,
        currentBio: String
    ) {
        val cleanNiche = niche.trim()
        if (cleanNiche.isEmpty()) {
            _agentTaskState.value = AgentTaskState.Error("Enter your primary Upwork niche or skill first.")
            return
        }
        viewModelScope.launch {
            try {
                _agentTaskState.value = AgentTaskState.Running("Optimizing Upwork profile & account setup...")
                val config = aiAgent.optimizeUpworkProfile(freelancerName, profileUrl, cleanNiche, currentBio)
                repository.saveProfileConfig(config).getOrThrow()
                _agentTaskState.value = AgentTaskState.Success("Upwork account setup & SEO blueprint saved!")
            } catch (e: TimeoutCancellationException) {
                Log.e(TAG, "Profile optimization timed out", e)
                _agentTaskState.value = AgentTaskState.Error("Profile optimization timed out. Retry.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Profile optimization failed", e)
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Profile optimization failed.")
            }
        }
    }

    fun analyzeJobAndCreateProposal(
        jobTitle: String,
        jobDescription: String,
        clientBudget: String,
        freelancerNiche: String
    ) {
        val cleanTitle = jobTitle.trim()
        val cleanDesc = jobDescription.trim()
        if (cleanTitle.isEmpty() || cleanDesc.isEmpty()) {
            _agentTaskState.value = AgentTaskState.Error("Paste the Upwork job title and description.")
            return
        }
        viewModelScope.launch {
            try {
                _agentTaskState.value = AgentTaskState.Running("Analyzing Connect ROI & writing human cover letter...")
                val proposal = aiAgent.analyzeJobAndWriteProposal(cleanTitle, cleanDesc, clientBudget, freelancerNiche)
                repository.saveProposal(proposal).getOrThrow()
                _agentTaskState.value = AgentTaskState.Success(
                    "Proposal ready (Connect ROI ${proposal.roiScore}/100)!"
                )
            } catch (e: TimeoutCancellationException) {
                Log.e(TAG, "Proposal generation timed out", e)
                _agentTaskState.value = AgentTaskState.Error("Proposal sniper timed out. Retry.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Proposal generation failed", e)
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Proposal analysis failed.")
            }
        }
    }

    fun deleteProposal(proposalId: String) {
        viewModelScope.launch {
            repository.deleteProposal(proposalId).onFailure { e ->
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Could not delete proposal.")
            }
        }
    }

    fun runOneClickAutopilot(niche: String, extraGoal: String = "") {
        val cleanNiche = niche.trim()
        if (cleanNiche.isEmpty()) {
            _agentTaskState.value = AgentTaskState.Error("Please enter an Upwork niche or skill first.")
            return
        }
        viewModelScope.launch {
            try {
                _agentTaskState.value = AgentTaskState.Running("Analyzing Upwork demand & marketing hooks...")
                val analysis = aiAgent.analyzeUpworkMarket(cleanNiche, extraGoal)
                val analysisId = repository.saveMarketAnalysis(analysis).getOrThrow()
                val savedAnalysis = analysis.copy(id = analysisId)

                _agentTaskState.value = AgentTaskState.Running("Forging high-converting Upwork gig...")
                val gig = aiAgent.forgeMagneticGig(cleanNiche, savedAnalysis)
                repository.saveGig(gig).getOrThrow()

                _agentTaskState.value = AgentTaskState.Running("Creating flagship digital product...")
                val product = aiAgent.buildDigitalProduct(
                    productPrompt = "Flagship deliverable package for: ${gig.title}",
                    productType = gig.category.ifBlank { "Digital Deliverable" },
                    targetClient = savedAnalysis.targetAudience,
                    contextNotes = "Deliverables: ${gig.deliverables.joinToString(", ")}"
                )
                repository.saveProduct(product).getOrThrow()

                _agentTaskState.value = AgentTaskState.Success(
                    "Autopilot complete! Created market report, magnetic gig & flagship product."
                )
            } catch (e: TimeoutCancellationException) {
                Log.e(TAG, "Autopilot timed out", e)
                _agentTaskState.value = AgentTaskState.Error("Agent timed out. Please try again.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Autopilot failed", e)
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Agent failed.")
            }
        }
    }

    fun analyzeMarketOnly(niche: String, extraGoal: String = "") {
        val cleanNiche = niche.trim()
        if (cleanNiche.isEmpty()) {
            _agentTaskState.value = AgentTaskState.Error("Enter a niche to analyze.")
            return
        }
        viewModelScope.launch {
            try {
                _agentTaskState.value = AgentTaskState.Running("Scanning Upwork market intelligence...")
                val analysis = aiAgent.analyzeUpworkMarket(cleanNiche, extraGoal)
                repository.saveMarketAnalysis(analysis).getOrThrow()
                _agentTaskState.value = AgentTaskState.Success("Market & marketing analysis saved for $cleanNiche.")
            } catch (e: TimeoutCancellationException) {
                Log.e(TAG, "Market analysis timed out", e)
                _agentTaskState.value = AgentTaskState.Error("Market analysis timed out. Please retry.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Market analysis failed", e)
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Market analysis failed.")
            }
        }
    }

    fun forgeGigFromAnalysis(analysis: MarketAnalysis) {
        viewModelScope.launch {
            try {
                _agentTaskState.value = AgentTaskState.Running("Writing client-attracting gig from insights...")
                val gig = aiAgent.forgeMagneticGig(analysis.niche, analysis)
                repository.saveGig(gig).getOrThrow()
                _agentTaskState.value = AgentTaskState.Success("New magnetic gig created from \"${analysis.niche}\"!")
            } catch (e: TimeoutCancellationException) {
                Log.e(TAG, "Gig forge timed out", e)
                _agentTaskState.value = AgentTaskState.Error("Gig generation timed out. Please retry.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Gig forge failed", e)
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Failed to create gig.")
            }
        }
    }

    fun forgeCustomGig(niche: String) {
        val clean = niche.trim()
        if (clean.length < 3) {
            _agentTaskState.value = AgentTaskState.Error("Describe the gig topic (at least 3 characters).")
            return
        }
        viewModelScope.launch {
            try {
                _agentTaskState.value = AgentTaskState.Running("Crafting magnetic Upwork gig...")
                val gig = aiAgent.forgeMagneticGig(clean, null)
                repository.saveGig(gig).getOrThrow()
                _agentTaskState.value = AgentTaskState.Success("Created new Upwork gig!")
            } catch (e: TimeoutCancellationException) {
                Log.e(TAG, "Custom gig timed out", e)
                _agentTaskState.value = AgentTaskState.Error("Gig generation timed out.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Custom gig failed", e)
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Failed to create gig.")
            }
        }
    }

    fun generateGigThumbnail(gig: UpworkGig) {
        viewModelScope.launch {
            _gigCoverImageState.value = ImageGenUiState.Loading(gig.id)
            try {
                val bitmap = aiAgent.generateGigCoverArt(gig)
                _gigCoverImageState.value = ImageGenUiState.Success(gig.id, bitmap)
            } catch (e: TimeoutCancellationException) {
                _gigCoverImageState.value = ImageGenUiState.Error(
                    gig.id,
                    "Thumbnail generation timed out after 60 seconds."
                )
            } catch (e: QuotaExceededException) {
                _gigCoverImageState.value = ImageGenUiState.Error(
                    gig.id,
                    "Image generation quota exceeded (requires Firebase Blaze plan)."
                )
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Gig thumbnail generation failed", e)
                _gigCoverImageState.value = ImageGenUiState.Error(
                    gig.id,
                    e.localizedMessage ?: "Image generation failed."
                )
            }
        }
    }

    fun publishGig(gigId: String) {
        viewModelScope.launch {
            repository.updateGigStatus(gigId, GigStatus.PUBLISHED)
                .onSuccess {
                    _agentTaskState.value = AgentTaskState.Success("Gig marked as Published & Live!")
                }
                .onFailure { e ->
                    _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Could not publish gig.")
                }
        }
    }

    fun deleteGig(gigId: String) {
        viewModelScope.launch {
            repository.deleteGig(gigId).onFailure { e ->
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Could not delete gig.")
            }
        }
    }

    fun deleteAnalysis(analysisId: String) {
        viewModelScope.launch {
            repository.deleteMarketAnalysis(analysisId).onFailure { e ->
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Could not delete analysis.")
            }
        }
    }

    fun buildProduct(brief: String, productType: String, targetClient: String) {
        val cleanBrief = brief.trim()
        if (cleanBrief.isEmpty()) {
            _agentTaskState.value = AgentTaskState.Error("Describe the product to build.")
            return
        }
        viewModelScope.launch {
            try {
                _agentTaskState.value = AgentTaskState.Running("Building full digital product...")
                val product = aiAgent.buildDigitalProduct(cleanBrief, productType, targetClient)
                repository.saveProduct(product).getOrThrow()
                _agentTaskState.value = AgentTaskState.Success("Digital product \"${product.title}\" built!")
            } catch (e: TimeoutCancellationException) {
                Log.e(TAG, "Product build timed out", e)
                _agentTaskState.value = AgentTaskState.Error("Product build timed out. Please retry.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Product build failed", e)
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Product build failed.")
            }
        }
    }

    fun markProductDelivered(productId: String) {
        viewModelScope.launch {
            repository.markProductDelivered(productId)
                .onSuccess { _agentTaskState.value = AgentTaskState.Success("Marked product as Delivered!") }
                .onFailure { e -> _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Update failed.") }
        }
    }

    fun deleteProduct(productId: String) {
        viewModelScope.launch {
            repository.deleteProduct(productId).onFailure { e ->
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Delete failed.")
            }
        }
    }

    fun toggleThreadControlMode(thread: ClientThread) {
        if (ThreadStage.safeValueOf(thread.stage) == ThreadStage.CLOSED) return
        val current = ControlMode.safeValueOf(thread.controlMode)
        val next = if (current == ControlMode.AI_AUTO) ControlMode.HUMAN_MANUAL else ControlMode.AI_AUTO
        viewModelScope.launch {
            repository.toggleThreadControlMode(thread.id, next)
                .onSuccess {
                    _agentTaskState.value = AgentTaskState.Success(
                        if (next == ControlMode.HUMAN_MANUAL) {
                            "Human Takeover active — AI paused for ${thread.clientName}."
                        } else {
                            "AI Autopilot resumed for ${thread.clientName}."
                        }
                    )
                }
                .onFailure { e ->
                    _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Could not switch mode.")
                }
        }
    }

    fun startClientChat(clientName: String, gigTitle: String, firstMessage: String) {
        val cleanName = clientName.trim()
        val cleanMsg = firstMessage.trim()
        if (cleanName.isEmpty() || cleanMsg.isEmpty()) {
            _agentTaskState.value = AgentTaskState.Error("Enter client name and incoming message.")
            return
        }
        viewModelScope.launch {
            _chatBusy.value = true
            try {
                val threadId = repository.createClientThread(cleanName, gigTitle, cleanMsg).getOrThrow()
                _selectedThreadId.value = threadId
                repository.appendMessage(threadId, MessageSender.CLIENT, cleanMsg).getOrThrow()

                val stubThread = ClientThread(
                    id = threadId,
                    userId = currentUserId,
                    clientName = cleanName,
                    gigTitle = gigTitle.trim(),
                    stage = ThreadStage.DISCOVERY.name,
                    controlMode = ControlMode.AI_AUTO.name
                )
                runAiConciergeTurn(stubThread, emptyList(), cleanMsg)
            } catch (e: TimeoutCancellationException) {
                Log.e(TAG, "Client chat timed out", e)
                _agentTaskState.value = AgentTaskState.Error("Agent reply timed out. Please retry.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Start client chat failed", e)
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Client chat failed.")
            } finally {
                _chatBusy.value = false
            }
        }
    }

    fun sendCustomerMessage(thread: ClientThread, messageText: String) {
        val cleanText = messageText.trim()
        if (cleanText.isEmpty() || _chatBusy.value) return
        if (ThreadStage.safeValueOf(thread.stage) == ThreadStage.CLOSED) {
            _agentTaskState.value = AgentTaskState.Error("This conversation is closed.")
            return
        }
        viewModelScope.launch {
            _chatBusy.value = true
            try {
                val history = (activeMessagesState.value as? UiState.Success)?.data.orEmpty()
                repository.appendMessage(thread.id, MessageSender.CLIENT, cleanText).getOrThrow()

                val mode = ControlMode.safeValueOf(thread.controlMode)
                if (mode == ControlMode.HUMAN_MANUAL) {
                    repository.updateThreadLastMessage(thread.id, cleanText).getOrThrow()
                } else {
                    runAiConciergeTurn(thread, history, cleanText)
                }
            } catch (e: TimeoutCancellationException) {
                Log.e(TAG, "Customer reply timed out", e)
                _agentTaskState.value = AgentTaskState.Error("Agent response timed out. Try again.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Customer reply failed", e)
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Failed to reply.")
            } finally {
                _chatBusy.value = false
            }
        }
    }

    fun sendHumanReply(thread: ClientThread, humanText: String, paymentOfferText: String = "") {
        val cleanText = humanText.trim()
        if (cleanText.isEmpty() || _chatBusy.value) return
        if (ThreadStage.safeValueOf(thread.stage) == ThreadStage.CLOSED) {
            _agentTaskState.value = AgentTaskState.Error("This conversation is closed.")
            return
        }
        viewModelScope.launch {
            _chatBusy.value = true
            try {
                repository.appendMessage(
                    threadId = thread.id,
                    sender = MessageSender.HUMAN,
                    text = cleanText,
                    paymentOfferText = paymentOfferText
                ).getOrThrow()
                repository.updateThreadLastMessage(thread.id, cleanText).getOrThrow()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Human reply failed", e)
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Could not send reply.")
            } finally {
                _chatBusy.value = false
            }
        }
    }

    fun sendPaymentOffer(thread: ClientThread, amountUsd: String, milestoneTitle: String) {
        val cleanAmount = amountUsd.trim().replace("$", "")
        val cleanMilestone = milestoneTitle.trim().ifEmpty { "Full Project Delivery" }
        if (cleanAmount.isEmpty() || _chatBusy.value) return
        if (ThreadStage.safeValueOf(thread.stage) == ThreadStage.CLOSED) return
        val offerSummary = "Upwork Milestone Offer: \$$cleanAmount USD (Escrow) — $cleanMilestone"
        val messageBody = "I've set up the milestone scope for $cleanMilestone (\$$cleanAmount USD via Upwork Escrow). Once you fund the milestone on Upwork, I'll deliver the complete package right away."
        viewModelScope.launch {
            _chatBusy.value = true
            try {
                repository.appendMessage(
                    threadId = thread.id,
                    sender = MessageSender.HUMAN,
                    text = messageBody,
                    paymentOfferText = offerSummary
                ).getOrThrow()
                val nextStage = if (ThreadStage.safeValueOf(thread.stage) == ThreadStage.DISCOVERY) {
                    ThreadStage.PROPOSAL_SENT
                } else {
                    ThreadStage.safeValueOf(thread.stage)
                }
                repository.updateClientThreadState(
                    threadId = thread.id,
                    requirementSummary = thread.clientRequirementSummary.ifBlank { cleanMilestone },
                    lastMessage = offerSummary,
                    stage = nextStage
                ).getOrThrow()
                _agentTaskState.value = AgentTaskState.Success("Upwork milestone offer added to thread!")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Payment offer failed", e)
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Failed to create offer.")
            } finally {
                _chatBusy.value = false
            }
        }
    }

    fun triggerAiReplyOnThread(thread: ClientThread) {
        if (_chatBusy.value) return
        if (ThreadStage.safeValueOf(thread.stage) == ThreadStage.CLOSED) return
        viewModelScope.launch {
            _chatBusy.value = true
            try {
                val history = (activeMessagesState.value as? UiState.Success)?.data.orEmpty()
                runAiConciergeTurn(thread, history, null)
            } catch (e: TimeoutCancellationException) {
                _agentTaskState.value = AgentTaskState.Error("AI reply timed out. Retry.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Manual AI trigger failed", e)
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "AI reply failed.")
            } finally {
                _chatBusy.value = false
            }
        }
    }

    private suspend fun runAiConciergeTurn(
        thread: ClientThread,
        history: List<ChatMessage>,
        newClientMessage: String?
    ) {
        val activeGigs = (gigsState.value as? UiState.Success)?.data.orEmpty()
        val concierge = aiAgent.handleClientConversation(thread, history, newClientMessage, activeGigs)

        var productId = ""
        var productTitle = ""
        if (concierge.builtProduct != null) {
            val savedId = repository.saveProduct(
                concierge.builtProduct.copy(sourceThreadId = thread.id)
            ).getOrThrow()
            productId = savedId
            productTitle = concierge.builtProduct.title
        }

        repository.appendMessage(
            threadId = thread.id,
            sender = MessageSender.AGENT,
            text = concierge.replyText,
            generatedProductId = productId,
            generatedProductTitle = productTitle,
            paymentOfferText = concierge.paymentOfferText
        ).getOrThrow()

        repository.updateClientThreadState(
            threadId = thread.id,
            requirementSummary = concierge.requirementSummary,
            lastMessage = concierge.replyText,
            stage = if (productId.isNotEmpty()) ThreadStage.PRODUCT_READY else concierge.nextStage,
            autoBuildTriggered = if (productId.isNotEmpty()) true else null,
            linkedProductId = if (productId.isNotEmpty()) productId else null
        ).getOrThrow()

        if (productId.isNotEmpty()) {
            _agentTaskState.value = AgentTaskState.Success(
                "AI understood ${thread.clientName}'s request & built \"$productTitle\"!"
            )
        }
    }

    fun closeThread(threadId: String) {
        viewModelScope.launch {
            repository.closeClientThread(threadId).onFailure { e ->
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Failed to close thread.")
            }
        }
    }

    fun deleteThread(threadId: String) {
        viewModelScope.launch {
            if (_selectedThreadId.value == threadId) {
                _selectedThreadId.value = null
            }
            repository.deleteClientThread(threadId).onFailure { e ->
                _agentTaskState.value = AgentTaskState.Error(e.localizedMessage ?: "Failed to delete thread.")
            }
        }
    }

    private companion object {
        const val TAG = "GigForgeVM"
        const val STOP_TIMEOUT_MILLIS = 5000L
    }
}
