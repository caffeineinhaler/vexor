package com.vexor.app.ui.components

import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vexor.app.engine.VexorEngines
import com.vexor.app.model.GateState
import com.vexor.app.model.VenueUiState
import com.vexor.app.ui.theme.*
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun VenueTacticalMap(
    state: VenueUiState,
    onTapLocation: (Float, Float) -> Unit,
    modifier: Modifier = Modifier
) {
    val infinite = rememberInfiniteTransition(label = "mapPulse")
    val pulse by infinite.animateFloat(
        initialValue = 14f,
        targetValue = 36f,
        animationSpec = infiniteRepeatable(tween(1300, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "pulseRadius"
    )
    val dashOffset by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 40f,
        animationSpec = infiniteRepeatable(tween(900, easing = LinearEasing), RepeatMode.Restart),
        label = "routeDash"
    )

    val nodeById = VexorEngines.VENUE_NODES.associateBy { it.id }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(290.dp)
            .clip(RoundedCornerShape(18.dp))
            .background(
                Brush.radialGradient(
                    colors = listOf(Color(0xFF13203A), Color(0xFF090C14))
                )
            )
            .border(1.dp, VexorBorder, RoundedCornerShape(18.dp))
    ) {
        Canvas(
            modifier = Modifier
                .fillMaxSize()
                .pointerInput(Unit) {
                    detectTapGestures { offset ->
                        val xPct = ((offset.x / size.width) * 100f).coerceIn(4f, 96f)
                        val yPct = ((offset.y / size.height) * 100f).coerceIn(4f, 96f)
                        onTapLocation(xPct, yPct)
                    }
                }
        ) {
            val w = size.width
            val h = size.height
            fun px(x: Float) = (x / 100f) * w
            fun py(y: Float) = (y / 100f) * h

            // Coordinate Grid
            for (i in 10 until 100 step 15) {
                drawLine(Color(0x1494A3B8), Offset(px(i.toFloat()), 0f), Offset(px(i.toFloat()), h), strokeWidth = 1.5f)
                drawLine(Color(0x1494A3B8), Offset(0f, py(i.toFloat())), Offset(w, py(i.toFloat())), strokeWidth = 1.5f)
            }

            // Thermal Crowd Saturation Halos
            for (z in state.zones) {
                val center = Offset(px(z.x), py(z.y))
                val r = ((z.radiusMeters / state.anchor.widthMeters).toFloat() * w * 1.15f).coerceAtLeast(36f)
                val tone = when {
                    z.density >= 85 -> Color(0x55FF453A)
                    z.density >= 65 -> Color(0x40FF9F0A)
                    else -> Color(0x3000F5D4)
                }
                drawCircle(
                    brush = Brush.radialGradient(listOf(tone, Color.Transparent), center = center, radius = r),
                    radius = r,
                    center = center
                )
            }

            // Walkable Corridor Topology
            for ((aId, bId) in VexorEngines.VENUE_EDGES) {
                val a = nodeById[aId] ?: continue
                val b = nodeById[bId] ?: continue
                drawLine(Color(0x3894A3B8), Offset(px(a.x), py(a.y)), Offset(px(b.x), py(b.y)), strokeWidth = 3f)
            }

            // Animated Dijkstra Evacuation Vector
            val route = state.activeRoute
            if (route != null && route.pathXY.size > 1) {
                val routePath = Path().apply {
                    route.pathXY.forEachIndexed { idx, pt ->
                        val p = Offset(px(pt.first), py(pt.second))
                        if (idx == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y)
                    }
                }
                drawPath(
                    path = routePath,
                    color = VexorGreen,
                    style = Stroke(
                        width = 8f,
                        cap = StrokeCap.Round,
                        join = StrokeJoin.Round,
                        pathEffect = PathEffect.dashPathEffect(floatArrayOf(22f, 16f), phase = -dashOffset)
                    )
                )
            }

            // Gates
            for (g in state.gates) {
                val gateColor = when (g.state) {
                    GateState.CLOSED -> VexorCrimson
                    GateState.HOLD_ENTRY -> VexorAmber
                    GateState.OPEN -> VexorMint
                }
                drawCircle(gateColor, radius = 9f, center = Offset(px(g.x), py(g.y)))
            }

            // Active Incidents
            for (inc in state.incidents.filter { it.status != "Closed" }) {
                drawCircle(VexorCrimson, radius = 11f, center = Offset(px(inc.x), py(inc.y)), style = Stroke(width = 3.5f))
            }

            // Compass Direction Beam + User GNSS Beacon
            val userCenter = Offset(px(state.gpsX), py(state.gpsY))
            val azRad = Math.toRadians(state.sensors.azimuthDeg.toDouble())
            val coneEnd = Offset(
                userCenter.x + (sin(azRad) * 44.0).toFloat(),
                userCenter.y - (cos(azRad) * 44.0).toFloat()
            )
            drawLine(Color(0x9900F5D4), userCenter, coneEnd, strokeWidth = 4f, cap = StrokeCap.Round)

            val beaconColor = if (state.sosActive) VexorCrimson else VexorCobalt
            drawCircle(beaconColor.copy(alpha = 0.25f), radius = pulse, center = userCenter)
            drawCircle(beaconColor, radius = 12f, center = userCenter)
            drawCircle(Color.White, radius = 12f, center = userCenter, style = Stroke(width = 3.5f))
        }

        // Floating Telemetry HUD inside map
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.Top
        ) {
            Surface(
                color = Color(0xCC070A12),
                shape = RoundedCornerShape(999.dp),
                border = androidx.compose.foundation.BorderStroke(1.dp, VexorBorder)
            ) {
                Text(
                    text = "${state.currentZoneName} (${state.currentZoneDensity}%)",
                    color = Color.White,
                    fontSize = 11.sp,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                )
            }

            state.activeRoute?.let { r ->
                Surface(
                    color = Color(0xCC091D12),
                    shape = RoundedCornerShape(999.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, VexorGreen.copy(alpha = 0.5f))
                ) {
                    Text(
                        text = "${r.targetNode.label} · ${r.distanceMeters}m (${r.etaLabel})",
                        color = Color(0xFF86EFAC),
                        fontSize = 11.sp,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                    )
                }
            }
        }
    }
}
