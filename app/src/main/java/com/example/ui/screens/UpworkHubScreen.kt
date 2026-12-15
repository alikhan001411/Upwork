package com.example.ui.screens

import androidx.compose.foundation.border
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.ManageAccounts
import androidx.compose.material.icons.filled.TrackChanges
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.model.JobProposal
import com.example.model.UiState
import com.example.model.UpworkProfileConfig
import com.example.ui.components.CopyTextIconButton
import com.example.ui.components.MetricPill
import com.example.ui.components.SectionHeader
import com.example.ui.components.TagChipFlow
import com.example.ui.components.VoiceMicButton
import com.example.ui.components.openExternalUrl

@Composable
fun UpworkHubScreen(
    profileState: UiState<UpworkProfileConfig?>,
    proposalsState: UiState<List<JobProposal>>,
    isAgentBusy: Boolean,
    onOptimizeProfile: (name: String, url: String, niche: String, bio: String) -> Unit,
    onAnalyzeProposal: (title: String, desc: String, budget: String, niche: String) -> Unit,
    onDeleteProposal: (String) -> Unit,
    onNotice: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    var selectedSection by rememberSaveable { mutableIntStateOf(0) }
    val savedConfig = (profileState as? UiState.Success)?.data

    Box(
        modifier = modifier.fillMaxSize(),
        contentAlignment = Alignment.TopCenter
    ) {
        Column(
            modifier = Modifier
                .widthIn(max = 760.dp)
                .fillMaxSize()
        ) {
            SingleChoiceSegmentedButtonRow(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 10.dp)
            ) {
                SegmentedButton(
                    selected = selectedSection == 0,
                    onClick = { selectedSection = 0 },
                    shape = SegmentedButtonDefaults.itemShape(index = 0, count = 2),
                    icon = { Icon(Icons.Filled.ManageAccounts, contentDescription = null, modifier = Modifier.size(18.dp)) },
                    modifier = Modifier.testTag("tab_profile_setup")
                ) {
                    Text("Account Setup")
                }
                SegmentedButton(
                    selected = selectedSection == 1,
                    onClick = { selectedSection = 1 },
                    shape = SegmentedButtonDefaults.itemShape(index = 1, count = 2),
                    icon = { Icon(Icons.Filled.TrackChanges, contentDescription = null, modifier = Modifier.size(18.dp)) },
                    modifier = Modifier.testTag("tab_proposal_sniper")
                ) {
                    Text("Proposal Sniper")
                }
            }

            if (selectedSection == 0) {
                ProfileOptimizerPane(
                    profileState = profileState,
                    isAgentBusy = isAgentBusy,
                    onOptimizeProfile = onOptimizeProfile,
                    onNotice = onNotice
                )
            } else {
                ProposalSniperPane(
                    proposalsState = proposalsState,
                    defaultNiche = savedConfig?.primaryNiche.orEmpty(),
                    isAgentBusy = isAgentBusy,
                    onAnalyzeProposal = onAnalyzeProposal,
                    onDeleteProposal = onDeleteProposal,
                    onNotice = onNotice
                )
            }
        }
    }
}

@Composable
private fun ProfileOptimizerPane(
    profileState: UiState<UpworkProfileConfig?>,
    isAgentBusy: Boolean,
    onOptimizeProfile: (name: String, url: String, niche: String, bio: String) -> Unit,
    onNotice: (String) -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val existing = (profileState as? UiState.Success)?.data

    var nameInput by rememberSaveable { mutableStateOf("") }
    var urlInput by rememberSaveable { mutableStateOf("") }
    var nicheInput by rememberSaveable { mutableStateOf("") }
    var bioInput by rememberSaveable { mutableStateOf("") }
    var hydrated by rememberSaveable { mutableStateOf(false) }

    LaunchedEffect(existing) {
        if (existing != null && !hydrated) {
            nameInput = existing.freelancerName
            urlInput = existing.upworkProfileUrl
            nicheInput = existing.primaryNiche
            hydrated = true
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            SectionHeader(
                title = "Link & Optimize Upwork Profile",
                subtitle = "Connect your profile link and generate SEO headlines, overview, specialized profiles & checklist."
            )
        }

        item {
            Surface(
                color = MaterialTheme.colorScheme.secondaryContainer,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = "Note: Upwork protects accounts from external auto-edits. GigForge builds your optimized setup so you can copy & paste straight into Upwork.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSecondaryContainer,
                    modifier = Modifier.padding(12.dp)
                )
            }
        }

        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                shape = RoundedCornerShape(20.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(20.dp))
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedTextField(
                        value = nameInput,
                        onValueChange = { nameInput = it },
                        label = { Text("Your Name / Brand") },
                        singleLine = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("profile_name_input")
                    )
                    OutlinedTextField(
                        value = urlInput,
                        onValueChange = { urlInput = it },
                        label = { Text("Upwork Profile URL") },
                        placeholder = { Text("https://www.upwork.com/freelancers/...") },
                        singleLine = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("profile_url_input")
                    )
                    OutlinedTextField(
                        value = nicheInput,
                        onValueChange = { nicheInput = it },
                        label = { Text("Main Skill / Niche") },
                        placeholder = { Text("e.g. AI Agents, Next.js SaaS, Shopify CRO") },
                        singleLine = true,
                        trailingIcon = {
                            VoiceMicButton(
                                onResult = { nicheInput = it },
                                onUnavailable = onNotice
                            )
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("profile_niche_input")
                    )
                    OutlinedTextField(
                        value = bioInput,
                        onValueChange = { bioInput = it },
                        label = { Text("Current Bio / Skills (Optional)") },
                        minLines = 2,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("profile_bio_input")
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Button(
                            onClick = { onOptimizeProfile(nameInput, urlInput, nicheInput, bioInput) },
                            enabled = !isAgentBusy && nicheInput.isNotBlank(),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .weight(1.3f)
                                .height(48.dp)
                                .testTag("optimize_profile_button")
                        ) {
                            Icon(Icons.Filled.AutoAwesome, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Optimize Setup", maxLines = 1)
                        }
                        OutlinedButton(
                            onClick = {
                                val target = urlInput.trim().ifEmpty { "https://www.upwork.com/nx/find-work/" }
                                openExternalUrl(context, target)
                            },
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp)
                                .testTag("open_upwork_profile_button")
                        ) {
                            Icon(Icons.AutoMirrored.Filled.OpenInNew, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Upwork", maxLines = 1)
                        }
                    }
                }
            }
        }

        when (profileState) {
            is UiState.Loading -> {
                item {
                    Box(modifier = Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator()
                    }
                }
            }
            is UiState.Error -> {
                item {
                    Text(text = profileState.message, color = MaterialTheme.colorScheme.error)
                }
            }
            is UiState.Success -> {
                val cfg = profileState.data
                if (cfg != null) {
                    item {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            shape = RoundedCornerShape(20.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.5f), RoundedCornerShape(20.dp))
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    MetricPill(
                                        label = "RATE ${cfg.recommendedHourlyRate}",
                                        containerColor = MaterialTheme.colorScheme.primaryContainer,
                                        contentColor = MaterialTheme.colorScheme.onPrimaryContainer
                                    )
                                    CopyTextIconButton(
                                        textToCopy = "${cfg.optimizedTitle}\n\n${cfg.optimizedOverview}",
                                        onCopied = { onNotice("Copied optimized headline & overview!") }
                                    )
                                }
                                Text(
                                    text = cfg.optimizedTitle,
                                    style = MaterialTheme.typography.titleLarge,
                                    color = MaterialTheme.colorScheme.primary
                                )
                                Text(
                                    text = cfg.optimizedOverview,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                if (cfg.specializedProfiles.isNotEmpty()) {
                                    Text("Specialized Profiles", style = MaterialTheme.typography.titleSmall)
                                    cfg.specializedProfiles.forEach { sp ->
                                        Text("• $sp", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                                if (cfg.topSkills.isNotEmpty()) {
                                    Text("Top Upwork Skills", style = MaterialTheme.typography.titleSmall)
                                    TagChipFlow(tags = cfg.topSkills)
                                }
                                if (cfg.setupChecklist.isNotEmpty()) {
                                    Text("Account Optimization Checklist", style = MaterialTheme.typography.titleSmall)
                                    cfg.setupChecklist.forEach { step ->
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(16.dp))
                                            Spacer(modifier = Modifier.width(8.dp))
                                            Text(step, style = MaterialTheme.typography.bodySmall)
                                        }
                                    }
                                }
                                OutlinedButton(
                                    onClick = {
                                        clipboard.setText(AnnotatedString(cfg.optimizedOverview))
                                        onNotice("Overview copied! Paste into Upwork Settings.")
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Icon(Icons.Filled.ContentCopy, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text("Copy Overview for Upwork")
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
private fun ProposalSniperPane(
    proposalsState: UiState<List<JobProposal>>,
    defaultNiche: String,
    isAgentBusy: Boolean,
    onAnalyzeProposal: (title: String, desc: String, budget: String, niche: String) -> Unit,
    onDeleteProposal: (String) -> Unit,
    onNotice: (String) -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    var jobTitle by rememberSaveable { mutableStateOf("") }
    var jobDesc by rememberSaveable { mutableStateOf("") }
    var budget by rememberSaveable { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            SectionHeader(
                title = "Upwork Job Proposal Sniper",
                subtitle = "Paste any Upwork job post to score Connect ROI and craft a human-written cover letter."
            )
        }

        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                shape = RoundedCornerShape(20.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(20.dp))
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedTextField(
                        value = jobTitle,
                        onValueChange = { jobTitle = it },
                        label = { Text("Upwork Job Title") },
                        singleLine = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("proposal_job_title_input")
                    )
                    OutlinedTextField(
                        value = jobDesc,
                        onValueChange = { jobDesc = it },
                        label = { Text("Paste Job Description") },
                        minLines = 3,
                        trailingIcon = {
                            VoiceMicButton(
                                onResult = { spoken ->
                                    jobDesc = if (jobDesc.isBlank()) spoken else "$jobDesc $spoken"
                                },
                                onUnavailable = onNotice
                            )
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("proposal_job_desc_input")
                    )
                    OutlinedTextField(
                        value = budget,
                        onValueChange = { budget = it },
                        label = { Text("Client Budget (Optional)") },
                        placeholder = { Text("e.g. $500 Fixed or $35-$55/hr") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Button(
                            onClick = {
                                onAnalyzeProposal(jobTitle, jobDesc, budget, defaultNiche)
                                jobTitle = ""
                                jobDesc = ""
                                budget = ""
                            },
                            enabled = !isAgentBusy && jobTitle.isNotBlank() && jobDesc.isNotBlank(),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .weight(1.3f)
                                .height(48.dp)
                                .testTag("generate_proposal_button")
                        ) {
                            Icon(Icons.Filled.TrackChanges, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Analyze & Write", maxLines = 1)
                        }
                        OutlinedButton(
                            onClick = { openExternalUrl(context, "https://www.upwork.com/nx/find-work/") },
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp)
                        ) {
                            Icon(Icons.AutoMirrored.Filled.OpenInNew, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Find Jobs", maxLines = 1)
                        }
                    }
                }
            }
        }

        when (proposalsState) {
            is UiState.Loading -> {
                item {
                    Box(modifier = Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator()
                    }
                }
            }
            is UiState.Error -> {
                item {
                    Text(text = proposalsState.message, color = MaterialTheme.colorScheme.error)
                }
            }
            is UiState.Success -> {
                items(proposalsState.data, key = { it.id }) { proposal ->
                    Card(
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        shape = RoundedCornerShape(20.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(20.dp))
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    MetricPill(
                                        label = "ROI ${proposal.roiScore}/100",
                                        containerColor = MaterialTheme.colorScheme.primaryContainer,
                                        contentColor = MaterialTheme.colorScheme.onPrimaryContainer
                                    )
                                    if (proposal.recommendedBid.isNotBlank()) {
                                        MetricPill(
                                            label = "BID ${proposal.recommendedBid}",
                                            containerColor = MaterialTheme.colorScheme.secondaryContainer,
                                            contentColor = MaterialTheme.colorScheme.onSecondaryContainer
                                        )
                                    }
                                }
                                IconButton(onClick = { onDeleteProposal(proposal.id) }, modifier = Modifier.size(48.dp)) {
                                    Icon(Icons.Filled.DeleteOutline, contentDescription = stringResource(R.string.cd_delete_item))
                                }
                            }
                            Text(text = proposal.jobTitle, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            Surface(
                                color = MaterialTheme.colorScheme.surfaceVariant,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    text = proposal.coverLetter,
                                    style = MaterialTheme.typography.bodyMedium,
                                    modifier = Modifier.padding(12.dp)
                                )
                            }
                            if (proposal.milestonePlan.isNotEmpty()) {
                                Text("Suggested Escrow Milestones", style = MaterialTheme.typography.titleSmall)
                                proposal.milestonePlan.forEach { m ->
                                    Text("• $m", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                            if (proposal.buyerInsights.isNotEmpty()) {
                                Text("Buyer Signals", style = MaterialTheme.typography.titleSmall)
                                proposal.buyerInsights.forEach { insight ->
                                    Text("• $insight", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                            OutlinedButton(
                                onClick = {
                                    clipboard.setText(AnnotatedString(proposal.coverLetter))
                                    onNotice("Cover letter copied! Ready to paste on Upwork.")
                                },
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Icon(Icons.Filled.ContentCopy, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Copy Cover Letter")
                            }
                        }
                    }
                }
            }
        }
    }
}
