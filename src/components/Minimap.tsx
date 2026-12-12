import React, { useEffect, useRef } from 'react';
import { MinimapBlip, WorldId } from '../game/types';

interface MinimapProps {
  worldId: WorldId;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  blips: MinimapBlip[];
  wantedLevel: number;
  discoveredHypercar: boolean;
  discoveredIsland: boolean;
  discoveredCayoIsland: boolean;
}

const ROAD_XS = [-380, -300, -220, -140, -60, 20, 76];
const ROAD_ZS = [-380, -300, -220, -140, -60, 20, 100, 180, 260];
const ISLAND_X = 680;
const ISLAND_Z = -120;
const CAYO_X = 940;
const CAYO_Z = 220;
const ESP_X = 1380;
const ESP_Z = -340;

export const Minimap: React.FC<MinimapProps> = ({
  worldId,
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
    const scale = 0.34; // world meters to px for expanded map

    const isCanyon = worldId === 'neo_canyon';
    const isAlpine = worldId === 'alpine_metro';

    const bgColor = isCanyon ? '#27150d' : isAlpine ? '#1e293b' : '#0f172a';
    const sandColor = isCanyon ? '#b45309' : isAlpine ? '#cbd5e1' : '#a18a5f';
    const oceanColor = isCanyon ? '#0f766e' : isAlpine ? '#0c4a6e' : '#0369a1';
    const turfColor = isCanyon ? '#9a3412' : isAlpine ? '#94a3b8' : '#15803d';
    const roadColor = isCanyon ? '#44403c' : isAlpine ? '#475569' : '#334155';

    ctx.clearRect(0, 0, size, size);

    // Background terrain tone
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(half, half);

    const toPxX = (wx: number) => (wx - playerX) * scale;
    const toPxY = (wz: number) => (wz - playerZ) * scale;

    // Beach / shoreline strip (x: 83..144)
    ctx.fillStyle = sandColor;
    ctx.fillRect(toPxX(83), toPxY(-620), 61 * scale, 1240 * scale);

    // Ocean (x > 142 across open water past outer islands)
    ctx.fillStyle = oceanColor;
    ctx.fillRect(toPxX(142), toPxY(-1400), 2200 * scale, 2800 * scale);

    // Vice Beach Airstrip (x: 98..118, z: -285..-135)
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(toPxX(98), toPxY(-285), 20 * scale, 150 * scale);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.5)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(toPxX(108), toPxY(-280));
    ctx.lineTo(toPxX(108), toPxY(-140));
    ctx.stroke();
    ctx.setLineDash([]);

    // Vice International Airport (x: -368..-152, z: 274..346)
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(toPxX(-368), toPxY(274), 216 * scale, 72 * scale);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(toPxX(-365), toPxY(299), 210 * scale, 22 * scale);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(toPxX(-360), toPxY(310));
    ctx.lineTo(toPxX(-160), toPxY(310));
    ctx.stroke();
    ctx.setLineDash([]);

    // Port Leonida Cargo Docks (x: -130..64, z: 272..348)
    ctx.fillStyle = '#334155';
    ctx.fillRect(toPxX(-130), toPxY(272), 194 * scale, 76 * scale);

    // Marina Pier (x: 122..186, z: 36..48)
    ctx.fillStyle = '#78553a';
    ctx.fillRect(toPxX(122), toPxY(36), 64 * scale, 12 * scale);

    // Island 0 (center: 680, -120)
    const ix = toPxX(ISLAND_X);
    const iy = toPxY(ISLAND_Z);
    ctx.fillStyle = sandColor;
    ctx.beginPath();
    ctx.ellipse(ix, iy, 86 * scale, 74 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = turfColor;
    ctx.beginPath();
    ctx.ellipse(ix, iy, 68 * scale, 56 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#78553a';
    ctx.fillRect(toPxX(582), toPxY(-126), 32 * scale, 12 * scale);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(toPxX(646), toPxY(-156), 88 * scale, 16 * scale);

    // Island 1 (center: 940, 220)
    const cx = toPxX(CAYO_X);
    const cy = toPxY(CAYO_Z);
    ctx.fillStyle = sandColor;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 92 * scale, 82 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = turfColor;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 72 * scale, 64 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#78553a';
    ctx.fillRect(toPxX(840), toPxY(214), 32 * scale, 12 * scale);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(toPxX(896), toPxY(168), 80 * scale, 14 * scale);

    // Island 2 (center: 1380, -340)
    const ex = toPxX(ESP_X);
    const ey = toPxY(ESP_Z);
    ctx.fillStyle = sandColor;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 112 * scale, 96 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = turfColor;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 87 * scale, 75 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#78553a';
    ctx.fillRect(toPxX(1251), toPxY(-346), 34 * scale, 12 * scale);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(toPxX(1335), toPxY(-380), 100 * scale, 16 * scale);

    // Expanded City Roads
    ctx.fillStyle = roadColor;
    for (const rx of ROAD_XS) {
      ctx.fillRect(toPxX(rx - 7), toPxY(-398), 14 * scale, 676 * scale);
    }
    for (const rz of ROAD_ZS) {
      ctx.fillRect(toPxX(-388), toPxY(rz - 7), 472 * scale, 14 * scale);
    }
    // Southern Airport & Port Boulevard + perimeter connections
    ctx.fillRect(toPxX(-388), toPxY(353), 472 * scale, 14 * scale);
    for (const rx of [-380, -140, 76]) {
      ctx.fillRect(toPxX(rx - 7), toPxY(260), 14 * scale, 108 * scale);
    }

    // Center Vice Plaza highlight
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(toPxX(-20), toPxY(-20), 13 * scale, 0, Math.PI * 2);
    ctx.stroke();

    // Hidden Hypercar Search Sector Hint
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
        if (Math.abs(bx) < half + 16 && Math.abs(by) < half + 16) {
          ctx.fillStyle = '#22d3ee';
          ctx.beginPath();
          ctx.moveTo(clampedX, clampedY - 3.5);
          ctx.lineTo(clampedX + 3.5, clampedY);
          ctx.lineTo(clampedX, clampedY + 3.5);
          ctx.lineTo(clampedX - 3.5, clampedY);
          ctx.closePath();
          ctx.fill();
        }
      } else if (blip.type === 'plane' || blip.type === 'jet' || blip.type === 'airliner') {
        if (Math.abs(bx) < half + 22 && Math.abs(by) < half + 22) {
          ctx.save();
          ctx.translate(clampedX, clampedY);
          const h = blip.heading ?? 0;
          ctx.rotate(Math.atan2(Math.cos(h), Math.sin(h)));
          if (blip.type === 'jet') {
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.moveTo(5.5, 0);
            ctx.lineTo(-3.5, -4);
            ctx.lineTo(-1.5, 0);
            ctx.lineTo(-3.5, 4);
            ctx.closePath();
            ctx.fill();
          } else if (blip.type === 'airliner') {
            ctx.fillStyle = '#f8fafc';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(6, 0);
            ctx.lineTo(-2, -5.5);
            ctx.lineTo(-3, -5.5);
            ctx.lineTo(-1, 0);
            ctx.lineTo(-3, 5.5);
            ctx.lineTo(-2, 5.5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else {
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.moveTo(4.5, 0);
            ctx.lineTo(-3, -3.5);
            ctx.lineTo(-1.5, 0);
            ctx.lineTo(-3, 3.5);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }
      } else if (blip.type === 'treasure') {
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

    const label0 = isCanyon ? 'MESA' : isAlpine ? 'CAY' : 'KEY';
    const label1 = isCanyon ? 'RED' : isAlpine ? 'GLC' : 'CAYO';
    const label2 = isCanyon ? 'SUN' : isAlpine ? 'BOR' : 'ESP';

    // Off-radar compass marker pointing toward Island 0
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
      ctx.fillText(label0, Math.cos(ang) * (edgeR - 11), Math.sin(ang) * (edgeR - 11));
    }

    // Off-radar compass marker pointing toward Island 1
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
      ctx.fillText(label1, Math.cos(ang) * (edgeR - 12), Math.sin(ang) * (edgeR - 12));
    }

    // Off-radar compass marker pointing toward Island 2
    if (Math.abs(ex) > half - 14 || Math.abs(ey) > half - 14) {
      const ang = Math.atan2(ey, ex);
      const edgeR = half - 11;
      const mx = Math.cos(ang) * edgeR;
      const my = Math.sin(ang) * edgeR;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.moveTo(5, 0);
      ctx.lineTo(-3.5, -3.5);
      ctx.lineTo(-3.5, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#fbcfe8';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label2, Math.cos(ang) * (edgeR - 12), Math.sin(ang) * (edgeR - 12));
    }

    // Player Arrow at center
    ctx.save();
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
  }, [worldId, playerX, playerZ, playerHeading, blips, wantedLevel, discoveredHypercar, discoveredIsland, discoveredCayoIsland]);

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
