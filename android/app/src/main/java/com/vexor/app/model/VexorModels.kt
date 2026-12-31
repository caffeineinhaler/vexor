package com.vexor.app.model

import androidx.compose.runtime.Immutable

enum class MainTab(val title: String) {
    SHIELD("Shield"),
    SCANNER("Scanner"),
    COMMAND("Command"),
    RADIOS("Radios")
}

enum class PowerMode(val code: Int, val label: String, val gpsIntervalMs: Long, val bleDutyPct: Int, val band: String) {
    LOW_FREQ_ECO(0, "Low-Freq Eco", 20_000L, 10, "LF 125kHz / HF 13.56MHz On-Demand + Passive BLE"),
    BALANCED(1, "Balanced Ops", 5_000L, 35, "HF 13.56MHz NFC + BLE 5.3 + Standard GNSS"),
    HIGH_FREQ_TACTICAL(2, "High-Freq Tactical", 1_000L, 100, "UHF 860-960MHz RAIN + UWB 6.5GHz + L1/L5 GNSS + Mesh")
}

enum class ManualPowerOverride(val code: Int, val label: String) {
    AUTO(-1, "Auto Smart"),
    LOW(0, "Low-Freq Eco"),
    HIGH(2, "High-Freq Tactical")
}

enum class VenueScenario(val label: String) {
    NORMAL("Normal Flow"),
    SURGE("Stage Surge 93%"),
    EVACUATION("Evacuation Drill")
}

enum class GateState(val label: String) {
    OPEN("Open"),
    HOLD_ENTRY("Hold Entry"),
    CLOSED("Closed")
}

enum class ScanOutcome { APPROVED, WARN, DENIED }
enum class ScanDirection(val label: String) { ENTRY("entry"), EXIT("exit") }

@Immutable
data class VenueAnchor(
    val name: String = "Metro Arena & Grounds",
    val lat: Double = 19.0760,
    val lng: Double = 72.8777,
    val widthMeters: Double = 520.0,
    val heightMeters: Double = 360.0
)

@Immutable
data class VenueZone(
    val id: String,
    val name: String,
    val density: Int,
    val capacity: Int,
    val areaSqm: Int,
    val inflowPerMin: Int,
    val outflowPerMin: Int,
    val gate: String,
    val staffCount: Int,
    val x: Float,
    val y: Float,
    val radiusMeters: Double
)

@Immutable
data class VenueGate(
    val id: String,
    val name: String,
    val kind: String,
    val state: GateState,
    val requiredTier: String,
    val queueMin: Int,
    val scansPerMin: Int,
    val x: Float,
    val y: Float
)

@Immutable
data class AttendeeRecord(
    val rfid: String,
    val nfcUid: String,
    val name: String,
    val tier: String,
    val zone: String,
    val status: String, // Inside | Exited | Revoked
    val risk: String,
    val ice: String,
    val x: Float,
    val y: Float
)

@Immutable
data class StaffUnit(
    val id: String,
    val name: String,
    val role: String,
    val zone: String,
    val status: String,
    val load: String,
    val x: Float,
    val y: Float
)

@Immutable
data class IncidentRecord(
    val id: String,
    val type: String,
    val severity: String,
    val zone: String,
    val location: String,
    val reporter: String,
    val status: String,
    val owner: String,
    val sla: String,
    val created: String,
    val description: String,
    val x: Float,
    val y: Float
)

@Immutable
data class SafetyAlert(
    val id: String,
    val severity: String,
    val title: String,
    val zone: String,
    val time: String,
    val message: String,
    val ackPct: Int
)

@Immutable
data class ScanRecord(
    val time: String,
    val tag: String,
    val name: String,
    val gate: String,
    val direction: ScanDirection,
    val outcome: ScanOutcome,
    val message: String,
    val queuedOffline: Boolean
)

@Immutable
data class MeshPacket(
    val id: String,
    val kind: String,
    val zone: String,
    val payload: String,
    val originTag: String,
    val hops: Int,
    val maxHops: Int,
    val transport: String,
    val timestamp: String
)

@Immutable
data class AuditEntry(
    val time: String,
    val actor: String,
    val type: String,
    val action: String
)

@Immutable
data class ChecklistItem(
    val id: String,
    val name: String,
    val owner: String,
    val progress: Int
)

@Immutable
data class VenueNode(
    val id: String,
    val label: String,
    val kind: String,
    val zoneId: String,
    val gateId: String? = null,
    val x: Float,
    val y: Float
)

@Immutable
data class RouteResult(
    val targetNode: VenueNode,
    val pathXY: List<Pair<Float, Float>>,
    val steps: List<String>,
    val distanceMeters: Int,
    val etaLabel: String
)

@Immutable
data class ZonePressure(
    val headcount: Int,
    val peoplePerSqm: Double,
    val netInflowPerMin: Int,
    val minutesToThreshold: Int?,
    val level: String
)

@Immutable
data class SensorSnapshot(
    val hasLocationPermission: Boolean = false,
    val hasCameraPermission: Boolean = false,
    val hasNfcHardware: Boolean = false,
    val nfcEnabled: Boolean = false,
    val hasBluetooth: Boolean = false,
    val rustCoreLoaded: Boolean = false,
    val visibleSatellites: Int = 0,
    val usedSatellites: Int = 0,
    val hasL5DualBand: Boolean = false,
    val pressureHpa: Double = 1013.25,
    val barometricElevationM: Double = 0.0,
    val hasBarometer: Boolean = false,
    val azimuthDeg: Float = 0f,
    val stepCount: Int = 0,
    val batteryPct: Int = 86,
    val isCharging: Boolean = false,
    val batteryTempC: Float = 29.4f,
    val batteryVoltageMv: Int = 4120
)

@Immutable
data class VenueUiState(
    val activeTab: MainTab = MainTab.SHIELD,
    val scenario: VenueScenario = VenueScenario.NORMAL,
    val anchor: VenueAnchor = VenueAnchor(),
    val gpsX: Float = 48f,
    val gpsY: Float = 22f,
    val gpsLat: Double = 19.07692,
    val gpsLng: Double = 72.87751,
    val gpsAccuracyM: Float = 4f,
    val isLiveGnssLock: Boolean = false,
    val gpsStatusText: String = "Simulated venue telemetry — move on map or grant GPS",
    val routeGoal: String = "exit",
    val avoidCrowds: Boolean = true,
    val sosActive: Boolean = false,
    val manualPower: ManualPowerOverride = ManualPowerOverride.AUTO,
    val activePowerMode: PowerMode = PowerMode.LOW_FREQ_ECO,
    val activeGateId: String = "G-B",
    val scanDirection: ScanDirection = ScanDirection.ENTRY,
    val offlineMode: Boolean = false,
    val overrideAntiPassback: Boolean = false,
    val userRfid: String = "VX-2026-041",
    val userNfcUid: String = "04:A3:9B:22:7F:10:80",
    val userName: String = "Aarav Shah",
    val userTier: String = "All-Access",
    val selectedZoneId: String? = null,
    val zones: List<VenueZone> = emptyList(),
    val gates: List<VenueGate> = emptyList(),
    val attendees: List<AttendeeRecord> = emptyList(),
    val staff: List<StaffUnit> = emptyList(),
    val incidents: List<IncidentRecord> = emptyList(),
    val alerts: List<SafetyAlert> = emptyList(),
    val recentScans: List<ScanRecord> = emptyList(),
    val offlineQueueCount: Int = 0,
    val meshPackets: List<MeshPacket> = emptyList(),
    val checklists: List<ChecklistItem> = emptyList(),
    val auditLog: List<AuditEntry> = emptyList(),
    val sensors: SensorSnapshot = SensorSnapshot(),
    val activeRoute: RouteResult? = null,
    val currentZoneName: String = "North Concourse",
    val currentZoneDensity: Int = 44,
    val totalInsideCount: Int = 0,
    val toastBanner: String? = null
)
