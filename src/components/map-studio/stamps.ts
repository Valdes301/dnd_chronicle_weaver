import type { MapStamp, StampCategory, StampKind } from './types';

export interface StampPresetMeta {
  kind: StampKind;
  label: string;
  category: StampCategory;
  defaultColor: string;
  defaultScale: number;
}

export const STAMP_PRESETS: StampPresetMeta[] = [
  // NATURA
  { kind: 'tree-oak', label: 'Quercia', category: 'natura', defaultColor: '#2d5c2a', defaultScale: 1.1 },
  { kind: 'tree-pine', label: 'Pino / Abete', category: 'natura', defaultColor: '#1f4d35', defaultScale: 1.0 },
  { kind: 'tree-palm', label: 'Palma', category: 'natura', defaultColor: '#487a31', defaultScale: 1.0 },
  { kind: 'boulder', label: 'Masso', category: 'natura', defaultColor: '#767a80', defaultScale: 0.9 },
  { kind: 'stalagmite', label: 'Stalagmite', category: 'natura', defaultColor: '#5c5852', defaultScale: 0.9 },
  { kind: 'bush', label: 'Cespuglio', category: 'natura', defaultColor: '#427532', defaultScale: 0.85 },
  { kind: 'mountain', label: 'Montagna', category: 'natura', defaultColor: '#695f56', defaultScale: 1.35 },
  { kind: 'waterfall', label: 'Cascata', category: 'natura', defaultColor: '#4ea7d6', defaultScale: 1.15 },

  // DUNGEON
  { kind: 'door-wood', label: 'Porta', category: 'dungeon', defaultColor: '#8c5a34', defaultScale: 0.85 },
  { kind: 'door-double', label: 'Porta Doppia', category: 'dungeon', defaultColor: '#7a4b28', defaultScale: 1.0 },
  { kind: 'door-secret', label: 'Porta Segreta', category: 'dungeon', defaultColor: '#dc2626', defaultScale: 0.85 },
  { kind: 'stairs-straight', label: 'Scale', category: 'dungeon', defaultColor: '#78716c', defaultScale: 1.0 },
  { kind: 'stairs-spiral', label: 'Scala Chiocciola', category: 'dungeon', defaultColor: '#78716c', defaultScale: 1.0 },
  { kind: 'pillar', label: 'Colonna', category: 'dungeon', defaultColor: '#9ca3af', defaultScale: 0.8 },
  { kind: 'bridge', label: 'Ponte Legno', category: 'dungeon', defaultColor: '#946238', defaultScale: 1.2 },

  // ARREDO
  { kind: 'chest', label: 'Forziere', category: 'arredo', defaultColor: '#b4742a', defaultScale: 0.75 },
  { kind: 'altar', label: 'Altare', category: 'arredo', defaultColor: '#6b7280', defaultScale: 1.0 },
  { kind: 'table-round', label: 'Tavolo Tondo', category: 'arredo', defaultColor: '#8f5d38', defaultScale: 0.9 },
  { kind: 'table-rect', label: 'Tavolo Lungo', category: 'arredo', defaultColor: '#8f5d38', defaultScale: 1.0 },
  { kind: 'bed', label: 'Letto', category: 'arredo', defaultColor: '#991b1b', defaultScale: 0.85 },
  { kind: 'barrel', label: 'Barili', category: 'arredo', defaultColor: '#8a552f', defaultScale: 0.75 },
  { kind: 'campfire', label: 'Falò', category: 'arredo', defaultColor: '#f97316', defaultScale: 0.8 },
  { kind: 'trap-spikes', label: 'Trappola', category: 'arredo', defaultColor: '#dc2626', defaultScale: 0.85 },

  // CARTOGRAFIA
  { kind: 'compass', label: 'Rosa Venti', category: 'cartografia', defaultColor: '#1f2937', defaultScale: 1.3 },
  { kind: 'tower', label: 'Torre', category: 'cartografia', defaultColor: '#6b7280', defaultScale: 1.1 },
  { kind: 'castle-ruin', label: 'Rovine / Forte', category: 'cartografia', defaultColor: '#57534e', defaultScale: 1.3 },
  { kind: 'camp-tent', label: 'Accampamento', category: 'cartografia', defaultColor: '#b45309', defaultScale: 0.95 },
  { kind: 'anchor', label: 'Porto / Nave', category: 'cartografia', defaultColor: '#1e3a5f', defaultScale: 1.0 },
];

export function drawMapStamp(
  ctx: CanvasRenderingContext2D,
  stamp: Pick<MapStamp, 'kind' | 'x' | 'y' | 'scale' | 'rotation' | 'opacity' | 'color' | 'label' | 'fontSize'>,
  isSelected = false
) {
  ctx.save();
  ctx.translate(stamp.x, stamp.y);
  ctx.rotate((stamp.rotation * Math.PI) / 180);
  ctx.globalAlpha = Math.max(0.05, Math.min(1, stamp.opacity));

  if (stamp.kind === 'text-label') {
    const fSize = Math.max(12, Math.round((stamp.fontSize || 24) * stamp.scale));
    ctx.font = `700 ${fSize}px "Cinzel", "Playfair Display", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = stamp.label || 'Etichetta';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, fSize * 0.18);
    ctx.strokeStyle = 'rgba(15, 15, 18, 0.82)';
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = stamp.color || '#f8fafc';
    ctx.fillText(text, 0, 0);
    if (isSelected) {
      const m = ctx.measureText(text);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(-m.width / 2 - 8, -fSize / 2 - 6, m.width + 16, fSize + 12);
    }
    ctx.restore();
    return;
  }

  ctx.scale(stamp.scale, stamp.scale);
  const c = stamp.color || '#4a7c3a';

  switch (stamp.kind) {
    case 'tree-oak': {
      ctx.beginPath();
      ctx.arc(5, 6, 26, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fill();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 14, Math.sin(a) * 14, 14, 0, Math.PI * 2);
        ctx.fillStyle = c;
        ctx.fill();
        ctx.strokeStyle = 'rgba(10,20,10,0.55)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(-4, -4, 16, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(195,235,140,0.38)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#5c3d24';
      ctx.fill();
      break;
    }

    case 'tree-pine': {
      ctx.beginPath();
      ctx.arc(4, 5, 22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.fill();
      for (let ring = 3; ring >= 1; ring--) {
        const rad = ring * 8;
        const pts = 10;
        ctx.beginPath();
        for (let i = 0; i < pts * 2; i++) {
          const a = (i / (pts * 2)) * Math.PI * 2;
          const r = i % 2 === 0 ? rad : rad * 0.55;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = ring === 1 ? '#4d9165' : ring === 2 ? c : '#143322';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      break;
    }

    case 'tree-palm': {
      ctx.beginPath();
      ctx.arc(4, 5, 20, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fill();
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i / 6) * Math.PI * 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(14, -8, 28, 0);
        ctx.quadraticCurveTo(14, 8, 0, 0);
        ctx.fillStyle = i % 2 === 0 ? c : '#65a344';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#78502b';
      ctx.fill();
      break;
    }

    case 'boulder': {
      const pts = [[-18, -8], [-6, -20], [14, -15], [22, 4], [10, 19], [-14, 16]];
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px + 4, py + 5) : ctx.lineTo(px + 4, py + 5)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fill();

      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
      const grad = ctx.createLinearGradient(-18, -18, 18, 18);
      grad.addColorStop(0, '#b0b5bd');
      grad.addColorStop(0.55, c);
      grad.addColorStop(1, '#3b3e42');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-6, -18);
      ctx.lineTo(2, 0);
      ctx.lineTo(14, 12);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      break;
    }

    case 'stalagmite': {
      ctx.beginPath();
      ctx.arc(3, 4, 16, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fill();
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? 17 : 10;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fillStyle = c;
      ctx.fill();
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-2, -2, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#d6d3d1';
      ctx.fill();
      break;
    }

    case 'bush': {
      const blobs = [[-8, -4, 10], [8, -6, 9], [6, 7, 10], [-7, 6, 9], [0, 0, 11]];
      blobs.forEach(([bx, by, br], idx) => {
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fillStyle = idx === 4 ? '#74b550' : c;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
      });
      break;
    }

    case 'mountain': {
      // Picco cartografico con ombra sul lato destro
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(28, 18);
      ctx.lineTo(4, 14);
      ctx.lineTo(-28, 18);
      ctx.closePath();
      ctx.fillStyle = c;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(28, 18);
      ctx.lineTo(4, 14);
      ctx.lineTo(2, -4);
      ctx.closePath();
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fill();
      // Neve sulla cima
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(8, -10);
      ctx.lineTo(2, -13);
      ctx.lineTo(-7, -10);
      ctx.closePath();
      ctx.fillStyle = '#f1f5f9';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-28, 18);
      ctx.lineTo(0, -24);
      ctx.lineTo(28, 18);
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      break;
    }

    case 'waterfall': {
      ctx.fillStyle = c;
      ctx.fillRect(-16, -24, 32, 42);
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      for (let i = -10; i <= 10; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, -22);
        ctx.lineTo(i, 12);
        ctx.stroke();
      }
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(-12 + i * 6, 18 + (i % 2) * 3, 6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(240,249,255,0.85)';
        ctx.fill();
      }
      break;
    }

    case 'door-wood': {
      ctx.fillStyle = c;
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 2;
      ctx.fillRect(-18, -5, 36, 10);
      ctx.strokeRect(-18, -5, 36, 10);
      ctx.beginPath();
      ctx.arc(-18, 0, 36, 0, Math.PI / 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    }

    case 'door-double': {
      ctx.fillStyle = c;
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 2;
      ctx.fillRect(-26, -5, 25, 10);
      ctx.strokeRect(-26, -5, 25, 10);
      ctx.fillRect(1, -5, 25, 10);
      ctx.strokeRect(1, -5, 25, 10);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-4, -2, 3, 4);
      ctx.fillRect(1, -2, 3, 4);
      break;
    }

    case 'door-secret': {
      ctx.strokeStyle = c;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(-18, -6, 36, 12);
      ctx.setLineDash([]);
      ctx.fillStyle = c;
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('S', 0, 0);
      break;
    }

    case 'stairs-straight': {
      ctx.fillStyle = '#44403c';
      ctx.fillRect(-16, -24, 32, 48);
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 2;
      ctx.strokeRect(-16, -24, 32, 48);
      for (let y = -18; y <= 18; y += 6) {
        ctx.fillStyle = y % 12 === 0 ? c : '#57534e';
        ctx.fillRect(-14, y, 28, 5);
      }
      // Freccia direzione salita
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 18);
      ctx.lineTo(0, -16);
      ctx.moveTo(-6, -10);
      ctx.lineTo(0, -16);
      ctx.lineTo(6, -10);
      ctx.stroke();
      break;
    }

    case 'stairs-spiral': {
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fillStyle = '#44403c';
      ctx.fill();
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 22, Math.sin(a) * 22);
        ctx.strokeStyle = '#a8a29e';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
      ctx.strokeStyle = '#1c1917';
      ctx.stroke();
      break;
    }

    case 'pillar': {
      ctx.beginPath();
      ctx.arc(3, 4, 14, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-2, -2, 8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fill();
      break;
    }

    case 'bridge': {
      ctx.fillStyle = '#5c3a1e';
      ctx.fillRect(-30, -16, 60, 32);
      for (let x = -28; x <= 24; x += 7) {
        ctx.fillStyle = c;
        ctx.fillRect(x, -14, 6, 28);
        ctx.strokeStyle = '#2e1a0b';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, -14, 6, 28);
      }
      ctx.fillStyle = '#452913';
      ctx.fillRect(-32, -18, 64, 4);
      ctx.fillRect(-32, 14, 64, 4);
      break;
    }

    case 'chest': {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(-13, -8, 30, 20);
      ctx.fillStyle = c;
      ctx.strokeStyle = '#291709';
      ctx.lineWidth = 1.8;
      ctx.fillRect(-15, -10, 30, 20);
      ctx.strokeRect(-15, -10, 30, 20);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(-10, -10, 4, 20);
      ctx.fillRect(6, -10, 4, 20);
      ctx.fillRect(-3, -3, 6, 6);
      break;
    }

    case 'altar': {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(-20, -11, 44, 26);
      ctx.fillStyle = c;
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 2;
      ctx.fillRect(-22, -13, 44, 26);
      ctx.strokeRect(-22, -13, 44, 26);
      ctx.strokeStyle = '#e5e7eb';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-16, -8, 32, 16);
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      break;
    }

    case 'table-round': {
      ctx.beginPath();
      ctx.arc(3, 4, 20, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
      ctx.strokeStyle = '#2b190c';
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }

    case 'table-rect': {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(-24, -11, 52, 26);
      ctx.fillStyle = c;
      ctx.strokeStyle = '#2b190c';
      ctx.lineWidth = 2;
      ctx.fillRect(-26, -13, 52, 26);
      ctx.strokeRect(-26, -13, 52, 26);
      break;
    }

    case 'bed': {
      ctx.fillStyle = '#5c3a1e';
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1.8;
      ctx.fillRect(-13, -22, 26, 44);
      ctx.strokeRect(-13, -22, 26, 44);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-10, -19, 20, 10);
      ctx.fillStyle = c;
      ctx.fillRect(-10, -7, 20, 26);
      break;
    }

    case 'barrel': {
      [[-8, -4], [7, -5], [0, 8]].forEach(([bx, by]) => {
        ctx.beginPath();
        ctx.arc(bx + 2, by + 2, 9, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(bx, by, 9, 0, Math.PI * 2);
        ctx.fillStyle = c;
        ctx.fill();
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      });
      break;
    }

    case 'campfire': {
      ctx.strokeStyle = '#5c3a1e';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-14, -10);
      ctx.lineTo(14, 10);
      ctx.moveTo(14, -10);
      ctx.lineTo(-14, 10);
      ctx.stroke();
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 16);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.5, c);
      grad.addColorStop(1, 'rgba(220,38,38,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'trap-spikes': {
      ctx.strokeStyle = c;
      ctx.lineWidth = 2;
      ctx.strokeRect(-16, -16, 32, 32);
      ctx.fillStyle = c;
      [[-8, -8], [8, -8], [0, 0], [-8, 8], [8, 8]].forEach(([sx, sy]) => {
        ctx.beginPath();
        ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }

    case 'compass': {
      ctx.strokeStyle = c;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 2);
        ctx.beginPath();
        ctx.moveTo(0, -32);
        ctx.lineTo(6, -6);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fillStyle = i === 0 ? '#dc2626' : c;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, -32);
        ctx.lineTo(-6, -6);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fillStyle = '#e5e7eb';
        ctx.fill();
        ctx.strokeStyle = c;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#dc2626';
      ctx.font = 'bold 12px serif';
      ctx.textAlign = 'center';
      ctx.fillText('N', 0, -36);
      break;
    }

    case 'tower': {
      ctx.beginPath();
      ctx.arc(4, 5, 22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fillStyle = '#9ca3af';
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'castle-ruin': {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(-24, -18, 52, 40);
      ctx.strokeStyle = c;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-24, 16);
      ctx.lineTo(-24, -18);
      ctx.lineTo(-4, -18);
      ctx.moveTo(10, -18);
      ctx.lineTo(24, -18);
      ctx.lineTo(24, 16);
      ctx.lineTo(-10, 16);
      ctx.stroke();
      [[-24, -18], [24, -18], [24, 16], [-24, 16]].forEach(([tx, ty]) => {
        ctx.beginPath();
        ctx.arc(tx, ty, 7, 0, Math.PI * 2);
        ctx.fillStyle = c;
        ctx.fill();
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
      break;
    }

    case 'camp-tent': {
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(18, 14);
      ctx.lineTo(-18, 14);
      ctx.closePath();
      ctx.fillStyle = c;
      ctx.fill();
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(0, 14);
      ctx.strokeStyle = '#fef3c7';
      ctx.stroke();
      break;
    }

    case 'anchor': {
      ctx.strokeStyle = c;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -14, 5, 0, Math.PI * 2);
      ctx.moveTo(0, -9);
      ctx.lineTo(0, 16);
      ctx.moveTo(-10, -3);
      ctx.lineTo(10, -3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 5, 14, 0.25 * Math.PI, 0.75 * Math.PI);
      ctx.stroke();
      break;
    }
  }

  if (isSelected) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.8 / stamp.scale;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(-28, -28, 56, 56);
    ctx.setLineDash([]);
  }

  ctx.restore();
}
