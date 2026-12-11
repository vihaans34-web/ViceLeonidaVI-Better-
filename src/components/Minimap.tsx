import React, { useEffect, useRef } from 'react';
import { MinimapBlip } from '../game/types';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerHeading: number;
  blips: MinimapBlip[];
  wantedLevel: number;
  discoveredHypercar: boolean;
  discoveredIsland: boolean;
  discoveredCayoIsland: boolean;
}

const ROAD_XS = [-140, -60, 20, 76];
const ROAD_ZS = [-140, -60, 20, 100];
const ISLAND_X = 680;
const ISLAND_Z = -120;
const CAYO_X = 940;
const CAYO_Z = 220;

export const Minimap: React.FC<MinimapProps> = ({
  playerX,
  playerZ,
  playerHeading,
  blips,
  wantedLevel,
  discoveredHypercar,
  discoveredIsland,
  discoveredCayoIsland,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 152;
    const half = size / 2;
    const scale = 0.48; // world meters to px

    ctx.clearRect(0, 0, size, size);

    // Background urban asphalt tone
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(half, half);

    const toPxX = (wx: number) => (wx - playerX) * scale;
    const toPxY = (wz: number) => (wz - playerZ) * scale;

    // Beach strip (x: 86..144)
    ctx.fillStyle = '#a18a5f';
    ctx.fillRect(toPxX(86), -600, 58 * scale, 1200);

    // Atlantic Ocean (x > 142 across open water past Key Leonida)
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(toPxX(142), -600, 1200, 1200);

    // Vice Beach Airstrip (x: 99..117, z: -183..-87)
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(toPxX(99), toPxY(-183), 18 * scale, 96 * scale);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.5)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(toPxX(108), toPxY(-179));
    ctx.lineTo(toPxX(108), toPxY(-91));
    ctx.stroke();
    ctx.setLineDash([]);

    // Marina Pier (x: 122..186, z: 36..48)
    ctx.fillStyle = '#78553a';
    ctx.fillRect(toPxX(122), toPxY(36), 64 * scale, 12 * scale);

    // Key Leonida Island (center: 680, -120)
    const ix = toPxX(ISLAND_X);
    const iy = toPxY(ISLAND_Z);
    ctx.fillStyle = '#a18a5f';
    ctx.beginPath();
    ctx.ellipse(ix, iy, 86 * scale, 74 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.ellipse(ix, iy, 68 * scale, 56 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Key Leonida West Dock (x: 582..614, z: -126..-114)
    ctx.fillStyle = '#78553a';
    ctx.fillRect(toPxX(582), toPxY(-126), 32 * scale, 12 * scale);

    // Key Leonida Airstrip (x: 646..734, z: -156..-140)
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(toPxX(646), toPxY(-156), 88 * scale, 16 * scale);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(toPxX(650), toPxY(-148));
    ctx.lineTo(toPxX(730), toPxY(-148));
    ctx.stroke();
    ctx.setLineDash([]);

    // Isla Cayo Leonida (center: 940, 220)
    const cx = toPxX(CAYO_X);
    const cy = toPxY(CAYO_Z);
    ctx.fillStyle = '#a18a5f';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 92 * scale, 82 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 72 * scale, 64 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Isla Cayo West Cove Pier (x: 840..872, z: 214..226)
    ctx.fillStyle = '#78553a';
    ctx.fillRect(toPxX(840), toPxY(214), 32 * scale, 12 * scale);

    // Isla Cayo Bush Runway (x: 896..976, z: 168..182)
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(toPxX(896), toPxY(168), 80 * scale, 14 * scale);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.5)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(toPxX(900), toPxY(175));
    ctx.lineTo(toPxX(972), toPxY(175));
    ctx.stroke();
    ctx.setLineDash([]);

    // City Roads
    ctx.fillStyle = '#334155';
    for (const rx of ROAD_XS) {
      ctx.fillRect(toPxX(rx - 8), toPxY(-200), 16 * scale, 360 * scale);
    }
    for (const rz of ROAD_ZS) {
      ctx.fillRect(toPxX(-158), toPxY(rz - 8), 250 * scale, 16 * scale);
    }

    // Center Vice Plaza highlight
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(toPxX(-20), toPxY(-20), 13 * scale, 0, Math.PI * 2);
    ctx.stroke();

    // Hidden Hypercar Search Sector Hint (dashed cyan ring in NW Downtown until discovered)
    if (!discoveredHypercar) {
      const sx = Math.max(-half + 10, Math.min(half - 10, toPxX(-114)));
      const sy = Math.max(-half + 10, Math.min(half - 10, toPxY(-85)));
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
      ctx.fillStyle = 'rgba(6, 182, 212, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 22 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#67e8f9';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', sx, sy);
      ctx.restore();
    }

    // Blips
    for (const blip of blips) {
      const bx = toPxX(blip.x);
      const by = toPxY(blip.z);
      const clampedX = Math.max(-half + 7, Math.min(half - 7, bx));
      const clampedY = Math.max(-half + 7, Math.min(half - 7, by));

      if (blip.type === 'mission') {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(clampedX, clampedY, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (blip.type === 'police') {
        if (Math.abs(bx) < half + 12 && Math.abs(by) < half + 12) {
          ctx.fillStyle = wantedLevel > 0 ? '#ef4444' : '#38bdf8';
          ctx.fillRect(clampedX - 3, clampedY - 3, 6, 6);
        }
      } else if (blip.type === 'boat') {
        if (Math.abs(bx) < half + 14 && Math.abs(by) < half + 14) {
          ctx.fillStyle = '#22d3ee';
          ctx.beginPath();
          ctx.moveTo(clampedX, clampedY - 3.5);
          ctx.lineTo(clampedX + 3.5, clampedY);
          ctx.lineTo(clampedX, clampedY + 3.5);
          ctx.lineTo(clampedX - 3.5, clampedY);
          ctx.closePath();
          ctx.fill();
        }
      } else if (blip.type === 'plane') {
        if (Math.abs(bx) < half + 18 && Math.abs(by) < half + 18) {
          ctx.save();
          ctx.translate(clampedX, clampedY);
          const h = blip.heading ?? 0;
          ctx.rotate(Math.atan2(Math.cos(h), Math.sin(h)));
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.moveTo(4.5, 0);
          ctx.lineTo(-3, -3.5);
          ctx.lineTo(-1.5, 0);
          ctx.lineTo(-3, 3.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      } else if (blip.type === 'treasure') {
        // Always clamp treasure blip to radar edge so the chest is always trackable
        ctx.save();
        ctx.translate(clampedX, clampedY);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -5.5);
        ctx.lineTo(5.5, 0);
        ctx.lineTo(0, 5.5);
        ctx.lineTo(-5.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (blip.type === 'hunter') {
        if (Math.abs(bx) < half + 20 && Math.abs(by) < half + 20) {
          ctx.fillStyle = '#c084fc';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(clampedX, clampedY, 3.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (blip.type === 'vehicle') {
        if (Math.abs(bx) < half && Math.abs(by) < half) {
          ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
          ctx.fillRect(bx - 2, by - 2, 4, 4);
        }
      }
    }

    // Off-radar compass marker pointing toward Key Leonida Island across the water
    if (Math.abs(ix) > half - 14 || Math.abs(iy) > half - 14) {
      const ang = Math.atan2(iy, ix);
      const edgeR = half - 11;
      const mx = Math.cos(ang) * edgeR;
      const my = Math.sin(ang) * edgeR;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.fillStyle = discoveredIsland ? '#34d399' : '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(5, 0);
      ctx.lineTo(-3.5, -3.5);
      ctx.lineTo(-3.5, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = discoveredIsland ? '#6ee7b7' : '#fde68a';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('KEY', Math.cos(ang) * (edgeR - 11), Math.sin(ang) * (edgeR - 11));
    }

    // Off-radar compass marker pointing toward Isla Cayo Leonida
    if (Math.abs(cx) > half - 14 || Math.abs(cy) > half - 14) {
      const ang = Math.atan2(cy, cx);
      const edgeR = half - 11;
      const mx = Math.cos(ang) * edgeR;
      const my = Math.sin(ang) * edgeR;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.fillStyle = discoveredCayoIsland ? '#34d399' : '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(5, 0);
      ctx.lineTo(-3.5, -3.5);
      ctx.lineTo(-3.5, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = discoveredCayoIsland ? '#6ee7b7' : '#fcd34d';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CAYO', Math.cos(ang) * (edgeR - 12), Math.sin(ang) * (edgeR - 12));
    }

    // Player Arrow at center (rotated by heading: heading 0 = +Z down on north-up map)
    ctx.save();
    // In canvas: +X is East (+world X), +Y is South (+world Z)
    // World forward is (sin(heading), cos(heading))
    const angle = Math.atan2(Math.cos(playerHeading), Math.sin(playerHeading));
    ctx.rotate(angle);
    ctx.fillStyle = '#f43f5e';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, -4.5);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }, [playerX, playerZ, playerHeading, blips, wantedLevel, discoveredHypercar, discoveredIsland, discoveredCayoIsland]);

  return (
    <div
      className={`relative w-[152px] h-[152px] rounded-xl overflow-hidden border-2 ${
        wantedLevel > 0 ? 'border-rose-500' : 'border-slate-700'
      } bg-slate-950 shadow-lg`}
    >
      <canvas ref={canvasRef} width={152} height={152} className="block w-full h-full" />
      <div className="pointer-events-none absolute top-1 left-2 text-[10px] font-mono-tabular font-bold text-slate-300 tracking-wider">
        N
      </div>
    </div>
  );
};
