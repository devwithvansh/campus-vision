import React, { useEffect, useRef } from 'react';

interface Props {
  scene?: string;
  cameraName: string;
  seed?: number;
  compact?: boolean;
  className?: string;
}

const SCENE_PALETTES: Record<string, { sky: string; ground: string; road: string; accent: string; label: string }> = {
  gate_entry: { sky: '#182A3E', ground: '#1E2D24', road: '#232931', accent: '#3B82F6', label: 'MAIN GATE' },
  gate_exit: { sky: '#172536', ground: '#1E2922', road: '#242A32', accent: '#22C58B', label: 'EXIT BARRIER' },
  north_gate: { sky: '#1B2D40', ground: '#1F2F25', road: '#262C34', accent: '#60A5FA', label: 'NORTH GATE' },
  south_gate: { sky: '#1A293A', ground: '#212D23', road: '#252B33', accent: '#F5B942', label: 'SOUTH GATE' },
  parking_a: { sky: '#192634', ground: '#1E272E', road: '#262E37', accent: '#38BDF8', label: 'PARKING A' },
  parking_b: { sky: '#172330', ground: '#1B242B', road: '#232B34', accent: '#94A3B8', label: 'PARKING B' },
  admin_block: { sky: '#1D2D3F', ground: '#262528', road: '#282E36', accent: '#D97757', label: 'ADMIN BLOCK' },
  service_road: { sky: '#182838', ground: '#1D2C22', road: '#242A31', accent: '#60A5FA', label: 'SERVICE ROAD' },
};

/**
 * Lightweight animated canvas scene rendered ONLY in explicitly enabled Demo Mode.
 * Clearly identified as a simulated test feed so it is never mistaken for live campus footage.
 */
export const DemoSceneCanvas: React.FC<Props> = ({ scene = 'gate_entry', seed = 1, compact = false, className = '' }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = SCENE_PALETTES[scene] || SCENE_PALETTES.gate_entry;
    let raf = 0;
    let frame = seed * 37;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;

      // Background sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.45);
      skyGrad.addColorStop(0, '#0E1722');
      skyGrad.addColorStop(1, palette.sky);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h * 0.45);

      // Campus foliage & buildings horizon
      ctx.fillStyle = palette.ground;
      ctx.fillRect(0, h * 0.36, w, h * 0.64);

      // Subtle architectural blocks
      ctx.fillStyle = '#141D26';
      for (let i = 0; i < 6; i++) {
        const bx = (i * w) / 6 + ((seed * 13 + i * 29) % 24);
        const bh = h * (0.16 + ((i + seed) % 3) * 0.06);
        ctx.fillRect(bx, h * 0.38 - bh, w * 0.14, bh);
      }

      // Trees silhouettes
      ctx.fillStyle = '#16261E';
      for (let i = 0; i < 10; i++) {
        const tx = (i * w) / 9;
        const r = h * (0.09 + ((i + seed) % 3) * 0.025);
        ctx.beginPath();
        ctx.arc(tx, h * 0.38, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Perspective roadway
      ctx.fillStyle = palette.road;
      ctx.beginPath();
      ctx.moveTo(w * 0.36, h * 0.4);
      ctx.lineTo(w * 0.64, h * 0.4);
      ctx.lineTo(w * 0.92, h);
      ctx.lineTo(w * 0.08, h);
      ctx.closePath();
      ctx.fill();

      // Road lane markings
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.32)';
      ctx.lineWidth = compact ? 1 : 2;
      ctx.setLineDash([compact ? 6 : 12, compact ? 6 : 10]);
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.41);
      ctx.lineTo(w * 0.5, h);
      ctx.stroke();
      ctx.setLineDash([]);

      // Curbs
      ctx.strokeStyle = 'rgba(245, 185, 66, 0.35)';
      ctx.lineWidth = compact ? 1.5 : 3;
      ctx.beginPath();
      ctx.moveTo(w * 0.36, h * 0.4);
      ctx.lineTo(w * 0.08, h);
      ctx.moveTo(w * 0.64, h * 0.4);
      ctx.lineTo(w * 0.92, h);
      ctx.stroke();

      // Boom barrier for gate scenes
      if (scene.includes('gate')) {
        ctx.fillStyle = '#D97706';
        ctx.fillRect(w * 0.72, h * 0.54, w * 0.035, h * 0.17);
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = compact ? 2 : 4;
        ctx.beginPath();
        ctx.moveTo(w * 0.73, h * 0.56);
        ctx.lineTo(w * 0.25, h * 0.56);
        ctx.stroke();
        ctx.strokeStyle = '#EF4444';
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(w * 0.73, h * 0.56);
        ctx.lineTo(w * 0.25, h * 0.56);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Moving simulated vehicle rectangle (very subtle, slow)
      if (!compact) {
        const t = ((frame * 0.004) % 1);
        const vy = h * (0.43 + t * 0.46);
        const scale = 0.28 + t * 0.72;
        const vw = w * 0.19 * scale;
        const vh = h * 0.12 * scale;
        const vx = w * 0.5 - vw / 2;

        ctx.fillStyle = '#334155';
        ctx.fillRect(vx, vy, vw, vh);
        ctx.fillStyle = '#64748B';
        ctx.fillRect(vx + vw * 0.12, vy + vh * 0.14, vw * 0.76, vh * 0.4);
        // Headlights
        ctx.fillStyle = 'rgba(250, 204, 21, 0.75)';
        ctx.fillRect(vx + vw * 0.08, vy + vh * 0.72, vw * 0.16, vh * 0.16);
        ctx.fillRect(vx + vw * 0.76, vy + vh * 0.72, vw * 0.16, vh * 0.16);
      }

      // Subtle scanline/surveillance vignette
      const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.72);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(5,8,12,0.55)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      if (!compact) {
        // Subtle DEMO badge bottom-left
        ctx.fillStyle = 'rgba(8, 12, 18, 0.72)';
        ctx.fillRect(8, h - 22, 82, 16);
        ctx.fillStyle = '#94A3B8';
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.fillText('DEMO STREAM', 14, h - 11);
      }

      frame += 1;
      if (!compact) {
        raf = window.setTimeout(() => requestAnimationFrame(draw), 80);
      }
    };

    draw();
    return () => {
      if (raf) window.clearTimeout(raf);
    };
  }, [scene, seed, compact]);

  return (
    <canvas
      ref={ref}
      width={compact ? 160 : 640}
      height={compact ? 90 : 360}
      className={`w-full h-full block object-cover ${className}`}
    />
  );
};
