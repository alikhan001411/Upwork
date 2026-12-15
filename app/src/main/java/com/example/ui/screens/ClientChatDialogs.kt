package com.example.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.example.ui.components.VoiceMicButton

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
fun NewClientChatDialog(
    isBusy: Boolean,
    onDismiss: () -> Unit,
    onNotice: (String) -> Unit,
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
                    text = "Quick presets or paste/speak a client's Upwork inquiry:",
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
                    trailingIcon = {
                        VoiceMicButton(onResult = { message = it }, onUnavailable = onNotice)
                    },
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onSubmit(name, gigTitle, message) },
                enabled = !isBusy && name.isNotBlank() && message.isNotBlank()
            ) {
                Text("Start & Reply")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}

@Composable
fun PaymentMilestoneDialog(
    clientName: String,
    defaultMilestone: String,
    onDismiss: () -> Unit,
    onSubmit: (amountUsd: String, milestoneTitle: String) -> Unit
) {
    var amount by remember { mutableStateOf("350") }
    var milestoneTitle by remember { mutableStateOf(defaultMilestone.ifBlank { "Custom Product & Delivery" }) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Upwork Escrow Milestone Offer") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "Send an Upwork Escrow payment milestone request to $clientName.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                OutlinedTextField(
                    value = amount,
                    onValueChange = { amount = it.filter { ch -> ch.isDigit() } },
                    label = { Text("Milestone Amount (USD)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = milestoneTitle,
                    onValueChange = { milestoneTitle = it },
                    label = { Text("Deliverable / Milestone Scope") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onSubmit(amount, milestoneTitle) },
                enabled = amount.isNotBlank() && milestoneTitle.isNotBlank()
            ) {
                Text("Send Offer")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}
