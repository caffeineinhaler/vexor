package com.vexor.app.ui.components

import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import com.google.zxing.BinaryBitmap
import com.google.zxing.MultiFormatReader
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.vexor.app.ui.theme.VexorSurfaceElevated
import java.util.concurrent.Executors

@Composable
fun CameraQrScannerCard(
    hasCameraPermission: Boolean,
    onCodeDecoded: (String) -> Unit,
    onRequestPermission: () -> Unit,
    onClose: () -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var errorMsg by remember { mutableStateOf<String?>(null) }

    Card(
        colors = CardDefaults.cardColors(containerColor = VexorSurfaceElevated),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("CameraX Native QR Scanner", style = MaterialTheme.typography.titleMedium)
                TextButton(onClick = onClose) { Text("Close") }
            }

            if (!hasCameraPermission) {
                Text("Camera permission is needed to decode wristband QR passes.", style = MaterialTheme.typography.bodySmall)
                Button(onClick = onRequestPermission) { Text("Grant Camera Permission") }
            } else {
                val analysisExecutor = remember { Executors.newSingleThreadExecutor() }
                DisposableEffect(Unit) {
                    onDispose { analysisExecutor.shutdown() }
                }

                AndroidView(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(230.dp)
                        .clip(RoundedCornerShape(12.dp)),
                    factory = { ctx ->
                        val previewView = PreviewView(ctx)
                        val providerFuture = ProcessCameraProvider.getInstance(ctx)
                        providerFuture.addListener({
                            try {
                                val provider = providerFuture.get()
                                val preview = Preview.Builder().build().apply {
                                    setSurfaceProvider(previewView.surfaceProvider)
                                }
                                val reader = MultiFormatReader()
                                val analyzer = ImageAnalysis.Builder()
                                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                                    .build()
                                    .also { analysis ->
                                        analysis.setAnalyzer(analysisExecutor) { image ->
                                            try {
                                                val plane = image.planes.firstOrNull()
                                                if (plane != null) {
                                                    val buffer = plane.buffer
                                                    val bytes = ByteArray(buffer.remaining())
                                                    buffer.get(bytes)
                                                    val source = PlanarYUVLuminanceSource(
                                                        bytes,
                                                        plane.rowStride,
                                                        image.height,
                                                        0,
                                                        0,
                                                        image.width,
                                                        image.height,
                                                        false
                                                    )
                                                    val result = runCatching {
                                                        reader.decodeWithState(BinaryBitmap(HybridBinarizer(source)))
                                                    }.getOrNull()
                                                    if (result != null && result.text.isNotBlank()) {
                                                        val raw = result.text.split("|").firstOrNull().orEmpty()
                                                        ContextCompat.getMainExecutor(ctx).execute {
                                                            onCodeDecoded(raw)
                                                        }
                                                    }
                                                }
                                            } finally {
                                                reader.reset()
                                                image.close()
                                            }
                                        }
                                    }
                                provider.unbindAll()
                                provider.bindToLifecycle(lifecycleOwner, CameraSelector.DEFAULT_BACK_CAMERA, preview, analyzer)
                            } catch (e: Exception) {
                                errorMsg = e.localizedMessage ?: "Camera unavailable"
                            }
                        }, ContextCompat.getMainExecutor(ctx))
                        previewView
                    }
                )
                errorMsg?.let {
                    Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}
