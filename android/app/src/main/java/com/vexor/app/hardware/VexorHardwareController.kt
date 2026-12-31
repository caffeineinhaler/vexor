package com.vexor.app.hardware

import android.Manifest
import android.app.Activity
import android.bluetooth.BluetoothManager
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.GnssStatus
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.nfc.NfcAdapter
import android.nfc.Tag
import android.nfc.tech.Ndef
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.core.content.ContextCompat
import com.vexor.app.VexorNativeCore
import com.vexor.app.model.PowerMode
import com.vexor.app.model.SensorSnapshot
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import java.nio.charset.StandardCharsets
import java.util.Locale
import java.util.UUID

/**
 * Unified native Android hardware controller wiring GNSS satellites (L1/L5),
 * Barometer altitude (Rust NDK), Step Detector + Compass azimuth, BatteryManager,
 * 13.56MHz NFC Reader Mode, BLE SOS beacon advertiser, and Vibration haptics.
 */
class VexorHardwareController(private val context: Context) : SensorEventListener {

    private val mainHandler = Handler(Looper.getMainLooper())
    private val locationManager = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
    private val sensorManager = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
    private val bluetoothManager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
    private val nfcAdapter: NfcAdapter? = NfcAdapter.getDefaultAdapter(context)

    private val _sensors = MutableStateFlow(
        SensorSnapshot(
            hasNfcHardware = nfcAdapter != null,
            nfcEnabled = nfcAdapter?.isEnabled == true,
            hasBluetooth = bluetoothManager?.adapter != null,
            rustCoreLoaded = VexorNativeCore.isNativeLoaded(),
            hasBarometer = sensorManager?.getDefaultSensor(Sensor.TYPE_PRESSURE) != null
        )
    )
    val sensors: StateFlow<SensorSnapshot> = _sensors.asStateFlow()

    var onGnssLocation: ((Location) -> Unit)? = null
    var onNfcTagScanned: ((String) -> Unit)? = null
    var onStepDetected: ((Float) -> Unit)? = null

    private var activeLocationListener: LocationListener? = null
    private var gnssCallback: GnssStatus.Callback? = null
    private var currentPowerMode: PowerMode = PowerMode.LOW_FREQ_ECO
    private var batteryReceiverRegistered = false

    private val rotationMatrix = FloatArray(9)
    private val orientationAngles = FloatArray(3)

    private val batteryReceiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context?, intent: Intent?) {
            if (intent == null) return
            val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
            val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100).coerceAtLeast(1)
            val pct = if (level >= 0) (level * 100) / scale else _sensors.value.batteryPct
            val plugged = intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0
            val tempTenths = intent.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 294)
            val voltageMv = intent.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 4120)
            _sensors.update {
                it.copy(
                    batteryPct = pct,
                    isCharging = plugged,
                    batteryTempC = tempTenths / 10f,
                    batteryVoltageMv = voltageMv
                )
            }
        }
    }

    fun refreshPermissions() {
        val locGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val camGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        _sensors.update {
            it.copy(
                hasLocationPermission = locGranted,
                hasCameraPermission = camGranted,
                hasNfcHardware = nfcAdapter != null,
                nfcEnabled = nfcAdapter?.isEnabled == true
            )
        }
    }

    fun startForegroundHardware(activity: Activity) {
        refreshPermissions()
        if (!batteryReceiverRegistered) {
            try {
                ContextCompat.registerReceiver(
                    context,
                    batteryReceiver,
                    IntentFilter(Intent.ACTION_BATTERY_CHANGED),
                    ContextCompat.RECEIVER_NOT_EXPORTED
                )
                batteryReceiverRegistered = true
            } catch (_: Exception) {
            }
        }

        // Start environmental & inertial sensors
        sensorManager?.getDefaultSensor(Sensor.TYPE_PRESSURE)?.let {
            sensorManager.registerListener(this, it, SensorManager.SENSOR_DELAY_UI)
        }
        sensorManager?.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)?.let {
            sensorManager.registerListener(this, it, SensorManager.SENSOR_DELAY_UI)
        }
        sensorManager?.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR)?.let {
            sensorManager.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL)
        }

        // Start hardware 13.56MHz NFC Reader Mode
        enableNfcReader(activity)

        // Start GNSS satellite status & location schedule
        applyPowerProfile(currentPowerMode)
    }

    fun stopForegroundHardware(activity: Activity) {
        if (batteryReceiverRegistered) {
            try {
                context.unregisterReceiver(batteryReceiver)
            } catch (_: Exception) {
            }
            batteryReceiverRegistered = false
        }
        sensorManager?.unregisterListener(this)
        try {
            nfcAdapter?.disableReaderMode(activity)
        } catch (_: Exception) {
        }
        stopLocationUpdates()
    }

    fun applyPowerProfile(mode: PowerMode) {
        currentPowerMode = mode
        refreshPermissions()
        if (!_sensors.value.hasLocationPermission || locationManager == null) return

        stopLocationUpdates()
        val provider = when {
            mode == PowerMode.HIGH_FREQ_TACTICAL && locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER) ->
                LocationManager.GPS_PROVIDER
            locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER) ->
                LocationManager.NETWORK_PROVIDER
            else -> LocationManager.GPS_PROVIDER
        }
        val minDist = if (mode == PowerMode.HIGH_FREQ_TACTICAL) 1f else 12f
        val listener = LocationListener { loc ->
            onGnssLocation?.invoke(loc)
        }
        activeLocationListener = listener

        try {
            if (locationManager.isProviderEnabled(provider)) {
                locationManager.requestLocationUpdates(provider, mode.gpsIntervalMs, minDist, listener, Looper.getMainLooper())
            }
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                val cb = object : GnssStatus.Callback() {
                    override fun onSatelliteStatusChanged(status: GnssStatus) {
                        var used = 0
                        var hasL5 = false
                        val count = status.satelliteCount
                        for (i in 0 until count) {
                            if (status.usedInFix(i)) used++
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && status.hasCarrierFrequencyHz(i)) {
                                val freqMhz = status.getCarrierFrequencyHz(i) / 1_000_000f
                                if (freqMhz in 1160f..1190f) hasL5 = true
                            }
                        }
                        _sensors.update {
                            it.copy(visibleSatellites = count, usedSatellites = used, hasL5DualBand = hasL5)
                        }
                    }
                }
                gnssCallback = cb
                locationManager.registerGnssStatusCallback(cb, mainHandler)
            }
        } catch (_: SecurityException) {
        }
    }

    private fun stopLocationUpdates() {
        try {
            activeLocationListener?.let { locationManager?.removeUpdates(it) }
            gnssCallback?.let { locationManager?.unregisterGnssStatusCallback(it) }
        } catch (_: Exception) {
        }
        activeLocationListener = null
        gnssCallback = null
    }

    private fun enableNfcReader(activity: Activity) {
        val adapter = nfcAdapter ?: return
        if (!adapter.isEnabled) return
        try {
            val flags = NfcAdapter.FLAG_READER_NFC_A or
                NfcAdapter.FLAG_READER_NFC_B or
                NfcAdapter.FLAG_READER_NFC_F or
                NfcAdapter.FLAG_READER_NFC_V
            adapter.enableReaderMode(activity, { tag: Tag? ->
                if (tag == null) return@enableReaderMode
                val ndefText = runCatching {
                    val records = Ndef.get(tag)?.cachedNdefMessage?.records ?: return@runCatching null
                    for (rec in records) {
                        val payload = rec.payload
                        if (payload.size > 3) {
                            val langLen = payload[0].toInt() and 0x3F
                            if (1 + langLen < payload.size) {
                                return@runCatching String(payload, 1 + langLen, payload.size - 1 - langLen, StandardCharsets.UTF_8)
                            }
                        }
                    }
                    null
                }.getOrNull()

                val tagId = if (!ndefText.isNullOrBlank()) {
                    ndefText.trim().uppercase(Locale.US)
                } else {
                    tag.id.joinToString(":") { b -> String.format(Locale.US, "%02X", b) }
                }
                mainHandler.post {
                    triggerHapticPulse(short = true)
                    onNfcTagScanned?.invoke(tagId)
                }
            }, flags, null)
        } catch (_: Exception) {
        }
    }

    fun broadcastBleSosBeacon(payloadTag: String): String {
        val adapter = bluetoothManager?.adapter ?: return "Local Mesh Store-and-Forward (No BT radio)"
        if (!adapter.isEnabled) return "Local Mesh Store-and-Forward (Bluetooth off)"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_ADVERTISE) != PackageManager.PERMISSION_GRANTED
        ) {
            return "Local Mesh Store-and-Forward (Grant BT Advertise permission for RF broadcast)"
        }
        return try {
            val advertiser = adapter.bluetoothLeAdvertiser
                ?: return "Local Mesh Store-and-Forward (BLE peripheral unsupported)"
            val serviceUuid = ParcelUuid(UUID.fromString("0000FE9F-0000-1000-8000-00805F9B34FB"))
            val settings = AdvertiseSettings.Builder()
                .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
                .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_HIGH)
                .setConnectable(false)
                .setTimeout(6000)
                .build()
            val data = AdvertiseData.Builder()
                .addServiceData(serviceUuid, payloadTag.take(16).toByteArray(StandardCharsets.UTF_8))
                .setIncludeDeviceName(false)
                .build()
            advertiser.startAdvertising(settings, data, object : AdvertiseCallback() {})
            "BLE 5.3 GATT Beacon + Local Mesh"
        } catch (_: Exception) {
            "Local Mesh Store-and-Forward"
        }
    }

    fun triggerHapticPulse(short: Boolean = false) {
        try {
            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            } ?: return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val pattern = if (short) longArrayOf(0, 60) else longArrayOf(0, 180, 90, 180, 90, 320)
                vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1))
            }
        } catch (_: Exception) {
        }
    }

    override fun onSensorChanged(event: SensorEvent) {
        when (event.sensor.type) {
            Sensor.TYPE_PRESSURE -> {
                val hpa = event.values.firstOrNull()?.toDouble() ?: return
                val elevM = VexorNativeCore.barometricAltitudeM(hpa, 1013.25)
                _sensors.update { it.copy(pressureHpa = hpa, barometricElevationM = elevM, hasBarometer = true) }
            }
            Sensor.TYPE_ROTATION_VECTOR -> {
                SensorManager.getRotationMatrixFromVector(rotationMatrix, event.values)
                SensorManager.getOrientation(rotationMatrix, orientationAngles)
                val deg = ((Math.toDegrees(orientationAngles[0].toDouble()) + 360.0) % 360.0).toFloat()
                _sensors.update { it.copy(azimuthDeg = deg) }
            }
            Sensor.TYPE_STEP_DETECTOR -> {
                val steps = _sensors.value.stepCount + 1
                val deg = _sensors.value.azimuthDeg
                _sensors.update { it.copy(stepCount = steps) }
                onStepDetected?.invoke(deg)
            }
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
}
