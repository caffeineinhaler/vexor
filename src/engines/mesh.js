/**
 * Zero-Cell Disaster-Resilient Mesh Relay & Inertial Dead-Reckoning Fallback.
 * Relays SOS & Evacuation packets across nearby devices/tabs via BroadcastChannel
 * (or Native BLE Mesh / MultipeerConnectivity / Nearby Connections) when cellular drops.
 */

const CHANNEL_NAME = 'vexor-mesh-v1';

export class MeshRelayBus {
  constructor(onPacket) {
    this.seenIds = new Set();
    this.onPacket = onPacket;
    this.channel = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = (event) => {
          this.receive(event.data);
        };
      } catch {
        this.channel = null;
      }
    }
  }

  createPacket({ kind = 'SOS', zone = 'Venue', payload = '', originTag = 'VX-NODE' }) {
    return {
      id: `PKT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      kind,
      zone,
      payload,
      originTag,
      hops: 1,
      maxHops: 5,
      transport: this.channel ? 'BLE/P2P Mesh Bridge' : 'Local Store-and-Forward',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
    };
  }

  broadcast(packetData) {
    const pkt = packetData.id ? packetData : this.createPacket(packetData);
    this.seenIds.add(pkt.id);
    try {
      this.channel?.postMessage(pkt);
      if (typeof window !== 'undefined') {
        window.VexorNativeBridge?.relayMeshPacket?.(JSON.stringify(pkt));
        window.webkit?.messageHandlers?.vexorNative?.postMessage?.({
          action: 'relayMeshPacket',
          packet: pkt
        });
      }
    } catch {
      // Safe fallback when channel or native bridge unavailable
    }
    return pkt;
  }

  receive(pkt) {
    if (!pkt || !pkt.id || this.seenIds.has(pkt.id)) return false;
    if ((pkt.hops || 0) >= (pkt.maxHops || 5)) return false;
    this.seenIds.add(pkt.id);
    const forwarded = { ...pkt, hops: (pkt.hops || 1) + 1 };
    this.onPacket?.(forwarded);
    return true;
  }

  destroy() {
    try {
      this.channel?.close();
    } catch {
      // Ignore cleanup
    }
  }
}

/**
 * Convert dead-reckoning direction step into venue XY delta (used when GPS fades indoors).
 */
export function computeDeadReckoningDelta(headingDeg, strideMeters = 4, anchor = { widthMeters: 520, heightMeters: 360 }) {
  const rad = ((Number(headingDeg) || 0) * Math.PI) / 180;
  const dxMeters = Math.sin(rad) * strideMeters;
  const dyMeters = Math.cos(rad) * strideMeters;
  return {
    dxPct: (dxMeters / (anchor.widthMeters || 520)) * 100,
    dyPct: -(dyMeters / (anchor.heightMeters || 360)) * 100
  };
}
