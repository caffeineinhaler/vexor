import type { MeshPacket, VenueAnchor } from '../types/vexor';

const CHANNEL_NAME = 'vexor-mesh-v1';

export class MeshRelayBus {
  private seenIds = new Set<string>();
  private onPacket?: (packet: MeshPacket) => void;
  private channel: BroadcastChannel | null = null;

  constructor(onPacket?: (packet: MeshPacket) => void) {
    this.onPacket = onPacket;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = (event: MessageEvent<MeshPacket>) => {
          this.receive(event.data);
        };
      } catch {
        this.channel = null;
      }
    }
  }

  createPacket({ kind = 'SOS', zone = 'Venue', payload = '', originTag = 'VX-NODE' }): MeshPacket {
    return {
      id: `PKT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      kind,
      zone,
      payload,
      originTag,
      hops: 1,
      maxHops: 5,
      transport: this.channel ? 'Broadcast Mesh Bridge' : 'Local Store-and-Forward',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
    };
  }

  broadcast(packetData: Partial<MeshPacket> & { kind?: string; zone?: string; payload?: string; originTag?: string }): MeshPacket {
    const pkt = packetData.id ? (packetData as MeshPacket) : this.createPacket(packetData);
    this.seenIds.add(pkt.id);
    try {
      this.channel?.postMessage(pkt);
    } catch {
      // Safe fallback
    }
    return pkt;
  }

  receive(pkt?: Partial<MeshPacket> | null): boolean {
    if (!pkt || !pkt.id || this.seenIds.has(pkt.id)) return false;
    if ((pkt.hops || 0) >= (pkt.maxHops || 5)) return false;
    this.seenIds.add(pkt.id);
    const forwarded: MeshPacket = { ...(pkt as MeshPacket), hops: (pkt.hops || 1) + 1 };
    this.onPacket?.(forwarded);
    return true;
  }

  destroy(): void {
    try {
      this.channel?.close();
    } catch {
      // Ignore cleanup
    }
  }
}

export function computeDeadReckoningDelta(
  headingDeg: number,
  strideMeters = 4,
  anchor: Pick<VenueAnchor, 'widthMeters' | 'heightMeters'> = { widthMeters: 520, heightMeters: 360 }
) {
  const rad = ((Number(headingDeg) || 0) * Math.PI) / 180;
  const dxMeters = Math.sin(rad) * strideMeters;
  const dyMeters = Math.cos(rad) * strideMeters;
  return {
    dxPct: (dxMeters / (anchor.widthMeters || 520)) * 100,
    dyPct: -(dyMeters / (anchor.heightMeters || 360)) * 100
  };
}
