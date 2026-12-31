//! Vexor Core — Zero-allocation, battery-optimal geodesy, adaptive RF/frequency
//! state machine, and crowd-crush telemetry shared across Android, iOS, and Web.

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

// ---- C-ABI FFI Exports for Android JNI & iOS Swift ----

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
    fn crush_eta_calculates_or_reports_safe() {
        assert_eq!(crowd_crush_eta_minutes(90, 85, 10_000, 100, 50), 0);
        assert_eq!(crowd_crush_eta_minutes(70, 85, 10_000, 100, 120), -1);
        assert_eq!(crowd_crush_eta_minutes(75, 85, 10_000, 200, 100), 10);
    }
}
