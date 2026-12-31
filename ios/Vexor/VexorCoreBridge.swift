import Foundation

/// Swift interface into the Rust native core (core/vexor-core) via C-ABI FFI.
enum VexorCoreBridge {
    static func selectPowerMode(
        batteryPct: Int32,
        isCharging: Bool,
        zoneDensityPct: Int32,
        sosActive: Bool,
        manualMode: Int32 = -1
    ) -> String {
        let code = vexor_select_power_mode(
            batteryPct,
            isCharging ? 1 : 0,
            zoneDensityPct,
            sosActive ? 1 : 0,
            manualMode
        )
        switch code {
        case 2: return "high"
        case 1: return "balanced"
        default: return "low"
        }
    }

    static func haversineMeters(lat1: Double, lng1: Double, lat2: Double, lng2: Double) -> Double {
        vexor_haversine_meters(lat1, lng1, lat2, lng2)
    }

    static func crushEtaMinutes(
        densityPct: Int32,
        thresholdPct: Int32,
        capacity: Int32,
        inflowPerMin: Int32,
        outflowPerMin: Int32
    ) -> Int32 {
        vexor_crush_eta_minutes(densityPct, thresholdPct, capacity, inflowPerMin, outflowPerMin)
    }
}
