package com.vexor.app.ui.screens

import android.content.Intent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.vexor.app.engine.VexorEngines
import com.vexor.app.model.GateState
import com.vexor.app.model.VenueScenario
import com.vexor.app.model.VenueUiState
import com.vexor.app.ui.theme.*
import com.vexor.app.viewmodel.VexorViewModel

@Composable
fun CommandScreen(state: VenueUiState, vm: VexorViewModel) {
    val context = LocalContext.current
    var showIssueDialog by remember { mutableStateOf(false) }
    var showCastDialog by remember { mutableStateOf(false) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                MetricMiniCard("Headcount", "${state.totalInsideCount}", Modifier.weight(1f))
                MetricMiniCard("Peak Fill", "${state.zones.maxOfOrNull { it.density } ?: 0}%", Modifier.weight(1f))
                MetricMiniCard("Open Inc", "${state.incidents.count { it.status != "Closed" }}", Modifier.weight(1f))
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = VexorSurface), shape = RoundedCornerShape(18.dp)) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Scenario Digital Twin & Quick Dispatch", style = MaterialTheme.typography.titleMedium)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        VenueScenario.entries.forEach { sc ->
                            FilterChip(
                                selected = state.scenario == sc,
                                onClick = { vm.applyScenario(sc) },
                                label = { Text(sc.label) }
                            )
                        }
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { showCastDialog = true }, modifier = Modifier.weight(1f)) {
                            Icon(Icons.Default.Campaign, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("Broadcast")
                        }
                        OutlinedButton(onClick = { showIssueDialog = true }, modifier = Modifier.weight(1f)) {
                            Icon(Icons.Default.PersonAdd, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("Issue Band")
                        }
                        FilledTonalIconButton(onClick = {
                            val csv = vm.buildAuditCsv()
                            val intent = Intent(Intent.ACTION_SEND).apply {
                                type = "text/csv"
                                putExtra(Intent.EXTRA_SUBJECT, "Vexor Venue Audit Log")
                                putExtra(Intent.EXTRA_TEXT, csv)
                            }
                            context.startActivity(Intent.createChooser(intent, "Export Vexor Audit CSV"))
                        }) {
                            Icon(Icons.Default.Share, contentDescription = "Share audit CSV")
                        }
                    }
                }
            }
        }

        item {
            Text("Rust Crowd-Crush Early Warning", style = MaterialTheme.typography.titleMedium)
        }

        items(state.zones) { zone ->
            val p = VexorEngines.calculateZonePressure(zone, 85)
            val color = when (p.level) {
                "Critical" -> VexorCrimson
                "Watch" -> VexorAmber
                else -> VexorGreen
            }
            Card(colors = CardDefaults.cardColors(containerColor = VexorSurface), shape = RoundedCornerShape(14.dp)) {
                Row(
                    modifier = Modifier.padding(14.dp).fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(zone.name, style = MaterialTheme.typography.titleMedium)
                        Text("${p.headcount} guests · ${p.peoplePerSqm} ppl/m² · Net ${if (p.netInflowPerMin >= 0) "+${p.netInflowPerMin}" else "${p.netInflowPerMin}"}/min", style = MaterialTheme.typography.bodySmall, color = VexorTextMuted)
                    }
                    Text(
                        when (p.minutesToThreshold) {
                            null -> "${zone.density}% (Safe)"
                            0 -> "${zone.density}% BREACH"
                            else -> "${zone.density}% (~${p.minutesToThreshold}m)"
                        },
                        color = color,
                        style = MaterialTheme.typography.labelMedium
                    )
                }
            }
        }

        item { Text("Gate State Controls", style = MaterialTheme.typography.titleMedium) }

        items(state.gates) { gate ->
            Card(colors = CardDefaults.cardColors(containerColor = VexorSurfaceElevated), shape = RoundedCornerShape(14.dp)) {
                Row(
                    modifier = Modifier.padding(12.dp).fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(gate.name, style = MaterialTheme.typography.bodyMedium)
                        Text("${gate.scansPerMin} scans/m · Queue ~${gate.queueMin}m", style = MaterialTheme.typography.bodySmall, color = VexorTextMuted)
                    }
                    OutlinedButton(onClick = { vm.cycleGateState(gate.id) }) {
                        val c = when (gate.state) {
                            GateState.OPEN -> VexorGreen
                            GateState.HOLD_ENTRY -> VexorAmber
                            GateState.CLOSED -> VexorCrimson
                        }
                        Text(gate.state.label, color = c)
                    }
                }
            }
        }

        item { Text("Safety Checklists & Audit", style = MaterialTheme.typography.titleMedium) }

        items(state.checklists) { chk ->
            Card(colors = CardDefaults.cardColors(containerColor = VexorSurface), shape = RoundedCornerShape(14.dp)) {
                Row(
                    modifier = Modifier.padding(12.dp).fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(chk.name, style = MaterialTheme.typography.bodyMedium)
                        LinearProgressIndicator(
                            progress = chk.progress / 100f,
                            modifier = Modifier.fillMaxWidth().padding(top = 6.dp)
                        )
                    }
                    Spacer(Modifier.width(10.dp))
                    TextButton(onClick = { vm.advanceChecklist(chk.id) }) { Text("${chk.progress}% +") }
                }
            }
        }

        items(state.attendees.take(5)) { band ->
            Card(colors = CardDefaults.cardColors(containerColor = VexorSurface), shape = RoundedCornerShape(14.dp)) {
                Row(
                    modifier = Modifier.padding(12.dp).fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("${band.name} (${band.tier})", style = MaterialTheme.typography.bodyMedium)
                        Text("${band.rfid} · ${band.status}", style = MaterialTheme.typography.labelMedium, color = if (band.status == "Revoked") VexorCrimson else VexorTextMuted)
                    }
                    TextButton(onClick = { vm.toggleRevokeWristband(band.rfid) }) {
                        Text(if (band.status == "Revoked") "Restore" else "Revoke")
                    }
                }
            }
        }
    }

    if (showIssueDialog) {
        var name by remember { mutableStateOf("") }
        var tier by remember { mutableStateOf("VIP") }
        var ice by remember { mutableStateOf("+91 98200 11223") }
        AlertDialog(
            onDismissRequest = { showIssueDialog = false },
            title = { Text("Issue RFID Wristband") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Attendee Name") })
                    OutlinedTextField(value = tier, onValueChange = { tier = it }, label = { Text("Tier (GA / VIP / Staff)") })
                    OutlinedTextField(value = ice, onValueChange = { ice = it }, label = { Text("ICE Phone") })
                }
            },
            confirmButton = {
                Button(onClick = {
                    vm.issueWristband(name, tier, ice)
                    showIssueDialog = false
                }) { Text("Issue") }
            },
            dismissButton = { TextButton(onClick = { showIssueDialog = false }) { Text("Cancel") } }
        )
    }

    if (showCastDialog) {
        var title by remember { mutableStateOf("Corridor Divert Advisory") }
        var msg by remember { mutableStateOf("Use East Relief Exit or North Concourse for fastest exit.") }
        AlertDialog(
            onDismissRequest = { showCastDialog = false },
            title = { Text("Broadcast Venue Alert") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Headline") })
                    OutlinedTextField(value = msg, onValueChange = { msg = it }, label = { Text("Message") })
                }
            },
            confirmButton = {
                Button(onClick = {
                    vm.sendBroadcast(title, msg, "high")
                    showCastDialog = false
                }) { Text("Send") }
            },
            dismissButton = { TextButton(onClick = { showCastDialog = false }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun MetricMiniCard(label: String, value: String, modifier: Modifier = Modifier) {
    Card(colors = CardDefaults.cardColors(containerColor = VexorSurface), shape = RoundedCornerShape(14.dp), modifier = modifier) {
        Column(modifier = Modifier.padding(12.dp)) {
            Text(label, style = MaterialTheme.typography.bodySmall, color = VexorTextMuted)
            Text(value, style = MaterialTheme.typography.headlineSmall)
        }
    }
}
