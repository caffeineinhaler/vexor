#ifndef VEXOR_CORE_H
#define VEXOR_CORE_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/**
 * 0 = LowFreqEco (15-30s GPS, passive BLE/NFC)
 * 1 = Balanced (5s GPS, HF NFC + BLE)
 * 2 = HighFreqTactical (1Hz L1+L5 GNSS, UHF RAIN + UWB + Mesh Relay)
 */
int32_t vexor_select_power_mode(
    int32_t battery_pct,
    int32_t is_charging,
    int32_t zone_density_pct,
    int32_t sos_active,
    int32_t manual_mode
);

double vexor_haversine_meters(double lat1, double lng1, double lat2, double lng2);

int32_t vexor_crush_eta_minutes(
    int32_t density_pct,
    int32_t threshold_pct,
    int32_t capacity,
    int32_t inflow_per_min,
    int32_t outflow_per_min
);

#ifdef __cplusplus
}
#endif

#endif /* VEXOR_CORE_H */
