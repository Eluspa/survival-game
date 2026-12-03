// Stato di gioco, logica, disegno della scena.
'use strict';

const LEGACY_SAVE_KEY = 'isola-survival-v1';
const SAVE_VERSION = 3;
const slotKey = slot => `isola-slot-${slot}`;
const PLAYER_R = 9;
const BASE_SPEED = 110; // px/s
const REACH = 14;       // distanza extra entro cui raccogli
const PAD_R = 26;       // distanza entro cui sei "sopra" magazzino o cantiere
const XFER_EVERY = 0.07; // secondi tra un pezzo e l'altro durante scarico/consegna

const TILE_COLORS = {
  [T.DEEP]:   ['#1d4e89', '#1e508c', '#1c4b85'],
  [T.WATER]:  ['#2f7fb5', '#3184bb', '#2d7bb0'],
  [T.SAND]:   ['#e8d49a', '#e4cf93', '#ecd8a2'],
  [T.GRASS]:  ['#6fae4f', '#6aa94b', '#74b354'],
  [T.FOREST]: ['#4f8a3c', '#4b8539', '#548f40'],
  [T.ROCKY]:  ['#8d8a80', '#88857b', '#939085'],
};

class Game {
  constructor(seed, saved, slot = 1) {
    this.slot = slot;
    this.world = generateWorld(seed);
    const sp = this.world.spawn;
    this.player = { x: sp.x * TILE + TILE / 2, y: sp.y * TILE + TILE / 2, fx: 0, fy: 1, step: 0, moving: false };
    this.store = {};   // magazzino
    this.back = {};    // pila sulla schiena
    this.tools = { ascia: 0, piccone: 0, arma: 0 };
    this.xp = {};
    for (const k in SKILLS) this.xp[k] = 0;
    this.got = {};
    for (const k in ITEMS) this.got[k] = 0;
    this.learned = new Set();
    this.upgrades = new Set();
    this.newRecipes = 0;
    this.structs = [];
    this.sites = [];
    this.walked = 0;
    this.gather = { node: -1, progress: 0 };
    this.floaters = [];
    this.flyers = [];
    this.hint = null;
    this.nearStation = null;
    this.xferTimer = 0;
    this.time = 0;
    this.enemies = [];
    this.hp = null;
    this.lastHurt = -99;
    this.attackCd = 0;
    this.spawnTimer = 3;
    this.wasSafe = true;
    this.swing = null;
    this.hurtFlash = 0;
    this.ui = { toast() {}, refresh() {} };
    this.nearNpc = null;
    if (saved) this.applySave(saved);
    this.initStory(saved && saved.story);
    if (!this.has('magazzino')) this.setupBase();
    if (this.hp === null || !(this.hp > 0)) this.hp = this.maxHp();
  }

  // ---------- Stato derivato ----------
  level(skill) {
    let xp = this.xp[skill] || 0, L = 1;
    while (L < SKILL_MAX && xp >= xpForLevel(L)) { xp -= xpForLevel(L); L++; }
    return L;
  }
  levelProgress(skill) {
    let xp = this.xp[skill] || 0, L = 1;
    while (L < SKILL_MAX && xp >= xpForLevel(L)) { xp -= xpForLevel(L); L++; }
    if (L >= SKILL_MAX) return { L, cur: 1, need: 1 };
    return { L, cur: xp, need: xpForLevel(L) };
  }
  has(type) { return this.structs.some(s => s.t === type); }
  struct(type) { return this.structs.find(s => s.t === type); }
  xpMult() {
    let m = 1;
    for (const t of ['rifugio', 'totem']) if (this.has(t)) m += STRUCTS[t].xpBonus;
    return m;
  }
  inStore(item) { return this.store[item] || 0; }
  onBack(item) { return this.back[item] || 0; }
  total(item) { return this.inStore(item) + this.onBack(item); }
  backTotal() { let n = 0; for (const k in this.back) n += this.back[k]; return n; }
  capacity() {
    let c = STACK_BASE + STACK_PER_LEVEL * (this.level('forza') - 1);
    for (const u of this.upgrades) c += UPGRADES[u].bonus;
    return c;
  }

  // ---------- Base ----------
  setupBase() {
    const p = this.player;
    const mag = this.findSpot(p.x, p.y, 6, 40);
    if (mag) this.structs.push({ t: 'magazzino', ...mag });
    const ref = mag || p;
    const ceppo = this.findSpot(ref.x, ref.y, 6, 40);
    if (ceppo) this.structs.push({ t: 'ceppo', ...ceppo });
  }
  // Tessera libera vicina a (cx, cy): calpestabile, senza risorse, lontana da strutture e cantieri.
  findSpot(cx, cy, maxTiles, minFromPlayer) {
    const p = this.player;
    const ctx0 = Math.floor(cx / TILE), cty0 = Math.floor(cy / TILE);
    const walk = (tx, ty) => tx > 0 && ty > 0 && tx < MAP_W - 1 && ty < MAP_H - 1 && isWalkableTile(this.world.tiles[ty * MAP_W + tx]);
    const taken = (tx, ty) => this.structs.concat(this.sites).some(s => Math.abs(s.tx - tx) <= 1 && Math.abs(s.ty - ty) <= 1);
    // Niente alberi o rocce nelle 8 tessere attorno, così la struttura resta visibile.
    const bigNodeNear = (tx, ty) => {
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const ni = this.world.nodeAt[(ty + y) * MAP_W + tx + x];
        if (ni !== -1 && NODES[this.world.nodes[ni].type].block > 0) return true;
      }
      return false;
    };
    const cands = [];
    for (let dy = -maxTiles; dy <= maxTiles; dy++) for (let dx = -maxTiles; dx <= maxTiles; dx++) {
      const tx = ctx0 + dx, ty = cty0 + dy;
      if (!walk(tx, ty) || !walk(tx + 1, ty) || !walk(tx - 1, ty) || !walk(tx, ty + 1) || !walk(tx, ty - 1)) continue;
      if (this.world.nodeAt[ty * MAP_W + tx] !== -1) continue;
      if (taken(tx, ty) || bigNodeNear(tx, ty)) continue;
      const x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2;
      if (Math.hypot(x - p.x, y - p.y) < minFromPlayer) continue;
      cands.push({ tx, ty, x, y, d: Math.hypot(x - cx, y - cy) });
    }
    cands.sort((a, b) => a.d - b.d);
    const c = cands[0];
    return c ? { tx: c.tx, ty: c.ty, x: c.x, y: c.y } : null;
  }
  // Barca: tessera di sabbia sulla riva, la più vicina al magazzino.
  findBoatSpot() {
    const mag = this.struct('magazzino') || this.player;
    const W = this.world;
    const taken = (tx, ty) => this.structs.concat(this.sites).some(s => Math.abs(s.tx - tx) <= 1 && Math.abs(s.ty - ty) <= 1);
    let best = null, bd = Infinity;
    for (let y = 2; y < MAP_H - 2; y++) for (let x = 2; x < MAP_W - 2; x++) {
      if (W.tiles[y * MAP_W + x] !== T.SAND || W.nodeAt[y * MAP_W + x] !== -1 || taken(x, y)) continue;
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const water = nb.filter(([dx, dy]) => !isWalkableTile(W.tiles[(y + dy) * MAP_W + x + dx])).length;
      if (water < 1 || water > 2) continue;
      const px = x * TILE + TILE / 2, py = y * TILE + TILE / 2;
      const d = Math.hypot(px - mag.x, py - mag.y);
      if (d < bd) { bd = d; best = { tx: x, ty: y, x: px, y: py }; }
    }
    return best;
  }
  // Ogni struttura imparata e non ancora costruita ha il suo cantiere vicino al magazzino.
  ensureSites() {
    const mag = this.struct('magazzino') || this.player;
    for (const r of RECIPES) {
      if (!r.out.struct || !this.learned.has(r.id)) continue;
      const t = r.out.struct;
      if (this.has(t) || this.sites.some(s => s.t === t)) continue;
      const spot = t === 'barca' ? this.findBoatSpot() : this.findSpot(mag.x, mag.y, 10, 30);
      if (!spot) continue;
      this.sites.push({ t, ...spot, need: { ...r.cost } });
      this.ui.toast(`Nuovo cantiere: ${r.name}, vicino al magazzino`, 'learn');
    }
  }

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
  checkLearn() {
    const api = { got: this.got, level: s => this.level(s), has: t => this.has(t), day: this.story ? this.story.day : 1 };
    for (const r of RECIPES) {
      if (this.learned.has(r.id) || !r.learn(api)) continue;
      this.learned.add(r.id);
      if (!r.out.struct) {
        this.newRecipes++;
        this.ui.toast(`Hai imparato: ${r.name} (${STRUCTS[r.station].name})`, 'learn');
      }
    }
    this.ensureSites();
  }

  // ---------- Botteghe ----------
  craftStatus(r) {
    const missing = [];
    for (const [item, q] of Object.entries(r.cost)) if (this.total(item) < q) missing.push(item);
    const wrongPlace = this.nearStation !== r.station;
    let already = false;
    if (r.out.tool) already = this.tools[r.out.tool] >= r.out.tier;
    if (r.out.upgrade) already = this.upgrades.has(r.out.upgrade);
    return { ok: !missing.length && !wrongPlace && !already, missing, wrongPlace, already };
  }
  craft(r) {
    if (!this.craftStatus(r).ok) return false;
    // Artigiano: possibilità di risparmiare parte dei materiali.
    const saveChance = Math.min(0.3, 0.03 * (this.level('artigiano') - 1));
    let saved = 0;
    for (const [item, q] of Object.entries(r.cost)) {
      let need = q;
      for (let i = 0; i < q; i++) if (Math.random() < saveChance) { need--; saved++; }
      const fromStore = Math.min(need, this.inStore(item));
      this.store[item] = this.inStore(item) - fromStore;
      this.back[item] = this.onBack(item) - (need - fromStore);
    }
    if (r.out.item) this.store[r.out.item] = this.inStore(r.out.item) + r.out.qty;
    if (r.out.tool) this.tools[r.out.tool] = r.out.tier;
    if (r.out.upgrade) this.upgrades.add(r.out.upgrade);
    const savedTxt = saved === 1 ? ' (risparmiato 1 materiale)' : saved > 1 ? ` (risparmiati ${saved} materiali)` : '';
    this.ui.toast(`Creato: ${r.name}${r.out.item ? ', nel magazzino' : ''}${savedTxt}`);
    this.addXp('artigiano', r.xp);
    this.checkLearn();
    this.save();
    return true;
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
    let room = this.capacity() - this.backTotal();
    const parts = [];
    for (const [item, min, max] of def.drops) {
      let q = min + Math.floor(Math.random() * (max - min + 1));
      if (q > 0 && Math.random() < bonus) q++;
      q = Math.min(q, room);
      if (q <= 0) continue;
      room -= q;
      this.back[item] = this.onBack(item) + q;
      this.got[item] = (this.got[item] || 0) + q;
      parts.push(`+${q} ${ITEMS[item].name}`);
      for (let k = 0; k < Math.min(q, 4); k++) {
        this.flyers.push({ item, x0: n.x, y0: n.y - 6, to: 'player', t: -k * 0.06, dur: 0.35 });
      }
    }
    const slow = n.type === 'cespuglio' && this.famine() ? FAMINE_SLOW : 1;
    n.respawnAt = Date.now() + def.respawn * 1000 * slow;
    if (parts.length) this.floaters.push({ x: n.x, y: n.y - 18, text: parts.join('  '), t: 0 });
    this.addXp(def.skill, def.xp);
    this.checkLearn();
    this.ui.refresh();
  }

  // ---------- Scarico e consegna ----------
  transferStep() {
    const p = this.player;
    const mag = this.struct('magazzino');
    // Scarico al magazzino: l'ultimo tipo della pila per primo.
    if (mag && Math.hypot(mag.x - p.x, mag.y - p.y) < PAD_R && this.backTotal() > 0) {
      const keys = Object.keys(ITEMS).filter(k => this.onBack(k) > 0);
      const item = keys[keys.length - 1];
      const from = stackTop(p, this.back, item);
      this.back[item]--;
      this.store[item] = this.inStore(item) + 1;
      this.flyers.push({ item, x0: from.x, y0: from.y, x1: mag.x, y1: mag.y, t: 0, dur: 0.3 });
      this.addXp('forza', 0.5);
      if (this.backTotal() === 0) { this.ui.refresh(); this.save(); }
      return;
    }
    // Consegna al cantiere: prima dalla pila, poi dal magazzino.
    const site = this.sites.find(s => Math.hypot(s.x - p.x, s.y - p.y) < PAD_R);
    if (!site) return;
    const needed = Object.keys(site.need).filter(k => site.need[k] > 0);
    let item = needed.find(k => this.onBack(k) > 0), from, dur = 0.3;
    if (item) {
      from = stackTop(p, this.back, item);
      this.back[item]--;
    } else {
      item = needed.find(k => this.inStore(k) > 0);
      if (!item || !mag) return;
      from = { x: mag.x, y: mag.y };
      dur = 0.6;
      this.store[item]--;
    }
    site.need[item]--;
    this.flyers.push({ item, x0: from.x, y0: from.y, x1: site.x, y1: site.y, t: 0, dur });
    this.addXp('forza', 0.25);
    this.addXp('artigiano', 0.5);
    if (Object.values(site.need).every(n => n <= 0)) this.completeSite(site);
  }
  completeSite(site) {
    this.sites = this.sites.filter(s => s !== site);
    this.structs.push({ t: site.t, x: site.x, y: site.y, tx: site.tx, ty: site.ty });
    const r = RECIPES.find(x => x.out.struct === site.t);
    this.ui.toast(`Costruito: ${STRUCTS[site.t].name}!`, 'learn');
    // Se la struttura finita è sopra il giocatore, spostalo fuori.
    const p = this.player, rad = STRUCTS[site.t].radius;
    if (rad && Math.hypot(site.x - p.x, site.y - p.y) < rad + PLAYER_R) {
      p.y = site.y + rad + PLAYER_R + 2;
    }
    if (r) this.addXp('artigiano', r.xp);
    this.checkLearn();
    this.ui.refresh();
    this.save();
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
      const r = STRUCTS[s.t].radius;
      if (r && Math.hypot(s.x - x, s.y - y) < r + PLAYER_R) return true;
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
        const speed = BASE_SPEED * (1 + 0.03 * (this.level('esplora') - 1)) * Math.min(1, (len - 0.15) / 0.7) * this.hungerMult();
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

    // Nemici (in pausa mentre un pannello è aperto).
    if (!input.paused) { this.updateEnemies(dt); this.updateStory(dt); }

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
    if (best !== -1 && this.backTotal() >= this.capacity()) {
      lockedHint = `Pila piena (${this.backTotal()}/${this.capacity()}): scarica al magazzino`;
      best = -1;
    }
    if (best !== this.gather.node) this.gather = { node: best, progress: 0 };
    if (best !== -1) {
      const n = this.world.nodes[best], def = NODES[n.type];
      const L = this.level(def.skill);
      const toolMult = def.tool ? 1 + 0.5 * (this.tools[def.tool] - def.tier) : 1;
      const rate = (1 + 0.08 * (L - 1)) * toolMult / def.time * this.hungerMult();
      this.gather.progress += dt * rate;
      if (this.gather.progress >= 1) {
        this.harvest(best);
        this.gather = { node: -1, progress: 0 };
      }
    }
    this.hint = best === -1 ? lockedHint : null;

    // Scarico e consegna, un pezzo alla volta.
    this.xferTimer += dt;
    while (this.xferTimer >= XFER_EVERY) { this.xferTimer -= XFER_EVERY; this.transferStep(); }

    // Bottega vicina.
    let st = null, stD = Infinity;
    for (const s of this.structs) {
      if (!STRUCTS[s.t].station) continue;
      const d = Math.hypot(s.x - p.x, s.y - p.y) - STRUCTS[s.t].radius;
      if (d < STATION_REACH && d < stD) { stD = d; st = s.t; }
    }
    this.nearStation = st;

    for (const f of this.floaters) f.t += dt;
    this.floaters = this.floaters.filter(f => f.t < 1.4);
    for (const f of this.flyers) f.t += dt;
    this.flyers = this.flyers.filter(f => f.t < f.dur);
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

    // Zone a terra: magazzino e cantieri.
    let storeTotal = 0;
    for (const k in this.store) storeTotal += this.store[k];
    for (const s of this.structs) if (STRUCTS[s.t].pad) drawPad(ctx, s, storeTotal);
    for (const s of this.sites) drawSite(ctx, s, this.time);
    const magz = this.struct('magazzino');
    if (magz) { // confine della zona sicura
      ctx.save();
      ctx.setLineDash([10, 10]);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(magz.x, magz.y, SAFE_RADIUS * TILE, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    // Oggetti ordinati per y.
    const now = Date.now();
    const draw = [];
    for (let y = Math.max(0, y0); y <= Math.min(MAP_H - 1, y1); y++)
      for (let x = Math.max(0, x0); x <= Math.min(MAP_W - 1, x1); x++) {
        const ni = this.world.nodeAt[y * MAP_W + x];
        if (ni !== -1) draw.push({ y: this.world.nodes[ni].y, k: 'n', i: ni });
      }
    for (let i = 0; i < this.structs.length; i++) {
      if (!STRUCTS[this.structs[i].t].pad) draw.push({ y: this.structs[i].y, k: 's', i });
    }
    for (let i = 0; i < this.enemies.length; i++) draw.push({ y: this.enemies[i].y, k: 'e', i });
    for (const n of this.story.npcs) { if (n.state !== 'gone') draw.push({ y: n.y, k: 'h', n }); }
    for (const n of this.story.npcs) drawCamp(ctx, n);
    draw.push({ y: p.y, k: 'p' });
    draw.sort((a, b) => a.y - b.y);
    for (const d of draw) {
      if (d.k === 'n') {
        const n = this.world.nodes[d.i];
        drawNode(ctx, n, this.nodeAvailable(n, now), this.time);
      } else if (d.k === 's') drawStruct(ctx, this.structs[d.i], this.time);
      else if (d.k === 'e') drawEnemy(ctx, this.enemies[d.i], this.time);
      else if (d.k === 'h') drawNpc(ctx, d.n, this.time);
      else if (p.fy >= -0.3) {
        // La pila sta dietro al personaggio; se cammina verso l'alto la vediamo davanti.
        drawStack(ctx, p, this.back); drawPlayer(ctx, p, this.time);
      } else {
        drawPlayer(ctx, p, this.time); drawStack(ctx, p, this.back);
      }
    }

    // Colpo dell'attacco.
    if (this.swing) {
      const a = this.swing.t / 0.18;
      ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(this.swing.x, this.swing.y - 6, 16 * (1.4 - a * 0.4), -0.9, 0.9); ctx.stroke();
    }
    // Vita del giocatore quando non è piena.
    const maxHp = this.maxHp();
    if (this.hp < maxHp) {
      const top = p.y + 12;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(p.x - 16, top, 32, 5);
      ctx.fillStyle = this.hp / maxHp > 0.35 ? '#7cc36e' : '#e07a5f';
      ctx.fillRect(p.x - 16, top, 32 * Math.max(0, this.hp / maxHp), 5);
    }

    // Etichette sopra a tutto.
    for (const s of this.structs) if (STRUCTS[s.t].pad) drawPadLabel(ctx, s);
    for (const s of this.sites) drawSiteLabel(ctx, s);

    // Pezzi in volo.
    for (const f of this.flyers) {
      if (f.t < 0) continue;
      let tx = f.x1, ty = f.y1;
      if (f.to === 'player') { const top = stackTop(p, this.back, f.item); tx = top.x; ty = top.y; }
      drawFlyer(ctx, f, tx, ty);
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
      ctx.fillStyle = f.color || '#ffffff';
      ctx.globalAlpha = a;
      ctx.fillText(f.text, f.x, f.y - f.t * 24);
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // Sera: verso la fine del giorno la luce cala.
    const dusk = Math.max(0, (this.story.dayT / DAY_LENGTH - 0.8) / 0.2);
    if (dusk > 0) { ctx.fillStyle = `rgba(20,25,60,${0.35 * dusk})`; ctx.fillRect(0, 0, vw, vh); }
    // Frecce verso chi ha bisogno di parlarti, quando è fuori schermo.
    for (const n of this.story.npcs) {
      if (!(n.asking || n.state === 'waiting') || n.state === 'dead') continue;
      edgeArrow(ctx, n.x - camX, n.y - camY, vw, vh, '#e9b949');
    }

    // Bordo rosso quando vieni colpito o hai poca vita.
    const low = 1 - this.hp / maxHp;
    const red = Math.max(this.hurtFlash * 2, low > 0.6 ? (low - 0.6) * 1.5 : 0);
    if (red > 0) {
      const g = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.35, vw / 2, vh / 2, Math.max(vw, vh) * 0.7);
      g.addColorStop(0, 'rgba(200,30,20,0)');
      g.addColorStop(1, `rgba(200,30,20,${Math.min(0.55, red)})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh);
    }

    // Freccia verso il magazzino quando è fuori schermo e porti qualcosa.
    const mag = this.struct('magazzino');
    if (mag && this.backTotal() > 0) {
      const sx = mag.x - camX, sy = mag.y - camY;
      if (sx < 0 || sy < 0 || sx > vw || sy > vh) {
        const ang = Math.atan2(sy - vh / 2, sx - vw / 2);
        const m = 34;
        const ex = Math.max(m, Math.min(vw - m, vw / 2 + Math.cos(ang) * vw));
        const ey = Math.max(120, Math.min(vh - m, vh / 2 + Math.sin(ang) * vh));
        ctx.save();
        ctx.translate(ex, ey); ctx.rotate(ang);
        ctx.fillStyle = this.backTotal() >= this.capacity() ? '#e9b949' : 'rgba(255,255,255,0.75)';
        ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  }

  // ---------- Salvataggio ----------
  save() {
    const depleted = {};
    const now = Date.now();
    this.world.nodes.forEach((n, i) => { if (n.respawnAt > now) depleted[i] = n.respawnAt; });
    const data = {
      v: SAVE_VERSION, seed: this.world.seed,
      px: this.player.x, py: this.player.y,
      store: this.store, back: this.back, tools: this.tools, xp: this.xp, got: this.got,
      learned: [...this.learned], upgrades: [...this.upgrades], newRecipes: this.newRecipes,
      structs: this.structs, sites: this.sites, walked: this.walked, depleted, hp: this.hp, story: this.story,
    };
    try { localStorage.setItem(slotKey(this.slot), JSON.stringify(data)); } catch (e) { /* memoria piena o privata */ }
  }
  applySave(d) {
    this.player.x = d.px; this.player.y = d.py;
    Object.assign(this.tools, d.tools || {});
    Object.assign(this.xp, d.xp || {});
    Object.assign(this.got, d.got || {});
    const ids = new Set(RECIPES.map(r => r.id));
    this.learned = new Set((d.learned || []).filter(id => ids.has(id)));
    this.newRecipes = d.newRecipes || 0;
    this.walked = d.walked || 0;
    if (typeof d.hp === 'number') this.hp = d.hp;
    if (d.v === 1) {
      // Versione 1: lo zaino diventa il magazzino, il banco diventa la falegnameria.
      this.store = { ...(d.inv || {}) };
      this.structs = (d.structs || []).map(s => ({ ...s, t: s.t === 'banco' ? 'falegnameria' : s.t }))
        .filter(s => STRUCTS[s.t]);
    } else {
      this.store = { ...(d.store || {}) };
      this.back = { ...(d.back || {}) };
      this.upgrades = new Set(d.upgrades || []);
      this.structs = (d.structs || []).filter(s => STRUCTS[s.t]);
      this.sites = (d.sites || []).filter(s => STRUCTS[s.t]);
    }
    for (const [i, t] of Object.entries(d.depleted || {})) {
      const n = this.world.nodes[+i];
      if (n) n.respawnAt = t;
    }
  }
  static readSlot(slot) {
    try {
      const raw = localStorage.getItem(slotKey(slot));
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  static load(slot) {
    const d = Game.readSlot(slot);
    if (!d || ![1, 2, SAVE_VERSION].includes(d.v)) return null;
    try { return new Game(d.seed, d, slot); } catch (e) { return null; }
  }
  static fresh(slot) {
    return new Game((Math.random() * 2 ** 31) >>> 0, null, slot);
  }
  static deleteSlot(slot) {
    try { localStorage.removeItem(slotKey(slot)); } catch (e) { /* niente */ }
  }
  // Il vecchio salvataggio unico diventa lo slot 1 (la copia vecchia resta come riserva).
  static migrateLegacy() {
    try {
      const old = localStorage.getItem(LEGACY_SAVE_KEY);
      if (old && !localStorage.getItem(slotKey(1))) localStorage.setItem(slotKey(1), old);
    } catch (e) { /* niente */ }
  }
}
