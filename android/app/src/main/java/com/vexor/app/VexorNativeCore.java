package com.vexor.app;

/**
 * JNI interface to the zero-GC Rust native core (core/vexor-core).
 * Gracefully falls back to pure Java math if the native .so is not bundled.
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
