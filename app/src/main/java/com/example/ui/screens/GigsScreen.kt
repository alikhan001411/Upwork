package com.example.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Publish
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.model.GigStatus
import com.example.model.ImageGenUiState
import com.example.model.UiState
import com.example.model.UpworkGig
import com.example.ui.components.MetricPill
import com.example.ui.components.SectionHeader
import com.example.ui.components.TagChipFlow
import com.example.ui.components.VoiceMicButton
import com.example.ui.components.openExternalUrl
import com.example.util.PdfExporter

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GigsScreen(
    gigsState: UiState<List<UpworkGig>>,
    gigCoverImageState: ImageGenUiState,
    isAgentBusy: Boolean,
    onForgeCustomGig: (String) -> Unit,
    onPublishGig: (String) -> Unit,
    onDeleteGig: (String) -> Unit,
    onGenerateThumbnail: (UpworkGig) -> Unit,
    onClearThumbnail: () -> Unit,
    onCopiedNotice: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    var selectedFilter by rememberSaveable { mutableStateOf("ALL") }
    var showCreateDialog by remember { mutableStateOf(false) }
    var customTopic by remember { mutableStateOf("") }
    var inspectedGig by remember { mutableStateOf<UpworkGig?>(null) }
    val clipboard = LocalClipboardManager.current
    val context = LocalContext.current

    Scaffold(
        modifier = modifier.fillMaxSize(),
        containerColor = MaterialTheme.colorScheme.background,
        floatingActionButton = {
            FloatingActionButton(
                onClick = { showCreateDialog = true },
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary,
                modifier = Modifier.testTag("fab_forge_gig")
            ) {
                Icon(Icons.Filled.Add, contentDescription = "Forge new gig")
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
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                item {
                    SectionHeader(
                        title = "Magnetic Upwork Gigs",
                        subtitle = "Conversion-engineered offers with AI cover art ready to publish on Upwork Project Catalog."
                    )
                }

                item {
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf("ALL" to "All Gigs", "PUBLISHED" to "Published", "DRAFT" to "Drafts").forEach { (key, label) ->
                            FilterChip(
                                selected = selectedFilter == key,
                                onClick = { selectedFilter = key },
                                label = { Text(label) }
                            )
                        }
                    }
                }

                when (gigsState) {
                    is UiState.Loading -> {
                        item {
                            Box(modifier = Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                                CircularProgressIndicator()
                            }
                        }
                    }
                    is UiState.Error -> {
                        item {
                            Surface(
                                color = MaterialTheme.colorScheme.errorContainer,
                                shape = RoundedCornerShape(16.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    text = gigsState.message,
                                    color = MaterialTheme.colorScheme.onErrorContainer,
                                    modifier = Modifier.padding(16.dp)
                                )
                            }
                        }
                    }
                    is UiState.Success -> {
                        val filtered = gigsState.data.filter { gig ->
                            selectedFilter == "ALL" || GigStatus.safeValueOf(gig.status).name == selectedFilter
                        }
                        if (filtered.isEmpty()) {
                            item { EmptyGigsCard(onCreateClick = { showCreateDialog = true }) }
                        } else {
                            items(filtered, key = { it.id }) { gig ->
                                GigCard(
                                    gig = gig,
                                    onInspect = {
                                        onClearThumbnail()
                                        inspectedGig = gig
                                    },
                                    onPublish = { onPublishGig(gig.id) },
                                    onCopy = {
                                        clipboard.setText(AnnotatedString(formatGigForUpwork(gig)))
                                        onCopiedNotice("Copied full Upwork gig listing!")
                                    },
                                    onDelete = { onDeleteGig(gig.id) }
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateDialog) {
        AlertDialog(
            onDismissRequest = { showCreateDialog = false },
            title = { Text("Forge Magnetic Upwork Gig") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = "Tell GigForge what service you want to sell, and it will write a high-converting title, hook, pricing tiers, and deliverables.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedTextField(
                        value = customTopic,
                        onValueChange = { customTopic = it },
                        label = { Text("Service / Skill Topic") },
                        placeholder = { Text("e.g. Custom AI Voice Agent for Real Estate") },
                        trailingIcon = {
                            VoiceMicButton(
                                onResult = { customTopic = it },
                                onUnavailable = onCopiedNotice
                            )
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val topic = customTopic.trim()
                        if (topic.isNotEmpty()) {
                            onForgeCustomGig(topic)
                            customTopic = ""
                            showCreateDialog = false
                        }
                    },
                    enabled = !isAgentBusy && customTopic.trim().length >= 3
                ) {
                    Text("Forge Gig")
                }
            },
            dismissButton = {
                TextButton(onClick = { showCreateDialog = false }) { Text("Cancel") }
            }
        )
    }

    inspectedGig?.let { gig ->
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { inspectedGig = null },
            sheetState = sheetState,
            containerColor = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    MetricPill(
                        label = gig.category.uppercase(),
                        containerColor = MaterialTheme.colorScheme.primaryContainer,
                        contentColor = MaterialTheme.colorScheme.onPrimaryContainer
                    )
                    MetricPill(
                        label = "CONVERSION ${gig.conversionScore}/100",
                        containerColor = MaterialTheme.colorScheme.secondaryContainer,
                        contentColor = MaterialTheme.colorScheme.onSecondaryContainer
                    )
                }

                Text(gig.title, style = MaterialTheme.typography.headlineSmall)

                Surface(
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = "\"${gig.hookLine}\"",
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.padding(14.dp)
                    )
                }

                GigCoverArtSection(
                    gig = gig,
                    imageState = gigCoverImageState,
                    onGenerate = { onGenerateThumbnail(gig) },
                    onShareBitmap = { bmp ->
                        PdfExporter.shareBitmap(context, bmp, gig.title)
                            .onFailure { onCopiedNotice(it.localizedMessage ?: "Failed to share image") }
                    }
                )

                Text("Upwork Description", style = MaterialTheme.typography.titleSmall)
                Text(gig.description, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)

                if (gig.deliverables.isNotEmpty()) {
                    Text("Included Deliverables", style = MaterialTheme.typography.titleSmall)
                    gig.deliverables.forEach { item ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(item, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }

                TierStrip(gig)

                if (gig.ctaText.isNotBlank()) {
                    Text("Closing CTA: ${gig.ctaText}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.secondary)
                }
                if (gig.seoTags.isNotEmpty()) {
                    TagChipFlow(tags = gig.seoTags)
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(
                        onClick = {
                            clipboard.setText(AnnotatedString(formatGigForUpwork(gig)))
                            onCopiedNotice("Copied Upwork listing to clipboard!")
                        },
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Filled.ContentCopy, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Copy")
                    }
                    OutlinedButton(
                        onClick = { openExternalUrl(context, "https://www.upwork.com/nx/project-catalog/") },
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.AutoMirrored.Filled.OpenInNew, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Upwork")
                    }
                }

                if (GigStatus.safeValueOf(gig.status) == GigStatus.DRAFT) {
                    Button(
                        onClick = {
                            onPublishGig(gig.id)
                            inspectedGig = null
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 24.dp)
                    ) {
                        Icon(Icons.Filled.Publish, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Mark Live")
                    }
                } else {
                    Spacer(modifier = Modifier.height(16.dp))
                }
            }
        }
    }
}

@Composable
private fun GigCoverArtSection(
    gig: UpworkGig,
    imageState: ImageGenUiState,
    onGenerate: () -> Unit,
    onShareBitmap: (android.graphics.Bitmap) -> Unit
) {
    val isLoadingThis = imageState is ImageGenUiState.Loading && imageState.gigId == gig.id
    val successBmp = (imageState as? ImageGenUiState.Success)?.takeIf { it.gigId == gig.id }?.bitmap
    val errorMsg = (imageState as? ImageGenUiState.Error)?.takeIf { it.gigId == gig.id }?.message

    Surface(
        color = MaterialTheme.colorScheme.background,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(14.dp))
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("AI Project Catalog Cover Art", style = MaterialTheme.typography.titleSmall)
                OutlinedButton(
                    onClick = onGenerate,
                    enabled = !isLoadingThis,
                    modifier = Modifier.testTag("generate_gig_cover_button")
                ) {
                    Icon(Icons.Filled.AutoAwesome, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(if (successBmp == null) "Generate" else "Regenerate")
                }
            }

            if (isLoadingThis) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.padding(vertical = 8.dp)
                ) {
                    CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                    Text(
                        text = "Generating 1K cover thumbnail (30–60s)...",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
            } else if (successBmp != null) {
                Image(
                    bitmap = successBmp.asImageBitmap(),
                    contentDescription = "Generated Upwork gig cover thumbnail",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(170.dp)
                        .clip(RoundedCornerShape(12.dp))
                )
                OutlinedButton(
                    onClick = { onShareBitmap(successBmp) },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Filled.Share, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Share Cover PNG")
                }
            } else if (!errorMsg.isNullOrBlank()) {
                Text(
                    text = errorMsg,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error
                )
            }
        }
    }
}

@Composable
private fun EmptyGigsCard(onCreateClick: () -> Unit) {
    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        shape = RoundedCornerShape(18.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(18.dp))
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Icon(Icons.Filled.Bolt, contentDescription = null, tint = MaterialTheme.colorScheme.secondary, modifier = Modifier.size(34.dp))
            Text("No Gigs Crafted Yet", style = MaterialTheme.typography.titleMedium)
            Text(
                text = "Launch 1-Click Autopilot in Market tab or tap below to generate a client-magnet Upwork gig.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Button(onClick = onCreateClick) { Text("Forge First Gig") }
        }
    }
}

@Composable
private fun GigCard(
    gig: UpworkGig,
    onInspect: () -> Unit,
    onPublish: () -> Unit,
    onCopy: () -> Unit,
    onDelete: () -> Unit
) {
    val status = GigStatus.safeValueOf(gig.status)
    val (statusBg, statusFg) = when (status) {
        GigStatus.PUBLISHED -> MaterialTheme.colorScheme.primaryContainer to MaterialTheme.colorScheme.onPrimaryContainer
        GigStatus.DRAFT -> MaterialTheme.colorScheme.secondaryContainer to MaterialTheme.colorScheme.onSecondaryContainer
        GigStatus.ARCHIVED -> MaterialTheme.colorScheme.surfaceVariant to MaterialTheme.colorScheme.onSurfaceVariant
    }

    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        shape = RoundedCornerShape(20.dp),
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(20.dp))
            .clickable(onClick = onInspect)
            .testTag("gig_card_${gig.id}")
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    MetricPill(label = status.name, containerColor = statusBg, contentColor = statusFg)
                    MetricPill(
                        label = "CONV ${gig.conversionScore}%",
                        containerColor = MaterialTheme.colorScheme.tertiaryContainer,
                        contentColor = MaterialTheme.colorScheme.onTertiaryContainer
                    )
                }
                Row {
                    IconButton(onClick = onCopy, modifier = Modifier.size(48.dp)) {
                        Icon(Icons.Filled.ContentCopy, contentDescription = stringResource(R.string.cd_copy_text), tint = MaterialTheme.colorScheme.primary)
                    }
                    IconButton(onClick = onDelete, modifier = Modifier.size(48.dp)) {
                        Icon(Icons.Filled.DeleteOutline, contentDescription = stringResource(R.string.cd_delete_item), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            Text(gig.title, style = MaterialTheme.typography.titleLarge)
            Text(gig.hookLine, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary)
            TierStrip(gig)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("${gig.deliveryDays}d delivery • Tap for cover art & details", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                if (status == GigStatus.DRAFT) {
                    TextButton(onClick = onPublish) { Text("Publish") }
                }
            }
        }
    }
}

@Composable
private fun TierStrip(gig: UpworkGig) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(MaterialTheme.colorScheme.surfaceVariant)
            .padding(10.dp),
        horizontalArrangement = Arrangement.SpaceEvenly
    ) {
        TierCell("STARTER", "$${gig.starterPriceUsd}")
        TierCell("STANDARD", "$${gig.standardPriceUsd}")
        TierCell("PREMIUM", "$${gig.premiumPriceUsd}")
    }
}

@Composable
private fun TierCell(label: String, price: String) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(price, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.secondary, fontWeight = FontWeight.Bold)
    }
}

private fun formatGigForUpwork(gig: UpworkGig): String = buildString {
    appendLine(gig.title)
    appendLine()
    appendLine(gig.hookLine)
    appendLine()
    appendLine(gig.description)
    if (gig.deliverables.isNotEmpty()) {
        appendLine()
        appendLine("What You Get:")
        gig.deliverables.forEach { appendLine("- $it") }
    }
    appendLine()
    appendLine("Packages: Starter $${gig.starterPriceUsd} | Standard $${gig.standardPriceUsd} | Premium $${gig.premiumPriceUsd}")
    appendLine("Delivery: ${gig.deliveryDays} days")
    if (gig.ctaText.isNotBlank()) {
        appendLine()
        appendLine(gig.ctaText)
    }
    if (gig.seoTags.isNotEmpty()) {
        appendLine()
        appendLine("Tags: ${gig.seoTags.joinToString(", ")}")
    }
}
