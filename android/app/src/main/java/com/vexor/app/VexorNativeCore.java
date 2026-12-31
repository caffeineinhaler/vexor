package com.vexor.app;

/**
 * JNI bridge to the zero-GC Rust native core (core/vexor-core -> libvexor_core.so).
 * Gracefully falls back to pure-JVM math if running in an unlinked host environment.
 */
public final class VexorNativeCore {
    private static final boolean NATIVE_LOADED;

    static {
        boolean loaded = false;
        try {
            System.loadLibrary("vexor_core");
            loaded = true;
        } catch (UnsatisfiedLinkError ignored) {
            loaded = false;
        }
        NATIVE_LOADED = loaded;
    }

    private VexorNativeCore() {}

    public static boolean isNativeLoaded() {
        return NATIVE_LOADED;
    }

    private static native int nativeSelectPowerMode(
            int batteryPct, boolean isCharging, int zoneDensityPct, boolean sosActive, int manualMode);

    private static native double nativeHaversineMeters(
            double lat1, double lng1, double lat2, double lng2);

    private static native double nativeKalmanBlend(
            double prev, double measurement, double accuracyMeters);

    private static native double nativeCorridorCost(
            double distanceMeters, int zoneDensityPct, int activeCriticalIncidents, boolean avoidCrowds);

    private static native double nativeBarometricAltitudeM(
            double pressureHpa, double referenceHpa);

    private static native int nativeCrushEtaMinutes(
            int densityPct, int thresholdPct, int capacity, int inflowPerMin, int outflowPerMin);

    public static int selectPowerMode(
            int batteryPct, boolean isCharging, int zoneDensityPct, boolean sosActive, int manualMode) {
        if (NATIVE_LOADED) {
            return nativeSelectPowerMode(batteryPct, isCharging, zoneDensityPct, sosActive, manualMode);
        }
        if (sosActive || manualMode == 2 || zoneDensityPct >= 85) return 2;
        if (manualMode == 0 || (!isCharging && batteryPct <= 20)) return 0;
        if (zoneDensityPct < 60 && !isCharging && batteryPct <= 45) return 0;
        return (zoneDensityPct >= 65 || isCharging) ? 1 : 0;
    }

    public static double haversineMeters(double lat1, double lng1, double lat2, double lng2) {
        if (NATIVE_LOADED) {
            return nativeHaversineMeters(lat1, lng1, lat2, lng2);
        }
        double r = 6371000.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    public static double kalmanBlend(double prev, double measurement, double accuracyMeters) {
        if (NATIVE_LOADED) {
            return nativeKalmanBlend(prev, measurement, accuracyMeters);
        }
        if (!Double.isFinite(prev)) return Double.isFinite(measurement) ? measurement : 0.0;
        if (!Double.isFinite(measurement)) return prev;
        double acc = Math.max(1.5, Math.min(120.0, accuracyMeters));
        double variance = acc * acc;
        double gain = Math.max(0.08, Math.min(0.92, 16.0 / (16.0 + variance * 0.12)));
        return prev + gain * (measurement - prev);
    }

    public static double corridorCost(
            double distanceMeters, int zoneDensityPct, int activeCriticalIncidents, boolean avoidCrowds) {
        if (NATIVE_LOADED) {
            return nativeCorridorCost(distanceMeters, zoneDensityPct, activeCriticalIncidents, avoidCrowds);
        }
        double base = Math.max(4.0, distanceMeters);
        double mult = 1.0;
        if (zoneDensityPct >= 90) mult += avoidCrowds ? 7.5 : 2.5;
        else if (zoneDensityPct >= 80) mult += avoidCrowds ? 4.2 : 1.6;
        else if (zoneDensityPct >= 65) mult += avoidCrowds ? 1.8 : 1.2;
        if (activeCriticalIncidents > 0) mult += activeCriticalIncidents * (avoidCrowds ? 4.0 : 1.5);
        return base * mult;
    }

    public static double barometricAltitudeM(double pressureHpa, double referenceHpa) {
        if (NATIVE_LOADED) {
            return nativeBarometricAltitudeM(pressureHpa, referenceHpa);
        }
        if (pressureHpa <= 0 || referenceHpa <= 0) return 0.0;
        return 44330.0 * (1.0 - Math.pow(pressureHpa / referenceHpa, 0.1903));
    }

    public static int crushEtaMinutes(
            int densityPct, int thresholdPct, int capacity, int inflowPerMin, int outflowPerMin) {
        if (NATIVE_LOADED) {
            return nativeCrushEtaMinutes(densityPct, thresholdPct, capacity, inflowPerMin, outflowPerMin);
        }
        if (densityPct >= thresholdPct) return 0;
        int net = inflowPerMin - outflowPerMin;
        if (net <= 0 || capacity <= 0) return -1;
        double remaining = ((thresholdPct - densityPct) / 100.0) * capacity;
        return Math.max(1, (int) Math.round(remaining / net));
    }
}
