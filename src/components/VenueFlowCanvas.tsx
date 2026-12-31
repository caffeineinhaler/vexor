import { useEffect, useMemo, useRef } from 'react';
import { Compass, ShieldAlert } from 'lucide-react';
import { VENUE_EDGES, VENUE_NODES } from '../engines/routing';
import type { ComputedContext } from '../state/VexorStore';
import type { AppState } from '../types/vexor';

interface VenueFlowCanvasProps {
  state: AppState;
  ctx: ComputedContext;
  interactive?: boolean;
  compact?: boolean;
  onMoveGps?: (xPct: number, yPct: number) => void;
  onSelectZone?: (zoneId: string) => void;
}

interface Particle {
  edgeIdx: number;
  t: number;
  speed: number;
  jitter: number;
}

export function VenueFlowCanvas({
  state,
  ctx,
  interactive = true,
  compact = false,
  onMoveGps,
  onSelectZone
}: VenueFlowCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nodeMap = useMemo(() => new Map(VENUE_NODES.map((n) => [n.id, n])), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const particles: Particle[] = Array.from({ length: 72 }, (_, idx) => ({
      edgeIdx: idx % VENUE_EDGES.length,
      t: Math.random(),
      speed: 0.0022 + Math.random() * 0.0028,
      jitter: (Math.random() - 0.5) * 6
    }));

    let rafId = 0;
    const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const draw = (timeMs: number) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(300, Math.round(rect.width * dpr));
      const h = Math.max(180, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      context.clearRect(0, 0, w, h);

      const px = (xPct: number) => (xPct / 100) * w;
      const py = (yPct: number) => (yPct / 100) * h;

      // Grid lines
      context.strokeStyle = 'rgba(128, 146, 178, 0.09)';
      context.lineWidth = 1 * dpr;
      for (let i = 10; i < 100; i += 10) {
        context.beginPath();
        context.moveTo(px(i), 0);
        context.lineTo(px(i), h);
        context.stroke();
        context.beginPath();
        context.moveTo(0, py(i));
        context.lineTo(w, py(i));
        context.stroke();
      }

      // Thermal zone halos
      for (const z of state.zones) {
        const cx = px(z.x);
        const cy = py(z.y);
        const r = Math.max(28, (z.radiusMeters / (state.venueAnchor.widthMeters || 520)) * w * 1.15);
        const grad = context.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
        const color =
          z.density >= 85
            ? 'rgba(255, 69, 58, 0.34)'
            : z.density >= 65
              ? 'rgba(255, 159, 10, 0.25)'
              : 'rgba(0, 245, 212, 0.18)';
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        context.fillStyle = grad;
        context.beginPath();
        context.arc(cx, cy, r, 0, Math.PI * 2);
        context.fill();
      }

      // Base corridors
      context.strokeStyle = 'rgba(148, 163, 184, 0.24)';
      context.lineWidth = 2 * dpr;
      for (const [aId, bId] of VENUE_EDGES) {
        const a = nodeMap.get(aId);
        const b = nodeMap.get(bId);
        if (!a || !b) continue;
        context.beginPath();
        context.moveTo(px(a.x), py(a.y));
        context.lineTo(px(b.x), py(b.y));
        context.stroke();
      }

      // Animated crowd flow particles
      for (const p of particles) {
        if (!reduceMotion) {
          p.t = (p.t + p.speed * (state.scenario === 'evacuation' ? 2.1 : 1.0)) % 1;
        }
        const [aId, bId] = VENUE_EDGES[p.edgeIdx];
        const a = nodeMap.get(aId);
        const b = nodeMap.get(bId);
        if (!a || !b) continue;
        const x = px(a.x + (b.x - a.x) * p.t) + p.jitter * dpr;
        const y = py(a.y + (b.y - a.y) * p.t) + p.jitter * dpr;
        context.fillStyle = state.scenario === 'evacuation' ? 'rgba(48, 209, 88, 0.85)' : 'rgba(100, 210, 255, 0.72)';
        context.beginPath();
        context.arc(x, y, 2.2 * dpr, 0, Math.PI * 2);
        context.fill();
      }

      // Active Dijkstra safe evacuation route
      if (ctx.route && ctx.route.pathXY.length > 1) {
        context.save();
        context.strokeStyle = '#30D158';
        context.lineWidth = 4 * dpr;
        context.shadowColor = 'rgba(48, 209, 88, 0.65)';
        context.shadowBlur = 12 * dpr;
        context.setLineDash([10 * dpr, 7 * dpr]);
        context.lineDashOffset = reduceMotion ? 0 : -(timeMs * 0.03 * dpr);
        context.beginPath();
        ctx.route.pathXY.forEach((pt, idx) => {
          if (idx === 0) context.moveTo(px(pt.x), py(pt.y));
          else context.lineTo(px(pt.x), py(pt.y));
        });
        context.stroke();
        context.restore();
      }

      // User GPS Beacon + pulsing ring
      const ux = px(state.gps.x);
      const uy = py(state.gps.y);
      const pulse = reduceMotion ? 14 * dpr : (10 + Math.sin(timeMs * 0.006) * 5) * dpr;
      context.strokeStyle = state.sosActive ? 'rgba(255, 69, 58, 0.75)' : 'rgba(10, 132, 255, 0.65)';
      context.lineWidth = 2 * dpr;
      context.beginPath();
      context.arc(ux, uy, pulse, 0, Math.PI * 2);
      context.stroke();

      context.fillStyle = state.sosActive ? '#FF453A' : '#0A84FF';
      context.beginPath();
      context.arc(ux, uy, 6 * dpr, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#FFFFFF';
      context.lineWidth = 2 * dpr;
      context.stroke();

      if (!reduceMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [state.zones, state.gps.x, state.gps.y, state.scenario, state.sosActive, state.venueAnchor.widthMeters, ctx.route, nodeMap]);

  const handleCanvasClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!interactive || !onMoveGps || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const xPct = ((event.clientX - rect.left) / rect.width) * 100;
    const yPct = ((event.clientY - rect.top) / rect.height) * 100;
    onMoveGps(xPct, yPct);
  };

  return (
    <div className={`venue-stage ${compact ? 'venue-stage-compact' : ''}`} role="region" aria-label="Live venue flow and safe evacuation tactical map">
      <div className="venue-hud-top">
        <span className="pill-telemetry">
          <Compass size={14} aria-hidden="true" />
          <span>{ctx.zoneMatch.zone?.name || 'Venue Grounds'}</span>
          <span className="mono">{state.gps.lat.toFixed(4)}, {state.gps.lng.toFixed(4)}</span>
        </span>
        {ctx.route && (
          <span className="pill-route">
            Route to {ctx.route.targetNode.label} · {ctx.route.distanceMeters} m ({ctx.route.etaLabel})
          </span>
        )}
      </div>

      <canvas
        ref={canvasRef}
        className={`venue-canvas ${interactive ? 'is-interactive' : ''}`}
        onClick={handleCanvasClick}
      />

      <div className="venue-overlay-nodes" aria-label="Accessible venue zones and gates">
        {state.zones.map((z) => {
          const isSelected = state.selectedZoneId === z.id;
          const tone = z.density >= 85 ? 'critical' : z.density >= 65 ? 'warn' : 'safe';
          return (
            <button
              key={z.id}
              type="button"
              className={`zone-chip tone-${tone} ${isSelected ? 'is-selected' : ''}`}
              style={{ left: `${z.x}%`, top: `${z.y}%` }}
              onClick={() => onSelectZone?.(z.id)}
              aria-label={`${z.name}: ${z.density}% density`}
            >
              <span className="zone-chip-name">{z.name}</span>
              <span className="zone-chip-pct mono">{z.density}%</span>
            </button>
          );
        })}

        {state.gates.map((g) => (
          <div
            key={g.id}
            className={`gate-badge gate-${g.state.toLowerCase().replace(/\s+/g, '-')}`}
            style={{
              left: `${Math.max(12, Math.min(88, g.x))}%`,
              top: `${Math.max(11, Math.min(91, g.y))}%`
            }}
          >
            <span>{g.id}</span>
            <span className="gate-state-tag">{g.state === 'Hold Entry' ? 'Hold' : g.state}</span>
          </div>
        ))}

        {state.incidents
          .filter((inc) => inc.status !== 'Closed')
          .slice(0, 4)
          .map((inc) => (
            <div
              key={inc.id}
              className="incident-pin"
              style={{ left: `${inc.x}%`, top: `${inc.y}%` }}
              title={`${inc.id}: ${inc.type}`}
            >
              <ShieldAlert size={13} aria-hidden="true" />
            </div>
          ))}
      </div>
    </div>
  );
}
