package com.vexor.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vexor.app.VexorNativeCore
import com.vexor.app.model.ManualPowerOverride
import com.vexor.app.model.VenueUiState
import com.vexor.app.ui.theme.*
import com.vexor.app.viewmodel.VexorViewModel
import java.util.Locale

@Composable
fun HardwareLabScreen(
    state: VenueUiState,
    vm: VexorViewModel,
    onRequestLocationPermission: () -> Unit
) {
    val sensors = state.sensors
    val sampleDistance = remember(state.gpsLat, state.gpsLng) {
        VexorNativeCore.haversineMeters(state.gpsLat, state.gpsLng, state.anchor.lat, state.anchor.lng)
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Card(colors = CardDefaults.cardColors(containerColor = VexorSurface), shape = RoundedCornerShape(18.dp)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Rust NDK Native Core (libvexor_core.so)", style = MaterialTheme.typography.titleMedium)
                    Text(
                        if (sensors.rustCoreLoaded) "ACTIVE — Zero-GC ARM64/NDK JNI Linked" else "Fallback JVM Math Mode",
                        style = MaterialTheme.typography.labelMedium,
                        color = if (sensors.rustCoreLoaded) VexorGreen else VexorAmber
                    )
                    Text(
                        String.format(Locale.US, "Origin Span (JNI Haversine): %.1f m", sampleDistance),
                        style = MaterialTheme.typography.bodySmall,
                        color = VexorTextMuted
                    )
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = VexorSurfaceElevated), shape = RoundedCornerShape(18.dp)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Adaptive Low / High-Freq RF State Machine", style = MaterialTheme.typography.titleMedium)
                    Text("Active: ${state.activePowerMode.label}", color = VexorMint, style = MaterialTheme.typography.labelMedium)
                    Text(state.activePowerMode.band, style = MaterialTheme.typography.bodySmall, color = VexorTextMuted)

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        ManualPowerOverride.entries.forEach { opt ->
                            FilterChip(
                                selected = state.manualPower == opt,
                                onClick = { vm.setManualPowerOverride(opt) },
                                label = { Text(opt.label) }
                            )
                        }
                    }

                    Text(
                        "GNSS Poll: ${state.activePowerMode.gpsIntervalMs / 1000}s · BLE Duty: ${state.activePowerMode.bleDutyPct}%",
                        style = MaterialTheme.typography.labelMedium
                    )
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = VexorSurface), shape = RoundedCornerShape(18.dp)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Live Hardware Telemetry Fusion", style = MaterialTheme.typography.titleMedium)
                    if (!sensors.hasLocationPermission) {
                        Button(onClick = onRequestLocationPermission) {
                            Text("Enable Real GNSS Satellites & GPS Lock")
                        }
                    }
                    SensorRow("GNSS Satellites", "${sensors.usedSatellites} used / ${sensors.visibleSatellites} visible${if (sensors.hasL5DualBand) " · L5 Dual-Band" else ""}")
                    SensorRow("Barometer (Rust Alt)", if (sensors.hasBarometer) String.format(Locale.US, "%.1f hPa (%.1f m)", sensors.pressureHpa, sensors.barometricElevationM) else "No barometer sensor")
                    SensorRow("Inertial Pedometer", "${sensors.stepCount} steps · Heading ${sensors.azimuthDeg.toInt()}°")
                    SensorRow("Battery Telemetry", "${sensors.batteryPct}% ${if (sensors.isCharging) "(Charging)" else "(Discharging)"} · ${sensors.batteryTempC}°C · ${sensors.batteryVoltageMv}mV")
                    SensorRow("NFC 13.56MHz Radio", if (sensors.hasNfcHardware) (if (sensors.nfcEnabled) "Hardware Ready" else "Enable NFC in Android Settings") else "No NFC Hardware")
                    SensorRow("Bluetooth LE Mesh", if (sensors.hasBluetooth) "Adapter Present" else "Unavailable")
                }
            }
        }

        item {
            Text("Peer-to-Peer Mesh Packets (${state.meshPackets.size})", style = MaterialTheme.typography.titleMedium)
        }

        items(state.meshPackets) { pkt ->
            Card(colors = CardDefaults.cardColors(containerColor = VexorSurface), shape = RoundedCornerShape(14.dp)) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("${pkt.kind} · ${pkt.id}", color = VexorMint, style = MaterialTheme.typography.labelMedium)
                        Text("${pkt.hops}/${pkt.maxHops} hops", style = MaterialTheme.typography.bodySmall, color = VexorTextMuted)
                    }
                    Spacer(Modifier.height(4.dp))
                    Text("${pkt.zone}: ${pkt.payload} (${pkt.transport})", style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

@Composable
private fun SensorRow(label: String, value: String) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = VexorTextMuted)
        Text(value, style = MaterialTheme.typography.labelMedium)
    }
}
