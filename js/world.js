// Generazione dell'isola: rumore con seme, biomi, risorse.
'use strict';

const MAP_W = 80;
const MAP_H = 80;

const T = { DEEP: 0, WATER: 1, SAND: 2, GRASS: 3, FOREST: 4, ROCKY: 5 };

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Hash intero deterministico per variazioni grafiche per tessera.
function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function makeValueNoise(rng, cells) {
  const g = new Float32Array((cells + 1) * (cells + 1));
  for (let i = 0; i < g.length; i++) g[i] = rng();
  const smooth = t => t * t * (3 - 2 * t);
  return function (x, y) { // x, y in [0, 1]
    const fx = x * cells, fy = y * cells;
    const ix = Math.min(cells - 1, Math.floor(fx)), iy = Math.min(cells - 1, Math.floor(fy));
    const tx = smooth(fx - ix), ty = smooth(fy - iy);
    const w = cells + 1;
    const a = g[iy * w + ix], b = g[iy * w + ix + 1];
    const c = g[(iy + 1) * w + ix], d = g[(iy + 1) * w + ix + 1];
    return (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
  };
}

function fractal(noises, x, y) {
  let v = 0, amp = 1, sum = 0;
  for (const n of noises) { v += n(x, y) * amp; sum += amp; amp *= 0.5; }
  return v / sum;
}

function generateWorld(seed) {
  const rng = mulberry32(seed);
  const hN = [4, 8, 16, 32].map(c => makeValueNoise(rng, c));
  const mN = [3, 6, 12].map(c => makeValueNoise(rng, c));
  const rN = [5, 10].map(c => makeValueNoise(rng, c));

  const tiles = new Uint8Array(MAP_W * MAP_H);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const nx = x / (MAP_W - 1), ny = y / (MAP_H - 1);
      const dx = nx - 0.5, dy = ny - 0.5;
      const dist = Math.sqrt(dx * dx + dy * dy) / 0.5; // 0 al centro, 1 sul bordo
      const h = fractal(hN, nx, ny) - Math.pow(dist, 1.8) * 0.85 + 0.12;
      const m = fractal(mN, nx, ny);
      const r = fractal(rN, nx, ny);
      let t;
      if (h < 0.08) t = T.DEEP;
      else if (h < 0.17) t = T.WATER;
      else if (h < 0.22) t = T.SAND;
      else if (r > 0.6 && h > 0.3) t = T.ROCKY;
      else if (m > 0.55) t = T.FOREST;
      else t = T.GRASS;
      tiles[y * MAP_W + x] = t;
    }
  }

  // Punto di partenza: tessera d'erba o sabbia più vicina al centro.
  let spawn = null, best = Infinity;
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const t = tiles[y * MAP_W + x];
    if (t !== T.GRASS && t !== T.SAND) continue;
    const d = (x - MAP_W / 2) ** 2 + (y - MAP_H / 2) ** 2;
    if (d < best) { best = d; spawn = { x, y }; }
  }
  if (!spawn) { // isola sfortunata: forza un'area d'erba al centro
    spawn = { x: MAP_W / 2 | 0, y: MAP_H / 2 | 0 };
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++)
      tiles[(spawn.y + y) * MAP_W + spawn.x + x] = T.GRASS;
  }

  // Risorse: al massimo una per tessera.
  const CHANCES = {
    [T.SAND]:   [['palma', 0.05], ['sassi', 0.04]],
    [T.GRASS]:  [['albero', 0.05], ['rametti', 0.05], ['erba', 0.07], ['sassi', 0.03], ['roccia', 0.015]],
    [T.FOREST]: [['albero', 0.18], ['quercia', 0.05], ['rametti', 0.08], ['erba', 0.03]],
    [T.ROCKY]:  [['roccia', 0.12], ['sassi', 0.06], ['carbone', 0.03], ['ferro', 0.025], ['oro', 0.006]],
  };
  const nodeAt = new Int32Array(MAP_W * MAP_H).fill(-1);
  const nodes = [];
  const addNode = (type, tx, ty) => {
    const idx = ty * MAP_W + tx;
    if (nodeAt[idx] !== -1) return false;
    const jx = (rng() - 0.5) * 10, jy = (rng() - 0.5) * 10;
    nodes.push({ type, tx, ty, x: tx * TILE + TILE / 2 + jx, y: ty * TILE + TILE / 2 + jy, respawnAt: 0 });
    nodeAt[idx] = nodes.length - 1;
    return true;
  };
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    if (Math.abs(x - spawn.x) <= 1 && Math.abs(y - spawn.y) <= 1) continue; // spazio libero al via
    const list = CHANCES[tiles[y * MAP_W + x]];
    if (!list) continue;
    let r = rng();
    for (const [type, p] of list) {
      if (r < p) { addNode(type, x, y); break; }
      r -= p;
    }
  }

  // Garanzie: risorse base vicino al via, vene rare sull'isola.
  const landTiles = (types, near, radius) => {
    const out = [];
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      if (!types.includes(tiles[y * MAP_W + x]) || nodeAt[y * MAP_W + x] !== -1) continue;
      if (near && Math.hypot(x - near.x, y - near.y) > radius) continue;
      if (Math.abs(x - spawn.x) <= 1 && Math.abs(y - spawn.y) <= 1) continue;
      out.push({ x, y });
    }
    return out;
  };
  const ensure = (type, min, types, near, radius) => {
    let count = nodes.filter(n => n.type === type && (!near || Math.hypot(n.tx - near.x, n.ty - near.y) <= radius)).length;
    const pool = landTiles(types, near, radius);
    while (count < min && pool.length) {
      const p = pool.splice(Math.floor(rng() * pool.length), 1)[0];
      if (addNode(type, p.x, p.y)) count++;
    }
  };
  const LAND = [T.SAND, T.GRASS, T.FOREST, T.ROCKY];
  ensure('rametti', 4, [T.GRASS, T.FOREST, T.SAND], spawn, 7);
  ensure('sassi', 4, LAND, spawn, 7);
  ensure('erba', 4, [T.GRASS, T.FOREST, T.SAND], spawn, 7);
  ensure('albero', 4, [T.GRASS, T.FOREST], spawn, 10);
  ensure('roccia', 3, [T.GRASS, T.ROCKY], spawn, 12);
  ensure('quercia', 6, [T.FOREST, T.GRASS]);
  ensure('roccia', 25, [T.ROCKY, T.GRASS]);
  ensure('carbone', 8, [T.ROCKY, T.GRASS]);
  ensure('ferro', 8, [T.ROCKY, T.GRASS]);
  ensure('oro', 4, [T.ROCKY, T.GRASS]);

  // Cespugli di bacche: passaggio separato con un generatore a parte, così le isole
  // già salvate restano identiche (stesse risorse, stessi indici) e i cespugli si aggiungono in coda.
  const rng2 = mulberry32((seed ^ 0x5bd1e995) >>> 0);
  const free = [];
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const t = tiles[y * MAP_W + x];
    if ((t === T.GRASS || t === T.FOREST) && nodeAt[y * MAP_W + x] === -1 &&
        !(Math.abs(x - spawn.x) <= 1 && Math.abs(y - spawn.y) <= 1)) free.push({ x, y, t });
  }
  for (const f of free) {
    if (rng2() < (f.t === T.FOREST ? 0.04 : 0.03)) {
      nodes.push({ type: 'cespuglio', tx: f.x, ty: f.y, x: f.x * TILE + TILE / 2 + (rng2() - 0.5) * 10,
                   y: f.y * TILE + TILE / 2 + (rng2() - 0.5) * 10, respawnAt: 0 });
      nodeAt[f.y * MAP_W + f.x] = nodes.length - 1;
    }
  }
  // Almeno 4 cespugli vicino al via.
  let near = nodes.filter(n => n.type === 'cespuglio' && Math.hypot(n.tx - spawn.x, n.ty - spawn.y) <= 9).length;
  const pool = free.filter(f => nodeAt[f.y * MAP_W + f.x] === -1 && Math.hypot(f.x - spawn.x, f.y - spawn.y) <= 9);
  while (near < 4 && pool.length) {
    const f = pool.splice(Math.floor(rng2() * pool.length), 1)[0];
    nodes.push({ type: 'cespuglio', tx: f.x, ty: f.y, x: f.x * TILE + TILE / 2, y: f.y * TILE + TILE / 2, respawnAt: 0 });
    nodeAt[f.y * MAP_W + f.x] = nodes.length - 1;
    near++;
  }

  return { seed, tiles, nodes, nodeAt, spawn };
}

function tileAt(world, px, py) {
  const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return T.DEEP;
  return world.tiles[ty * MAP_W + tx];
}

function isWalkableTile(t) { return t >= T.SAND; }
