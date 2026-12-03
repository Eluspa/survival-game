// Stato di gioco, logica, disegno.
'use strict';

const SAVE_KEY = 'isola-survival-v1';
const PLAYER_R = 9;
const BASE_SPEED = 110; // px/s
const REACH = 14;       // distanza extra entro cui raccogli

const TILE_COLORS = {
  [T.DEEP]:   ['#1d4e89', '#1e508c', '#1c4b85'],
  [T.WATER]:  ['#2f7fb5', '#3184bb', '#2d7bb0'],
  [T.SAND]:   ['#e8d49a', '#e4cf93', '#ecd8a2'],
  [T.GRASS]:  ['#6fae4f', '#6aa94b', '#74b354'],
  [T.FOREST]: ['#4f8a3c', '#4b8539', '#548f40'],
  [T.ROCKY]:  ['#8d8a80', '#88857b', '#939085'],
};

class Game {
  constructor(seed, saved) {
    this.world = generateWorld(seed);
    const sp = this.world.spawn;
    this.player = { x: sp.x * TILE + TILE / 2, y: sp.y * TILE + TILE / 2, fx: 0, fy: 1, step: 0, moving: false };
    this.inv = {};
    this.tools = { ascia: 0, piccone: 0 };
    this.xp = { raccolta: 0, taglio: 0, miniera: 0, artigiano: 0, esplora: 0 };
    this.got = {};
    this.learned = new Set();
    this.newRecipes = 0;
    this.structs = [];
    this.walked = 0;
    this.gather = { node: -1, progress: 0 };
    this.floaters = [];
    this.hint = null;
    this.time = 0;
    this.ui = { toast() {}, refresh() {} };
    for (const k in ITEMS) this.got[k] = 0;
    if (saved) this.applySave(saved);
  }

  // ---------- Stato derivato ----------
  level(skill) {
    let xp = this.xp[skill], L = 1;
    while (L < SKILL_MAX && xp >= xpForLevel(L)) { xp -= xpForLevel(L); L++; }
    return L;
  }
  levelProgress(skill) {
    let xp = this.xp[skill], L = 1;
    while (L < SKILL_MAX && xp >= xpForLevel(L)) { xp -= xpForLevel(L); L++; }
    if (L >= SKILL_MAX) return { L, cur: 1, need: 1 };
    return { L, cur: xp, need: xpForLevel(L) };
  }
  has(type) { return this.structs.some(s => s.t === type); }
  near(type) {
    const p = this.player;
    return this.structs.some(s => s.t === type && Math.hypot(s.x - p.x, s.y - p.y) <= NEAR_DIST);
  }
  xpMult() {
    let m = 1;
    for (const t of ['rifugio', 'totem']) if (this.has(t)) m += STRUCTS[t].xpBonus;
    return m;
  }
  count(item) { return this.inv[item] || 0; }

  // ---------- Progressione ----------
  addXp(skill, amount) {
    const before = this.level(skill);
    this.xp[skill] += amount * this.xpMult();
    const after = this.level(skill);
    if (after > before) {
      this.ui.toast(`${SKILLS[skill].name} livello ${after}!`, 'level');
      this.checkLearn();
    }
  }
  give(item, qty) {
    if (qty <= 0) return;
    this.inv[item] = this.count(item) + qty;
    this.got[item] = (this.got[item] || 0) + qty;
  }
  checkLearn() {
    const api = { got: this.got, level: s => this.level(s), has: t => this.has(t) };
    for (const r of RECIPES) {
      if (this.learned.has(r.id) || !r.learn(api)) continue;
      this.learned.add(r.id);
      this.newRecipes++;
      this.ui.toast(`Hai imparato: ${r.name}`, 'learn');
    }
  }

  // ---------- Crafting ----------
  craftStatus(r) {
    const missing = [];
    for (const [item, q] of Object.entries(r.cost)) if (this.count(item) < q) missing.push(item);
    const needNear = r.near && !this.near(r.near) ? r.near : null;
    let already = false;
    if (r.out.tool) already = this.tools[r.out.tool] >= r.out.tier;
    return { ok: !missing.length && !needNear && !already, missing, needNear, already };
  }
  craft(r) {
    const st = this.craftStatus(r);
    if (!st.ok) return false;
    let spot = null;
    if (r.out.struct) {
      spot = this.findBuildSpot();
      if (!spot) { this.ui.toast('Nessuno spazio libero qui vicino.'); return false; }
    }
    // Artigiano: possibilità di risparmiare parte dei materiali.
    const save = Math.min(0.3, 0.03 * (this.level('artigiano') - 1));
    let saved = 0;
    for (const [item, q] of Object.entries(r.cost)) {
      let keep = 0;
      for (let i = 0; i < q; i++) if (Math.random() < save) keep++;
      saved += keep;
      this.inv[item] = this.count(item) - q + keep;
    }
    if (r.out.item) this.give(r.out.item, r.out.qty);
    if (r.out.tool) this.tools[r.out.tool] = r.out.tier;
    if (r.out.struct) {
      this.structs.push({ t: r.out.struct, x: spot.x, y: spot.y, tx: spot.tx, ty: spot.ty });
    }
    const savedTxt = saved === 1 ? ' (risparmiato 1 materiale)' : saved > 1 ? ` (risparmiati ${saved} materiali)` : '';
    this.ui.toast(`Creato: ${r.name}${savedTxt}`);
    this.addXp('artigiano', r.xp);
    this.checkLearn();
    this.save();
    return true;
  }
  findBuildSpot() {
    const p = this.player;
    const ptx = Math.floor(p.x / TILE), pty = Math.floor(p.y / TILE);
    const cands = [];
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      if (dx === 0 && dy === 0) continue;
      const tx = ptx + dx, ty = pty + dy;
      if (tx < 1 || ty < 1 || tx >= MAP_W - 1 || ty >= MAP_H - 1) continue;
      if (!isWalkableTile(this.world.tiles[ty * MAP_W + tx])) continue;
      if (this.world.nodeAt[ty * MAP_W + tx] !== -1) continue;
      if (this.structs.some(s => Math.abs(s.tx - tx) <= 1 && Math.abs(s.ty - ty) <= 1)) continue;
      const x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2;
      if (Math.hypot(x - p.x, y - p.y) < 26) continue; // non sopra al giocatore
      cands.push({ tx, ty, x, y, d: Math.hypot(x - p.x, y - p.y) });
    }
    cands.sort((a, b) => a.d - b.d);
    return cands[0] || null;
  }

  // ---------- Risorse ----------
  nodeAvailable(n, now) { return !n.respawnAt || now >= n.respawnAt; }
  canHarvest(n) {
    const def = NODES[n.type];
    return !def.tool || this.tools[def.tool] >= def.tier;
  }
  harvest(i) {
    const n = this.world.nodes[i], def = NODES[n.type];
    const L = this.level(def.skill);
    const bonus = Math.min(0.6, 0.04 * (L - 1));
    const parts = [];
    for (const [item, min, max] of def.drops) {
      let q = min + Math.floor(Math.random() * (max - min + 1));
      if (q > 0 && Math.random() < bonus) q++;
      if (q <= 0) continue;
      this.give(item, q);
      parts.push(`+${q} ${ITEMS[item].name}`);
    }
    n.respawnAt = Date.now() + def.respawn * 1000;
    this.floaters.push({ x: n.x, y: n.y - 18, text: parts.join('  '), t: 0 });
    this.addXp(def.skill, def.xp);
    this.checkLearn();
    this.ui.refresh();
  }

  // ---------- Movimento ----------
  blocked(x, y) {
    for (let a = 0; a < 8; a++) {
      const ang = a * Math.PI / 4;
      if (!isWalkableTile(tileAt(this.world, x + Math.cos(ang) * PLAYER_R, y + Math.sin(ang) * PLAYER_R))) return true;
    }
    const now = Date.now();
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = tx + dx, Y = ty + dy;
      if (X < 0 || Y < 0 || X >= MAP_W || Y >= MAP_H) continue;
      const ni = this.world.nodeAt[Y * MAP_W + X];
      if (ni === -1) continue;
      const n = this.world.nodes[ni], b = NODES[n.type].block;
      if (!b || !this.nodeAvailable(n, now)) continue;
      if (Math.hypot(n.x - x, n.y - y) < b + PLAYER_R) return true;
    }
    for (const s of this.structs) {
      if (Math.hypot(s.x - x, s.y - y) < STRUCTS[s.t].radius + PLAYER_R) return true;
    }
    return false;
  }

  update(dt, input) {
    this.time += dt;
    const p = this.player;
    p.moving = false;
    if (input.active) {
      const dx = input.dx, dy = input.dy;
      const len = Math.hypot(dx, dy);
      // dx, dy: spostamento del joystick normalizzato (lunghezza 0..1).
      if (len > 0.15) {
        const speed = BASE_SPEED * (1 + 0.03 * (this.level('esplora') - 1)) * Math.min(1, (len - 0.15) / 0.7);
        const vx = dx / len * speed * dt, vy = dy / len * speed * dt;
        const ox = p.x, oy = p.y;
        if (!this.blocked(p.x + vx, p.y)) p.x += vx;
        if (!this.blocked(p.x, p.y + vy)) p.y += vy;
        const moved = Math.hypot(p.x - ox, p.y - oy);
        if (moved > 0.01) {
          p.moving = true;
          p.fx = dx / len; p.fy = dy / len;
          p.step += moved;
          this.walked += moved;
          while (this.walked >= TILE * 4) { this.walked -= TILE * 4; this.addXp('esplora', 1); }
        }
      }
    }

    // Raccolta automatica della risorsa più vicina.
    const now = Date.now();
    const ptx = Math.floor(p.x / TILE), pty = Math.floor(p.y / TILE);
    let best = -1, bestD = Infinity, lockedHint = null;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const X = ptx + dx, Y = pty + dy;
      if (X < 0 || Y < 0 || X >= MAP_W || Y >= MAP_H) continue;
      const ni = this.world.nodeAt[Y * MAP_W + X];
      if (ni === -1) continue;
      const n = this.world.nodes[ni];
      if (!this.nodeAvailable(n, now)) continue;
      const def = NODES[n.type];
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d > Math.max(def.block, 8) + PLAYER_R + REACH) continue;
      if (!this.canHarvest(n)) {
        if (!lockedHint) lockedHint = `${def.name}: serve ${TOOL_NAMES[def.tool][def.tier]}`;
        continue;
      }
      if (d < bestD) { bestD = d; best = ni; }
    }
    if (best !== this.gather.node) this.gather = { node: best, progress: 0 };
    if (best !== -1) {
      const n = this.world.nodes[best], def = NODES[n.type];
      const L = this.level(def.skill);
      const toolMult = def.tool ? 1 + 0.5 * (this.tools[def.tool] - def.tier) : 1;
      const rate = (1 + 0.08 * (L - 1)) * toolMult / def.time;
      this.gather.progress += dt * rate;
      if (this.gather.progress >= 1) {
        this.harvest(best);
        this.gather = { node: -1, progress: 0 };
      }
    }
    this.hint = best === -1 ? lockedHint : null;

    for (const f of this.floaters) f.t += dt;
    this.floaters = this.floaters.filter(f => f.t < 1.4);
  }

  // ---------- Disegno ----------
  render(ctx, vw, vh) {
    const p = this.player;
    const camX = Math.round(p.x - vw / 2), camY = Math.round(p.y - vh / 2);
    ctx.fillStyle = TILE_COLORS[T.DEEP][0];
    ctx.fillRect(0, 0, vw, vh);
    ctx.save();
    ctx.translate(-camX, -camY);

    const x0 = Math.floor(camX / TILE) - 1, y0 = Math.floor(camY / TILE) - 1;
    const x1 = Math.ceil((camX + vw) / TILE) + 1, y1 = Math.ceil((camY + vh) / TILE) + 1;
    const tiles = this.world.tiles;
    const tAt = (x, y) => (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) ? T.DEEP : tiles[y * MAP_W + x];

    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const t = tAt(x, y);
      const h = hash2(x, y);
      const cols = TILE_COLORS[t];
      ctx.fillStyle = cols[Math.floor(h * cols.length)];
      ctx.fillRect(x * TILE, y * TILE, TILE + 0.5, TILE + 0.5);
      if (t === T.WATER || t === T.DEEP) {
        const w = Math.sin(this.time * 1.5 + x * 0.7 + y * 0.4);
        if (w > 0.6) {
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fillRect(x * TILE + 6, y * TILE + 14 + w * 3, 12, 2);
        }
        if (t === T.WATER) { // schiuma verso la riva
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          const foam = 3 + Math.sin(this.time * 2 + x + y) * 1;
          if (isWalkableTile(tAt(x, y - 1))) ctx.fillRect(x * TILE, y * TILE, TILE, foam);
          if (isWalkableTile(tAt(x, y + 1))) ctx.fillRect(x * TILE, (y + 1) * TILE - foam, TILE, foam);
          if (isWalkableTile(tAt(x - 1, y))) ctx.fillRect(x * TILE, y * TILE, foam, TILE);
          if (isWalkableTile(tAt(x + 1, y))) ctx.fillRect((x + 1) * TILE - foam, y * TILE, foam, TILE);
        }
      } else if ((t === T.GRASS || t === T.FOREST) && h > 0.55) {
        ctx.fillStyle = 'rgba(0,0,0,0.10)';
        const gx = x * TILE + 4 + hash2(x + 7, y) * 22, gy = y * TILE + 6 + hash2(x, y + 7) * 20;
        ctx.fillRect(gx, gy, 2, 4); ctx.fillRect(gx + 3, gy - 1, 2, 5);
      } else if (t === T.SAND && h > 0.7) {
        ctx.fillStyle = 'rgba(160,120,60,0.18)';
        ctx.fillRect(x * TILE + h * 24, y * TILE + hash2(y, x) * 24, 2, 2);
      } else if (t === T.ROCKY && h > 0.5) {
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(x * TILE + h * 22, y * TILE + hash2(y, x) * 22, 4, 3);
      }
    }

    // Oggetti ordinati per y.
    const now = Date.now();
    const draw = [];
    for (let y = Math.max(0, y0); y <= Math.min(MAP_H - 1, y1); y++)
      for (let x = Math.max(0, x0); x <= Math.min(MAP_W - 1, x1); x++) {
        const ni = this.world.nodeAt[y * MAP_W + x];
        if (ni !== -1) draw.push({ y: this.world.nodes[ni].y, k: 'n', i: ni });
      }
    for (let i = 0; i < this.structs.length; i++) draw.push({ y: this.structs[i].y, k: 's', i });
    draw.push({ y: p.y, k: 'p' });
    draw.sort((a, b) => a.y - b.y);
    for (const d of draw) {
      if (d.k === 'n') {
        const n = this.world.nodes[d.i];
        drawNode(ctx, n, this.nodeAvailable(n, now), this.time);
      } else if (d.k === 's') drawStruct(ctx, this.structs[d.i], this.time);
      else drawPlayer(ctx, p, this.time);
    }

    // Progresso raccolta.
    if (this.gather.node !== -1) {
      const n = this.world.nodes[this.gather.node];
      const r = 7, cx = n.x, cy = n.y - NODES[n.type].block - 22;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, this.gather.progress));
      ctx.fillStyle = '#e9b949'; ctx.fill();
    }

    // Testi fluttuanti.
    ctx.font = '600 13px -apple-system, system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of this.floaters) {
      const a = 1 - f.t / 1.4;
      ctx.fillStyle = `rgba(0,0,0,${0.5 * a})`;
      ctx.fillText(f.text, f.x + 1, f.y - f.t * 24 + 1);
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.fillText(f.text, f.x, f.y - f.t * 24);
    }
    ctx.restore();
  }

  // ---------- Salvataggio ----------
  save() {
    const depleted = {};
    const now = Date.now();
    this.world.nodes.forEach((n, i) => { if (n.respawnAt > now) depleted[i] = n.respawnAt; });
    const data = {
      v: 1, seed: this.world.seed,
      px: this.player.x, py: this.player.y,
      inv: this.inv, tools: this.tools, xp: this.xp, got: this.got,
      learned: [...this.learned], newRecipes: this.newRecipes,
      structs: this.structs, walked: this.walked, depleted,
    };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { /* memoria piena o privata */ }
  }
  applySave(d) {
    this.player.x = d.px; this.player.y = d.py;
    Object.assign(this.inv, d.inv || {});
    Object.assign(this.tools, d.tools || {});
    Object.assign(this.xp, d.xp || {});
    Object.assign(this.got, d.got || {});
    this.learned = new Set(d.learned || []);
    this.newRecipes = d.newRecipes || 0;
    this.structs = d.structs || [];
    this.walked = d.walked || 0;
    for (const [i, t] of Object.entries(d.depleted || {})) {
      const n = this.world.nodes[+i];
      if (n) n.respawnAt = t;
    }
  }
  static load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (d.v !== 1) return null;
      return new Game(d.seed, d);
    } catch (e) { return null; }
  }
  static fresh() {
    return new Game((Math.random() * 2 ** 31) >>> 0, null);
  }
}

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
    case 'banco':
      shadow(ctx, x, y + 8, 18, 5);
      ctx.fillStyle = '#5a3a20'; ctx.fillRect(x - 14, y - 2, 4, 10); ctx.fillRect(x + 10, y - 2, 4, 10);
      ctx.fillStyle = '#9a6a3a'; ctx.fillRect(x - 17, y - 12, 34, 11);
      ctx.fillStyle = '#b8834d'; ctx.fillRect(x - 17, y - 12, 34, 3);
      ctx.fillStyle = '#8a867c'; ctx.fillRect(x - 10, y - 15, 6, 4);
      ctx.fillStyle = '#6b4627'; ctx.fillRect(x + 4, y - 16, 2, 6);
      return;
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
