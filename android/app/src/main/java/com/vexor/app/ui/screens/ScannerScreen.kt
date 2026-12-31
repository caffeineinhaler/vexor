package com.vexor.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vexor.app.model.ScanDirection
import com.vexor.app.model.ScanOutcome
import com.vexor.app.model.VenueUiState
import com.vexor.app.ui.components.CameraQrScannerCard
import com.vexor.app.ui.theme.*
import com.vexor.app.viewmodel.VexorViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ScannerScreen(
    state: VenueUiState,
    vm: VexorViewModel,
    onRequestCameraPermission: () -> Unit
) {
    var manualTag by remember { mutableStateOf("VX-2026-176") }
    var showCamera by remember { mutableStateOf(false) }
    var gateMenuExpanded by remember { mutableStateOf(false) }
    val activeGate = state.gates.find { it.id == state.activeGateId } ?: state.gates.firstOrNull()

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Card(colors = CardDefaults.cardColors(containerColor = VexorSurface), shape = RoundedCornerShape(18.dp)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Multi-Modal Gate Terminal", style = MaterialTheme.typography.headlineSmall)
                    Text(
                        if (state.sensors.nfcEnabled)
                            "NFC 13.56MHz Antenna Active — Hold any ISO-14443 wristband near back of phone."
                        else
                            "USB/BT HID Keyboard-Wedge, CameraX QR, and UHF Portal Burst ready.",
                        style = MaterialTheme.typography.bodySmall,
                        color = if (state.sensors.nfcEnabled) VexorMint else VexorTextMuted
                    )

                    ExposedDropdownMenuBox(expanded = gateMenuExpanded, onExpandedChange = { gateMenuExpanded = it }) {
                        OutlinedTextField(
                            value = activeGate?.let { "${it.name} (${it.state.label})" } ?: "Select Gate",
                            onValueChange = {},
                            readOnly = true,
                            label = { Text("Active Checkpoint") },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = gateMenuExpanded) },
                            modifier = Modifier.menuAnchor().fillMaxWidth()
                        )
                        ExposedDropdownMenu(expanded = gateMenuExpanded, onDismissRequest = { gateMenuExpanded = false }) {
                            state.gates.forEach { gate ->
                                DropdownMenuItem(
                                    text = { Text("${gate.name} · Tier: ${gate.requiredTier} (${gate.state.label})") },
                                    onClick = {
                                        vm.setActiveGate(gate.id)
                                        gateMenuExpanded = false
                                    }
                                )
                            }
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = state.scanDirection == ScanDirection.ENTRY,
                            onClick = { vm.setScanDirection(ScanDirection.ENTRY) },
                            label = { Text("Entry") }
                        )
                        FilterChip(
                            selected = state.scanDirection == ScanDirection.EXIT,
                            onClick = { vm.setScanDirection(ScanDirection.EXIT) },
                            label = { Text("Exit") }
                        )
                        FilterChip(
                            selected = state.overrideAntiPassback,
                            onClick = { vm.toggleOverridePassback() },
                            label = { Text("Override Passback") }
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = manualTag,
                            onValueChange = { manualTag = it },
                            label = { Text("RFID Tag / NFC UID") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        Button(onClick = { vm.processGateScan(manualTag) }) {
                            Text("Verify")
                        }
                    }

                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { showCamera = !showCamera }, modifier = Modifier.weight(1f)) {
                            Icon(Icons.Default.QrCodeScanner, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text(if (showCamera) "Hide Cam" else "Camera QR")
                        }
                        Button(
                            onClick = { vm.runUhfPortalBurst() },
                            colors = ButtonDefaults.buttonColors(containerColor = VexorCobalt),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Default.Bolt, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("UHF Burst")
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("VX-2026-014", "VX-2026-176", "VX-2026-999").forEach { tag ->
                            SuggestionChip(
                                onClick = {
                                    manualTag = tag
                                    vm.processGateScan(tag)
                                },
                                label = { Text(tag.removePrefix("VX-2026-")) }
                            )
                        }
                    }
                }
            }
        }

        if (showCamera) {
            item {
                CameraQrScannerCard(
                    hasCameraPermission = state.sensors.hasCameraPermission,
                    onCodeDecoded = { code ->
                        manualTag = code
                        showCamera = false
                        vm.processGateScan(code)
                    },
                    onRequestPermission = onRequestCameraPermission,
                    onClose = { showCamera = false }
                )
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = VexorSurfaceElevated), shape = RoundedCornerShape(16.dp)) {
                Row(
                    modifier = Modifier.padding(14.dp).fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Offline SQLite Queue (${state.offlineQueueCount})", style = MaterialTheme.typography.titleMedium)
                        Text(
                            if (state.offlineMode) "Buffering gate scans locally to SQLite" else "Online / instant command verification",
                            style = MaterialTheme.typography.bodySmall,
                            color = VexorTextMuted
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = state.offlineMode,
                            onClick = { vm.toggleOfflineMode() },
                            label = { Text(if (state.offlineMode) "Offline ON" else "Go Offline") }
                        )
                        FilledTonalIconButton(onClick = { vm.syncOfflineScans() }) {
                            Icon(Icons.Default.Sync, contentDescription = "Sync offline scans")
                        }
                    }
                }
            }
        }

        items(state.recentScans) { rec ->
            val tone = when (rec.outcome) {
                ScanOutcome.APPROVED -> VexorGreen
                ScanOutcome.WARN -> VexorAmber
                ScanOutcome.DENIED -> VexorCrimson
            }
            Card(colors = CardDefaults.cardColors(containerColor = VexorSurface), shape = RoundedCornerShape(14.dp)) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("${rec.outcome} · ${rec.tag}", color = tone, style = MaterialTheme.typography.labelMedium)
                        Text("${rec.time} · ${rec.gate}", style = MaterialTheme.typography.bodySmall, color = VexorTextMuted)
                    }
                    Spacer(Modifier.height(4.dp))
                    Text("${rec.name} — ${rec.message}", style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}
