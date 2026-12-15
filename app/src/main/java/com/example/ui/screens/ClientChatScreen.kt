package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.AddComment
import androidx.compose.material.icons.filled.AttachMoney
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.SmartToy
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.model.ChatMessage
import com.example.model.ClientThread
import com.example.model.ControlMode
import com.example.model.MessageSender
import com.example.model.ThreadStage
import com.example.model.UiState
import com.example.ui.components.MetricPill
import com.example.ui.components.SectionHeader
import com.example.ui.components.VoiceMicButton
import com.example.ui.components.openExternalUrl

@Composable
fun ClientChatScreen(
    threadsState: UiState<List<ClientThread>>,
    selectedThreadId: String?,
    messagesState: UiState<List<ChatMessage>>,
    isChatBusy: Boolean,
    onSelectThread: (String?) -> Unit,
    onStartNewChat: (clientName: String, gigTitle: String, firstMessage: String) -> Unit,
    onSendClientMessage: (ClientThread, String) -> Unit,
    onSendHumanReply: (ClientThread, String) -> Unit,
    onTriggerAiReply: (ClientThread) -> Unit,
    onToggleControlMode: (ClientThread) -> Unit,
    onSendPaymentOffer: (ClientThread, amountUsd: String, milestoneTitle: String) -> Unit,
    onCloseThread: (String) -> Unit,
    onDeleteThread: (String) -> Unit,
    onOpenProduct: (String) -> Unit,
    onNotice: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    var showNewChatDialog by remember { mutableStateOf(false) }

    val threads = (threadsState as? UiState.Success)?.data.orEmpty()
    val selectedThread = threads.firstOrNull { it.id == selectedThreadId }

    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val isSplitLayout = maxWidth >= 720.dp

        if (isSplitLayout) {
            Row(modifier = Modifier.fillMaxSize()) {
                Box(
                    modifier = Modifier
                        .width(330.dp)
                        .fillMaxHeight()
                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant)
                ) {
                    ThreadListPane(
                        threadsState = threadsState,
                        selectedThreadId = selectedThreadId,
                        onSelectThread = onSelectThread,
                        onOpenNewDialog = { showNewChatDialog = true },
                        onDeleteThread = onDeleteThread
                    )
                }
                Box(modifier = Modifier.weight(1f).fillMaxHeight()) {
                    if (selectedThread != null) {
                        ConversationPane(
                            thread = selectedThread,
                            messagesState = messagesState,
                            isChatBusy = isChatBusy,
                            showBackButton = false,
                            onBack = { onSelectThread(null) },
                            onSendClientMessage = { onSendClientMessage(selectedThread, it) },
                            onSendHumanReply = { onSendHumanReply(selectedThread, it) },
                            onTriggerAiReply = { onTriggerAiReply(selectedThread) },
                            onToggleControlMode = { onToggleControlMode(selectedThread) },
                            onSendPaymentOffer = { amt, title -> onSendPaymentOffer(selectedThread, amt, title) },
                            onCloseThread = { onCloseThread(selectedThread.id) },
                            onOpenProduct = onOpenProduct,
                            onNotice = onNotice
                        )
                    } else {
                        EmptyConversationPlaceholder(onOpenNewDialog = { showNewChatDialog = true })
                    }
                }
            }
        } else {
            if (selectedThread != null) {
                BackHandler { onSelectThread(null) }
                ConversationPane(
                    thread = selectedThread,
                    messagesState = messagesState,
                    isChatBusy = isChatBusy,
                    showBackButton = true,
                    onBack = { onSelectThread(null) },
                    onSendClientMessage = { onSendClientMessage(selectedThread, it) },
                    onSendHumanReply = { onSendHumanReply(selectedThread, it) },
                    onTriggerAiReply = { onTriggerAiReply(selectedThread) },
                    onToggleControlMode = { onToggleControlMode(selectedThread) },
                    onSendPaymentOffer = { amt, title -> onSendPaymentOffer(selectedThread, amt, title) },
                    onCloseThread = { onCloseThread(selectedThread.id) },
                    onOpenProduct = onOpenProduct,
                    onNotice = onNotice
                )
            } else {
                ThreadListPane(
                    threadsState = threadsState,
                    selectedThreadId = null,
                    onSelectThread = onSelectThread,
                    onOpenNewDialog = { showNewChatDialog = true },
                    onDeleteThread = onDeleteThread
                )
            }
        }
    }

    if (showNewChatDialog) {
        NewClientChatDialog(
            isBusy = isChatBusy,
            onDismiss = { showNewChatDialog = false },
            onNotice = onNotice,
            onSubmit = { name, gig, msg ->
                onStartNewChat(name, gig, msg)
                showNewChatDialog = false
            }
        )
    }
}

@Composable
private fun ThreadListPane(
    threadsState: UiState<List<ClientThread>>,
    selectedThreadId: String?,
    onSelectThread: (String?) -> Unit,
    onOpenNewDialog: () -> Unit,
    onDeleteThread: (String) -> Unit
) {
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        floatingActionButton = {
            FloatingActionButton(
                onClick = onOpenNewDialog,
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary,
                modifier = Modifier.testTag("fab_new_client_chat")
            ) {
                Icon(Icons.Filled.AddComment, contentDescription = "New client conversation")
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier.fillMaxSize().padding(innerPadding),
            contentAlignment = Alignment.TopCenter
        ) {
            LazyColumn(
                modifier = Modifier.widthIn(max = 760.dp).fillMaxSize(),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 88.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                item {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Image(
                            painter = painterResource(id = R.drawable.img_agent_avatar),
                            contentDescription = stringResource(R.string.cd_agent_avatar),
                            modifier = Modifier.size(46.dp).clip(CircleShape).border(1.5.dp, MaterialTheme.colorScheme.primary, CircleShape),
                            contentScale = ContentScale.Crop
                        )
                        SectionHeader(
                            title = "Client Inbox & Takeover",
                            subtitle = "Read anytime, jump in manually, or let human-tone AI build & quote."
                        )
                    }
                }

                when (threadsState) {
                    is UiState.Loading -> {
                        item {
                            Box(modifier = Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                                CircularProgressIndicator()
                            }
                        }
                    }
                    is UiState.Error -> {
                        item {
                            Surface(color = MaterialTheme.colorScheme.errorContainer, shape = RoundedCornerShape(14.dp)) {
                                Text(threadsState.message, color = MaterialTheme.colorScheme.onErrorContainer, modifier = Modifier.padding(14.dp))
                            }
                        }
                    }
                    is UiState.Success -> {
                        if (threadsState.data.isEmpty()) {
                            item { EmptyThreadsCard(onOpenNewDialog) }
                        } else {
                            items(threadsState.data, key = { it.id }) { thread ->
                                ThreadRowCard(
                                    thread = thread,
                                    isSelected = thread.id == selectedThreadId,
                                    onClick = { onSelectThread(thread.id) },
                                    onDelete = { onDeleteThread(thread.id) }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EmptyThreadsCard(onOpenNewDialog: () -> Unit) {
    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        shape = RoundedCornerShape(18.dp),
        modifier = Modifier.fillMaxWidth().border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(18.dp))
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(34.dp))
            Text("No Client Conversations Yet", style = MaterialTheme.typography.titleMedium)
            Text(
                text = "Start a client chat to let GigForge reply in natural human tone, build custom products, or take over manually anytime.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Button(onClick = onOpenNewDialog) { Text("Start Client Chat") }
        }
    }
}

@Composable
private fun ThreadRowCard(
    thread: ClientThread,
    isSelected: Boolean,
    onClick: () -> Unit,
    onDelete: () -> Unit
) {
    val stage = ThreadStage.safeValueOf(thread.stage)
    val mode = ControlMode.safeValueOf(thread.controlMode)
    Card(
        colors = CardDefaults.cardColors(
            containerColor = if (isSelected) MaterialTheme.colorScheme.surfaceVariant else MaterialTheme.colorScheme.surface
        ),
        shape = RoundedCornerShape(18.dp),
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .border(
                width = if (isSelected) 1.5.dp else 1.dp,
                color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                shape = RoundedCornerShape(18.dp)
            )
            .clickable(onClick = onClick)
            .testTag("thread_card_${thread.id}")
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(thread.clientName, style = MaterialTheme.typography.titleMedium)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    MetricPill(
                        label = if (mode == ControlMode.HUMAN_MANUAL) "HUMAN" else "AI AUTO",
                        containerColor = if (mode == ControlMode.HUMAN_MANUAL) MaterialTheme.colorScheme.tertiaryContainer else MaterialTheme.colorScheme.primaryContainer,
                        contentColor = if (mode == ControlMode.HUMAN_MANUAL) MaterialTheme.colorScheme.onTertiaryContainer else MaterialTheme.colorScheme.onPrimaryContainer
                    )
                    IconButton(onClick = onDelete, modifier = Modifier.size(48.dp)) {
                        Icon(Icons.Filled.DeleteOutline, contentDescription = stringResource(R.string.cd_delete_item), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            if (thread.gigTitle.isNotBlank()) {
                Text("Gig: ${thread.gigTitle}", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
            }
            Text(thread.lastMessage, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                MetricPill(label = stage.name.replace('_', ' '))
                if (thread.autoBuildTriggered) {
                    Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(14.dp))
                    Text("Product built", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                }
            }
        }
    }
}

@Composable
private fun ConversationPane(
    thread: ClientThread,
    messagesState: UiState<List<ChatMessage>>,
    isChatBusy: Boolean,
    showBackButton: Boolean,
    onBack: () -> Unit,
    onSendClientMessage: (String) -> Unit,
    onSendHumanReply: (String) -> Unit,
    onTriggerAiReply: () -> Unit,
    onToggleControlMode: () -> Unit,
    onSendPaymentOffer: (amountUsd: String, milestoneTitle: String) -> Unit,
    onCloseThread: () -> Unit,
    onOpenProduct: (String) -> Unit,
    onNotice: (String) -> Unit
) {
    var draftMessage by remember { mutableStateOf("") }
    var sendAsHuman by remember { mutableStateOf(false) }
    var showPaymentDialog by remember { mutableStateOf(false) }
    val listState = rememberLazyListState()
    val messages = (messagesState as? UiState.Success)?.data.orEmpty()
    val isClosed = ThreadStage.safeValueOf(thread.stage) == ThreadStage.CLOSED
    val controlMode = ControlMode.safeValueOf(thread.controlMode)

    LaunchedEffect(controlMode) {
        if (controlMode == ControlMode.HUMAN_MANUAL) {
            sendAsHuman = true
        }
    }

    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) {
            listState.animateScrollToItem(messages.size - 1)
        }
    }

    Column(modifier = Modifier.fillMaxSize()) {
        Surface(
            color = MaterialTheme.colorScheme.surface,
            modifier = Modifier.fillMaxWidth().border(1.dp, MaterialTheme.colorScheme.outlineVariant)
        ) {
            Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    if (showBackButton) {
                        IconButton(onClick = onBack, modifier = Modifier.size(48.dp)) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back to chats")
                        }
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(thread.clientName, style = MaterialTheme.typography.titleMedium)
                        if (thread.gigTitle.isNotBlank()) {
                            Text(thread.gigTitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                        }
                    }
                    if (!isClosed) {
                        FilterChip(
                            selected = controlMode == ControlMode.HUMAN_MANUAL,
                            onClick = onToggleControlMode,
                            leadingIcon = {
                                Icon(
                                    imageVector = if (controlMode == ControlMode.HUMAN_MANUAL) Icons.Filled.Person else Icons.Filled.SmartToy,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                            },
                            label = {
                                Text(if (controlMode == ControlMode.HUMAN_MANUAL) "Human Only" else "AI Auto")
                            },
                            modifier = Modifier.testTag("toggle_control_mode_button")
                        )
                        IconButton(
                            onClick = { showPaymentDialog = true },
                            modifier = Modifier.size(48.dp).testTag("payment_offer_button")
                        ) {
                            Icon(Icons.Filled.AttachMoney, contentDescription = "Request Upwork Milestone Payment", tint = MaterialTheme.colorScheme.secondary)
                        }
                        IconButton(onClick = onCloseThread, modifier = Modifier.size(48.dp)) {
                            Icon(Icons.Filled.Lock, contentDescription = "Close thread", tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
                if (thread.clientRequirementSummary.isNotBlank()) {
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth().padding(top = 4.dp)
                    ) {
                        Text(
                            text = "Spec: ${thread.clientRequirementSummary}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                        )
                    }
                }
            }
        }

        LazyColumn(
            state = listState,
            modifier = Modifier.weight(1f).fillMaxWidth(),
            contentPadding = PaddingValues(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            items(messages, key = { it.id }) { msg ->
                ChatBubbleItem(
                    msg = msg,
                    clientName = thread.clientName,
                    onOpenProduct = onOpenProduct,
                    onNotice = onNotice
                )
            }

            if (isChatBusy) {
                item {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(4.dp)) {
                        CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                        Text("Crafting natural reply & checking product requirements...", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                    }
                }
            }
        }

        Surface(
            color = MaterialTheme.colorScheme.surface,
            modifier = Modifier.fillMaxWidth().border(1.dp, MaterialTheme.colorScheme.outlineVariant)
        ) {
            if (isClosed) {
                Text("Conversation closed.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(16.dp))
            } else {
                Column(modifier = Modifier.fillMaxWidth().padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        FilterChip(
                            selected = sendAsHuman,
                            onClick = { sendAsHuman = true },
                            label = { Text("Reply as You") },
                            modifier = Modifier.testTag("mode_reply_human")
                        )
                        FilterChip(
                            selected = !sendAsHuman,
                            onClick = { sendAsHuman = false },
                            label = { Text("Client Incoming") },
                            modifier = Modifier.testTag("mode_client_incoming")
                        )
                        OutlinedButton(
                            onClick = onTriggerAiReply,
                            enabled = !isChatBusy,
                            modifier = Modifier.testTag("let_ai_reply_button")
                        ) {
                            Icon(Icons.Filled.AutoAwesome, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Let AI Reply")
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = draftMessage,
                            onValueChange = { draftMessage = it },
                            placeholder = {
                                Text(if (sendAsHuman) "Type your manual reply..." else "Paste/simulate client message...")
                            },
                            singleLine = false,
                            maxLines = 3,
                            trailingIcon = {
                                VoiceMicButton(
                                    onResult = { draftMessage = it },
                                    onUnavailable = onNotice
                                )
                            },
                            modifier = Modifier.weight(1f).testTag("chat_message_input")
                        )
                        IconButton(
                            onClick = {
                                val msg = draftMessage.trim()
                                if (msg.isNotEmpty()) {
                                    if (sendAsHuman) onSendHumanReply(msg) else onSendClientMessage(msg)
                                    draftMessage = ""
                                }
                            },
                            enabled = !isChatBusy && draftMessage.isNotBlank(),
                            modifier = Modifier.size(48.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary).testTag("send_chat_button")
                        ) {
                            Icon(Icons.AutoMirrored.Filled.Send, contentDescription = stringResource(R.string.cd_send_message), tint = MaterialTheme.colorScheme.onPrimary)
                        }
                    }
                }
            }
        }
    }

    if (showPaymentDialog) {
        PaymentMilestoneDialog(
            clientName = thread.clientName,
            defaultMilestone = thread.gigTitle,
            onDismiss = { showPaymentDialog = false },
            onSubmit = { amount, title ->
                onSendPaymentOffer(amount, title)
                showPaymentDialog = false
            }
        )
    }
}

@Composable
private fun ChatBubbleItem(
    msg: ChatMessage,
    clientName: String,
    onOpenProduct: (String) -> Unit,
    onNotice: (String) -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val sender = MessageSender.safeValueOf(msg.sender)
    val isClient = sender == MessageSender.CLIENT
    val isHuman = sender == MessageSender.HUMAN

    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = if (isClient) Arrangement.Start else Arrangement.End,
        verticalAlignment = Alignment.Bottom
    ) {
        Column(modifier = Modifier.widthIn(max = 320.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Surface(
                color = when {
                    isClient -> MaterialTheme.colorScheme.surfaceVariant
                    isHuman -> MaterialTheme.colorScheme.tertiaryContainer
                    else -> MaterialTheme.colorScheme.primaryContainer
                },
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Text(
                        text = when {
                            isClient -> clientName
                            isHuman -> "You (Manual)"
                            else -> "AI Reply (Human Tone)"
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = when {
                            isClient -> MaterialTheme.colorScheme.secondary
                            isHuman -> MaterialTheme.colorScheme.onTertiaryContainer
                            else -> MaterialTheme.colorScheme.primary
                        }
                    )
                    Spacer(modifier = Modifier.height(3.dp))
                    Text(msg.text, style = MaterialTheme.typography.bodyMedium)
                }
            }

            if (msg.generatedProductId.isNotBlank()) {
                Surface(
                    color = MaterialTheme.colorScheme.secondaryContainer,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).clickable { onOpenProduct(msg.generatedProductId) }
                ) {
                    Row(modifier = Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.Inventory2, contentDescription = null, tint = MaterialTheme.colorScheme.onSecondaryContainer, modifier = Modifier.size(20.dp))
                        Spacer(modifier = Modifier.width(10.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text("CUSTOM PRODUCT BUILT", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSecondaryContainer)
                            Text(msg.generatedProductTitle.ifBlank { "Open Deliverable" }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSecondaryContainer)
                        }
                        Text("Open →", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSecondaryContainer)
                    }
                }
            }

            if (msg.paymentOfferText.isNotBlank()) {
                Surface(
                    color = MaterialTheme.colorScheme.surface,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth().border(1.dp, MaterialTheme.colorScheme.secondary, RoundedCornerShape(14.dp))
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.AttachMoney, contentDescription = null, tint = MaterialTheme.colorScheme.secondary, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("UPWORK MILESTONE OFFER", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary)
                        }
                        Text(msg.paymentOfferText, style = MaterialTheme.typography.bodySmall)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = {
                                    clipboard.setText(AnnotatedString(msg.paymentOfferText))
                                    onNotice("Milestone offer copied!")
                                },
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Filled.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Copy")
                            }
                            OutlinedButton(
                                onClick = { openExternalUrl(context, "https://www.upwork.com/nx/contracts/") },
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.AutoMirrored.Filled.OpenInNew, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Upwork")
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EmptyConversationPlaceholder(onOpenNewDialog: () -> Unit) {
    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.padding(24.dp)
        ) {
            Image(
                painter = painterResource(id = R.drawable.img_agent_avatar),
                contentDescription = stringResource(R.string.cd_agent_avatar),
                modifier = Modifier.size(72.dp).clip(CircleShape),
                contentScale = ContentScale.Crop
            )
            Text("Select a Client Chat or Start One", style = MaterialTheme.typography.titleMedium)
            Button(onClick = onOpenNewDialog) { Text("Start Client Inquiry") }
        }
    }
}
