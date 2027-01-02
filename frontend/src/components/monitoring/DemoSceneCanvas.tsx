import React, { useEffect, useRef } from 'react';

interface Props {
  scene?: string;
  cameraName: string;
  seed?: number;
  compact?: boolean;
  className?: string;
}

const SCENE_PALETTES: Record<string, { sky: string; ground: string; road: string; accent: string; label: string }> = {
  gate_entry: { sky: '#3e2729', ground: '#1E2D24', road: '#272223', accent: '#ff9485', label: 'MAIN GATE' },
  gate_exit: { sky: '#3e2729', ground: '#1E2922', road: '#272223', accent: '#22C58B', label: 'EXIT BARRIER' },
  north_gate: { sky: '#3e2729', ground: '#1F2F25', road: '#272223', accent: '#ff9485', label: 'NORTH GATE' },
  south_gate: { sky: '#3e2729', ground: '#212D23', road: '#272223', accent: '#F5B942', label: 'SOUTH GATE' },
  parking_a: { sky: '#3e2729', ground: '#1E272E', road: '#272223', accent: '#ffc067', label: 'PARKING A' },
  parking_b: { sky: '#3e2729', ground: '#1B242B', road: '#272223', accent: '#cbbab5', label: 'PARKING B' },
  admin_block: { sky: '#3e2729', ground: '#262528', road: '#272223', accent: '#D97757', label: 'ADMIN BLOCK' },
  service_road: { sky: '#3e2729', ground: '#1D2C22', road: '#272223', accent: '#ff9485', label: 'SERVICE ROAD' },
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
    let timer = 0;
    let raf = 0;
    let frame = seed * 37;

    // Paint the night campus once per simulated feed, then reuse it each frame.
    const backdrop = document.createElement('canvas');
    const w = backdrop.width = canvas.width;
    const h = backdrop.height = canvas.height;
    const paintCampus = (ctx: CanvasRenderingContext2D) => {
      // Background sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.45);
      skyGrad.addColorStop(0, '#241719');
      skyGrad.addColorStop(1, palette.sky);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h * 0.45);

      // Campus foliage & buildings horizon
      ctx.fillStyle = palette.ground;
      ctx.fillRect(0, h * 0.36, w, h * 0.64);

      // Distant barracks with alternating lit windows.
      for (let i = 0; i < 7; i++) {
        const x = i * w / 7;
        const roof = h * (0.14 + ((i + seed) % 4) * 0.05);
        ctx.fillStyle = '#241719';
        ctx.fillRect(x, roof, w * .14, h * .4 - roof);
        ctx.fillStyle = '#78504a';
        ctx.fillRect(x, roof, w * .14, h * .006);
        for (let j = 0; j < 5; j++) {
          ctx.fillStyle = (seed + i + j) % 3 ? '#78504a' : '#e9c383';
          ctx.fillRect(x + (j + .5) * w * .025, roof + h * .03, w * .012, h * .018);
        }
      }
      for (let i = 0; i < 26; i++) {
        const x = i * w / 25;
        const y = h * (.17 + ((i + seed) % 5) * .034);
        ctx.fillStyle = i % 2 ? '#1c211b' : '#1c211b';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - w * .047, h * .41);
        ctx.lineTo(x + w * .047, h * .41);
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

      // Floodlights and guard booth
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const x = w * (.5 + side * (.16 + i * .125));
          const y = h * (.31 - i * .06);
          ctx.fillStyle = '#78504a';
          ctx.fillRect(x, y, w * .004, h * (.13 + i * .27));
          ctx.shadowBlur = w * .03;
          ctx.shadowColor = '#ffe2ad';
          ctx.fillStyle = '#ffe2ad';
          ctx.fillRect(x - w * .014, y, w * .032, h * .012);
          ctx.shadowBlur = 0;
        }
      }
      if (scene.includes('gate')) {
        ctx.fillStyle = '#485548';
        ctx.fillRect(w * .07, h * .3, w * .16, h * .27);
        ctx.fillStyle = '#1b302c';
        ctx.fillRect(w * .055, h * .28, w * .19, h * .036);
        ctx.fillStyle = '#eabf81';
        ctx.fillRect(w * .09, h * .34, w * .052, h * .09);
        ctx.fillRect(w * .155, h * .34, w * .052, h * .09);
      }
    };
    const background = backdrop.getContext('2d');
    if (!background) return;
    paintCampus(background);
    const draw = () => {
      ctx.drawImage(backdrop, 0, 0);
      const t = (frame * .004) % 1;
      if (scene.includes('gate')) {
        ctx.fillStyle = '#D97706';
        ctx.fillRect(w * 0.72, h * 0.54, w * 0.035, h * 0.17);
        const raised = Math.min(1, Math.max(0, Math.min((t - .04) * 8, (.56 - t) * 8)));
        ctx.fillStyle = raised > .9 ? '#34ffae' : '#ff615e';
        ctx.fillRect(w * .725, h * .59, w * .025, h * .04);
        ctx.save();
        ctx.translate(w * .73, h * .56);
        ctx.rotate(raised * .47);
        ctx.translate(-w * .73, -h * .56);
        ctx.strokeStyle = '#f5e9e2';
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
        ctx.restore();
      }

      // Passing demo vehicle
      if (!compact) {

        const vy = h * (0.43 + t * 0.46);
        const scale = 0.28 + t * 0.72;
        const vw = w * 0.19 * scale;
        const vh = h * 0.12 * scale;
        const vx = w * 0.5 - vw / 2;

        ctx.fillStyle = '#241719';
        ctx.fillRect(vx, vy + vh * .6, vw, vh * .55);
        ctx.fillStyle = seed % 2 ? '#b0c3d7' : '#626e58';
        ctx.beginPath();
        ctx.roundRect(vx, vy, vw, vh, vh * .22);
        ctx.fill();
        ctx.fillStyle = '#162c41';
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
        ctx.fillStyle = '#cbbab5';
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.fillText('DEMO STREAM', 14, h - 11);
      }

      frame += 1;
      if (!compact) {
        timer = window.setTimeout(() => { raf = requestAnimationFrame(draw); }, 80);
      }
    };

    draw();
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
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
