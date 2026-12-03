// Disegno di risorse, strutture, personaggio, pila.
'use strict';

// ---------- Disegno dei singoli oggetti ----------
function shadow(ctx, x, y, rx, ry) {
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}
function circle(ctx, x, y, r, col) {
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

function drawRock(ctx, x, y, s, base, light) {
  shadow(ctx, x, y + 6 * s, 13 * s, 5 * s);
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.moveTo(x - 13 * s, y + 6 * s); ctx.lineTo(x - 10 * s, y - 6 * s); ctx.lineTo(x - 2 * s, y - 11 * s);
  ctx.lineTo(x + 9 * s, y - 8 * s); ctx.lineTo(x + 13 * s, y + 5 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.moveTo(x - 9 * s, y - 5 * s); ctx.lineTo(x - 2 * s, y - 10 * s); ctx.lineTo(x + 6 * s, y - 7 * s);
  ctx.lineTo(x - 1 * s, y - 3 * s); ctx.closePath(); ctx.fill();
}

function drawNode(ctx, n, alive, time) {
  const x = n.x, y = n.y;
  switch (n.type) {
    case 'cespuglio':
      if (!alive) { circle(ctx, x, y + 1, 6, '#4f7a3a'); return; }
      shadow(ctx, x, y + 5, 10, 3);
      circle(ctx, x - 5, y - 2, 7, '#3f7a2e'); circle(ctx, x + 5, y - 2, 7, '#3f7a2e'); circle(ctx, x, y - 7, 7, '#4a8a36');
      for (const [dx, dy] of [[-5, -4], [3, -8], [6, -1], [-1, 0], [0, -11]]) circle(ctx, x + dx, y + dy, 2, '#c8385a');
      return;
    case 'rametti':
      if (!alive) return;
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 8, y + 4); ctx.lineTo(x + 7, y - 3);
      ctx.moveTo(x - 6, y - 4); ctx.lineTo(x + 8, y + 5); ctx.moveTo(x + 2, y); ctx.lineTo(x + 5, y - 6); ctx.stroke();
      return;
    case 'sassi':
      if (!alive) return;
      circle(ctx, x - 5, y + 2, 4, '#9b978d'); circle(ctx, x + 4, y + 3, 3, '#b0ab9f'); circle(ctx, x + 1, y - 3, 3.5, '#8a867c');
      return;
    case 'erba': {
      if (!alive) return;
      ctx.strokeStyle = '#3f7a2e'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      const sway = Math.sin(time * 2 + x) * 2;
      ctx.beginPath();
      for (let i = -2; i <= 2; i++) { ctx.moveTo(x + i * 3, y + 6); ctx.lineTo(x + i * 4 + sway, y - 7 + Math.abs(i) * 2); }
      ctx.stroke();
      return;
    }
    case 'palma': {
      if (!alive) { circle(ctx, x, y + 2, 4, '#8b6a3e'); return; }
      shadow(ctx, x + 4, y + 6, 12, 4);
      ctx.strokeStyle = '#8b6a3e'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y + 6); ctx.quadraticCurveTo(x + 6, y - 8, x + 2, y - 22); ctx.stroke();
      ctx.strokeStyle = '#3d8b3d'; ctx.lineWidth = 3;
      const sway = Math.sin(time * 1.3 + x) * 1.5;
      for (let a = 0; a < 5; a++) {
        const ang = a / 5 * Math.PI * 2 + 0.3;
        ctx.beginPath(); ctx.moveTo(x + 2, y - 22);
        ctx.quadraticCurveTo(x + 2 + Math.cos(ang) * 8, y - 26 + Math.sin(ang) * 6, x + 2 + Math.cos(ang) * 14 + sway, y - 20 + Math.sin(ang) * 9);
        ctx.stroke();
      }
      return;
    }
    case 'albero':
    case 'quercia': {
      const big = n.type === 'quercia';
      const s = big ? 1.4 : 1;
      if (!alive) { circle(ctx, x, y + 2, 5 * s, '#7a5230'); circle(ctx, x, y + 2, 3 * s, '#a07548'); return; }
      shadow(ctx, x, y + 6, 15 * s, 5 * s);
      ctx.fillStyle = '#6b4627'; ctx.fillRect(x - 3 * s, y - 6 * s, 6 * s, 12 * s);
      const c1 = big ? '#2f6b2a' : '#3f8a35', c2 = big ? '#3a7d32' : '#4fa043';
      circle(ctx, x - 7 * s, y - 12 * s, 9 * s, c1);
      circle(ctx, x + 7 * s, y - 12 * s, 9 * s, c1);
      circle(ctx, x, y - 19 * s, 10 * s, c2);
      circle(ctx, x - 3 * s, y - 21 * s, 4 * s, 'rgba(255,255,255,0.12)');
      return;
    }
    default: { // rocce e vene
      if (!alive) { circle(ctx, x - 4, y + 3, 3, '#8a867c'); circle(ctx, x + 4, y + 2, 2.5, '#8a867c'); return; }
      drawRock(ctx, x, y, 1, '#7d7a72', '#a19d93');
      const spec = { carbone: '#1f1f1f', ferro: '#c26b3a', oro: '#f2c230' }[n.type];
      if (spec) {
        const pts = [[-6, -2], [3, -5], [6, 1], [-2, 2], [0, -8]];
        for (const [dx, dy] of pts) circle(ctx, x + dx, y + dy, 2, spec);
        if (n.type === 'oro') circle(ctx, x + 3, y - 5, 1, '#fff6c8');
      }
    }
  }
}

function drawStruct(ctx, s, time) {
  const x = s.x, y = s.y;
  switch (s.t) {
    case 'falo': {
      for (let a = 0; a < 7; a++) circle(ctx, x + Math.cos(a / 7 * 6.28) * 10, y + Math.sin(a / 7 * 6.28) * 6, 3.5, '#8a867c');
      ctx.fillStyle = '#6b4627'; ctx.fillRect(x - 8, y - 2, 16, 3);
      const f = Math.sin(time * 12) * 2;
      ctx.fillStyle = 'rgba(255,170,40,0.25)';
      ctx.beginPath(); ctx.arc(x, y - 6, 22 + f, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f08a24';
      ctx.beginPath(); ctx.moveTo(x - 7, y); ctx.quadraticCurveTo(x - 4, y - 16 - f, x, y - 20 - f);
      ctx.quadraticCurveTo(x + 4, y - 12, x + 7, y); ctx.fill();
      ctx.fillStyle = '#ffd54a';
      ctx.beginPath(); ctx.moveTo(x - 3, y); ctx.quadraticCurveTo(x, y - 10 + f, x + 3, y); ctx.fill();
      return;
    }
    case 'ceppo':
      shadow(ctx, x, y + 7, 13, 4);
      ctx.fillStyle = '#7a5230'; ctx.fillRect(x - 11, y - 8, 22, 14);
      ctx.fillStyle = '#c9a06a';
      ctx.beginPath(); ctx.ellipse(x, y - 8, 11, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#a07548'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(x, y - 8, 6, 2.5, 0, 0, Math.PI * 2); ctx.stroke();
      // accetta piantata
      ctx.fillStyle = '#6b4627'; ctx.fillRect(x + 2, y - 22, 3, 14);
      ctx.fillStyle = '#9b978d'; ctx.fillRect(x - 4, y - 22, 8, 5);
      return;
    case 'falegnameria':
      shadow(ctx, x, y + 9, 22, 5);
      ctx.fillStyle = '#5a3a20'; ctx.fillRect(x - 18, y - 2, 4, 11); ctx.fillRect(x + 14, y - 2, 4, 11);
      ctx.fillStyle = '#9a6a3a'; ctx.fillRect(x - 21, y - 13, 42, 12);
      ctx.fillStyle = '#b8834d'; ctx.fillRect(x - 21, y - 13, 42, 3);
      // assi impilate
      ctx.fillStyle = '#d4a86e'; ctx.fillRect(x - 17, y - 19, 18, 3); ctx.fillRect(x - 15, y - 22, 18, 3);
      // sega
      ctx.fillStyle = '#c0c4ca';
      ctx.beginPath(); ctx.moveTo(x + 4, y - 14); ctx.lineTo(x + 18, y - 14); ctx.lineTo(x + 18, y - 19); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6b4627'; ctx.fillRect(x + 1, y - 17, 4, 4);
      return;
    case 'forgia': {
      shadow(ctx, x, y + 8, 18, 5);
      // focolare
      ctx.fillStyle = '#5f5b54'; ctx.fillRect(x - 18, y - 10, 16, 16);
      const g = 0.6 + Math.sin(time * 6) * 0.25;
      ctx.fillStyle = `rgba(255,110,20,${g})`; ctx.fillRect(x - 15, y - 7, 10, 6);
      // incudine
      ctx.fillStyle = '#3d4148';
      ctx.fillRect(x + 4, y - 2, 8, 8);
      ctx.beginPath(); ctx.moveTo(x - 1, y - 9); ctx.lineTo(x + 18, y - 9); ctx.lineTo(x + 15, y - 3); ctx.lineTo(x + 2, y - 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5c616a'; ctx.fillRect(x, y - 9, 18, 2);
      return;
    }
    case 'barca': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath(); ctx.ellipse(x, y + 8, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a5230';
      ctx.beginPath(); ctx.moveTo(x - 26, y - 4); ctx.lineTo(x + 26, y - 4); ctx.lineTo(x + 18, y + 8); ctx.lineTo(x - 18, y + 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a07548'; ctx.fillRect(x - 24, y - 6, 48, 3);
      ctx.fillStyle = '#6b4627'; ctx.fillRect(x - 1.5, y - 34, 3, 30);
      ctx.fillStyle = '#efe6d0';
      ctx.beginPath(); ctx.moveTo(x + 2, y - 32); ctx.lineTo(x + 20, y - 10); ctx.lineTo(x + 2, y - 10); ctx.closePath(); ctx.fill();
      return;
    }
    case 'fornace': {
      shadow(ctx, x, y + 8, 17, 5);
      ctx.fillStyle = '#6f6b63';
      ctx.beginPath(); ctx.arc(x, y - 4, 16, Math.PI, 0); ctx.lineTo(x + 16, y + 8); ctx.lineTo(x - 16, y + 8); ctx.fill();
      ctx.fillStyle = '#8d8a80'; ctx.fillRect(x - 4, y - 28, 8, 10);
      const g = 0.6 + Math.sin(time * 5) * 0.2;
      ctx.fillStyle = `rgba(255,120,30,${g})`;
      ctx.beginPath(); ctx.arc(x, y + 2, 6, Math.PI, 0); ctx.lineTo(x + 6, y + 8); ctx.lineTo(x - 6, y + 8); ctx.fill();
      return;
    }
    case 'rifugio':
      shadow(ctx, x, y + 12, 26, 6);
      ctx.fillStyle = '#9a6a3a'; ctx.fillRect(x - 20, y - 14, 40, 26);
      ctx.fillStyle = '#7a5230';
      for (let i = 0; i < 4; i++) ctx.fillRect(x - 20, y - 12 + i * 7, 40, 1.5);
      ctx.fillStyle = '#4a2f1a'; ctx.fillRect(x - 5, y - 2, 10, 14);
      ctx.fillStyle = '#b5523b';
      ctx.beginPath(); ctx.moveTo(x - 26, y - 12); ctx.lineTo(x, y - 34); ctx.lineTo(x + 26, y - 12); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      ctx.beginPath(); ctx.moveTo(x, y - 34); ctx.lineTo(x + 26, y - 12); ctx.lineTo(x, y - 12); ctx.fill();
      return;
    case 'totem': {
      const g = 0.25 + Math.sin(time * 2) * 0.1;
      ctx.fillStyle = `rgba(255,215,80,${g})`;
      ctx.beginPath(); ctx.arc(x, y - 14, 22, 0, Math.PI * 2); ctx.fill();
      shadow(ctx, x, y + 6, 10, 4);
      ctx.fillStyle = '#8a867c'; ctx.fillRect(x - 10, y - 2, 20, 8);
      ctx.fillStyle = '#e0b030'; ctx.fillRect(x - 6, y - 30, 12, 28);
      ctx.fillStyle = '#f7d96a'; ctx.fillRect(x - 6, y - 30, 4, 28);
      ctx.fillStyle = '#5a4210'; ctx.fillRect(x - 3, y - 24, 2, 2); ctx.fillRect(x + 2, y - 24, 2, 2); ctx.fillRect(x - 2, y - 18, 5, 2);
      return;
    }
  }
}

function drawPlayer(ctx, p, time) {
  const bob = p.moving ? Math.sin(p.step * 0.35) * 1.5 : Math.sin(time * 2) * 0.5;
  const x = p.x, y = p.y;
  shadow(ctx, x, y + 8, 9, 3.5);
  // gambe
  ctx.fillStyle = '#3b4a6b';
  const leg = p.moving ? Math.sin(p.step * 0.35) * 3 : 0;
  ctx.fillRect(x - 5, y + 1 + leg, 4, 7); ctx.fillRect(x + 1, y + 1 - leg, 4, 7);
  // corpo
  ctx.fillStyle = '#d9643a';
  ctx.beginPath(); ctx.ellipse(x, y - 3 + bob, 8, 8, 0, 0, Math.PI * 2); ctx.fill();
  // testa
  circle(ctx, x, y - 14 + bob, 6.5, '#f1c7a0');
  ctx.fillStyle = '#5a3a20';
  ctx.beginPath(); ctx.arc(x, y - 15 + bob, 6.8, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  // occhi verso la direzione
  if (p.fy > -0.5) {
    const ex = p.fx * 2.5;
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(x - 3 + ex, y - 14 + bob, 1.8, 2.2); ctx.fillRect(x + 1.5 + ex, y - 14 + bob, 1.8, 2.2);
  }
}

// Zona del magazzino: pedana di legno con casse.
function drawPad(ctx, s, total) {
  const x = s.x, y = s.y;
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x - 22, y - 18, 46, 42);
  ctx.fillStyle = '#a07548'; ctx.fillRect(x - 24, y - 20, 48, 40);
  ctx.fillStyle = '#8a6239';
  for (let i = 0; i < 5; i++) ctx.fillRect(x - 24, y - 20 + i * 8, 48, 1.5);
  ctx.strokeStyle = '#e9b949'; ctx.lineWidth = 2; ctx.strokeRect(x - 24, y - 20, 48, 40);
  // casse: più roba nel magazzino, più casse
  const crates = Math.min(4, 1 + Math.floor(total / 40));
  const pos = [[-14, -12], [4, -12], [-14, 2], [4, 2]];
  for (let i = 0; i < crates; i++) {
    const [dx, dy] = pos[i];
    ctx.fillStyle = '#7a5230'; ctx.fillRect(x + dx, y + dy, 12, 10);
    ctx.fillStyle = '#c9a06a'; ctx.fillRect(x + dx + 1, y + dy + 1, 10, 2);
  }
}
function drawPadLabel(ctx, s) { label(ctx, 'Magazzino', s.x, s.y - 26); }

function label(ctx, text, x, y) {
  ctx.font = '600 11px -apple-system, system-ui, sans-serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 10;
  ctx.fillStyle = 'rgba(20,24,30,0.7)';
  ctx.fillRect(x - w / 2, y - 11, w, 15);
  ctx.fillStyle = '#f2efe6';
  ctx.fillText(text, x, y);
}

// Cantiere: contorno tratteggiato, struttura in trasparenza, materiali mancanti.
function drawSite(ctx, site, time) {
  const x = site.x, y = site.y;
  ctx.fillStyle = 'rgba(233,185,73,0.12)'; ctx.fillRect(x - 24, y - 20, 48, 40);
  ctx.save();
  ctx.setLineDash([6, 4]); ctx.lineDashOffset = -time * 12;
  ctx.strokeStyle = '#e9b949'; ctx.lineWidth = 2; ctx.strokeRect(x - 24, y - 20, 48, 40);
  ctx.restore();
  ctx.save(); ctx.globalAlpha = 0.35;
  drawStruct(ctx, { t: site.t, x, y }, time);
  ctx.restore();
}
function drawSiteLabel(ctx, site) {
  const x = site.x, y = site.y;
  const need = Object.entries(site.need).filter(([, n]) => n > 0);
  ctx.font = '700 11px -apple-system, system-ui, sans-serif';
  ctx.textAlign = 'left';
  const chipW = 34, total = need.length * chipW;
  let cx = x - total / 2;
  const cy = y - 30;
  ctx.fillStyle = 'rgba(20,24,30,0.75)';
  ctx.fillRect(cx - 4, cy - 8, total + 8, 16);
  for (const [item, n] of need) {
    ctx.fillStyle = ITEM_COLORS[item]; ctx.fillRect(cx, cy - 4, 8, 8);
    ctx.fillStyle = '#f2efe6'; ctx.fillText(String(n), cx + 11, cy + 4);
    cx += chipW;
  }
  label(ctx, STRUCTS[site.t].name, x, cy - 12);
}

// Pila sulla schiena: una colonna per tipo di oggetto.
const PIECE_H = 5, COL_W = 9, COL_GAP = 2, STACK_VIS_MAX = 24, STACK_BASE_Y = 17;
function stackColumns(back) {
  return Object.keys(ITEMS).filter(k => back[k] > 0).map(k => ({ item: k, n: back[k] }));
}
function stackTop(p, back, item) {
  const cols = stackColumns(back);
  const w = cols.length * (COL_W + COL_GAP) - COL_GAP;
  const i = Math.max(0, cols.findIndex(c => c.item === item));
  const n = cols[i] ? Math.min(cols[i].n, STACK_VIS_MAX) : 0;
  return { x: p.x - w / 2 + i * (COL_W + COL_GAP) + COL_W / 2, y: p.y - STACK_BASE_Y - n * PIECE_H };
}
function drawStack(ctx, p, back) {
  const cols = stackColumns(back);
  if (!cols.length) return;
  const w = cols.length * (COL_W + COL_GAP) - COL_GAP;
  const bob = p.moving ? Math.sin(p.step * 0.35) * 1.5 : 0;
  let x = p.x - w / 2;
  for (const c of cols) {
    const n = Math.min(c.n, STACK_VIS_MAX);
    for (let k = 0; k < n; k++) {
      const sway = p.moving ? Math.sin(p.step * 0.2 - k * 0.15) * k * 0.08 : 0;
      const py = p.y - STACK_BASE_Y - (k + 1) * PIECE_H + bob;
      ctx.fillStyle = ITEM_COLORS[c.item];
      ctx.fillRect(x + sway, py, COL_W, PIECE_H);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(x + sway, py + PIECE_H - 1, COL_W, 1);
    }
    if (c.n > STACK_VIS_MAX) label(ctx, String(c.n), x + COL_W / 2 + sway0(p, n), p.y - STACK_BASE_Y - 4 - n * PIECE_H + bob);
    x += COL_W + COL_GAP;
  }
}
function sway0(p, k) { return p.moving ? Math.sin(p.step * 0.2 - k * 0.15) * k * 0.08 : 0; }

// Pezzo in volo (raccolta, scarico, cantiere).
function drawFlyer(ctx, f, tx, ty) {
  const u = Math.min(1, f.t / f.dur);
  const x = f.x0 + (tx - f.x0) * u;
  const y = f.y0 + (ty - f.y0) * u - Math.sin(Math.PI * u) * 28;
  ctx.fillStyle = ITEM_COLORS[f.item];
  ctx.fillRect(x - COL_W / 2, y - PIECE_H / 2, COL_W, PIECE_H);
}

// Freccia sul bordo dello schermo verso un punto fuori vista (coordinate schermo).
function edgeArrow(ctx, sx, sy, vw, vh, color) {
  if (sx >= 0 && sy >= 0 && sx <= vw && sy <= vh) return;
  const ang = Math.atan2(sy - vh / 2, sx - vw / 2);
  const m = 34;
  const ex = Math.max(m, Math.min(vw - m, vw / 2 + Math.cos(ang) * vw));
  const ey = Math.max(130, Math.min(vh - m, vh / 2 + Math.sin(ang) * vh));
  ctx.save();
  ctx.translate(ex, ey); ctx.rotate(ang);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill();
  ctx.restore();
}
