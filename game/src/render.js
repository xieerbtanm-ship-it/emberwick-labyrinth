// Canvas rendering: dusk hedge maze, lantern light, the filling map,
// HUD counters and overlay screens. Reads world state, never changes it.
import { VIEW, MAZE_RECT, PANEL_RECT, HUD_RECT, PALETTE, DIFFICULTIES, formatTime, clamp } from './config.js';
import { cellXY, cellId } from './maze.js';
import { exploredPercent, beaconDistance } from './world.js';

export function mazeGeometry(world) {
  const cell = Math.min(MAZE_RECT.width / world.maze.cols, MAZE_RECT.height / world.maze.rows);
  const width = cell * world.maze.cols;
  const height = cell * world.maze.rows;
  return {
    cell, width, height,
    x: MAZE_RECT.x + (MAZE_RECT.width - width) / 2,
    y: MAZE_RECT.y + (MAZE_RECT.height - height) / 2,
  };
}

export function cellAtPoint(world, point) {
  const g = mazeGeometry(world);
  const cx = Math.floor((point.x - g.x) / g.cell);
  const cy = Math.floor((point.y - g.y) / g.cell);
  if (cx < 0 || cy < 0 || cx >= world.maze.cols || cy >= world.maze.rows) return null;
  return cellId(world.maze, cx, cy);
}

export function panelButtons(world, ui) {
  const x = PANEL_RECT.x + 18, w = PANEL_RECT.width - 36;
  const rows = [
    { id: 'hint', label: 'Compass hint (H)  x' + world.hints },
    { id: 'chalk', label: 'Chalk mark (C / Space)' },
    { id: 'shear', label: 'Hedge-shear (X)  x' + world.shears },
  ];
  const buttons = rows.map((row, i) => ({ ...row, x, y: 528 + i * 42, w, h: 34 }));
  buttons.push({ id: 'pause', label: ui.screen === 'paused' ? 'Resume (P)' : 'Pause (P)', x, y: 654, w: (w - 10) / 2, h: 34 });
  buttons.push({ id: 'restart', label: 'Restart (R)', x: x + (w + 10) / 2, y: 654, w: (w - 10) / 2, h: 34 });
  return buttons;
}

export function titleButtons(ui) {
  const buttons = DIFFICULTIES.map((d, i) => ({
    id: 'difficulty' + i, label: d.name, x: 120 + i * 190, y: 520, w: 172, h: 64,
    selected: ui.difficultyIndex === i,
  }));
  buttons.push({ id: 'start', label: 'Light the lantern  (Enter)', x: 120, y: 612, w: 552, h: 58 });
  return buttons;
}

export function overlayButton() {
  return { id: 'confirm', label: 'Continue  (Enter)', x: 440, y: 560, w: 400, h: 56 };
}

function hash2(a, b) {
  let h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panelBox(ctx, rect, fill) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, rect.x, rect.y, rect.width, rect.height, 16);
  ctx.fillStyle = fill || PALETTE.panel;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, rect.x, rect.y, rect.width, rect.height, 16);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = String(text).split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return lines;
      line = word;
    } else line = trial;
  }
  if (line && lines < maxLines) { ctx.fillText(line, x, y + lines * lineHeight); lines++; }
  return lines;
}

export function draw(ctx, world, ui, now) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawBackdrop(ctx, now);
  ctx.save();
  if (world.shake > 0) {
    const s = world.shake * 14;
    ctx.translate((hash2(now, 1) - 0.5) * s, (hash2(now, 2) - 0.5) * s);
  }
  drawHud(ctx, world, ui);
  panelBox(ctx, MAZE_RECT, '#1c1433');
  drawMaze(ctx, world, ui, now);
  panelBox(ctx, PANEL_RECT);
  drawSidePanel(ctx, world, ui, now);
  ctx.restore();
  if (world.hurtFlash > 0) {
    ctx.fillStyle = 'rgba(255,60,80,' + (world.hurtFlash * 0.35) + ')';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  if (ui.screen === 'title') drawTitle(ctx, world, ui, now);
  else if (ui.screen === 'paused') drawPaused(ctx, world);
  else if (ui.screen === 'complete') drawComplete(ctx, world);
  else if (ui.screen === 'gameover') drawGameOver(ctx, world);
}

function drawBackdrop(ctx, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#2a1b4a');
  grad.addColorStop(0.45, PALETTE.night);
  grad.addColorStop(1, PALETTE.nightDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Early stars and drifting fireflies, placed by a fixed hash so the
  // backdrop is identical in every screenshot of the same scene.
  for (let i = 0; i < 90; i++) {
    const x = hash2(i, 7) * VIEW.width;
    const y = hash2(i, 13) * 300;
    ctx.globalAlpha = 0.25 + 0.55 * hash2(i, 21);
    ctx.fillStyle = '#ffe9b8';
    ctx.beginPath(); ctx.arc(x, y, hash2(i, 3) * 1.6 + 0.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 26; i++) {
    const x = (hash2(i, 31) * VIEW.width + Math.sin(now * 0.4 + i) * 18 + VIEW.width) % VIEW.width;
    const y = 120 + hash2(i, 37) * 640 + Math.cos(now * 0.55 + i * 1.7) * 12;
    const pulse = 0.35 + 0.3 * Math.sin(now * 2 + i * 2.3);
    ctx.globalAlpha = Math.max(0.08, pulse);
    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Low moon, top right.
  const moon = ctx.createRadialGradient(1190, 52, 6, 1190, 52, 70);
  moon.addColorStop(0, 'rgba(255,240,200,0.95)');
  moon.addColorStop(0.35, 'rgba(255,220,150,0.35)');
  moon.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = moon;
  ctx.beginPath(); ctx.arc(1190, 52, 70, 0, Math.PI * 2); ctx.fill();
}

function hudStat(ctx, x, label, value, colour) {
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(label, x, HUD_RECT.y + 24);
  ctx.fillStyle = colour || PALETTE.parchment;
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(value, x, HUD_RECT.y + 58);
}

function drawHud(ctx, world, ui) {
  panelBox(ctx, HUD_RECT, '#20163c');
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.ember;
  ctx.font = '800 25px Georgia, serif';
  ctx.fillText('Emberwick', HUD_RECT.x + 18, HUD_RECT.y + 34);
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('LABYRINTH · seed ' + ui.seed + (ui.muted ? ' · muted (M)' : ''), HUD_RECT.x + 18, HUD_RECT.y + 56);
  hudStat(ctx, 232, 'DEPTH', String(world.depth), PALETTE.parchment);
  hudStat(ctx, 330, 'TIME', formatTime(world.time), '#ffffff');
  hudStat(ctx, 452, 'STEPS', String(world.steps), '#ffffff');
  hudStat(ctx, 562, 'SCORE', String(world.score), PALETTE.gold);
  hudStat(ctx, 692, 'KEYS', String(world.keys), PALETTE.gold);
  hudStat(ctx, 782, 'MAPPED', exploredPercent(world) + '%', PALETTE.wisp);
  const beacon = beaconDistance(world);
  hudStat(ctx, 900, 'EXIT BEACON', beacon >= 0 ? beacon + ' cells' : '—', PALETTE.exitGlow);
  // Oil gauge: the run's clock you can see burning down.
  const gx = 1046, gw = 188;
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('LANTERN OIL', gx, HUD_RECT.y + 24);
  roundRect(ctx, gx, HUD_RECT.y + 34, gw, 20, 10);
  ctx.fillStyle = '#120c26'; ctx.fill();
  const frac = clamp(world.oil / world.oilMax, 0, 1);
  if (frac > 0) {
    roundRect(ctx, gx + 2, HUD_RECT.y + 36, (gw - 4) * frac, 16, 8);
    ctx.fillStyle = frac < 0.25 ? PALETTE.danger : PALETTE.ember;
    ctx.fill();
  }
  ctx.fillStyle = '#1c1433';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(Math.ceil(world.oil) + ' oil', gx + gw / 2, HUD_RECT.y + 49);
  if (frac < 0.25 && world.state === 'playing') {
    // Low-oil warning: the gauge label itself starts shouting.
    ctx.fillStyle = '#20163c';
    ctx.fillRect(gx - 2, HUD_RECT.y + 10, gw + 4, 18);
    ctx.fillStyle = PALETTE.danger;
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('LOW OIL — find a flask!', gx, HUD_RECT.y + 24);
  }
  ctx.textAlign = 'left';
}

function drawMaze(ctx, world, ui, now) {
  const g = mazeGeometry(world);
  const { maze } = world;
  ctx.save();
  roundRect(ctx, MAZE_RECT.x, MAZE_RECT.y, MAZE_RECT.width, MAZE_RECT.height, 16);
  ctx.clip();
  ctx.fillStyle = '#241739';
  ctx.fillRect(MAZE_RECT.x, MAZE_RECT.y, MAZE_RECT.width, MAZE_RECT.height);
  const playerXY = cellXY(maze, world.player);
  // Corridor floors: bright where the lantern has been, dim silhouettes
  // beyond, so the maze reads while the map still visibly fills in.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const id = cellId(maze, x, y);
      const seen = world.explored.has(id);
      const dist = Math.hypot(x - playerXY.x, y - playerXY.y);
      const near = clamp(1 - dist / (world.spec.light + 0.6), 0, 1);
      let fill = seen ? PALETTE.floorSeen : '#3a2a63';
      if (near > 0.55) fill = PALETTE.floorNear;
      ctx.fillStyle = fill;
      ctx.fillRect(g.x + x * g.cell, g.y + y * g.cell, g.cell + 1, g.cell + 1);
      if (seen && hash2(x, y) > 0.6) {
        ctx.fillStyle = 'rgba(255,233,184,0.10)';
        ctx.beginPath();
        ctx.arc(g.x + (x + 0.3 + hash2(y, x) * 0.4) * g.cell, g.y + (y + 0.35) * g.cell, g.cell * 0.07, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  drawPathLine(ctx, g, ui.previewPath, 'rgba(255,255,255,0.75)', 3);
  drawPathLine(ctx, g, world.hintPath, PALETTE.gold, 5);
  drawItems(ctx, world, g, now);
  drawWalls(ctx, world, g);
  drawGates(ctx, world, g);
  drawExit(ctx, world, g, now);
  drawStart(ctx, world, g);
  for (const wisp of world.sentries) {
    if (world.explored.has(wisp.cell)) drawWisp(ctx, g, wisp, now);
  }
  drawKeeper(ctx, world, g, now);
  if (!world.exitSeen && world.state === 'playing') drawBeaconArrow(ctx, world, g, now);
  drawEffects(ctx, world, g);
  // Lantern falloff: darkness presses in beyond the light radius, but
  // explored corridors stay readable under it.
  const cx = g.x + (world.px + 0.5) * g.cell;
  const cy = g.y + (world.py + 0.5) * g.cell;
  const radius = world.spec.light * g.cell * 1.55;
  const dark = ctx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius);
  dark.addColorStop(0, 'rgba(10,6,24,0)');
  dark.addColorStop(0.72, 'rgba(10,6,24,0.12)');
  dark.addColorStop(1, 'rgba(8,5,20,0.34)');
  ctx.fillStyle = dark;
  ctx.fillRect(MAZE_RECT.x, MAZE_RECT.y, MAZE_RECT.width, MAZE_RECT.height);
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, g.cell * 2.4);
  glow.addColorStop(0, 'rgba(255,190,90,0.34)');
  glow.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, g.cell * 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawPathLine(ctx, g, path, colour, width) {
  if (!path || path.length < 2) return;
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.setLineDash([2, 9]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  path.forEach((id, i) => {
    // Path cells need maze width; recover x/y from the geometry stride.
    const cols = Math.round(g.width / g.cell);
    const x = g.x + ((id % cols) + 0.5) * g.cell;
    const y = g.y + (Math.floor(id / cols) + 0.5) * g.cell;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.restore();
}

function drawWalls(ctx, world, g) {
  const { maze } = world;
  ctx.lineCap = 'round';
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const id = cellId(maze, x, y);
      const seen = world.explored.has(id);
      const walls = maze.walls[id];
      const x0 = g.x + x * g.cell, y0 = g.y + y * g.cell;
      const x1 = x0 + g.cell, y1 = y0 + g.cell;
      const segments = [];
      if (walls & 1) segments.push([x0, y0, x1, y0]);
      if (walls & 8) segments.push([x0, y0, x0, y1]);
      if (y === maze.rows - 1 && (walls & 4)) segments.push([x0, y1, x1, y1]);
      if (x === maze.cols - 1 && (walls & 2)) segments.push([x1, y0, x1, y1]);
      for (const [ax, ay, bx, by] of segments) {
        // Stone base, hedge body, leaf highlights: three strokes per wall.
        ctx.strokeStyle = seen ? PALETTE.hedgeDark : '#2e2150';
        ctx.lineWidth = Math.max(7, g.cell * 0.24);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
        ctx.strokeStyle = seen ? PALETTE.hedge : '#4a3875';
        ctx.lineWidth = Math.max(5, g.cell * 0.17);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
        if (seen) {
          ctx.fillStyle = PALETTE.hedgeLight;
          for (let i = 0; i < 3; i++) {
            const t = 0.2 + i * 0.3 + hash2(ax + i, ay) * 0.12;
            const lx = ax + (bx - ax) * t, ly = ay + (by - ay) * t;
            ctx.beginPath();
            ctx.arc(lx, ly - g.cell * 0.03, Math.max(2, g.cell * 0.055), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  }
  // Stone posts where hedges meet.
  ctx.fillStyle = PALETTE.stone;
  for (let y = 0; y <= maze.rows; y++) {
    for (let x = 0; x <= maze.cols; x++) {
      ctx.beginPath();
      ctx.arc(g.x + x * g.cell, g.y + y * g.cell, Math.max(2.4, g.cell * 0.075), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawGates(ctx, world, g) {
  for (const gate of world.maze.gates.values()) {
    if (!gate.locked) continue;
    const a = cellXY(world.maze, gate.a), b = cellXY(world.maze, gate.b);
    const mx = g.x + ((a.x + b.x) / 2 + 0.5) * g.cell;
    const my = g.y + ((a.y + b.y) / 2 + 0.5) * g.cell;
    const vertical = a.x !== b.x;
    ctx.save();
    ctx.translate(mx, my);
    if (!vertical) ctx.rotate(Math.PI / 2);
    const h = g.cell * 0.92;
    ctx.fillStyle = 'rgba(20,14,36,0.85)';
    ctx.fillRect(-5, -h / 2, 10, h);
    ctx.strokeStyle = '#c8ccd8';
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(0, i * h / 5 - h / 10); ctx.lineTo(0, i * h / 5 + h / 10); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6, i * h / 5); ctx.lineTo(6, i * h / 5); ctx.stroke();
    }
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.arc(0, 0, Math.max(5, g.cell * 0.16), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a4300';
    ctx.beginPath(); ctx.arc(0, -2, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-1.6, -1, 3.2, 6);
    ctx.restore();
  }
}

function drawExit(ctx, world, g, now) {
  const { x, y } = cellXY(world.maze, world.exit);
  const cx = g.x + (x + 0.5) * g.cell;
  const cy = g.y + (y + 0.5) * g.cell;
  const pulse = 0.75 + 0.25 * Math.sin(now * 3.2);
  const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, g.cell * 1.7);
  halo.addColorStop(0, 'rgba(125,255,176,' + (0.55 * pulse) + ')');
  halo.addColorStop(1, 'rgba(125,255,176,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(cx, cy, g.cell * 1.7, 0, Math.PI * 2); ctx.fill();
  // Glowing archway: the one unmistakable way out.
  const w = g.cell * 0.72, h = g.cell * 0.88;
  ctx.fillStyle = PALETTE.exitCore;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy - h * 0.08);
  ctx.quadraticCurveTo(cx, cy - h * 0.72, cx + w / 2, cy - h * 0.08);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = PALETTE.exitGlow;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#0c5a34';
  ctx.font = '800 ' + Math.max(11, g.cell * 0.3) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', cx, cy + h * 0.22);
  ctx.fillStyle = PALETTE.exitGlow;
  ctx.font = '800 ' + Math.max(13, g.cell * 0.42) + 'px system-ui, sans-serif';
  ctx.fillText('★', cx, cy - h * 0.62);
  ctx.textAlign = 'left';
}

function drawStart(ctx, world, g) {
  const { x, y } = cellXY(world.maze, world.start);
  const cx = g.x + (x + 0.5) * g.cell, cy = g.y + (y + 0.5) * g.cell;
  ctx.strokeStyle = 'rgba(243,229,195,0.8)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath(); ctx.arc(cx, cy, g.cell * 0.34, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = '700 ' + Math.max(10, g.cell * 0.24) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('START', cx, cy - g.cell * 0.42);
  ctx.textAlign = 'left';
}

function drawItems(ctx, world, g, now) {
  for (const [id, item] of world.items) {
    if (!world.explored.has(id)) continue;
    const { x, y } = cellXY(world.maze, id);
    const cx = g.x + (x + 0.5) * g.cell;
    const cy = g.y + (y + 0.5) * g.cell + Math.sin(now * 2.4 + id) * 2;
    const s = g.cell;
    ctx.save();
    ctx.translate(cx, cy);
    if (item.kind === 'key') {
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = Math.max(3, s * 0.09);
      ctx.beginPath(); ctx.arc(-s * 0.14, -s * 0.1, s * 0.16, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.02, s * 0.02); ctx.lineTo(s * 0.3, s * 0.3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s * 0.18, s * 0.18); ctx.lineTo(s * 0.3, s * 0.08); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s * 0.27, s * 0.27); ctx.lineTo(s * 0.38, s * 0.17); ctx.stroke();
    } else if (item.kind === 'oil') {
      ctx.fillStyle = '#8a4b16';
      roundRect(ctx, -s * 0.16, -s * 0.1, s * 0.32, s * 0.42, 5); ctx.fill();
      ctx.fillStyle = PALETTE.ember;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.38);
      ctx.quadraticCurveTo(s * 0.14, -s * 0.16, 0, -s * 0.08);
      ctx.quadraticCurveTo(-s * 0.14, -s * 0.16, 0, -s * 0.38);
      ctx.fill();
    } else if (item.kind === 'treasure') {
      ctx.fillStyle = PALETTE.exitGlow;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.34); ctx.lineTo(s * 0.26, -s * 0.05);
      ctx.lineTo(0, s * 0.36); ctx.lineTo(-s * 0.26, -s * 0.05);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
    } else if (item.kind === 'trap') {
      ctx.strokeStyle = item.sprung ? '#7a4450' : PALETTE.danger;
      ctx.lineWidth = Math.max(2.5, s * 0.07);
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * s * 0.24 - s * 0.1, s * 0.3);
        ctx.lineTo(i * s * 0.24, -s * 0.28);
        ctx.lineTo(i * s * 0.24 + s * 0.1, s * 0.3);
        ctx.stroke();
      }
    } else if (item.kind === 'lore') {
      ctx.fillStyle = PALETTE.parchment;
      roundRect(ctx, -s * 0.2, -s * 0.26, s * 0.4, s * 0.52, 3); ctx.fill();
      ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-s * 0.12, -s * 0.12 + i * s * 0.14);
        ctx.lineTo(s * 0.12, -s * 0.12 + i * s * 0.14);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  // Chalk crosses stay visible on explored cells.
  ctx.strokeStyle = PALETTE.chalk;
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  for (const id of world.chalk) {
    const { x, y } = cellXY(world.maze, id);
    const cx = g.x + (x + 0.5) * g.cell, cy = g.y + (y + 0.5) * g.cell;
    const r = g.cell * 0.22;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }
}

function drawWisp(ctx, g, wisp, now) {
  const cx = g.x + (wisp.px + 0.5) * g.cell;
  const cy = g.y + (wisp.py + 0.5) * g.cell + Math.sin(now * 3 + wisp.phase) * 3;
  const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, g.cell * 0.75);
  halo.addColorStop(0, 'rgba(155,231,255,0.75)');
  halo.addColorStop(1, 'rgba(155,231,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(cx, cy, g.cell * 0.75, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#dff6ff';
  ctx.beginPath(); ctx.arc(cx, cy, g.cell * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#173a5e';
  ctx.beginPath(); ctx.arc(cx - g.cell * 0.07, cy - 2, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + g.cell * 0.07, cy - 2, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(155,231,255,0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - g.cell * 0.14, cy + g.cell * 0.16);
  ctx.quadraticCurveTo(cx, cy + g.cell * 0.42, cx + g.cell * 0.14, cy + g.cell * 0.16);
  ctx.stroke();
}

function drawKeeper(ctx, world, g, now) {
  const cx = g.x + (world.px + 0.5) * g.cell;
  const cy = g.y + (world.py + 0.5) * g.cell;
  const s = g.cell * 1.14;
  const bob = Math.sin(now * 7) * (world.queue.length ? 2 : 0.7);
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, s * 0.42, s * 0.3, s * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak, hood, face, and the lantern held toward the facing direction.
  ctx.fillStyle = '#7a2e4d';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.42);
  ctx.quadraticCurveTo(s * 0.34, -s * 0.1, s * 0.3, s * 0.42);
  ctx.quadraticCurveTo(0, s * 0.52, -s * 0.3, s * 0.42);
  ctx.quadraticCurveTo(-s * 0.34, -s * 0.1, 0, -s * 0.42);
  ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(0, -s * 0.2, s * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5c2140';
  ctx.beginPath(); ctx.arc(0, -s * 0.27, s * 0.2, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b1830';
  ctx.beginPath(); ctx.arc(-s * 0.06, -s * 0.19, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.06, -s * 0.19, 2.2, 0, Math.PI * 2); ctx.fill();
  const offsets = { north: [0.3, -0.34], east: [0.4, 0.02], south: [0.3, 0.3], west: [-0.4, 0.02] };
  const [ox, oy] = offsets[world.facing] || offsets.east;
  const lx = ox * s, ly = oy * s;
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, s * 0.05); ctx.lineTo(lx, ly); ctx.stroke();
  const lampGlow = ctx.createRadialGradient(lx, ly, 2, lx, ly, s * 0.62);
  lampGlow.addColorStop(0, 'rgba(255,210,110,0.95)');
  lampGlow.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = lampGlow;
  ctx.beginPath(); ctx.arc(lx, ly, s * 0.62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a3319';
  roundRect(ctx, lx - s * 0.11, ly - s * 0.16, s * 0.22, s * 0.32, 4); ctx.fill();
  ctx.fillStyle = '#ffe6a3';
  roundRect(ctx, lx - s * 0.07, ly - s * 0.11, s * 0.14, s * 0.22, 3); ctx.fill();
  if (world.time < world.immuneUntil) {
    // Grace ring after a wisp hit: wisps cannot touch you while it shows.
    ctx.strokeStyle = 'rgba(155,231,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.arc(0, 0, s * 0.52, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

// A small green arrow orbiting the keeper points toward the unseen exit
// gate, so the beacon is felt in the maze and not only read in the HUD.
function drawBeaconArrow(ctx, world, g, now) {
  const exit = cellXY(world.maze, world.exit);
  const angle = Math.atan2(exit.y - world.py, exit.x - world.px);
  const cx = g.x + (world.px + 0.5) * g.cell + Math.cos(angle) * g.cell * 0.62;
  const cy = g.y + (world.py + 0.5) * g.cell + Math.sin(angle) * g.cell * 0.62;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.globalAlpha = 0.65 + 0.3 * Math.sin(now * 3.4);
  ctx.fillStyle = PALETTE.exitGlow;
  ctx.beginPath();
  ctx.moveTo(9, 0); ctx.lineTo(-6, -6); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawEffects(ctx, world, g) {
  for (const p of world.particles) {
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(g.x + p.x * g.cell, g.y + p.y * g.cell, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const f of world.floaters) {
    ctx.globalAlpha = clamp(1.4 - f.age, 0, 1);
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillStyle = '#120c26';
    const fx = g.x + (f.x + 0.5) * g.cell;
    const fy = g.y + (f.y + 0.18) * g.cell - f.age * 34;
    ctx.fillText(f.text, fx + 2, fy + 2);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, fx, fy);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawSidePanel(ctx, world, ui, now) {
  const x = PANEL_RECT.x + 18;
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = '800 21px Georgia, serif';
  ctx.fillText('Map that fills as you go', x, PANEL_RECT.y + 36);
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(exploredPercent(world) + '% mapped · depth ' + world.depth + ' · ' + world.difficulty.name, x, PANEL_RECT.y + 58);
  drawMinimap(ctx, world, x, PANEL_RECT.y + 70, PANEL_RECT.width - 36, 238, now);
  // Run ledger: the counted run, in one glance.
  const rows = [
    ['Time', formatTime(world.time), 'Steps', String(world.steps)],
    ['Score', String(world.score), 'Keys held', String(world.keys)],
    ['Gates opened', String(world.gatesOpened), 'Treasure', String(world.treasures)],
    ['Chalk marks', String(world.chalk.size), 'Beacon', beaconDistance(world) + ' cells'],
  ];
  ctx.font = '600 15px system-ui, sans-serif';
  rows.forEach((row, i) => {
    const y = PANEL_RECT.y + 336 + i * 25;
    ctx.fillStyle = PALETTE.parchmentDim;
    ctx.fillText(row[0], x, y);
    ctx.fillText(row[2], x + 168, y);
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillText(row[1], x + 104, y);
    ctx.fillText(row[3], x + 262, y);
    ctx.font = '600 15px system-ui, sans-serif';
  });
  for (const button of panelButtons(world, ui)) drawButton(ctx, button, ui.hoverButton === button.id);
  // Message scroll at the panel foot.
  const my = 698;
  roundRect(ctx, x, my, PANEL_RECT.width - 36, 52, 10);
  ctx.fillStyle = 'rgba(13,10,28,0.72)'; ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = '600 14.5px system-ui, sans-serif';
  wrapText(ctx, world.message, x + 12, my + 19, PANEL_RECT.width - 60, 17, 2);
}

function drawMinimap(ctx, world, x, y, width, height, now) {
  const { maze } = world;
  roundRect(ctx, x, y, width, height, 12);
  ctx.fillStyle = '#120c26'; ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  const cell = Math.min((width - 16) / maze.cols, (height - 16) / maze.rows);
  const ox = x + (width - cell * maze.cols) / 2;
  const oy = y + (height - cell * maze.rows) / 2;
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      const id = cellId(maze, cx, cy);
      if (!world.explored.has(id)) continue;
      ctx.fillStyle = '#6d548f';
      ctx.fillRect(ox + cx * cell, oy + cy * cell, cell + 0.5, cell + 0.5);
    }
  }
  ctx.strokeStyle = PALETTE.hedgeLight;
  ctx.lineWidth = Math.max(1.6, cell * 0.16);
  ctx.lineCap = 'round';
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      const id = cellId(maze, cx, cy);
      if (!world.explored.has(id)) continue;
      const walls = maze.walls[id];
      const x0 = ox + cx * cell, y0 = oy + cy * cell;
      ctx.beginPath();
      if (walls & 1) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + cell, y0); }
      if (walls & 8) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + cell); }
      if (cy === maze.rows - 1 && (walls & 4)) { ctx.moveTo(x0, y0 + cell); ctx.lineTo(x0 + cell, y0 + cell); }
      if (cx === maze.cols - 1 && (walls & 2)) { ctx.moveTo(x0 + cell, y0); ctx.lineTo(x0 + cell, y0 + cell); }
      ctx.stroke();
    }
  }
  for (const id of world.chalk) {
    const { x: cx, y: cy } = cellXY(maze, id);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const [id, item] of world.items) {
    if (!world.explored.has(id)) continue;
    if (item.kind !== 'key' && item.kind !== 'oil') continue;
    const { x: cx, y: cy } = cellXY(maze, id);
    ctx.fillStyle = item.kind === 'key' ? PALETTE.gold : PALETTE.ember;
    ctx.beginPath(); ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, 3, 0, Math.PI * 2); ctx.fill();
  }
  if (world.hintPath) {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([2, 5]);
    ctx.beginPath();
    world.hintPath.forEach((id, i) => {
      const { x: cx, y: cy } = cellXY(maze, id);
      const px = ox + (cx + 0.5) * cell, py = oy + (cy + 0.5) * cell;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Exit star appears once discovered; before that a pulsing beacon
  // arrow at the map edge points the keeper onward.
  const exitXY = cellXY(maze, world.exit);
  if (world.exitSeen) {
    ctx.fillStyle = PALETTE.exitGlow;
    ctx.font = '800 ' + Math.max(14, cell * 1.1) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★', ox + (exitXY.x + 0.5) * cell, oy + (exitXY.y + 0.72) * cell);
    ctx.textAlign = 'left';
  } else {
    ctx.globalAlpha = 0.55 + 0.35 * Math.sin(now * 3);
    ctx.fillStyle = PALETTE.exitGlow;
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText('EXIT ↗', x + width - 82, y + 24);
    ctx.globalAlpha = 1;
  }
  const pulse = 3.6 + Math.sin(now * 4) * 0.8;
  ctx.fillStyle = PALETTE.ember;
  ctx.beginPath();
  ctx.arc(ox + (world.px + 0.5) * cell, oy + (world.py + 0.5) * cell, pulse + 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ox + (world.px + 0.5) * cell, oy + (world.py + 0.5) * cell, pulse, 0, Math.PI * 2);
  ctx.fill();
}

function drawButton(ctx, button, hovered) {
  roundRect(ctx, button.x, button.y, button.w, button.h, 11);
  ctx.fillStyle = button.selected ? '#6d3f16' : hovered ? '#3a2a63' : '#2c2049';
  ctx.fill();
  ctx.strokeStyle = button.selected ? PALETTE.ember : PALETTE.panelEdge;
  ctx.lineWidth = button.selected ? 3 : 2;
  ctx.stroke();
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 6);
  ctx.textAlign = 'left';
}

function overlayCard(ctx, title, subtitle) {
  ctx.fillStyle = 'rgba(9,6,20,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const card = { x: 340, y: 150, width: 600, height: 500 };
  panelBox(ctx, card, 'rgba(32,22,60,0.97)');
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = '800 44px Georgia, serif';
  ctx.fillText(title, VIEW.width / 2, card.y + 72);
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText(subtitle, VIEW.width / 2, card.y + 108);
  ctx.textAlign = 'left';
  return card;
}

function statRows(ctx, rows, y, spacing) {
  const step = spacing || 36;
  ctx.font = '600 19px system-ui, sans-serif';
  rows.forEach((row, i) => {
    ctx.fillStyle = PALETTE.parchmentDim;
    ctx.fillText(row[0], 470, y + i * step);
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(row[1], 810, y + i * step);
    ctx.textAlign = 'left';
    ctx.font = '600 19px system-ui, sans-serif';
  });
}

function drawTitle(ctx, world, ui, now) {
  ctx.fillStyle = 'rgba(9,6,20,0.38)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const grad = ctx.createLinearGradient(0, 0, 760, 0);
  grad.addColorStop(0, 'rgba(16,10,34,0.94)');
  grad.addColorStop(1, 'rgba(16,10,34,0.25)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 760, VIEW.height);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.ember;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('A LANTERN, A HEDGE, A WAY OUT', 120, 118);
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = '800 76px Georgia, serif';
  ctx.fillText('Emberwick', 116, 196);
  ctx.fillText('Labyrinth', 116, 274);
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = '600 19px system-ui, sans-serif';
  wrapText(ctx, 'You keep the last lantern of Emberwick. Cross the shifting hedge before the oil dies: find brass keys, open iron gates, dodge sentry wisps, and reach the glowing EXIT.', 120, 322, 540, 27, 3);
  const lines = [
    'Move: WASD / arrows, or click a corridor to auto-walk',
    'Map fills as you explore · run is timed and step-counted',
    'H compass hint · C chalk mark · X hedge-shear',
    'P pause · R restart · M mute · right-click marks chalk',
  ];
  ctx.font = '600 17px system-ui, sans-serif';
  lines.forEach((line, i) => {
    ctx.fillStyle = i === 1 ? PALETTE.exitGlow : PALETTE.parchment;
    ctx.fillText('•  ' + line, 120, 428 + i * 28);
  });
  for (const button of titleButtons(ui)) {
    drawButton(ctx, button, ui.hoverButton === button.id);
    if (button.id.startsWith('difficulty')) {
      const d = DIFFICULTIES[Number(button.id.slice(-1))];
      ctx.fillStyle = PALETTE.parchmentDim;
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      wrapText(ctx, d.blurb, button.x + button.w / 2, button.y + 82, button.w, 16, 1);
      ctx.textAlign = 'left';
    }
  }
  void world; void now;
}

function drawPaused(ctx, world) {
  overlayCard(ctx, 'Paused', 'The lantern waits. Depth ' + world.depth + ' · ' + formatTime(world.time) + ' · ' + world.steps + ' steps');
  statRows(ctx, [
    ['Score', String(world.score)],
    ['Oil remaining', Math.ceil(world.oil) + ' / ' + world.oilMax],
    ['Map filled', exploredPercent(world) + '%'],
    ['Keys held', String(world.keys)],
  ], 340);
  drawButton(ctx, { ...overlayButton(), label: 'Resume  (P / Enter)' }, false);
}

function drawComplete(ctx, world) {
  const card = overlayCard(ctx, 'Gate reached!', 'Depth ' + world.depth + ' cleared — the hedge sighs behind you.');
  const f = world.finished || { exitBase: 0, oilBonus: 0, timeBonus: 0, exploreBonus: 0 };
  statRows(ctx, [
    ['Time', formatTime(world.time)],
    ['Steps counted', String(world.steps)],
    ['Map filled', exploredPercent(world) + '%'],
    ['Exit bonus', '+' + f.exitBase],
    ['Oil bonus', '+' + f.oilBonus],
    ['Speed bonus', '+' + f.timeBonus],
    ['Exploring bonus', '+' + f.exploreBonus],
    ['TOTAL SCORE', String(world.score)],
  ], card.y + 150, 32);
  drawButton(ctx, { ...overlayButton(), label: 'Descend to depth ' + (world.depth + 1) + '  (Enter)' }, false);
}

function drawGameOver(ctx, world) {
  const card = overlayCard(ctx, 'The lantern died', 'Depth ' + world.depth + ' keeps its secret this time.');
  statRows(ctx, [
    ['Time survived', formatTime(world.time)],
    ['Steps counted', String(world.steps)],
    ['Map filled', exploredPercent(world) + '%'],
    ['Gates opened', String(world.gatesOpened)],
    ['Score', String(world.score)],
  ], card.y + 170);
  drawButton(ctx, { ...overlayButton(), label: 'Relight and retry depth ' + world.depth + '  (Enter)' }, false);
}
