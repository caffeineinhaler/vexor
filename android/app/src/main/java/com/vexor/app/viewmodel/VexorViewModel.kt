package com.vexor.app.viewmodel

import android.app.Application
import android.location.Location
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.vexor.app.VexorNativeCore
import com.vexor.app.data.VexorDatabaseHelper
import com.vexor.app.engine.VexorEngines
import com.vexor.app.hardware.VexorHardwareController
import com.vexor.app.model.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

class VexorViewModel(application: Application) : AndroidViewModel(application) {

    private val db = VexorDatabaseHelper(application)
    val hardware = VexorHardwareController(application)

    private val _uiState = MutableStateFlow(buildInitialUiState())
    val uiState: StateFlow<VenueUiState> = _uiState.asStateFlow()

    init {
        hardware.onGnssLocation = { loc -> handleGnssFix(loc) }
        hardware.onNfcTagScanned = { tag ->
            _uiState.update { it.copy(activeTab = MainTab.SCANNER) }
            processGateScan(tag)
        }
        hardware.onStepDetected = { heading ->
            if (!_uiState.value.isLiveGnssLock) {
                stepDeadReckoning(heading, strideMeters = 1.2)
            }
        }

        viewModelScope.launch {
            hardware.sensors.collect { snap ->
                _uiState.update { current ->
                    val updated = current.copy(sensors = snap)
                    recomputeDerived(updated)
                }
            }
        }
    }

    private fun buildInitialUiState(): VenueUiState {
        val anchor = VenueAnchor()
        val zones = listOf(
            VenueZone("Z-STAGE", "Main Stage", 84, 12000, 2600, 165, 110, "Gate B", 18, 20f, 27f, 78.0),
            VenueZone("Z-FOOD", "Food Court", 66, 4500, 1400, 60, 55, "East Relief", 10, 77f, 27f, 62.0),
            VenueZone("Z-NORTH", "North Concourse", 44, 6000, 1900, 48, 52, "Gate A", 9, 49f, 25f, 64.0),
            VenueZone("Z-VIP", "VIP Skydeck", 51, 1800, 720, 22, 20, "Gate B", 6, 28f, 52f, 50.0),
            VenueZone("Z-WEST", "West Egress", 28, 5000, 1800, 20, 65, "West Exit", 6, 20f, 74f, 60.0),
            VenueZone("Z-SOUTH", "South Transit", 35, 7000, 2400, 35, 72, "South Plaza", 8, 68f, 74f, 65.0)
        )
        val gates = listOf(
            VenueGate("G-A", "Gate A (North Main)", "Entry/Exit", GateState.OPEN, "Any", 4, 92, 49f, 7f),
            VenueGate("G-B", "Gate B (Stage West)", "Entry/Exit", GateState.OPEN, "Any", 8, 128, 7f, 42f),
            VenueGate("G-EAST", "East Relief Exit", "Relief Exit", GateState.OPEN, "Any", 1, 64, 93f, 55f),
            VenueGate("G-WEST", "West Emergency Egress", "Emergency Exit", GateState.OPEN, "Any", 0, 38, 18f, 92f),
            VenueGate("G-SOUTH", "South Transit Plaza", "Entry/Exit", GateState.OPEN, "Any", 2, 75, 68f, 92f),
            VenueGate("G-VIP", "VIP Skydeck Portal", "Restricted", GateState.OPEN, "VIP", 1, 24, 13f, 58f)
        )
        val attendees = listOf(
            AttendeeRecord("VX-2026-041", "04:A3:9B:22:7F:10:80", "Aarav Shah", "All-Access", "North Concourse", "Inside", "Normal", "+91 98200 11223", 48f, 22f),
            AttendeeRecord("VX-2026-014", "04:B7:11:44:9A:2C:11", "Kavya Reddy", "GA", "Gate A", "Inside", "Normal", "+91 98200 22334", 47f, 12f),
            AttendeeRecord("VX-2026-083", "04:C9:33:80:1E:4D:02", "Rohan Verma", "GA", "Main Stage", "Inside", "Watch", "+91 98200 33445", 22f, 27f),
            AttendeeRecord("VX-2026-109", "04:D1:55:21:6B:9F:33", "Sneha Joshi", "VIP", "Food Court", "Inside", "Medical note (Asthma)", "+91 98200 44556", 74f, 29f),
            AttendeeRecord("VX-2026-176", "04:E4:77:09:3C:12:44", "Ishaan Gupta", "GA", "Outside", "Exited", "Normal", "+91 98200 55667", 18f, 90f),
            AttendeeRecord("VX-2026-205", "04:F8:99:12:4D:8E:55", "Ananya Iyer", "VIP", "VIP Skydeck", "Inside", "Accessibility support", "+91 98200 66778", 28f, 54f),
            AttendeeRecord("VX-2026-999", "04:FF:00:11:22:33:44", "Test Revoked Band", "GA", "Unknown", "Revoked", "Lost / Revoked", "N/A", 50f, 50f)
        )
        val staff = listOf(
            StaffUnit("S-101", "Priya Sharma", "Zone Lead", "Main Stage", "Active", "High", 24f, 28f),
            StaffUnit("S-104", "Ravi Kumar", "Security Lead", "Gate B", "Active", "Medium", 12f, 42f),
            StaffUnit("S-112", "Deepa Nair", "Facilities & Egress", "West Egress", "On task", "Medium", 22f, 76f),
            StaffUnit("S-118", "Meera Singh", "Paramedic Team 1", "North Concourse", "Available", "Low", 64f, 38f),
            StaffUnit("S-122", "Dr. Kabir Rao", "Paramedic Team 2", "Food Court", "Responding", "High", 82f, 46f),
            StaffUnit("S-126", "Arjun Mehta", "Guest Services", "Gate A", "Active", "Low", 46f, 14f)
        )
        val alerts = listOf(
            SafetyAlert("ALT-1048", "high", "Main Stage crowd density building", "Main Stage", "14:42", "Approach 85%. Use North Concourse or East Relief Exit.", 81),
            SafetyAlert("ALT-1047", "medium", "Gate B inbound queue ~8 min", "Gate B", "14:31", "Gate A & South Plaza lanes have <4 min queues.", 89),
            SafetyAlert("ALT-1046", "low", "Hydration points active", "Food Court", "14:05", "Free water refills at West Hydration & Food Court.", 94)
        )
        val incidents = listOf(
            IncidentRecord("INC-2207", "Crowd Risk", "high", "Main Stage", "Front-left barricade", "Staff: Priya Sharma", "Triage", "Ravi Kumar", "9 min", "14:38", "Barrier density spike before headline set.", 12f, 18f),
            IncidentRecord("INC-2206", "Medical", "critical", "Food Court", "Vendor lane 3", "RFID: VX-2026-109", "Responding", "Dr. Kabir Rao", "3 min", "14:35", "Asthma/dehydration ping confirmed.", 85f, 19f),
            IncidentRecord("INC-2205", "Infrastructure", "medium", "West Egress", "Exit W2 beacon", "Staff: Deepa Nair", "Assigned", "Facilities", "18 min", "14:18", "Wayfinding beacon battery swap.", 11f, 78f)
        )
        val checklists = listOf(
            ChecklistItem("CHK-302", "Main Stage perimeter barrier & crush sensors", "Priya Sharma", 75),
            ChecklistItem("CHK-301", "Emergency exit lighting & GPS beacon sweep", "Deepa Nair", 50),
            ChecklistItem("CHK-298", "Medical AED & offline RFID cache sync", "Meera Singh", 90)
        )
        val storedAudit = db.recentAudit(20)
        val defaultAudit = storedAudit.ifEmpty {
            listOf(
                AuditEntry("14:45", "Command", "Alert", "Broadcast ALT-1048 density advisory for Main Stage"),
                AuditEntry("14:43", "Ravi Kumar", "Incident", "Triaged INC-2207 at Main Stage barricade"),
                AuditEntry("14:35", "RFID VX-2026-109", "SOS", "Medical report logged with GNSS coordinates")
            )
        }
        val (lat, lng) = VexorEngines.venueXYToLatLng(48f, 22f, anchor)
        return recomputeDerived(
            VenueUiState(
                anchor = anchor,
                gpsLat = lat,
                gpsLng = lng,
                zones = zones,
                gates = gates,
                attendees = attendees,
                staff = staff,
                alerts = alerts,
                incidents = incidents,
                checklists = checklists,
                auditLog = defaultAudit,
                offlineQueueCount = db.countOfflineScans(),
                meshPackets = listOf(
                    MeshPacket("PKT-INIT-01", "MESH_SYNC", "Main Stage", "BLE 5.3 + UWB anchor beacon verified", "VX-GW-01", 1, 5, "BLE 5.3 GATT", "14:44:10")
                )
            )
        )
    }

    private fun recomputeDerived(s: VenueUiState): VenueUiState {
        val zoneMatch = VexorEngines.detectZone(s.gpsX, s.gpsY, s.zones, s.anchor)
        val density = zoneMatch?.density ?: 45
        val code = VexorNativeCore.selectPowerMode(
            s.sensors.batteryPct,
            s.sensors.isCharging,
            density,
            s.sosActive,
            s.manualPower.code
        )
        val mode = when (code) {
            2 -> PowerMode.HIGH_FREQ_TACTICAL
            1 -> PowerMode.BALANCED
            else -> PowerMode.LOW_FREQ_ECO
        }
        if (mode != s.activePowerMode) {
            hardware.applyPowerProfile(mode)
        }
        val route = VexorEngines.computeSafeRoute(
            s.gpsX, s.gpsY, s.routeGoal, s.zones, s.gates, s.incidents, s.anchor, s.avoidCrowds
        )
        val total = s.zones.sumOf { ((it.density / 100.0) * it.capacity).roundToInt() }
        return s.copy(
            activePowerMode = mode,
            activeRoute = route,
            currentZoneName = zoneMatch?.name ?: "Venue Perimeter",
            currentZoneDensity = density,
            totalInsideCount = total
        )
    }

    fun selectTab(tab: MainTab) = _uiState.update { it.copy(activeTab = tab) }
    fun selectZone(zoneId: String?) = _uiState.update { it.copy(selectedZoneId = zoneId) }
    fun clearToast() = _uiState.update { it.copy(toastBanner = null) }

    fun setRouteGoal(goal: String) {
        _uiState.update { recomputeDerived(it.copy(routeGoal = goal)) }
    }

    fun toggleAvoidCrowds() {
        _uiState.update { recomputeDerived(it.copy(avoidCrowds = !it.avoidCrowds)) }
    }

    fun setManualPowerOverride(override: ManualPowerOverride) {
        _uiState.update {
            val next = recomputeDerived(it.copy(manualPower = override))
            next.copy(toastBanner = "Radio Profile -> ${next.activePowerMode.label} (${next.activePowerMode.gpsIntervalMs / 1000}s GNSS)")
        }
    }

    private fun handleGnssFix(loc: Location) {
        val prev = _uiState.value
        val acc = loc.accuracy.coerceAtLeast(1.5f).toDouble()
        val smoothedLat = VexorNativeCore.kalmanBlend(prev.gpsLat, loc.latitude, acc)
        val smoothedLng = VexorNativeCore.kalmanBlend(prev.gpsLng, loc.longitude, acc)
        val (nx, ny) = VexorEngines.projectToVenueXY(smoothedLat, smoothedLng, prev.anchor)
        _uiState.update {
            recomputeDerived(
                it.copy(
                    gpsX = nx,
                    gpsY = ny,
                    gpsLat = smoothedLat,
                    gpsLng = smoothedLng,
                    gpsAccuracyM = loc.accuracy,
                    isLiveGnssLock = true,
                    gpsStatusText = "Live GNSS Kalman lock (±${loc.accuracy.roundToInt()} m · ${it.sensors.usedSatellites}/${it.sensors.visibleSatellites} sats)"
                )
            )
        }
    }

    fun setSimulatedGps(xPct: Float, yPct: Float) {
        val x = xPct.coerceIn(4f, 96f)
        val y = yPct.coerceIn(4f, 96f)
        val (lat, lng) = VexorEngines.venueXYToLatLng(x, y, _uiState.value.anchor)
        _uiState.update {
            recomputeDerived(
                it.copy(
                    gpsX = x,
                    gpsY = y,
                    gpsLat = lat,
                    gpsLng = lng,
                    isLiveGnssLock = false,
                    gpsStatusText = "Simulated GPS (${String.format(java.util.Locale.US, "%.4f, %.4f", lat, lng)})"
                )
            )
        }
    }

    fun stepDeadReckoning(headingDeg: Float, strideMeters: Double = 8.0) {
        val s = _uiState.value
        val rad = Math.toRadians(headingDeg.toDouble())
        val dxPct = ((sin(rad) * strideMeters) / s.anchor.widthMeters * 100.0).toFloat()
        val dyPct = -((cos(rad) * strideMeters) / s.anchor.heightMeters * 100.0).toFloat()
        setSimulatedGps(s.gpsX + dxPct, s.gpsY + dyPct)
        _uiState.update { it.copy(gpsStatusText = "Inertial Dead-Reckoning (${headingDeg.roundToInt()}° · ${s.sensors.stepCount} steps)") }
    }

    fun setActiveGate(gateId: String) = _uiState.update { it.copy(activeGateId = gateId) }
    fun setScanDirection(dir: ScanDirection) = _uiState.update { it.copy(scanDirection = dir) }
    fun toggleOfflineMode() = _uiState.update { it.copy(offlineMode = !it.offlineMode) }
    fun toggleOverridePassback() = _uiState.update { it.copy(overrideAntiPassback = !it.overrideAntiPassback) }

    fun processGateScan(rawTag: String) {
        val s = _uiState.value
        val gate = s.gates.find { it.id == s.activeGateId } ?: s.gates.firstOrNull()
        val res = VexorEngines.evaluateWristbandScan(rawTag, s.attendees, gate, s.scanDirection, s.overrideAntiPassback)
        val record = ScanRecord(
            time = VexorEngines.nowTime(),
            tag = res.tag.ifEmpty { rawTag.trim().uppercase() },
            name = res.attendee?.name ?: "Unregistered",
            gate = gate?.name ?: "Gate",
            direction = s.scanDirection,
            outcome = res.outcome,
            message = res.message,
            queuedOffline = s.offlineMode
        )

        if (s.offlineMode) {
            db.enqueueOfflineScan(record)
        }
        val audit = AuditEntry(record.time, gate?.name ?: "Gate", "RFID", "${res.outcome}: ${record.tag} (${s.scanDirection.label})")
        db.insertAudit(audit)

        val updatedAttendees = if (res.outcome == ScanOutcome.APPROVED && res.attendee != null && res.nextStatus != null) {
            s.attendees.map { a ->
                if (a.rfid == res.attendee.rfid) {
                    a.copy(status = res.nextStatus, zone = if (res.nextStatus == "Exited") "Outside" else gate?.name ?: a.zone)
                } else a
            }
        } else s.attendees

        hardware.triggerHapticPulse(short = true)
        _uiState.update {
            it.copy(
                attendees = updatedAttendees,
                recentScans = (listOf(record) + it.recentScans).take(25),
                offlineQueueCount = db.countOfflineScans(),
                auditLog = (listOf(audit) + it.auditLog).take(30),
                toastBanner = "${res.outcome}: ${res.message}"
            )
        }
    }

    fun runUhfPortalBurst() {
        val s = _uiState.value
        val gate = s.gates.find { it.id == s.activeGateId } ?: s.gates.firstOrNull()
        val tags = listOf("VX-2026-014", "VX-2026-083", "VX-2026-176", "VX-2026-999")
        var currentAttendees = s.attendees
        val burstRecords = mutableListOf<ScanRecord>()
        var approved = 0
        for (tag in tags) {
            val res = VexorEngines.evaluateWristbandScan(tag, currentAttendees, gate, s.scanDirection, false)
            if (res.outcome == ScanOutcome.APPROVED && res.attendee != null && res.nextStatus != null) {
                approved++
                currentAttendees = currentAttendees.map { a ->
                    if (a.rfid == res.attendee.rfid) a.copy(status = res.nextStatus) else a
                }
            }
            val rec = ScanRecord(VexorEngines.nowTime(), res.tag, res.attendee?.name ?: "Unknown", "${gate?.name} (UHF)", s.scanDirection, res.outcome, res.message, s.offlineMode)
            burstRecords.add(rec)
            if (s.offlineMode) db.enqueueOfflineScan(rec)
        }
        val audit = AuditEntry(VexorEngines.nowTime(), "UHF Portal", "UHF Burst", "860-960MHz sweep: $approved/${tags.size} approved")
        db.insertAudit(audit)
        hardware.triggerHapticPulse(short = true)
        _uiState.update {
            it.copy(
                attendees = currentAttendees,
                recentScans = (burstRecords + it.recentScans).take(25),
                offlineQueueCount = db.countOfflineScans(),
                auditLog = (listOf(audit) + it.auditLog).take(30),
                toastBanner = "UHF 860-960MHz Portal Burst: $approved approved, ${tags.size - approved} flagged"
            )
        }
    }

    fun syncOfflineScans() {
        val drained = db.drainOfflineScans()
        val audit = AuditEntry(VexorEngines.nowTime(), "SQLite Sync", "RFID", "Reconciled ${drained.size} offline-queued gate scans")
        db.insertAudit(audit)
        _uiState.update {
            it.copy(
                offlineMode = false,
                offlineQueueCount = 0,
                auditLog = (listOf(audit) + it.auditLog).take(30),
                toastBanner = if (drained.isEmpty()) "Offline SQLite queue already clear" else "Synced ${drained.size} SQLite-queued RFID scans"
            )
        }
    }

    fun triggerSos() {
        val s = _uiState.value
        val id = "SOS-${2210 + s.incidents.size}"
        hardware.triggerHapticPulse(short = false)
        val transport = hardware.broadcastBleSosBeacon("$id:${s.userRfid}")

        val nearestUnit = s.staff.filter { it.status != "Responding" }
            .minByOrNull { VexorEngines.venueDistanceMeters(s.gpsX, s.gpsY, it.x, it.y, s.anchor) }
        val distM = nearestUnit?.let { VexorEngines.venueDistanceMeters(s.gpsX, s.gpsY, it.x, it.y, s.anchor).roundToInt() } ?: 45

        val inc = IncidentRecord(
            id = id,
            type = "Emergency SOS",
            severity = "critical",
            zone = s.currentZoneName,
            location = String.format(java.util.Locale.US, "GNSS %.5f, %.5f (±%.0fm)", s.gpsLat, s.gpsLng, s.gpsAccuracyM),
            reporter = "RFID ${s.userRfid} (${s.userName})",
            status = "Responding",
            owner = nearestUnit?.name ?: "Command Reserve",
            sla = "2 min",
            created = VexorEngines.nowTime(),
            description = "Native Android SOS triggered via 1Hz GNSS + BLE Mesh",
            x = s.gpsX,
            y = s.gpsY
        )
        val pkt = MeshPacket(
            id = "PKT-${System.currentTimeMillis().toString(36).uppercase()}",
            kind = "SOS_BEACON",
            zone = s.currentZoneName,
            payload = "$id @ $distM m responder distance",
            originTag = s.userRfid,
            hops = 1,
            maxHops = 5,
            transport = transport,
            timestamp = VexorEngines.nowTime()
        )
        val audit = AuditEntry(VexorEngines.nowTime(), "SOS ${s.userRfid}", "SOS", "$id dispatched to ${inc.owner} via $transport")
        db.insertAudit(audit)

        _uiState.update {
            recomputeDerived(
                it.copy(
                    sosActive = true,
                    incidents = listOf(inc) + it.incidents,
                    meshPackets = (listOf(pkt) + it.meshPackets).take(20),
                    auditLog = (listOf(audit) + it.auditLog).take(30),
                    toastBanner = "SOS ACTIVE: ${inc.owner} dispatched ($distM m away) · $transport"
                )
            )
        }
    }

    fun applyScenario(scenario: VenueScenario) {
        val base = buildInitialUiState()
        val (zones, gates, sos, banner) = when (scenario) {
            VenueScenario.NORMAL -> Quad(base.zones, base.gates, false, "Scenario: Normal crowd flow restored")
            VenueScenario.SURGE -> {
                val z = base.zones.map {
                    when (it.id) {
                        "Z-STAGE" -> it.copy(density = 93, inflowPerMin = 240, outflowPerMin = 85)
                        "Z-FOOD" -> it.copy(density = 79, inflowPerMin = 95)
                        else -> it
                    }
                }
                val g = base.gates.map { if (it.id == "G-B") it.copy(state = GateState.HOLD_ENTRY, queueMin = 16) else it }
                Quad(z, g, false, "Stage Surge 93% active — Dijkstra routing avoids Main Stage")
            }
            VenueScenario.EVACUATION -> {
                val z = base.zones.map {
                    if (it.id == "Z-STAGE") it.copy(density = 95, inflowPerMin = 0, outflowPerMin = 310) else it
                }
                val g = base.gates.map { it.copy(state = GateState.OPEN, queueMin = 2) }
                Quad(z, g, true, "CONTROLLED EVACUATION: All exits unlocked + High-Freq Tactical active")
            }
        }
        _uiState.update {
            recomputeDerived(
                it.copy(
                    scenario = scenario,
                    zones = zones,
                    gates = gates,
                    sosActive = sos,
                    gpsX = if (scenario == VenueScenario.SURGE) 34f else it.gpsX,
                    gpsY = if (scenario == VenueScenario.SURGE) 37f else it.gpsY,
                    toastBanner = banner
                )
            )
        }
    }

    fun cycleGateState(gateId: String) {
        val updated = _uiState.value.gates.map { g ->
            if (g.id == gateId) {
                val next = when (g.state) {
                    GateState.OPEN -> GateState.HOLD_ENTRY
                    GateState.HOLD_ENTRY -> GateState.CLOSED
                    GateState.CLOSED -> GateState.OPEN
                }
                g.copy(state = next)
            } else g
        }
        _uiState.update { recomputeDerived(it.copy(gates = updated, toastBanner = "Updated $gateId state")) }
    }

    fun issueWristband(name: String, tier: String, ice: String) {
        if (name.isBlank()) return
        val num = 300 + _uiState.value.attendees.size
        val rfid = "VX-2026-$num"
        val band = AttendeeRecord(rfid, "04:D8:12:4A:90:$num", name.trim(), tier, "Gate A", "Inside", "Normal", ice, 48f, 12f)
        val audit = AuditEntry(VexorEngines.nowTime(), "Command", "RFID", "Issued $rfid ($tier) to ${band.name}")
        db.insertAudit(audit)
        _uiState.update {
            it.copy(
                attendees = listOf(band) + it.attendees,
                auditLog = (listOf(audit) + it.auditLog).take(30),
                toastBanner = "Issued $rfid to ${band.name}"
            )
        }
    }

    fun toggleRevokeWristband(rfid: String) {
        val updated = _uiState.value.attendees.map { a ->
            if (a.rfid == rfid) {
                val rev = a.status != "Revoked"
                a.copy(status = if (rev) "Revoked" else "Inside", risk = if (rev) "Lost / Revoked" else "Normal")
            } else a
        }
        _uiState.update { it.copy(attendees = updated, toastBanner = "Updated status for $rfid") }
    }

    fun sendBroadcast(title: String, message: String, severity: String) {
        val alert = SafetyAlert(
            id = "ALT-${1050 + _uiState.value.alerts.size}",
            severity = severity,
            title = title.ifBlank { "Safety Advisory" },
            zone = "All Zones",
            time = VexorEngines.nowTime(),
            message = message.ifBlank { "Follow nearest gate marshal instructions." },
            ackPct = 100
        )
        val audit = AuditEntry(VexorEngines.nowTime(), "Command", "Alert", "Broadcast ${alert.id}: ${alert.title}")
        db.insertAudit(audit)
        _uiState.update {
            it.copy(
                alerts = listOf(alert) + it.alerts,
                auditLog = (listOf(audit) + it.auditLog).take(30),
                toastBanner = "Broadcast sent: ${alert.title}"
            )
        }
    }

    fun advanceChecklist(id: String) {
        val updated = _uiState.value.checklists.map { c ->
            if (c.id == id) c.copy(progress = (c.progress + 25).coerceAtMost(100)) else c
        }
        _uiState.update { it.copy(checklists = updated) }
    }

    fun buildAuditCsv(): String {
        val header = "Time,Actor,Type,Action"
        val rows = _uiState.value.auditLog.map {
            val esc = { v: String -> "\"${v.replace("\"", "\"\"")}\"" }
            "${esc(it.time)},${esc(it.actor)},${esc(it.type)},${esc(it.action)}"
        }
        return (listOf(header) + rows).joinToString("\n")
    }

    private data class Quad<A, B, C, D>(val first: A, val second: B, val third: C, val fourth: D)
}
