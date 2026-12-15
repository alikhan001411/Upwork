package com.example.viewmodel

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.ai.GigForgeAiAgent
import com.example.data.GigForgeRepository
import com.example.model.ChatMessage
import com.example.model.ClientThread
import com.example.model.DigitalProduct
import com.example.model.GigStatus
import com.example.model.MarketAnalysis
import com.example.model.MessageSender
import com.example.model.ThreadStage
import com.example.model.UiState
import com.example.model.UpworkGig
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

    val gigsState: StateFlow<UiState<List<UpworkGig>>> =
        repository.observeGigs().toUiStateFlow("gigs")

    val productsState: StateFlow<UiState<List<DigitalProduct>>> =
        repository.observeProducts().toUiStateFlow("products")

    val threadsState: StateFlow<UiState<List<ClientThread>>> =
        repository.observeClientThreads().toUiStateFlow("client chats")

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

    fun clearAgentBanner() {
        _agentTaskState.value = AgentTaskState.Idle
    }

    fun selectThread(threadId: String?) {
        _selectedThreadId.value = threadId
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
                    stage = ThreadStage.DISCOVERY.name
                )
                val activeGigs = (gigsState.value as? UiState.Success)?.data.orEmpty()
                val concierge = aiAgent.handleClientConversation(stubThread, emptyList(), cleanMsg, activeGigs)

                var productId = ""
                var productTitle = ""
                if (concierge.builtProduct != null) {
                    val savedId = repository.saveProduct(
                        concierge.builtProduct.copy(sourceThreadId = threadId)
                    ).getOrThrow()
                    productId = savedId
                    productTitle = concierge.builtProduct.title
                }

                repository.appendMessage(
                    threadId = threadId,
                    sender = MessageSender.AGENT,
                    text = concierge.replyText,
                    generatedProductId = productId,
                    generatedProductTitle = productTitle
                ).getOrThrow()

                repository.updateClientThreadState(
                    threadId = threadId,
                    requirementSummary = concierge.requirementSummary,
                    lastMessage = concierge.replyText,
                    stage = if (productId.isNotEmpty()) ThreadStage.PRODUCT_READY else concierge.nextStage,
                    autoBuildTriggered = if (productId.isNotEmpty()) true else null,
                    linkedProductId = if (productId.isNotEmpty()) productId else null
                ).getOrThrow()

                if (productId.isNotEmpty()) {
                    _agentTaskState.value = AgentTaskState.Success(
                        "Auto-Agent understood $cleanName's request & built \"$productTitle\"!"
                    )
                }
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

                val activeGigs = (gigsState.value as? UiState.Success)?.data.orEmpty()
                val concierge = aiAgent.handleClientConversation(thread, history, cleanText, activeGigs)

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
                    generatedProductTitle = productTitle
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
                        "Custom product \"$productTitle\" auto-generated for ${thread.clientName}!"
                    )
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
