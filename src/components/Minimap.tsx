import { useEffect, useRef } from 'react';
import {
  BUDDHA_X,
  BUDDHA_Z,
  CABLE_STATIONS,
  CHOP_986_X,
  CHOP_986_Z,
  CHUA_BA_X,
  CHUA_BA_Z,
  FOREST_WORLD_RADIUS,
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  MAITREYA_X,
  MAITREYA_Z,
  TRONG_DONG_X,
  TRONG_DONG_Z,
} from '../world/forestMath';
import {
  SERVICE_STATIONS,
  SERVICE_STATION_COLORS,
} from '../world/serviceStations';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  isMobile?: boolean;
}

const LANDMARK_DOTS = [
  { x: CHUA_BA_X, z: CHUA_BA_Z, color: '#eed796', label: 'C' },
  { x: BUDDHA_X, z: BUDDHA_Z, color: '#facc15', label: 'P' },
  { x: MAITREYA_X, z: MAITREYA_Z, color: '#fde68a', label: 'D' },
  { x: CHOP_986_X, z: CHOP_986_Z, color: '#f87171', label: 'Đ' },
  { x: TRONG_DONG_X, z: TRONG_DONG_Z, color: '#d6a868', label: 'T' },
] as const;

export function Minimap({ playerX, playerZ, playerYaw, isMobile = false }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const size = isMobile ? 104 : 132;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const r = size / 2;
    const worldSpan = FOREST_WORLD_RADIUS * 1.15;
    const scale = (r - 6) / worldSpan;

    const toPx = (wx: number) => r + wx * scale;
    const toPy = (wz: number) => r + wz * scale;

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r - 2, 0, Math.PI * 2);
    ctx.clip();

    // Base forest terrain background
    const bgGrad = ctx.createRadialGradient(r, r - 6, 8, r, r, r);
    bgGrad.addColorStop(0, '#3e6138');
    bgGrad.addColorStop(0.55, '#264228');
    bgGrad.addColorStop(1, '#122215');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    // Subtle elevation contour rings around mountain peak
    ctx.strokeStyle = 'rgba(238, 215, 150, 0.14)';
    ctx.lineWidth = 1;
    for (const ringR of [18, 34, 52]) {
      ctx.beginPath();
      ctx.arc(toPx(0), toPy(-12), ringR * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Mountain lake
    ctx.fillStyle = 'rgba(56, 152, 196, 0.72)';
    ctx.beginPath();
    ctx.ellipse(toPx(LAKE_CENTER_X), toPy(LAKE_CENTER_Z), 22 * scale, 15 * scale, 0.15, 0, Math.PI * 2);
    ctx.fill();

    // Cable car line
    ctx.strokeStyle = 'rgba(255, 243, 200, 0.48)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    CABLE_STATIONS.forEach((st, idx) => {
      if (idx === 0) ctx.moveTo(toPx(st.x), toPy(st.z));
      else ctx.lineTo(toPx(st.x), toPy(st.z));
    });
    ctx.stroke();
    ctx.setLineDash([]);

    // Service stations (color-coded dots)
    for (const st of SERVICE_STATIONS) {
      const sx = toPx(st.x);
      const sy = toPy(st.z);
      ctx.fillStyle = SERVICE_STATION_COLORS[st.kind];
      ctx.strokeStyle = '#0f1911';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.rect(sx - 3.5, sy - 3.5, 7, 7);
      ctx.fill();
      ctx.stroke();
    }

    // Heritage landmarks
    for (const lm of LANDMARK_DOTS) {
      const lx = toPx(lm.x);
      const ly = toPy(lm.z);
      ctx.fillStyle = lm.color;
      ctx.strokeStyle = '#122014';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(lx, ly, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player facing cone + marker
    const px = Math.max(8, Math.min(size - 8, toPx(playerX)));
    const py = Math.max(8, Math.min(size - 8, toPy(playerZ)));
    // Facing vector matches Three.js yaw: forward = (-sin(yaw), -cos(yaw))
    const dirAngle = Math.atan2(-Math.cos(playerYaw), -Math.sin(playerYaw));

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(dirAngle);
    ctx.fillStyle = 'rgba(238, 215, 150, 0.34)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 15, -0.45, 0.45);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#102013';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(6.5, 0);
    ctx.lineTo(-4.2, -3.8);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-4.2, 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Outer brass compass ring
    ctx.strokeStyle = 'rgba(238, 215, 150, 0.62)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(r, r, r - 2, 0, Math.PI * 2);
    ctx.stroke();
  }, [playerX, playerZ, playerYaw, size]);

  return (
    <div
      data-testid="minimap"
      className="pointer-events-none flex flex-col items-center gap-1"
    >
      <div className="relative rounded-full shadow-[0_10px_28px_rgba(0,0,0,0.48)]">
        <canvas ref={canvasRef} width={size} height={size} className="block rounded-full" />
        <span className="absolute left-1/2 top-0.5 -translate-x-1/2 rounded bg-[#0e1a11]/90 px-1 text-[8px] font-bold text-[#eed796]">
          B
        </span>
      </div>
      {!isMobile && (
        <div className="flex items-center gap-2 rounded-md border border-[#eed796]/22 bg-[#0e1a11]/80 px-2 py-0.5 text-[9px] text-[#dce3d6]">
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-sm bg-[#f59e0b]" /> Ăn
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-sm bg-[#38bdf8]" /> Nước
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-sm bg-[#c08457]" /> Võng
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-sm bg-[#ef4444]" /> Trại
          </span>
        </div>
      )}
    </div>
  );
}
