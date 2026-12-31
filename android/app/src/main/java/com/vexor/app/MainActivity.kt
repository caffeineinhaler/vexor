package com.vexor.app

import android.Manifest
import android.os.Build
import android.os.Bundle
import android.view.KeyEvent
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Sensors
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vexor.app.model.MainTab
import com.vexor.app.ui.screens.CommandScreen
import com.vexor.app.ui.screens.HardwareLabScreen
import com.vexor.app.ui.screens.ScannerScreen
import com.vexor.app.ui.screens.ShieldScreen
import com.vexor.app.ui.theme.*
import com.vexor.app.viewmodel.VexorViewModel

class MainActivity : ComponentActivity() {

    private val viewModel: VexorViewModel by viewModels()

    // USB/Bluetooth HID keyboard-wedge RFID scanner buffer
    private val hidBuffer = StringBuilder()
    private var lastHidKeyAt = 0L

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        viewModel.hardware.startForegroundHardware(this)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        requestRuntimePermissions()

        setContent {
            VexorTheme {
                val state by viewModel.uiState.collectAsState()
                val snackbarHostState = remember { SnackbarHostState() }

                LaunchedEffect(state.toastBanner) {
                    state.toastBanner?.let { msg ->
                        snackbarHostState.showSnackbar(msg)
                        viewModel.clearToast()
                    }
                }

                Scaffold(
                    containerColor = VexorVoid,
                    snackbarHost = { SnackbarHost(snackbarHostState) },
                    topBar = {
                        Surface(color = VexorSurface, tonalElevation = 2.dp) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .statusBarsPadding()
                                    .padding(horizontal = 16.dp, vertical = 12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text("VEXOR", style = MaterialTheme.typography.headlineSmall, color = VexorMint)
                                Text(
                                    "${state.activePowerMode.label} · ${state.sensors.batteryPct}%",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = if (state.sosActive) VexorCrimson else VexorTextMuted
                                )
                            }
                        }
                    },
                    bottomBar = {
                        NavigationBar(containerColor = VexorSurface) {
                            NavigationBarItem(
                                selected = state.activeTab == MainTab.SHIELD,
                                onClick = { viewModel.selectTab(MainTab.SHIELD) },
                                icon = { Icon(Icons.Default.Shield, contentDescription = null) },
                                label = { Text(MainTab.SHIELD.title) }
                            )
                            NavigationBarItem(
                                selected = state.activeTab == MainTab.SCANNER,
                                onClick = { viewModel.selectTab(MainTab.SCANNER) },
                                icon = { Icon(Icons.Default.QrCodeScanner, contentDescription = null) },
                                label = { Text(MainTab.SCANNER.title) }
                            )
                            NavigationBarItem(
                                selected = state.activeTab == MainTab.COMMAND,
                                onClick = { viewModel.selectTab(MainTab.COMMAND) },
                                icon = { Icon(Icons.Default.Dashboard, contentDescription = null) },
                                label = { Text(MainTab.COMMAND.title) }
                            )
                            NavigationBarItem(
                                selected = state.activeTab == MainTab.RADIOS,
                                onClick = { viewModel.selectTab(MainTab.RADIOS) },
                                icon = { Icon(Icons.Default.Sensors, contentDescription = null) },
                                label = { Text(MainTab.RADIOS.title) }
                            )
                        }
                    }
                ) { padding ->
                    Box(modifier = Modifier.fillMaxSize().padding(padding)) {
                        when (state.activeTab) {
                            MainTab.SHIELD -> ShieldScreen(state, viewModel)
                            MainTab.SCANNER -> ScannerScreen(state, viewModel, onRequestCameraPermission = { requestRuntimePermissions() })
                            MainTab.COMMAND -> CommandScreen(state, viewModel)
                            MainTab.RADIOS -> HardwareLabScreen(state, viewModel, onRequestLocationPermission = { requestRuntimePermissions() })
                        }
                    }
                }
            }
        }
    }

    private fun requestRuntimePermissions() {
        val list = mutableListOf(
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION,
            Manifest.permission.CAMERA
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            list.add(Manifest.permission.BLUETOOTH_ADVERTISE)
            list.add(Manifest.permission.BLUETOOTH_SCAN)
            list.add(Manifest.permission.BLUETOOTH_CONNECT)
        }
        permissionLauncher.launch(list.toTypedArray())
    }

    override fun onResume() {
        super.onResume()
        viewModel.hardware.startForegroundHardware(this)
    }

    override fun onPause() {
        super.onPause()
        viewModel.hardware.stopForegroundHardware(this)
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        // Capture high-speed USB/Bluetooth HID RFID wedge scanner input when active on Scanner tab
        if (event.action == KeyEvent.ACTION_DOWN && event.deviceId > 0) {
            val now = System.currentTimeMillis()
            if (now - lastHidKeyAt > 90L) {
                hidBuffer.clear()
            }
            lastHidKeyAt = now

            if (event.keyCode == KeyEvent.KEYCODE_ENTER && hidBuffer.length >= 6 && currentFocus == null) {
                val scanned = hidBuffer.toString()
                hidBuffer.clear()
                viewModel.selectTab(MainTab.SCANNER)
                viewModel.processGateScan(scanned)
                return true
            }
            val ch = event.unicodeChar
            if (ch >= 32 && ch <= 126 && currentFocus == null) {
                hidBuffer.append(ch.toChar())
            }
        }
        return super.dispatchKeyEvent(event)
    }
}
