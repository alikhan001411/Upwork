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
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.AddComment
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.model.ChatMessage
import com.example.model.ClientThread
import com.example.model.MessageSender
import com.example.model.ThreadStage
import com.example.model.UiState
import com.example.ui.components.MetricPill
import com.example.ui.components.SectionHeader

private data class ClientPreset(
    val label: String,
    val clientName: String,
    val gigTitle: String,
    val message: String
)

private val CLIENT_PRESETS = listOf(
    ClientPreset(
        label = "Shopify AI Bot",
        clientName = "Elena Vance",
        gigTitle = "AI Customer Support Chatbot",
        message = "Hi! I run a skincare Shopify store. I want an AI chatbot that answers order tracking questions and recommends serums based on skin type. Can you build the full blueprint & prompt setup?"
    ),
    ClientPreset(
        label = "Roman Urdu Client",
        clientName = "Hamza Tariq",
        gigTitle = "SaaS Landing Page & Funnel",
        message = "Salam! Mujhe apni SaaS app ke liye ek high-converting landing page copy aur onboarding email sequence chahiye jo customers ko sign up karne par majboor kar de."
    ),
    ClientPreset(
        label = "Automation Flow",
        clientName = "Marcus Chen",
        gigTitle = "n8n Lead Gen Automation",
        message = "Need an automated workflow that captures Upwork/LinkedIn leads into Notion and drafts personalized follow-ups automatically."
    )
)

@Composable
fun ClientChatScreen(
    threadsState: UiState<List<ClientThread>>,
    selectedThreadId: String?,
    messagesState: UiState<List<ChatMessage>>,
    isChatBusy: Boolean,
    onSelectThread: (String?) -> Unit,
    onStartNewChat: (clientName: String, gigTitle: String, firstMessage: String) -> Unit,
    onSendClientMessage: (ClientThread, String) -> Unit,
    onCloseThread: (String) -> Unit,
    onDeleteThread: (String) -> Unit,
    onOpenProduct: (String) -> Unit,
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
                            onSendMessage = { onSendClientMessage(selectedThread, it) },
                            onCloseThread = { onCloseThread(selectedThread.id) },
                            onOpenProduct = onOpenProduct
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
                    onSendMessage = { onSendClientMessage(selectedThread, it) },
                    onCloseThread = { onCloseThread(selectedThread.id) },
                    onOpenProduct = onOpenProduct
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
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter
        ) {
            LazyColumn(
                modifier = Modifier
                    .widthIn(max = 760.dp)
                    .fillMaxSize(),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 88.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                item {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Image(
                            painter = painterResource(id = R.drawable.img_agent_avatar),
                            contentDescription = stringResource(R.string.cd_agent_avatar),
                            modifier = Modifier
                                .size(46.dp)
                                .clip(CircleShape)
                                .border(1.5.dp, MaterialTheme.colorScheme.primary, CircleShape),
                            contentScale = ContentScale.Crop
                        )
                        SectionHeader(
                            title = "Auto Client Concierge",
                            subtitle = "Understands client requirements & auto-builds custom products."
                        )
                    }
                }

                when (threadsState) {
                    is UiState.Loading -> {
                        item {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(32.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                CircularProgressIndicator()
                            }
                        }
                    }
                    is UiState.Error -> {
                        item {
                            Surface(
                                color = MaterialTheme.colorScheme.errorContainer,
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Text(
                                    text = threadsState.message,
                                    color = MaterialTheme.colorScheme.onErrorContainer,
                                    modifier = Modifier.padding(14.dp)
                                )
                            }
                        }
                    }
                    is UiState.Success -> {
                        if (threadsState.data.isEmpty()) {
                            item {
                                Card(
                                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                                    shape = RoundedCornerShape(18.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(18.dp))
                                ) {
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(24.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Icon(
                                            Icons.Filled.AutoAwesome,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.size(34.dp)
                                        )
                                        Text(
                                            text = "No Client Conversations Yet",
                                            style = MaterialTheme.typography.titleMedium
                                        )
                                        Text(
                                            text = "Start a client chat (or try a preset inquiry) to watch GigForge reply automatically and build the requested product.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Button(onClick = onOpenNewDialog) {
                                            Text("Start Client Chat")
                                        }
                                    }
                                }
                            }
                        } else {
                            items(threadsState.data, key = { it.id }) { thread ->
                                val isSelected = thread.id == selectedThreadId
                                val stage = ThreadStage.safeValueOf(thread.stage)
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
                                        .clickable { onSelectThread(thread.id) }
                                        .testTag("thread_card_${thread.id}")
                                ) {
                                    Column(
                                        modifier = Modifier.padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = thread.clientName,
                                                style = MaterialTheme.typography.titleMedium,
                                                color = MaterialTheme.colorScheme.onSurface
                                            )
                                            Row(verticalAlignment = Alignment.CenterVertically) {
                                                MetricPill(
                                                    label = stage.name.replace('_', ' '),
                                                    containerColor = when (stage) {
                                                        ThreadStage.PRODUCT_READY -> MaterialTheme.colorScheme.primaryContainer
                                                        ThreadStage.PROPOSAL_SENT -> MaterialTheme.colorScheme.secondaryContainer
                                                        else -> MaterialTheme.colorScheme.surfaceVariant
                                                    },
                                                    contentColor = when (stage) {
                                                        ThreadStage.PRODUCT_READY -> MaterialTheme.colorScheme.onPrimaryContainer
                                                        ThreadStage.PROPOSAL_SENT -> MaterialTheme.colorScheme.onSecondaryContainer
                                                        else -> MaterialTheme.colorScheme.onSurfaceVariant
                                                    }
                                                )
                                                IconButton(
                                                    onClick = { onDeleteThread(thread.id) },
                                                    modifier = Modifier.size(30.dp)
                                                ) {
                                                    Icon(
                                                        Icons.Filled.DeleteOutline,
                                                        contentDescription = stringResource(R.string.cd_delete_item),
                                                        modifier = Modifier.size(16.dp),
                                                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                }
                                            }
                                        }
                                        if (thread.gigTitle.isNotBlank()) {
                                            Text(
                                                text = "Gig: ${thread.gigTitle}",
                                                style = MaterialTheme.typography.labelMedium,
                                                color = MaterialTheme.colorScheme.primary
                                            )
                                        }
                                        Text(
                                            text = thread.lastMessage,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            maxLines = 2
                                        )
                                        if (thread.autoBuildTriggered) {
                                            Row(verticalAlignment = Alignment.CenterVertically) {
                                                Icon(
                                                    Icons.Filled.CheckCircle,
                                                    contentDescription = null,
                                                    tint = MaterialTheme.colorScheme.primary,
                                                    modifier = Modifier.size(14.dp)
                                                )
                                                Spacer(modifier = Modifier.width(6.dp))
                                                Text(
                                                    text = "Custom product auto-built",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = MaterialTheme.colorScheme.primary
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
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
    onSendMessage: (String) -> Unit,
    onCloseThread: () -> Unit,
    onOpenProduct: (String) -> Unit
) {
    var draftMessage by remember { mutableStateOf("") }
    val listState = rememberLazyListState()
    val messages = (messagesState as? UiState.Success)?.data.orEmpty()
    val isClosed = ThreadStage.safeValueOf(thread.stage) == ThreadStage.CLOSED

    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) {
            listState.animateScrollToItem(messages.size - 1)
        }
    }

    Column(modifier = Modifier.fillMaxSize()) {
        // Header bar
        Surface(
            color = MaterialTheme.colorScheme.surface,
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, MaterialTheme.colorScheme.outlineVariant)
        ) {
            Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    if (showBackButton) {
                        IconButton(onClick = onBack) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back to chats")
                        }
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = thread.clientName,
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        if (thread.gigTitle.isNotBlank()) {
                            Text(
                                text = thread.gigTitle,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                    }
                    if (!isClosed) {
                        TextButton(onClick = onCloseThread) {
                            Icon(Icons.Filled.Lock, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Close")
                        }
                    }
                }
                if (thread.clientRequirementSummary.isNotBlank()) {
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 6.dp)
                    ) {
                        Text(
                            text = "Understood Spec: ${thread.clientRequirementSummary}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                        )
                    }
                }
            }
        }

        // Messages list
        LazyColumn(
            state = listState,
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            contentPadding = PaddingValues(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            items(messages, key = { it.id }) { msg ->
                val isClient = MessageSender.safeValueOf(msg.sender) == MessageSender.CLIENT
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = if (isClient) Arrangement.End else Arrangement.Start,
                    verticalAlignment = Alignment.Bottom
                ) {
                    if (!isClient) {
                        Image(
                            painter = painterResource(id = R.drawable.img_agent_avatar),
                            contentDescription = stringResource(R.string.cd_agent_avatar),
                            modifier = Modifier
                                .size(30.dp)
                                .clip(CircleShape),
                            contentScale = ContentScale.Crop
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                    }
                    Column(
                        modifier = Modifier.widthIn(max = 310.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Surface(
                            color = if (isClient) {
                                MaterialTheme.colorScheme.primaryContainer
                            } else {
                                MaterialTheme.colorScheme.surfaceVariant
                            },
                            shape = RoundedCornerShape(16.dp)
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Text(
                                    text = if (isClient) thread.clientName else "GigForge Auto-Agent",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (isClient) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.secondary
                                )
                                Spacer(modifier = Modifier.height(3.dp))
                                Text(
                                    text = msg.text,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }

                        if (msg.generatedProductId.isNotBlank()) {
                            Surface(
                                color = MaterialTheme.colorScheme.secondaryContainer,
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(14.dp))
                                    .clickable { onOpenProduct(msg.generatedProductId) }
                            ) {
                                Row(
                                    modifier = Modifier.padding(12.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        Icons.Filled.Inventory2,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.onSecondaryContainer,
                                        modifier = Modifier.size(20.dp)
                                    )
                                    Spacer(modifier = Modifier.width(10.dp))
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "CUSTOM PRODUCT AUTO-BUILT",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSecondaryContainer
                                        )
                                        Text(
                                            text = msg.generatedProductTitle.ifBlank { "Open Deliverable" },
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = MaterialTheme.colorScheme.onSecondaryContainer
                                        )
                                    }
                                    Text(
                                        text = "Open →",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onSecondaryContainer
                                    )
                                }
                            }
                        }
                    }
                }
            }

            if (isChatBusy) {
                item {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.padding(4.dp)
                    ) {
                        CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                        Text(
                            text = "Agent is understanding requirements & building response...",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                }
            }
        }

        // Composer
        Surface(
            color = MaterialTheme.colorScheme.surface,
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, MaterialTheme.colorScheme.outlineVariant)
        ) {
            if (isClosed) {
                Text(
                    text = "Conversation closed.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(16.dp)
                )
            } else {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = draftMessage,
                        onValueChange = { draftMessage = it },
                        placeholder = { Text("Customer message (English / Roman Urdu)...") },
                        singleLine = false,
                        maxLines = 3,
                        modifier = Modifier
                            .weight(1f)
                            .testTag("chat_message_input")
                    )
                    IconButton(
                        onClick = {
                            val msg = draftMessage.trim()
                            if (msg.isNotEmpty()) {
                                onSendMessage(msg)
                                draftMessage = ""
                            }
                        },
                        enabled = !isChatBusy && draftMessage.isNotBlank(),
                        modifier = Modifier
                            .size(48.dp)
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.primary)
                            .testTag("send_chat_button")
                    ) {
                        Icon(
                            Icons.AutoMirrored.Filled.Send,
                            contentDescription = stringResource(R.string.cd_send_message),
                            tint = MaterialTheme.colorScheme.onPrimary
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun EmptyConversationPlaceholder(onOpenNewDialog: () -> Unit) {
    Box(
        modifier = Modifier.fillMaxSize(),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.padding(24.dp)
        ) {
            Image(
                painter = painterResource(id = R.drawable.img_agent_avatar),
                contentDescription = stringResource(R.string.cd_agent_avatar),
                modifier = Modifier
                    .size(72.dp)
                    .clip(CircleShape),
                contentScale = ContentScale.Crop
            )
            Text("Select a Client Chat or Start One", style = MaterialTheme.typography.titleMedium)
            Button(onClick = onOpenNewDialog) {
                Text("Simulate Client Inquiry")
            }
        }
    }
}

@Composable
private fun NewClientChatDialog(
    isBusy: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (name: String, gigTitle: String, firstMessage: String) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var gigTitle by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Incoming Client Chat") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "Quick presets or enter any custom customer message:",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    CLIENT_PRESETS.forEach { preset ->
                        Surface(
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .clickable {
                                    name = preset.clientName
                                    gigTitle = preset.gigTitle
                                    message = preset.message
                                }
                        ) {
                            Text(
                                text = preset.label,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                            )
                        }
                    }
                }
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Client Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = gigTitle,
                    onValueChange = { gigTitle = it },
                    label = { Text("Gig / Project Topic") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = message,
                    onValueChange = { message = it },
                    label = { Text("Client's Message") },
                    minLines = 3,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onSubmit(name, gigTitle, message) },
                enabled = !isBusy && name.isNotBlank() && message.isNotBlank()
            ) {
                Text("Run Auto-Agent")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel")
            }
        }
    )
}
