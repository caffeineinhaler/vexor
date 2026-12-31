package com.vexor.app.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DirectionsWalk
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.vexor.app.engine.VexorEngines
import com.vexor.app.model.VenueUiState
import com.vexor.app.ui.components.VenueTacticalMap
import com.vexor.app.ui.theme.*
import com.vexor.app.viewmodel.VexorViewModel

@Composable
fun ShieldScreen(state: VenueUiState, vm: VexorViewModel) {
    val qrBitmap = remember(state.userRfid, state.userTier, state.userNfcUid) {
        VexorEngines.generateQrImageBitmap("${state.userRfid}|${state.userTier}|${state.userNfcUid}", 320)
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = if (state.sosActive) Color(0xFF2B1012) else VexorSurface),
                shape = RoundedCornerShape(18.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(state.currentZoneName, style = MaterialTheme.typography.headlineSmall)
                            Text(state.gpsStatusText, style = MaterialTheme.typography.bodySmall, color = VexorTextMuted)
                        }
                        AssistChip(
                            onClick = {},
                            label = { Text("${state.activePowerMode.gpsIntervalMs / 1000}s GNSS") }
                        )
                    }
                    Button(
                        onClick = { vm.triggerSos() },
                        colors = ButtonDefaults.buttonColors(containerColor = VexorCrimson),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Default.Warning, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text(if (state.sosActive) "SOS ACTIVE — BLE MESH + 1HZ GNSS ON" else "Trigger GPS + BLE Mesh SOS")
                    }
                }
            }
        }

        item {
            VenueTacticalMap(
                state = state,
                onTapLocation = { x, y -> vm.setSimulatedGps(x, y) }
            )
        }

        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = state.routeGoal == "exit", onClick = { vm.setRouteGoal("exit") }, label = { Text("Exit") })
                FilterChip(selected = state.routeGoal == "medical", onClick = { vm.setRouteGoal("medical") }, label = { Text("Medical") })
                FilterChip(selected = state.routeGoal == "water", onClick = { vm.setRouteGoal("water") }, label = { Text("Water") })
                FilterChip(selected = state.avoidCrowds, onClick = { vm.toggleAvoidCrowds() }, label = { Text("Avoid Surges") })
            }
        }

        state.activeRoute?.let { route ->
            item {
                Card(colors = CardDefaults.cardColors(containerColor = VexorSurfaceElevated), shape = RoundedCornerShape(16.dp)) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            "Dijkstra Safe Egress -> ${route.targetNode.label}",
                            style = MaterialTheme.typography.titleMedium,
                            color = VexorGreen
                        )
                        Text("${route.distanceMeters} m · ETA ${route.etaLabel} · Avoiding high-density bottlenecks", style = MaterialTheme.typography.bodySmall)
                        Text(route.steps.joinToString(" -> "), style = MaterialTheme.typography.labelMedium, color = VexorMint)
                    }
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = VexorSurface), shape = RoundedCornerShape(18.dp)) {
                Row(
                    modifier = Modifier.padding(16.dp),
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(104.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color.White)
                            .padding(6.dp)
                    ) {
                        Image(bitmap = qrBitmap, contentDescription = "Wristband QR Pass", modifier = Modifier.fillMaxSize())
                    }
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(state.userName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text("RFID: ${state.userRfid}", style = MaterialTheme.typography.labelMedium, color = VexorMint)
                        Text("NFC UID: ${state.userNfcUid}", style = MaterialTheme.typography.bodySmall, color = VexorTextMuted)
                        Text("Tier: ${state.userTier}", style = MaterialTheme.typography.bodySmall)
                        OutlinedButton(
                            onClick = { vm.stepDeadReckoning(state.sensors.azimuthDeg, 8.0) },
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp)
                        ) {
                            Icon(Icons.Default.DirectionsWalk, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Indoor Dead-Reckon (${state.sensors.azimuthDeg.toInt()}°)")
                        }
                    }
                }
            }
        }

        items(state.alerts) { alert ->
            Card(colors = CardDefaults.cardColors(containerColor = VexorSurface), shape = RoundedCornerShape(14.dp)) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(alert.title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                        Text(alert.time, style = MaterialTheme.typography.labelMedium, color = VexorTextMuted)
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(alert.message, style = MaterialTheme.typography.bodySmall, color = VexorTextMuted)
                }
            }
        }
    }
}
