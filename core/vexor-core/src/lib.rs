//! Vexor Core v3.0 — Zero-allocation geodesy, Kalman GNSS smoothing,
//! adaptive RF/frequency state machine, barometric elevation, and crowd-crush telemetry
//! compiled to Android NDK (JNI `.so`) and browser WebAssembly (`.wasm`).

const EARTH_RADIUS_METERS: f64 = 6_371_000.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(i32)]
pub enum PowerMode {
    /// Low-frequency eco mode: 20s GPS cadence, passive BLE + on-demand 125kHz/13.56MHz RFID.
    LowFreqEco = 0,
    /// Balanced operations: 5s GPS cadence, 13.56MHz HF NFC + BLE beacons.
    Balanced = 1,
    /// High-frequency emergency/surge mode: 1Hz multi-band GNSS, 860-960MHz UHF bursts, UWB, Mesh relay.
    HighFreqTactical = 2,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RadioProfile {
    pub mode: PowerMode,
    pub gps_interval_ms: u32,
    pub rf_band: &'static str,
    pub ble_duty_pct: u8,
    pub mesh_relay_enabled: bool,
    pub wake_lock_recommended: bool,
}

/// Choose the optimal RF & GPS frequency profile from battery, crowd density, and SOS state.
/// Emergency SOS always overrides battery conservation for life-safety priority.
pub fn select_radio_profile(
    battery_pct: i32,
    is_charging: bool,
    zone_density_pct: i32,
    sos_active: bool,
    manual_mode: i32,
) -> RadioProfile {
    let mode = if sos_active {
        PowerMode::HighFreqTactical
    } else if manual_mode == 0 {
        PowerMode::LowFreqEco
    } else if manual_mode == 2 {
        PowerMode::HighFreqTactical
    } else if zone_density_pct >= 85 {
        PowerMode::HighFreqTactical
    } else if !is_charging && battery_pct <= 20 {
        PowerMode::LowFreqEco
    } else if zone_density_pct < 60 && !is_charging && battery_pct <= 45 {
        PowerMode::LowFreqEco
    } else if zone_density_pct >= 65 || is_charging {
        PowerMode::Balanced
    } else {
        PowerMode::LowFreqEco
    };

    match mode {
        PowerMode::LowFreqEco => RadioProfile {
            mode,
            gps_interval_ms: 20_000,
            rf_band: "LF 125kHz / HF 13.56MHz On-Demand + Passive BLE",
            ble_duty_pct: 10,
            mesh_relay_enabled: false,
            wake_lock_recommended: false,
        },
        PowerMode::Balanced => RadioProfile {
            mode,
            gps_interval_ms: 5_000,
            rf_band: "HF 13.56MHz NFC + BLE 5.3 + Standard GNSS",
            ble_duty_pct: 35,
            mesh_relay_enabled: true,
            wake_lock_recommended: false,
        },
        PowerMode::HighFreqTactical => RadioProfile {
            mode,
            gps_interval_ms: 1_000,
            rf_band: "UHF 860-960MHz RAIN + UWB 6.5GHz + L1/L5 GNSS + Mesh",
            ble_duty_pct: 100,
            mesh_relay_enabled: true,
            wake_lock_recommended: true,
        },
    }
}

/// Great-circle distance in meters using the Haversine formula.
pub fn haversine_meters(lat1: f64, lng1: f64, lat2: f64, lng2: f64) -> f64 {
    if !lat1.is_finite() || !lng1.is_finite() || !lat2.is_finite() || !lng2.is_finite() {
        return 0.0;
    }
    let d_lat = (lat2 - lat1).to_radians();
    let d_lng = (lng2 - lng1).to_radians();
    let a = (d_lat / 2.0).sin().powi(2)
        + lat1.to_radians().cos() * lat2.to_radians().cos() * (d_lng / 2.0).sin().powi(2);
    let c = 2.0 * a.sqrt().atan2((1.0 - a).sqrt());
    EARTH_RADIUS_METERS * c
}

/// 1D Kalman measurement blend for multipath GNSS suppression in steel venues.
pub fn kalman_blend(prev: f64, measurement: f64, accuracy_meters: f64) -> f64 {
    if !prev.is_finite() {
        return if measurement.is_finite() { measurement } else { 0.0 };
    }
    if !measurement.is_finite() {
        return prev;
    }
    let acc = accuracy_meters.clamp(1.5, 120.0);
    let variance = acc * acc;
    let process_noise = 16.0;
    let gain = process_noise / (process_noise + variance * 0.12);
    prev + gain.clamp(0.08, 0.92) * (measurement - prev)
}

/// Congestion- and incident-weighted corridor routing cost multiplier.
pub fn corridor_cost(
    distance_meters: f64,
    zone_density_pct: i32,
    active_critical_incidents: i32,
    avoid_crowds: bool,
) -> f64 {
    let base = distance_meters.max(4.0);
    let mut mult = 1.0;
    if zone_density_pct >= 90 {
        mult += if avoid_crowds { 7.5 } else { 2.5 };
    } else if zone_density_pct >= 80 {
        mult += if avoid_crowds { 4.2 } else { 1.6 };
    } else if zone_density_pct >= 65 {
        mult += if avoid_crowds { 1.8 } else { 1.2 };
    }
    if active_critical_incidents > 0 {
        mult += active_critical_incidents as f64 * if avoid_crowds { 4.0 } else { 1.5 };
    }
    base * mult
}

/// Barometric elevation in meters above reference sea-level pressure (1013.25 hPa default).
pub fn barometric_altitude_meters(pressure_hpa: f64, reference_hpa: f64) -> f64 {
    if !pressure_hpa.is_finite() || !reference_hpa.is_finite() || pressure_hpa <= 0.0 || reference_hpa <= 0.0 {
        return 0.0;
    }
    44_330.0 * (1.0 - (pressure_hpa / reference_hpa).powf(0.1903))
}

/// Forecast minutes until crowd threshold is breached (-1 if stable/draining, 0 if already breached).
pub fn crowd_crush_eta_minutes(
    density_pct: i32,
    threshold_pct: i32,
    capacity: i32,
    inflow_per_min: i32,
    outflow_per_min: i32,
) -> i32 {
    if density_pct >= threshold_pct {
        return 0;
    }
    let net = inflow_per_min - outflow_per_min;
    if net <= 0 || capacity <= 0 {
        return -1;
    }
    let remaining_guests = ((threshold_pct - density_pct) as f64 / 100.0) * capacity as f64;
    ((remaining_guests / net as f64).round() as i32).max(1)
}

// ---- C-ABI / WebAssembly Exports ----

#[no_mangle]
pub extern "C" fn vexor_select_power_mode(
    battery_pct: i32,
    is_charging: i32,
    zone_density_pct: i32,
    sos_active: i32,
    manual_mode: i32,
) -> i32 {
    select_radio_profile(
        battery_pct,
        is_charging != 0,
        zone_density_pct,
        sos_active != 0,
        manual_mode,
    )
    .mode as i32
}

#[no_mangle]
pub extern "C" fn vexor_haversine_meters(lat1: f64, lng1: f64, lat2: f64, lng2: f64) -> f64 {
    haversine_meters(lat1, lng1, lat2, lng2)
}

#[no_mangle]
pub extern "C" fn vexor_kalman_blend(prev: f64, measurement: f64, accuracy_meters: f64) -> f64 {
    kalman_blend(prev, measurement, accuracy_meters)
}

#[no_mangle]
pub extern "C" fn vexor_corridor_cost(
    distance_meters: f64,
    zone_density_pct: i32,
    active_critical_incidents: i32,
    avoid_crowds: i32,
) -> f64 {
    corridor_cost(
        distance_meters,
        zone_density_pct,
        active_critical_incidents,
        avoid_crowds != 0,
    )
}

#[no_mangle]
pub extern "C" fn vexor_barometric_altitude_m(pressure_hpa: f64, reference_hpa: f64) -> f64 {
    barometric_altitude_meters(pressure_hpa, reference_hpa)
}

#[no_mangle]
pub extern "C" fn vexor_crush_eta_minutes(
    density_pct: i32,
    threshold_pct: i32,
    capacity: i32,
    inflow_per_min: i32,
    outflow_per_min: i32,
) -> i32 {
    crowd_crush_eta_minutes(density_pct, threshold_pct, capacity, inflow_per_min, outflow_per_min)
}

// ---- Zero-Dependency Android JNI Exports (com.vexor.app.VexorNativeCore) ----

#[no_mangle]
pub extern "C" fn Java_com_vexor_app_VexorNativeCore_nativeSelectPowerMode(
    _env: *mut core::ffi::c_void,
    _cls: *mut core::ffi::c_void,
    battery_pct: i32,
    is_charging: u8,
    zone_density_pct: i32,
    sos_active: u8,
    manual_mode: i32,
) -> i32 {
    vexor_select_power_mode(
        battery_pct,
        is_charging as i32,
        zone_density_pct,
        sos_active as i32,
        manual_mode,
    )
}

#[no_mangle]
pub extern "C" fn Java_com_vexor_app_VexorNativeCore_nativeHaversineMeters(
    _env: *mut core::ffi::c_void,
    _cls: *mut core::ffi::c_void,
    lat1: f64,
    lng1: f64,
    lat2: f64,
    lng2: f64,
) -> f64 {
    vexor_haversine_meters(lat1, lng1, lat2, lng2)
}

#[no_mangle]
pub extern "C" fn Java_com_vexor_app_VexorNativeCore_nativeKalmanBlend(
    _env: *mut core::ffi::c_void,
    _cls: *mut core::ffi::c_void,
    prev: f64,
    measurement: f64,
    accuracy_meters: f64,
) -> f64 {
    vexor_kalman_blend(prev, measurement, accuracy_meters)
}

#[no_mangle]
pub extern "C" fn Java_com_vexor_app_VexorNativeCore_nativeCorridorCost(
    _env: *mut core::ffi::c_void,
    _cls: *mut core::ffi::c_void,
    distance_meters: f64,
    zone_density_pct: i32,
    active_critical_incidents: i32,
    avoid_crowds: u8,
) -> f64 {
    vexor_corridor_cost(
        distance_meters,
        zone_density_pct,
        active_critical_incidents,
        avoid_crowds as i32,
    )
}

#[no_mangle]
pub extern "C" fn Java_com_vexor_app_VexorNativeCore_nativeBarometricAltitudeM(
    _env: *mut core::ffi::c_void,
    _cls: *mut core::ffi::c_void,
    pressure_hpa: f64,
    reference_hpa: f64,
) -> f64 {
    vexor_barometric_altitude_m(pressure_hpa, reference_hpa)
}

#[no_mangle]
pub extern "C" fn Java_com_vexor_app_VexorNativeCore_nativeCrushEtaMinutes(
    _env: *mut core::ffi::c_void,
    _cls: *mut core::ffi::c_void,
    density_pct: i32,
    threshold_pct: i32,
    capacity: i32,
    inflow_per_min: i32,
    outflow_per_min: i32,
) -> i32 {
    vexor_crush_eta_minutes(
        density_pct,
        threshold_pct,
        capacity,
        inflow_per_min,
        outflow_per_min,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sos_always_forces_high_frequency_even_on_low_battery() {
        let p = select_radio_profile(5, false, 30, true, -1);
        assert_eq!(p.mode, PowerMode::HighFreqTactical);
        assert_eq!(p.gps_interval_ms, 1_000);
        assert!(p.mesh_relay_enabled);
        assert!(p.wake_lock_recommended);
    }

    #[test]
    fn low_battery_safe_zone_uses_low_frequency_eco() {
        let p = select_radio_profile(18, false, 40, false, -1);
        assert_eq!(p.mode, PowerMode::LowFreqEco);
        assert_eq!(p.gps_interval_ms, 20_000);
        assert_eq!(p.ble_duty_pct, 10);
    }

    #[test]
    fn surge_zone_ramps_to_high_frequency() {
        let p = select_radio_profile(82, false, 91, false, -1);
        assert_eq!(p.mode, PowerMode::HighFreqTactical);
    }

    #[test]
    fn haversine_matches_known_venue_span() {
        let d = haversine_meters(19.0760, 72.8777, 19.0770, 72.8777);
        assert!(d > 108.0 && d < 114.0);
    }

    #[test]
    fn kalman_weights_accurate_gnss_over_multipath_spikes() {
        let noisy = kalman_blend(19.0760, 19.0800, 90.0);
        let accurate = kalman_blend(19.0760, 19.0800, 3.0);
        assert!(accurate > noisy);
    }

    #[test]
    fn corridor_penalizes_surge_zones_when_avoid_crowds_active() {
        let calm = corridor_cost(100.0, 40, 0, true);
        let surge = corridor_cost(100.0, 92, 1, true);
        assert!(surge > calm * 10.0);
    }

    #[test]
    fn barometric_altitude_matches_pressure_drop() {
        let alt = barometric_altitude_meters(1001.25, 1013.25);
        assert!(alt > 90.0 && alt < 115.0);
    }

    #[test]
    fn crush_eta_calculates_or_reports_safe() {
        assert_eq!(crowd_crush_eta_minutes(90, 85, 10_000, 100, 50), 0);
        assert_eq!(crowd_crush_eta_minutes(70, 85, 10_000, 100, 120), -1);
        assert_eq!(crowd_crush_eta_minutes(75, 85, 10_000, 200, 100), 10);
    }
}
