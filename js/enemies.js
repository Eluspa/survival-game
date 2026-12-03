// Nemici: comparsa nelle zone pericolose, inseguimento, combattimento automatico.
'use strict';

Object.assign(Game.prototype, {
  // Livello di pericolo: cresce con la somma dei livelli di tutte le abilità.
  danger() {
    let sum = 0;
    for (const k in SKILLS) sum += this.level(k) - 1;
    return sum;
  },
  maxHp() {
    return PLAYER_HP_BASE + PLAYER_HP_PER_LEVEL * (this.level('guerriero') - 1) + HP_PER_DANGER * this.danger();
  },
  attackDamage() {
    return WEAPON_DMG[this.tools.arma || 0] *
      (1 + 0.06 * (this.level('guerriero') - 1) + DMG_PER_DANGER * this.danger());
  },
  // Distanza dal magazzino in tessere.
  baseDist(x, y) {
    const mag = this.struct('magazzino');
    if (!mag) return Infinity;
    return Math.hypot(x - mag.x, y - mag.y) / TILE;
  },
  inSafeZone(x, y) { return this.baseDist(x, y) <= SAFE_RADIUS; },

  enemyBlocked(e, x, y) {
    for (let a = 0; a < 4; a++) {
      const ang = a * Math.PI / 2;
      if (!isWalkableTile(tileAt(this.world, x + Math.cos(ang) * e.r, y + Math.sin(ang) * e.r))) return true;
    }
    if (this.inSafeZone(x, y)) return true; // non entrano nella zona sicura
    // Territorio: i nemici forti non si avvicinano troppo alla base.
    if (this.baseDist(x, y) - SAFE_RADIUS < ENEMIES[e.type].minDist * 0.6) return true;
    for (const s of this.structs) {
      const r = STRUCTS[s.t].radius;
      if (r && Math.hypot(s.x - x, s.y - y) < r + e.r) return true;
    }
    return false;
  },

  spawnEnemy() {
    const p = this.player;
    const D = this.danger();
    const typesAt = beyond => Object.keys(ENEMIES).filter(t => ENEMIES[t].minDanger <= D && ENEMIES[t].minDist <= beyond);
    for (let tries = 0; tries < 12; tries++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = (8 + Math.random() * 4) * TILE;
      const x = p.x + Math.cos(ang) * dist, y = p.y + Math.sin(ang) * dist;
      const t = tileAt(this.world, x, y);
      if (!isWalkableTile(t)) continue;
      const beyond = this.baseDist(x, y) - SAFE_RADIUS; // tessere oltre il confine
      if (beyond < SPAWN_BUFFER) continue;
      const types = typesAt(beyond);
      // Lupi ovunque, cinghiali nei boschi, golem sulle rocce (se disponibili).
      let type = types[Math.floor(Math.random() * types.length)];
      if (t === T.ROCKY && types.includes('golem') && Math.random() < 0.6) type = 'golem';
      if (t === T.FOREST && types.includes('cinghiale') && Math.random() < 0.5) type = 'cinghiale';
      const def = ENEMIES[type];
      // Livello: pericolo generale + distanza dalla base.
      const level = 1 + Math.floor(D / DANGER_PER_LEVEL) + Math.floor((beyond - SPAWN_BUFFER) / DIST_PER_LEVEL);
      const hp = Math.round(def.hp * (1 + ENEMY_HP_GROWTH * (level - 1)));
      const e = { type, level, x, y, hp, maxHp: hp, r: def.r, cd: 1, hit: 0, state: 'wander',
                  wx: x, wy: y, wanderT: 0, fx: 1, step: 0, chargeT: 0 };
      if (this.enemyBlocked(e, x, y)) continue;
      this.enemies.push(e);
      return;
    }
  },

  updateEnemies(dt) {
    if (this.story && this.story.downed) return;
    const p = this.player;
    const D = this.danger();
    const safe = this.inSafeZone(p.x, p.y);
    if (safe !== this.wasSafe) {
      if (!safe) this.ui.toast(`Zona pericolosa (pericolo ${D})`, 'level');
      this.wasSafe = safe;
    }

    // Comparsa: solo quando sei fuori dalla zona sicura.
    const maxEnemies = Math.min(MAX_ENEMIES, 1 + Math.floor(D / ENEMIES_PER_DANGER));
    this.spawnTimer -= dt;
    if (!safe && this.spawnTimer <= 0) {
      this.spawnTimer = Math.max(5, 10 - D * 0.15);
      if (this.enemies.length < maxEnemies) this.spawnEnemy();
    }

    // Vita: si rigenera dopo un po' senza colpi, veloce nella zona sicura.
    const maxHp = this.maxHp();
    if (this.time - this.lastHurt > 3 || safe) this.hp = Math.min(maxHp, this.hp + (safe ? 12 : 3) * dt);

    for (const e of this.enemies) {
      const def = ENEMIES[e.type];
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      e.hit = Math.max(0, e.hit - dt);
      e.cd -= dt;
      // Bersaglio: tu, se sei vicino e fuori dalla zona sicura; altrimenti un naufrago esposto.
      const keep = e.state === 'chase' && !e.tgt ? 10 : 6;
      let prey = null;
      if (!safe && d < keep * TILE) { e.state = 'chase'; e.tgt = null; }
      else {
        prey = this.npcPrey(e);
        if (prey) { e.state = 'chase'; e.tgt = prey.id; }
        else { if (e.state === 'chase') e.state = 'wander'; e.tgt = null; }
      }
      const tgt = prey || p;
      const dp = Math.hypot(tgt.x - e.x, tgt.y - e.y);

      let tx, ty, speed = def.speed;
      if (e.state === 'chase') {
        tx = tgt.x; ty = tgt.y;
        if (def.charge) { // il cinghiale carica da vicino
          if (e.chargeT > 0) { e.chargeT -= dt; speed = def.charge; }
          else if (dp < 3.5 * TILE && e.cd < -1) { e.chargeT = 0.7; e.cd = 0.5; }
        }
      } else {
        e.wanderT -= dt;
        if (e.wanderT <= 0) {
          e.wanderT = 2 + Math.random() * 3;
          // Vagano, ma si avvicinano piano piano a te se sei fuori dalla zona sicura.
          const pull = safe ? 0 : 0.45;
          e.wx = e.x + (p.x - e.x) * pull + (Math.random() - 0.5) * 6 * TILE;
          e.wy = e.y + (p.y - e.y) * pull + (Math.random() - 0.5) * 6 * TILE;
        }
        tx = e.wx; ty = e.wy; speed *= 0.5;
      }
      const dx = tx - e.x, dy = ty - e.y, len = Math.hypot(dx, dy);
      const stop = e.state === 'chase' ? e.r + PLAYER_R + 6 : 4;
      if (len > stop) {
        const vx = dx / len * speed * dt, vy = dy / len * speed * dt;
        const ox = e.x, oy = e.y;
        if (!this.enemyBlocked(e, e.x + vx, e.y)) e.x += vx;
        if (!this.enemyBlocked(e, e.x, e.y + vy)) e.y += vy;
        e.step += Math.hypot(e.x - ox, e.y - oy);
        if (Math.abs(vx) > 0.01) e.fx = Math.sign(vx);
      }
      // Morso / colpo.
      if (e.state === 'chase' && dp < e.r + PLAYER_R + 12 && e.cd <= 0) {
        e.cd = 1.1;
        const dmg = Math.round(def.dmg * (1 + ENEMY_DMG_GROWTH * (e.level - 1)));
        if (prey) { this.npcHurt(prey, dmg, e); continue; }
        this.hp -= dmg;
        this.lastHurt = this.time;
        this.hurtFlash = 0.25;
        this.floaters.push({ x: p.x, y: p.y - 30, text: `-${dmg}`, t: 0, color: '#ff8a7a' });
      }
      // Il naufrago attaccato si difende, debolmente.
      if (prey && prey.state !== 'dead' && dp < e.r + PLAYER_R + 16) {
        prey.atkCd = (prey.atkCd || 0) - dt;
        if (prey.atkCd <= 0) {
          prey.atkCd = 1;
          e.hp -= NPC_DEF_DMG; e.hit = 0.15;
          this.floaters.push({ x: e.x, y: e.y - 22, text: `-${NPC_DEF_DMG}`, t: 0 });
        }
      }
    }

    // Attacco automatico al nemico più vicino.
    this.attackCd -= dt;
    let target = null, td = Infinity;
    for (const e of this.enemies) {
      const d = Math.hypot(p.x - e.x, p.y - e.y) - e.r;
      if (d < ATTACK_RANGE && d < td) { td = d; target = e; }
    }
    if (target && this.attackCd <= 0) {
      this.attackCd = ATTACK_COOLDOWN;
      const dmg = Math.round(this.attackDamage());
      target.hp -= dmg;
      target.hit = 0.15;
      this.swing = { x: target.x, y: target.y, t: 0.18 };
      this.floaters.push({ x: target.x, y: target.y - 22, text: `-${dmg}`, t: 0 });
      this.addXp('guerriero', 0.5);
      if (target.hp <= 0) {
        const def = ENEMIES[target.type];
        this.addXp('guerriero', def.xp * (1 + ENEMY_HP_GROWTH * (target.level - 1)));
        // Carne: lupi e cinghiali, sulla pila se c'è posto.
        const meat = Math.min({ lupo: 1, cinghiale: 2 }[target.type] || 0, this.capacity() - this.backTotal());
        if (meat > 0) { this.back.carne = this.onBack('carne') + meat; this.got.carne = (this.got.carne || 0) + meat; }
        this.ui.toast(`${def.name} liv. ${target.level} sconfitto!${meat > 0 ? ` +${meat} carne` : ''}`);
        // Hai difeso un naufrago: si fida di più.
        const saved = target.lastPrey && this.story.npcs.find(n => n.id === target.lastPrey && n.state !== 'dead');
        if (saved) {
          saved.trust += NPC_SAVE_TRUST;
          this.story.stats.defended++;
          this.ui.toast(`${saved.name}: «Grazie, mi hai salvat${saved.g || 'o'}.»`, 'learn');
        }
      }
    }
    if (this.swing) { this.swing.t -= dt; if (this.swing.t <= 0) this.swing = null; }
    this.hurtFlash = Math.max(0, (this.hurtFlash || 0) - dt);

    // Rimuovi i nemici sconfitti o troppo lontani.
    this.enemies = this.enemies.filter(e => e.hp > 0 && Math.hypot(p.x - e.x, p.y - e.y) < 20 * TILE);

    if (this.hp <= 0) this.defeat();
  },

  // Sconfitta: svieni. Gli altri decidono cosa fare di te (story.js).
  defeat() {
    this.faint('ferite');
    this.ui.refresh();
  },
});

function drawEnemy(ctx, e, time) {
  const def = ENEMIES[e.type];
  const x = e.x, y = e.y, f = e.fx || 1;
  const bob = Math.sin(e.step * 0.3) * 1.2;
  shadow(ctx, x, y + e.r * 0.6, e.r, e.r * 0.4);
  ctx.save();
  if (e.type === 'lupo') {
    ctx.fillStyle = '#6d6f75';
    ctx.beginPath(); ctx.ellipse(x, y - 4 + bob, 11, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - 7, y - 1, 2.5, 6); ctx.fillRect(x + 5, y - 1, 2.5, 6);
    circle(ctx, x + 9 * f, y - 8 + bob, 5, '#7c7e85');
    ctx.beginPath(); ctx.moveTo(x + 7 * f, y - 12 + bob); ctx.lineTo(x + 9 * f, y - 17 + bob); ctx.lineTo(x + 11 * f, y - 12 + bob); ctx.fill();
    ctx.strokeStyle = '#5b5d63'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 10 * f, y - 5 + bob); ctx.lineTo(x - 15 * f, y - 9 + bob); ctx.stroke();
    ctx.fillStyle = '#ffd54a'; ctx.fillRect(x + 10 * f - 1, y - 9 + bob, 2, 2);
  } else if (e.type === 'cinghiale') {
    ctx.fillStyle = '#5a3d2b';
    ctx.beginPath(); ctx.ellipse(x, y - 5 + bob, 13, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - 8, y, 3, 6); ctx.fillRect(x + 6, y, 3, 6);
    circle(ctx, x + 11 * f, y - 5 + bob, 6, '#6b4a35');
    ctx.fillStyle = '#f2efe6';
    ctx.beginPath(); ctx.moveTo(x + 14 * f, y - 3 + bob); ctx.lineTo(x + 19 * f, y - 8 + bob); ctx.lineTo(x + 15 * f, y - 1 + bob); ctx.fill();
    ctx.fillStyle = '#2a1a10'; for (let i = -6; i <= 6; i += 3) ctx.fillRect(x + i, y - 14 + bob, 2, 3);
    ctx.fillStyle = '#ff5a3a'; ctx.fillRect(x + 12 * f - 1, y - 8 + bob, 2, 2);
  } else {
    ctx.fillStyle = '#6f6b63'; ctx.fillRect(x - 11, y - 20 + bob, 22, 20);
    ctx.fillStyle = '#8d8a80'; ctx.fillRect(x - 8, y - 30 + bob, 16, 11);
    ctx.fillStyle = '#5f5b54'; ctx.fillRect(x - 17, y - 17 + bob, 6, 13); ctx.fillRect(x + 11, y - 17 + bob, 6, 13);
    ctx.fillRect(x - 9, y, 7, 5); ctx.fillRect(x + 2, y, 7, 5);
    const g = 0.6 + Math.sin(time * 4) * 0.3;
    ctx.fillStyle = `rgba(120,220,255,${g})`; ctx.fillRect(x - 5, y - 26 + bob, 3, 3); ctx.fillRect(x + 2, y - 26 + bob, 3, 3);
  }
  ctx.restore();
  if (e.hit > 0) { // lampo quando viene colpito
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(x, y - e.r, e.r + 4, e.r + 2, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Barra vita e livello.
  const top = y - (e.type === 'golem' ? 38 : 24);
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x - 14, top, 28, 4);
  ctx.fillStyle = '#e07a5f'; ctx.fillRect(x - 14, top, 28 * Math.max(0, e.hp / e.maxHp), 4);
  ctx.font = '700 9px -apple-system, system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  ctx.fillText(`${def.name} ${e.level}`, x, top - 3);
}
