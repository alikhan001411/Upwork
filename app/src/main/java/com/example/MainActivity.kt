package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Insights
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.WorkOutline
import androidx.compose.material.icons.filled.Work
import androidx.compose.material.icons.outlined.Bolt
import androidx.compose.material.icons.outlined.Insights
import androidx.compose.material.icons.outlined.Inventory2
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.example.ai.GigForgeAiAgent
import com.example.data.GigForgeRepository
import com.example.firebase.configureAppCheck
import com.example.model.GigStatus
import com.example.model.ProductStatus
import com.example.model.UiState
import com.example.ui.auth.AuthScreen
import com.example.ui.auth.signOut
import com.example.ui.components.AgentStatusBanner
import com.example.ui.screens.ClientChatScreen
import com.example.ui.screens.GigsScreen
import com.example.ui.screens.MarketAnalysisScreen
import com.example.ui.screens.ProductsScreen
import com.example.ui.screens.UpworkHubScreen
import com.example.ui.theme.GigForgeTheme
import com.example.viewmodel.AgentTaskState
import com.example.viewmodel.GigForgeViewModel
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.launch

private enum class AppDestination(
    val route: String,
    val labelRes: Int,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector
) {
    MARKET("market", R.string.nav_market, Icons.Filled.Insights, Icons.Outlined.Insights),
    UPWORK("upwork", R.string.nav_upwork, Icons.Filled.Work, Icons.Filled.WorkOutline),
    GIGS("gigs", R.string.nav_gigs, Icons.Filled.Bolt, Icons.Outlined.Bolt),
    PRODUCTS("products", R.string.nav_products, Icons.Filled.Inventory2, Icons.Outlined.Inventory2),
    CHATS("chats", R.string.nav_chats, Icons.AutoMirrored.Filled.Chat, Icons.AutoMirrored.Outlined.Chat)
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Configure Firebase App Check with launch intent before any UI, ViewModels, or Firebase calls
        configureAppCheck(this, intent)
        enableEdgeToEdge()
        setContent {
            GigForgeTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    AppNavigation()
                }
            }
        }
    }
}

@Composable
fun AppNavigation() {
    var currentUser by remember { mutableStateOf(Firebase.auth.currentUser) }

    DisposableEffect(Unit) {
        val listener = FirebaseAuth.AuthStateListener { auth ->
            currentUser = auth.currentUser
        }
        Firebase.auth.addAuthStateListener(listener)
        onDispose {
            Firebase.auth.removeAuthStateListener(listener)
        }
    }

    val user = currentUser
    if (user == null) {
        AuthScreen(onAuthSuccess = { currentUser = Firebase.auth.currentUser })
    } else {
        key(user.uid) {
            GigForgeHome(
                currentUserId = user.uid,
                userDisplayName = user.displayName ?: user.email ?: "Freelancer"
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GigForgeHome(
    currentUserId: String,
    userDisplayName: String
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember(context) { CredentialManager.create(context) }
    val snackbarHostState = remember { SnackbarHostState() }

    val viewModel: GigForgeViewModel = viewModel(
        key = currentUserId,
        factory = viewModelFactory {
            initializer {
                val app = checkNotNull(this[APPLICATION_KEY]) {
                    "APPLICATION_KEY missing from CreationExtras"
                }
                val databaseId = app.getString(R.string.firestore_database_id)
                val db = FirebaseFirestore.getInstance(databaseId)
                GigForgeViewModel(
                    repository = GigForgeRepository(db),
                    aiAgent = GigForgeAiAgent(),
                    currentUserId = currentUserId
                )
            }
        }
    )

    val analysesState by viewModel.analysesState.collectAsStateWithLifecycle()
    val profileConfigState by viewModel.profileConfigState.collectAsStateWithLifecycle()
    val proposalsState by viewModel.proposalsState.collectAsStateWithLifecycle()
    val gigsState by viewModel.gigsState.collectAsStateWithLifecycle()
    val productsState by viewModel.productsState.collectAsStateWithLifecycle()
    val threadsState by viewModel.threadsState.collectAsStateWithLifecycle()
    val selectedThreadId by viewModel.selectedThreadId.collectAsStateWithLifecycle()
    val activeMessagesState by viewModel.activeMessagesState.collectAsStateWithLifecycle()
    val agentTaskState by viewModel.agentTaskState.collectAsStateWithLifecycle()
    val chatBusy by viewModel.chatBusy.collectAsStateWithLifecycle()
    val gigCoverImageState by viewModel.gigCoverImageState.collectAsStateWithLifecycle()

    var currentTab by rememberSaveable { mutableStateOf(AppDestination.MARKET) }
    var highlightedProductId by rememberSaveable { mutableStateOf<String?>(null) }
    val isAgentBusy = agentTaskState is AgentTaskState.Running

    val gigsList = (gigsState as? UiState.Success)?.data.orEmpty()
    val productsList = (productsState as? UiState.Success)?.data.orEmpty()
    val proposalsList = (proposalsState as? UiState.Success)?.data.orEmpty()
    val showNotice: (String) -> Unit = { msg -> scope.launch { snackbarHostState.showSnackbar(msg) } }

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val useNavRail = maxWidth >= 720.dp

        Scaffold(
            modifier = Modifier.fillMaxSize(),
            contentWindowInsets = WindowInsets.safeDrawing,
            snackbarHost = { SnackbarHost(snackbarHostState) },
            topBar = {
                TopAppBar(
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = MaterialTheme.colorScheme.surface,
                        titleContentColor = MaterialTheme.colorScheme.onSurface
                    ),
                    title = {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Image(
                                painter = painterResource(id = R.drawable.img_agent_avatar),
                                contentDescription = stringResource(R.string.cd_agent_avatar),
                                modifier = Modifier
                                    .size(32.dp)
                                    .clip(CircleShape)
                                    .border(1.dp, MaterialTheme.colorScheme.primary, CircleShape),
                                contentScale = ContentScale.Crop
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Column {
                                Text(stringResource(R.string.app_name), style = MaterialTheme.typography.titleLarge)
                                Text(userDisplayName, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    },
                    actions = {
                        IconButton(
                            onClick = { signOut(credentialManager = credentialManager, scope = scope) },
                            modifier = Modifier.testTag("sign_out_button")
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Filled.Logout,
                                contentDescription = stringResource(R.string.sign_out),
                                tint = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                )
            },
            bottomBar = {
                if (!useNavRail) {
                    NavigationBar(
                        containerColor = MaterialTheme.colorScheme.surface,
                        windowInsets = WindowInsets.navigationBars
                    ) {
                        AppDestination.entries.forEach { dest ->
                            val selected = currentTab == dest
                            NavigationBarItem(
                                selected = selected,
                                onClick = { currentTab = dest },
                                icon = {
                                    Icon(
                                        imageVector = if (selected) dest.selectedIcon else dest.unselectedIcon,
                                        contentDescription = stringResource(dest.labelRes)
                                    )
                                },
                                label = { Text(stringResource(dest.labelRes), maxLines = 1) },
                                modifier = Modifier.testTag("nav_${dest.route}")
                            )
                        }
                    }
                }
            }
        ) { innerPadding ->
            Row(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
                if (useNavRail) {
                    NavigationRail(
                        containerColor = MaterialTheme.colorScheme.surface,
                        modifier = Modifier.fillMaxHeight()
                    ) {
                        Spacer(modifier = Modifier.size(12.dp))
                        AppDestination.entries.forEach { dest ->
                            val selected = currentTab == dest
                            NavigationRailItem(
                                selected = selected,
                                onClick = { currentTab = dest },
                                icon = {
                                    Icon(
                                        imageVector = if (selected) dest.selectedIcon else dest.unselectedIcon,
                                        contentDescription = stringResource(dest.labelRes)
                                    )
                                },
                                label = { Text(stringResource(dest.labelRes)) },
                                modifier = Modifier.testTag("rail_${dest.route}")
                            )
                        }
                    }
                }

                Column(modifier = Modifier.weight(1f).fillMaxHeight()) {
                    AgentStatusBanner(
                        state = agentTaskState,
                        onDismiss = viewModel::clearAgentBanner
                    )

                    Box(modifier = Modifier.weight(1f).fillMaxSize()) {
                        when (currentTab) {
                            AppDestination.MARKET -> MarketAnalysisScreen(
                                analysesState = analysesState,
                                gigsCount = gigsList.size,
                                publishedCount = gigsList.count { GigStatus.safeValueOf(it.status) == GigStatus.PUBLISHED },
                                productsCount = productsList.size,
                                deliveredCount = productsList.count { ProductStatus.safeValueOf(it.status) == ProductStatus.DELIVERED },
                                proposalsCount = proposalsList.size,
                                isAgentBusy = isAgentBusy,
                                onRunAutopilot = viewModel::runOneClickAutopilot,
                                onAnalyzeOnly = viewModel::analyzeMarketOnly,
                                onForgeGigFromAnalysis = { analysis ->
                                    viewModel.forgeGigFromAnalysis(analysis)
                                    currentTab = AppDestination.GIGS
                                },
                                onDeleteAnalysis = viewModel::deleteAnalysis,
                                onNotice = showNotice
                            )
                            AppDestination.UPWORK -> UpworkHubScreen(
                                profileState = profileConfigState,
                                proposalsState = proposalsState,
                                isAgentBusy = isAgentBusy,
                                onOptimizeProfile = viewModel::optimizeUpworkProfile,
                                onAnalyzeProposal = viewModel::analyzeJobAndCreateProposal,
                                onDeleteProposal = viewModel::deleteProposal,
                                onNotice = showNotice
                            )
                            AppDestination.GIGS -> GigsScreen(
                                gigsState = gigsState,
                                gigCoverImageState = gigCoverImageState,
                                isAgentBusy = isAgentBusy,
                                onForgeCustomGig = viewModel::forgeCustomGig,
                                onPublishGig = viewModel::publishGig,
                                onDeleteGig = viewModel::deleteGig,
                                onGenerateThumbnail = viewModel::generateGigThumbnail,
                                onClearThumbnail = viewModel::clearGigCoverImage,
                                onCopiedNotice = showNotice
                            )
                            AppDestination.PRODUCTS -> ProductsScreen(
                                productsState = productsState,
                                highlightedProductId = highlightedProductId,
                                onClearHighlight = { highlightedProductId = null },
                                isAgentBusy = isAgentBusy,
                                onBuildProduct = viewModel::buildProduct,
                                onMarkDelivered = viewModel::markProductDelivered,
                                onDeleteProduct = viewModel::deleteProduct,
                                onCopiedNotice = showNotice
                            )
                            AppDestination.CHATS -> ClientChatScreen(
                                threadsState = threadsState,
                                selectedThreadId = selectedThreadId,
                                messagesState = activeMessagesState,
                                isChatBusy = chatBusy,
                                onSelectThread = viewModel::selectThread,
                                onStartNewChat = viewModel::startClientChat,
                                onSendClientMessage = viewModel::sendCustomerMessage,
                                onSendHumanReply = { thread, text -> viewModel.sendHumanReply(thread, text) },
                                onTriggerAiReply = viewModel::triggerAiReplyOnThread,
                                onToggleControlMode = viewModel::toggleThreadControlMode,
                                onSendPaymentOffer = viewModel::sendPaymentOffer,
                                onCloseThread = viewModel::closeThread,
                                onDeleteThread = viewModel::deleteThread,
                                onOpenProduct = { productId ->
                                    highlightedProductId = productId
                                    currentTab = AppDestination.PRODUCTS
                                },
                                onNotice = showNotice
                            )
                        }
                    }
                }
            }
        }
    }
}
