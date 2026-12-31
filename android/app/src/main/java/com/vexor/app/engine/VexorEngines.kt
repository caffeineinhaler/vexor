package com.vexor.app.engine

import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import com.google.zxing.BarcodeFormat
import com.google.zxing.qrcode.QRCodeWriter
import com.vexor.app.VexorNativeCore
import com.vexor.app.model.*
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.*

object VexorEngines {

    val VENUE_NODES = listOf(
        VenueNode("N-STAGE", "Main Stage Plaza", "zone", "Z-STAGE", null, 20f, 27f),
        VenueNode("N-FOOD", "Food & Hydration Court", "zone", "Z-FOOD", null, 77f, 27f),
        VenueNode("N-NORTH", "North Concourse", "zone", "Z-NORTH", null, 49f, 25f),
        VenueNode("N-CMD", "Central Command Hub", "command", "Z-CMD", null, 50f, 50f),
        VenueNode("N-VIP", "VIP Skydeck", "zone", "Z-VIP", null, 28f, 52f),
        VenueNode("N-MED1", "Medical Post Alpha", "medical", "Z-NORTH", null, 63f, 40f),
        VenueNode("N-MED2", "Medical Post Bravo", "medical", "Z-FOOD", null, 83f, 46f),
        VenueNode("N-WATER", "Hydration Station West", "water", "Z-VIP", null, 40f, 69f),
        VenueNode("G-GATEA", "Gate A (North Main)", "exit", "Z-NORTH", "G-A", 49f, 7f),
        VenueNode("G-GATEB", "Gate B (Stage West)", "exit", "Z-STAGE", "G-B", 7f, 42f),
        VenueNode("G-EAST", "East Relief Exit", "exit", "Z-FOOD", "G-EAST", 93f, 55f),
        VenueNode("G-WEST", "West Emergency Egress", "exit", "Z-WEST", "G-WEST", 18f, 92f),
        VenueNode("G-SOUTH", "South Transit Plaza", "exit", "Z-SOUTH", "G-SOUTH", 68f, 92f)
    )

    val VENUE_EDGES = listOf(
        "N-STAGE" to "N-NORTH",
        "N-STAGE" to "N-VIP",
        "N-STAGE" to "G-GATEB",
        "N-NORTH" to "G-GATEA",
        "N-NORTH" to "N-FOOD",
        "N-NORTH" to "N-CMD",
        "N-NORTH" to "N-MED1",
        "N-FOOD" to "N-MED1",
        "N-FOOD" to "N-MED2",
        "N-FOOD" to "G-EAST",
        "N-CMD" to "N-VIP",
        "N-CMD" to "N-MED1",
        "N-CMD" to "N-WATER",
        "N-CMD" to "G-SOUTH",
        "N-MED1" to "N-MED2",
        "N-MED2" to "G-EAST",
        "N-MED2" to "G-SOUTH",
        "N-VIP" to "G-GATEB",
        "N-VIP" to "N-WATER",
        "N-VIP" to "G-WEST",
        "N-WATER" to "G-WEST",
        "N-WATER" to "G-SOUTH",
        "G-GATEB" to "G-WEST"
    )

    fun nowTime(): String = SimpleDateFormat("HH:mm", Locale.US).format(Date())

    fun venueXYToLatLng(xPct: Float, yPct: Float, anchor: VenueAnchor): Pair<Double, Double> {
        val dx = ((xPct - 50f) / 100f) * anchor.widthMeters
        val dy = ((50f - yPct) / 100f) * anchor.heightMeters
        val metersPerDegLng = 111320.0 * max(0.1, cos(Math.toRadians(anchor.lat)))
        return Pair(anchor.lat + dy / 110574.0, anchor.lng + dx / metersPerDegLng)
    }

    fun projectToVenueXY(lat: Double, lng: Double, anchor: VenueAnchor): Pair<Float, Float> {
        val metersPerDegLng = 111320.0 * max(0.1, cos(Math.toRadians(anchor.lat)))
        val dx = (lng - anchor.lng) * metersPerDegLng
        val dy = (lat - anchor.lat) * 110574.0
        val rawX = 50.0 + (dx / anchor.widthMeters) * 100.0
        val rawY = 50.0 - (dy / anchor.heightMeters) * 100.0
        return Pair(rawX.toFloat().coerceIn(4f, 96f), rawY.toFloat().coerceIn(4f, 96f))
    }

    fun venueDistanceMeters(ax: Float, ay: Float, bx: Float, by: Float, anchor: VenueAnchor): Double {
        val dx = ((bx - ax) / 100.0) * anchor.widthMeters
        val dy = ((by - ay) / 100.0) * anchor.heightMeters
        return hypot(dx, dy)
    }

    fun detectZone(x: Float, y: Float, zones: List<VenueZone>, anchor: VenueAnchor): VenueZone? {
        var best: VenueZone? = null
        var bestDist = Double.MAX_VALUE
        var inside = false
        for (z in zones) {
            val d = venueDistanceMeters(x, y, z.x, z.y, anchor)
            val isIn = d <= z.radiusMeters
            if (isIn && (!inside || d < bestDist)) {
                best = z
                bestDist = d
                inside = true
            } else if (!inside && d < bestDist) {
                best = z
                bestDist = d
            }
        }
        return best
    }

    fun computeSafeRoute(
        startX: Float,
        startY: Float,
        goal: String,
        zones: List<VenueZone>,
        gates: List<VenueGate>,
        incidents: List<IncidentRecord>,
        anchor: VenueAnchor,
        avoidCrowds: Boolean
    ): RouteResult? {
        val zoneById = zones.associateBy { it.id }
        val gateById = gates.associateBy { it.id }
        val nodeById = VENUE_NODES.associateBy { it.id }

        val targets = VENUE_NODES.filter { node ->
            when {
                node.id == goal -> true
                node.kind != goal -> false
                node.gateId != null && gateById[node.gateId]?.state == GateState.CLOSED -> false
                else -> true
            }
        }
        if (targets.isEmpty()) return null

        data class Edge(val to: String, val cost: Double, val dist: Double)

        val adj = HashMap<String, MutableList<Edge>>()
        VENUE_NODES.forEach { adj[it.id] = mutableListOf() }

        fun costForZone(dist: Double, z: VenueZone?): Double {
            val density = z?.density ?: 0
            val activeInc = if (z == null) 0 else incidents.count {
                it.status != "Closed" && it.zone == z.name && (it.severity == "critical" || it.severity == "high")
            }
            return VexorNativeCore.corridorCost(dist, density, activeInc, avoidCrowds)
        }

        for ((aId, bId) in VENUE_EDGES) {
            val a = nodeById[aId] ?: continue
            val b = nodeById[bId] ?: continue
            val dist = max(10.0, venueDistanceMeters(a.x, a.y, b.x, b.y, anchor))
            val c = max(costForZone(dist, zoneById[a.zoneId]), costForZone(dist, zoneById[b.zoneId]))
            adj[aId]?.add(Edge(bId, c, dist))
            adj[bId]?.add(Edge(aId, c, dist))
        }

        val nearestStarts = VENUE_NODES
            .map { it to max(4.0, venueDistanceMeters(startX, startY, it.x, it.y, anchor)) }
            .sortedBy { it.second }
            .take(3)

        adj["__START__"] = mutableListOf()
        for ((node, dist) in nearestStarts) {
            adj["__START__"]?.add(Edge(node.id, costForZone(dist, zoneById[node.zoneId]), dist))
        }

        val distCost = mutableMapOf("__START__" to 0.0)
        val realMeters = mutableMapOf("__START__" to 0.0)
        val prev = mutableMapOf<String, String>()
        val visited = mutableSetOf<String>()
        val queue = mutableListOf("__START__")

        while (queue.isNotEmpty()) {
            queue.sortBy { distCost[it] ?: Double.MAX_VALUE }
            val u = queue.removeAt(0)
            if (!visited.add(u)) continue
            for (edge in adj[u].orEmpty()) {
                val alt = (distCost[u] ?: Double.MAX_VALUE) + edge.cost
                if (alt < (distCost[edge.to] ?: Double.MAX_VALUE)) {
                    distCost[edge.to] = alt
                    realMeters[edge.to] = (realMeters[u] ?: 0.0) + edge.dist
                    prev[edge.to] = u
                    queue.add(edge.to)
                }
            }
        }

        val bestTarget = targets.minByOrNull { distCost[it.id] ?: Double.MAX_VALUE } ?: return null
        val bestCost = distCost[bestTarget.id] ?: Double.MAX_VALUE
        if (!bestCost.isFinite() || bestCost == Double.MAX_VALUE) return null

        val pathNodes = mutableListOf<VenueNode>()
        var cur: String? = bestTarget.id
        while (cur != null && cur != "__START__") {
            nodeById[cur]?.let { pathNodes.add(0, it) }
            cur = prev[cur]
        }

        val totalM = max(10, (realMeters[bestTarget.id] ?: 0.0).roundToInt())
        val etaSec = max(15, (totalM / 1.25).roundToInt())
        val etaLabel = if (etaSec < 60) "${etaSec}s" else "${ceil(etaSec / 60.0).toInt()} min"

        return RouteResult(
            targetNode = bestTarget,
            pathXY = listOf(startX to startY) + pathNodes.map { it.x to it.y },
            steps = pathNodes.map { it.label },
            distanceMeters = totalM,
            etaLabel = etaLabel
        )
    }

    fun calculateZonePressure(zone: VenueZone, thresholdPct: Int = 85): ZonePressure {
        val headcount = ((zone.density / 100.0) * zone.capacity).roundToInt()
        val pplSqm = ((headcount.toDouble() / max(50, zone.areaSqm)) * 100.0).roundToInt() / 100.0
        val net = zone.inflowPerMin - zone.outflowPerMin
        val etaRaw = VexorNativeCore.crushEtaMinutes(zone.density, thresholdPct, zone.capacity, zone.inflowPerMin, zone.outflowPerMin)
        val eta: Int? = if (etaRaw < 0) null else etaRaw
        val level = when {
            zone.density >= thresholdPct || pplSqm >= 4.0 -> "Critical"
            zone.density >= thresholdPct - 15 || (eta != null && eta <= 12) -> "Watch"
            else -> "Normal"
        }
        return ZonePressure(headcount, pplSqm, net, eta, level)
    }

    data class ScanEvaluation(
        val outcome: ScanOutcome,
        val message: String,
        val attendee: AttendeeRecord?,
        val tag: String,
        val nextStatus: String? = null
    )

    fun evaluateWristbandScan(
        rawTag: String,
        attendees: List<AttendeeRecord>,
        gate: VenueGate?,
        direction: ScanDirection,
        overrideAntiPassback: Boolean
    ): ScanEvaluation {
        val tag = rawTag.trim().uppercase(Locale.US).replace("\\s+".toRegex(), "")
        if (tag.isEmpty()) return ScanEvaluation(ScanOutcome.DENIED, "Empty RFID/NFC tag.", null, "")

        val attendee = attendees.find {
            it.rfid.equals(tag, ignoreCase = true) ||
                it.nfcUid.equals(tag, ignoreCase = true) ||
                it.name.equals(tag, ignoreCase = true)
        } ?: return ScanEvaluation(
            ScanOutcome.DENIED,
            "Unregistered tag $tag. Send guest to accreditation desk.",
            null,
            tag
        )

        if (attendee.status == "Revoked") {
            return ScanEvaluation(
                ScanOutcome.DENIED,
                "SECURITY ALERT: ${attendee.rfid} is REVOKED / lost.",
                attendee,
                attendee.rfid
            )
        }

        if (gate != null && gate.requiredTier != "Any") {
            val allowed = when (gate.requiredTier) {
                "VIP" -> setOf("VIP", "All-Access", "Staff", "Medical")
                "Staff", "Medical" -> setOf("Staff", "Medical")
                else -> emptySet()
            }
            if (allowed.isNotEmpty() && attendee.tier !in allowed) {
                return ScanEvaluation(
                    ScanOutcome.DENIED,
                    "${attendee.name} (${attendee.tier}) lacks ${gate.requiredTier} clearance.",
                    attendee,
                    attendee.rfid
                )
            }
        }

        if (direction == ScanDirection.ENTRY && attendee.status == "Inside" && !overrideAntiPassback) {
            return ScanEvaluation(
                ScanOutcome.WARN,
                "Anti-passback: ${attendee.rfid} (${attendee.name}) is already Inside (${attendee.zone}).",
                attendee,
                attendee.rfid
            )
        }
        if (direction == ScanDirection.EXIT && attendee.status == "Exited" && !overrideAntiPassback) {
            return ScanEvaluation(
                ScanOutcome.WARN,
                "${attendee.rfid} (${attendee.name}) already exited.",
                attendee,
                attendee.rfid
            )
        }

        val next = if (direction == ScanDirection.EXIT) "Exited" else "Inside"
        return ScanEvaluation(
            ScanOutcome.APPROVED,
            "${if (direction == ScanDirection.EXIT) "Exit recorded" else "Entry granted"}: ${attendee.name} (${attendee.tier}).",
            attendee,
            attendee.rfid,
            next
        )
    }

    fun generateQrImageBitmap(payload: String, sizePx: Int = 360): ImageBitmap {
        val matrix = QRCodeWriter().encode(payload, BarcodeFormat.QR_CODE, sizePx, sizePx)
        val bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        for (x in 0 until sizePx) {
            for (y in 0 until sizePx) {
                bmp.setPixel(x, y, if (matrix.get(x, y)) AndroidColor.BLACK else AndroidColor.WHITE)
            }
        }
        return bmp.asImageBitmap()
    }
}
