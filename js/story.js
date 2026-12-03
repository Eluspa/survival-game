// Storia: giorni, scorta comune di cibo, carestie, naufraghi, scelte, barca e finale.
'use strict';

// Concordanza: o(n) = 'a' o 'o' secondo il personaggio. plural(1, 'razione', 'razioni').
const o = n => n.g || 'o';
const plural = (q, one, many) => `${q} ${q === 1 ? one : many}`;
const lui = n => (o(n) === 'a' ? 'lei' : 'lui');

Object.assign(Game.prototype, {
  initStory(saved) {
    this.story = Object.assign({
      day: 1, dayT: 0,
      hungerDays: 0,             // giorni di fame di fila del giocatore
      policy: 'uguale',          // come si dividono le razioni: uguale | prima_io | prima_altri
      seats: BOAT_BASE_SEATS,
      reputation: 0,
      npcs: [],
      nextId: 1,
      stats: { robbed: 0, helped: 0, sentAway: 0, skippedMeals: 0, mealsGiven: 0 },
      report: null,              // riepilogo dell'ultima notte, da mostrare
      ended: null,               // finale, quando sei partito
    }, saved || {});
    const st = this.story;
    // Salvataggi vecchi: aggiungi i campi nuovi senza perdere quelli esistenti.
    st.stats = Object.assign({ robbed: 0, helped: 0, sentAway: 0, skippedMeals: 0, mealsGiven: 0,
      rescued: 0, deaths: 0, banished: 0, defended: 0 }, st.stats);
    st.pastLives = st.pastLives || [];   // vite precedenti: { day, cause }
    st.judge = st.judge || [];           // alleati scoperti a rubare, da giudicare
    st.downed = st.downed || null;       // svenimento in corso
    for (const n of st.npcs) if (typeof n.hp !== 'number') n.hp = NPC_HP;
    this.npcWalk = 0;
  },

  // ---------- Stato derivato ----------
  famine(day = this.story.day) {
    if (day < FAMINE_EVERY) return false;
    return (day - FAMINE_EVERY) % FAMINE_EVERY < FAMINE_LENGTH;
  },
  foodUnits() {
    let n = 0;
    for (const k in FOOD_VALUE) n += this.inStore(k) * FOOD_VALUE[k];
    return n;
  },
  // Toglie razioni dal magazzino (prima le bacche). Restituisce quante ne ha tolte.
  takeFood(units) {
    let taken = 0;
    for (const k of ['bacche', 'pasto']) {
      while (taken < units && this.inStore(k) > 0) {
        this.store[k]--;
        taken += FOOD_VALUE[k];
      }
    }
    return taken;
  },
  addFood(units) { this.store.bacche = this.inStore('bacche') + units; },
  allies() { return this.story.npcs.filter(n => n.state === 'ally'); },
  aliveNpcs() { return this.story.npcs.filter(n => n.state !== 'dead' && n.state !== 'gone'); },
  hungerMult() { return 1 - Math.min(HUNGER_DEBUFF_MAX, HUNGER_DEBUFF * this.story.hungerDays); },
  npcName(n) { return n.name; },

  // ---------- Ciclo del giorno ----------
  updateStory(dt) {
    if (this.story.ended || this.story.downed) return;
    const st = this.story;
    st.dayT += dt;
    if (st.dayT >= DAY_LENGTH) {
      st.dayT -= DAY_LENGTH;
      this.endDay();
    }
    this.updateNpcs(dt);
  },

  endDay() {
    const st = this.story;
    const lines = [];
    const famine = this.famine();

    // 1. Lavoro degli alleati.
    const site = this.sites.find(s => s.t === 'barca');
    for (const n of this.allies()) {
      const role = ROLES[n.role] || ROLES.cibo;
      const parts = [];
      for (const [item, q0] of Object.entries(role.gives)) {
        let q = q0;
        if (item === 'bacche' && famine) q = Math.floor(q0 / 3);
        if (q <= 0) continue;
        if (role.toBoat && site && site.need[item] > 0) {
          const use = Math.min(q, site.need[item]);
          site.need[item] -= use;
          q -= use;
          parts.push(`${ITEMS[item].name.toLowerCase()} ×${use} alla barca`);
        }
        if (q > 0) { this.store[item] = this.inStore(item) + q; parts.push(`${ITEMS[item].name.toLowerCase()} ×${q}`); }
      }
      lines.push(`${n.name} (${role.name.toLowerCase()}): ${parts.length ? parts.join(', ') : 'niente, per la carestia'}.`);
    }
    if (site && Object.values(site.need).every(v => v <= 0)) this.completeSite(site);

    // 2. Cena: la scorta comune sfama il campo.
    const people = [{ me: true }, ...this.allies()];
    let food = this.foodUnits();
    const need = people.length * RATION_PER_PERSON;
    let order = people;
    if (st.policy === 'prima_io') order = people;                       // tu sei già il primo
    if (st.policy === 'prima_altri') order = [...people.slice(1), people[0]];
    const fed = new Set();
    if (st.policy === 'uguale') {
      if (food >= need) people.forEach(p => fed.add(p));
      this.takeFood(Math.min(food, need));
    } else {
      for (const p of order) {
        if (food >= RATION_PER_PERSON) { food -= RATION_PER_PERSON; this.takeFood(RATION_PER_PERSON); fed.add(p); }
      }
    }
    const hungry = people.filter(p => !fed.has(p));
    if (!hungry.length) lines.push(`Cena: ${need} razioni, tutti hanno mangiato.`);
    else {
      const who = hungry.map(p => p.me ? 'tu' : p.name).join(', ');
      lines.push(st.policy === 'uguale'
        ? `Cena: servivano ${need} razioni. Divise in parti uguali non bastano: nessuno è sazio.`
        : `Cena: servivano ${need} razioni. Restano a stomaco vuoto: ${who}.`);
      st.stats.skippedMeals += hungry.length;
    }
    for (const p of people) {
      const ok = fed.has(p);
      if (p.me) st.hungerDays = ok ? 0 : st.hungerDays + 1;
      else if (ok) { p.health = Math.min(NPC_HEALTH, p.health + 1); p.hungry = 0; p.trust = Math.min(100, p.trust + 3); }
      else {
        p.health--; p.hungry++; p.trust -= 15;
        if (p.health <= 0) this.npcDies(p, 'di fame, al campo', lines);
      }
    }
    if (st.hungerDays >= HUNGER_FAINT_DAYS) lines.push(`Non mangi da ${st.hungerDays} giorni: crolli a terra.`);
    else if (st.hungerDays) lines.push(`Sei debole per la fame da ${st.hungerDays} giorn${st.hungerDays === 1 ? 'o' : 'i'}: ti muovi e raccogli più piano.`);

    // 2b. Regole del campo: un alleato tentato prende dalla scorta comune e viene scoperto.
    for (const n of this.allies()) {
      const tempted = (n.trait === 'opportunista' && n.trust < 10) || (n.hungry > 0 && n.trust < 0);
      if (!tempted || Math.random() >= ALLY_THEFT_CHANCE || this.foodUnits() <= 0) continue;
      const took = this.takeFood(Math.min(4, this.foodUnits()));
      n.food += took;
      n.stole = (n.stole || 0) + took;
      if (!st.judge.includes(n.id)) st.judge.push(n.id);
      lines.push(`${n.name} è stat${o(n)} vist${o(n)} prendere ${plural(took, 'razione', 'razioni')} dalla scorta comune.`);
    }

    // 3. Chi vive da solo.
    for (const n of st.npcs) {
      if (n.state !== 'solo' && n.state !== 'hostile') continue;
      const found = famine ? (Math.random() < 0.4 ? 1 : 0) : 2;
      n.food += found - RATION_PER_PERSON;
      if (n.food < 0) {
        n.food = 0; n.health--; n.hungry++;
        if (n.health <= 0) { this.npcDies(n, 'di fame, da solo', lines); continue; }
        lines.push(`${n.name} non ha più cibo.`);
        // Chi si fida ancora viene a chiedere aiuto.
        if (n.state === 'solo' && n.trust > -30 && !n.asking && !n.banned) { n.asking = true; n.state = 'waiting'; this.sendToBase(n); }
      } else n.health = Math.min(NPC_HEALTH, n.health + (n.food > 0 ? 1 : 0));
      // Furti: chi è stato derubato, o l'opportunista affamato, prende dal magazzino.
      const thief = n.state === 'hostile' || (n.trait === 'opportunista' && n.food < 2 && n.trust < 0);
      if (thief && !n.banned && Math.random() < 0.5 && this.foodUnits() > 0) {
        const took = this.takeFood(Math.min(6, this.foodUnits()));
        n.food += took;
        n.stole = (n.stole || 0) + took;
        lines.push(`Di notte qualcuno ha preso ${plural(took, 'razione', 'razioni')} dal magazzino.`);
      }
    }

    // 3b. Pericoli della notte per chi vive fuori dalla zona sicura.
    for (const n of st.npcs) {
      if (n.state !== 'solo' && n.state !== 'hostile') continue;
      if (Math.random() < NIGHT_ANIMAL_RISK * (famine ? 2 : 1)) {
        n.health--; n.hp = Math.max(1, Math.round(n.hp / 2));
        if (n.health <= 0) this.npcDies(n, 'per l\'attacco degli animali, di notte', lines);
        else lines.push(`Di notte gli animali hanno attaccato il campo di ${n.name}: è ferit${o(n)}.`);
      }
    }
    for (const h of st.npcs) {
      if (h.state !== 'hostile' || h.food >= RATION_PER_PERSON || Math.random() >= ASSAULT_CHANCE) continue;
      const prey = st.npcs.filter(v => (v.state === 'solo' || v.state === 'waiting') && v.food > 0);
      if (!prey.length) continue;
      const v = prey[Math.floor(Math.random() * prey.length)];
      const took = v.food; v.food = 0; h.food += took;
      if (Math.random() < 0.5) {
        v.health--;
        if (v.health <= 0) { this.npcDies(v, `per l'aggressione di ${h.name}`, lines); continue; }
      }
      lines.push(`${h.name} ha aggredito ${v.name} e ${o(v) === 'a' ? 'le' : 'gli'} ha preso ${plural(took, 'razione', 'razioni')}.`);
    }

    // 4. Alleati che perdono fiducia se ne vanno.
    for (const n of this.allies()) {
      if (n.trust < -40) {
        n.state = 'solo'; n.food = 0; this.makeCamp(n);
        lines.push(`${n.name} ha lasciato il campo: non si fida più di te.`);
      }
    }

    // 5. Nuovo giorno.
    st.day++;
    if (this.famine() && !this.famine(st.day - 1)) lines.push(`Inizia una carestia: per ${FAMINE_LENGTH} giorni il cibo ricresce ${FAMINE_SLOW} volte più piano.`);
    if (!this.famine() && this.famine(st.day - 1)) lines.push('La carestia è finita.');
    if (this.famine(st.day + 1) && !this.famine()) lines.push('Gli uccelli sono spariti dagli alberi: domani inizia una carestia.');
    const arrived = this.maybeArrival();
    if (arrived) lines.push(arrived);
    st.report = { day: st.day - 1, lines };
    this.checkLearn();
    this.ui.showReport && this.ui.showReport();
    if (st.hungerDays >= HUNGER_FAINT_DAYS) this.faint('fame');
    this.save();
  },

  npcDies(n, cause, lines) {
    n.state = 'dead';
    n.cause = cause;
    n.deathDay = this.story.day;
    lines.push(`${n.name} è mort${o(n)} ${cause}.`);
  },

  // ---------- Svenimento, morte, nuova vita ----------
  // Cosa fa un naufrago che ti trova a terra. Dipende da come l'hai trattato.
  downedDecision(n) {
    if (n.state === 'hostile') return 'ruba';
    if (n.state === 'ally') return n.trust >= -10 ? 'salva' : n.trust < -30 ? 'ruba' : 'ignora';
    if (n.trait === 'opportunista' && n.trust < 15) return 'ruba';
    if (n.trust >= 10 || (n.trait === 'fiducioso' && n.trust >= 0)) return 'salva';
    if (n.trust < -20) return 'ruba';
    return 'ignora';
  },

  faint(cause) {
    const st = this.story;
    if (st.downed || st.ended) return;
    const p = this.player, lines = [];
    this.enemies = [];
    this.gather = { node: -1, progress: 0 };
    this.hp = 0;
    lines.push(cause === 'fame' ? 'Perdi i sensi per la fame.' : 'Perdi i sensi per le ferite.');
    // Ti può trovare chi è al campo o chi è abbastanza vicino.
    const dist = n => Math.hypot(n.x - p.x, n.y - p.y) / TILE;
    const cands = this.aliveNpcs()
      .filter(n => n.state === 'ally' || dist(n) <= DOWNED_RADIUS)
      .sort((a, b) => dist(a) - dist(b));
    if (!cands.length) lines.push('Nessuno passa di lì.');
    let saver = null;
    for (const n of cands) {
      const d = this.downedDecision(n);
      if (d === 'salva') {
        if (cause === 'fame') {
          // Per rimetterti in piedi servono 2 razioni: l'alleato le prende dalla scorta, gli altri dalle loro.
          const has = n.state === 'ally' ? this.foodUnits() : n.food;
          if (has < RATION_PER_PERSON) { lines.push(`${n.name} vorrebbe aiutarti, ma non c'è cibo da darti.`); continue; }
          if (n.state === 'ally') this.takeFood(RATION_PER_PERSON); else n.food -= RATION_PER_PERSON;
          lines.push(`${n.name} ti trova, ti dà da mangiare e resta con te finché non riapri gli occhi.`);
        } else lines.push(`${n.name} ti trova, ti fascia le ferite e ti riporta al campo.`);
        n.savedYou = true;
        st.stats.rescued++;
        saver = n;
        break;
      }
      if (d === 'ruba') {
        const got = [];
        for (const k in this.back) {
          if (!this.back[k]) continue;
          if (FOOD_VALUE[k]) n.food += this.back[k] * FOOD_VALUE[k];
          else n.items[k] = (n.items[k] || 0) + this.back[k];
          got.push(`${this.back[k]} ${ITEMS[k].name.toLowerCase()}`);
        }
        this.back = {};
        let food = 0;
        if (n.state === 'ally') { // un alleato che ti deruba prende anche dalla scorta e se ne va
          food = this.takeFood(Math.min(ROB_FOOD, this.foodUnits()));
          n.food += food; n.state = 'solo'; this.makeCamp(n);
        }
        const what = [...got, ...(food ? [plural(food, 'razione', 'razioni') + ' dal magazzino'] : [])];
        lines.push(what.length
          ? `${n.name} ti trova e ti prende ${what.join(', ')}${food ? ', poi lascia il campo' : ''}.`
          : `${n.name} ti fruga addosso, non trova niente e se ne va.`);
        continue;
      }
      lines.push(`${n.name} ti vede a terra e tira dritto.`);
    }
    if (!saver && cands.length) lines.push('Nessuno ti ha salvato.');
    st.downed = { cause, lines, saved: !!saver, saverId: saver ? saver.id : null, day: st.day };
    this.save();
  },

  // Qualcuno ti ha salvato: riapri gli occhi al magazzino.
  wakeUp() {
    const st = this.story;
    if (!st.downed || !st.downed.saved) return;
    if (st.downed.cause === 'fame') st.hungerDays = 0;
    st.downed = null;
    this.hp = Math.round(this.maxHp() * WAKE_HP);
    this.lastHurt = this.time;
    const mag = this.struct('magazzino');
    if (mag) { this.player.x = mag.x; this.player.y = mag.y + 28; }
    this.ui.refresh();
    this.save();
  },

  // Nessuno ti ha salvato: muori. Arriva un nuovo naufrago sulla stessa isola.
  // Le costruzioni restano; abilità, attrezzi e ricette no. Gli altri non ti conoscono.
  newLife() {
    const st = this.story;
    if (!st.downed || st.downed.saved) return;
    st.pastLives.push({ day: st.day, cause: st.downed.cause });
    st.stats.deaths++;
    st.downed = null;
    // Gli alleati restano senza capo: si dividono la scorta e vanno per conto loro.
    const allies = this.allies();
    if (allies.length) {
      const share = Math.floor(this.foodUnits() / allies.length);
      this.takeFood(share * allies.length);
      for (const n of allies) { n.state = 'solo'; n.food += share; this.makeCamp(n); }
    }
    for (const n of this.aliveNpcs()) {
      n.trust = NPC_TRAITS[n.trait].startTrust;
      n.robbed = false; n.savedYou = false; n.banned = false; n.asking = false;
      if (n.state === 'hostile') n.state = 'solo';
    }
    st.judge = [];
    st.reputation = 0;
    st.hungerDays = 0;
    // Tu: da capo.
    for (const k in SKILLS) this.xp[k] = 0;
    for (const k in ITEMS) this.got[k] = 0;
    this.tools = { ascia: 0, piccone: 0, arma: 0 };
    this.learned = new Set();
    this.upgrades = new Set();
    this.newRecipes = 0;
    this.back = {};
    this.enemies = [];
    this.hp = this.maxHp();
    const shore = this.findShore(10, 26) || this.struct('magazzino');
    if (shore) { this.player.x = shore.x; this.player.y = shore.y; }
    this.checkLearn();
    this.ui.toast('Un nuovo naufrago approda sull\'isola. Qui nessuno ti conosce.', 'level');
    this.ui.refresh();
    this.save();
  },

  // ---------- Regole del campo ----------
  judge(n, verdict) {
    const st = this.story;
    st.judge = st.judge.filter(id => id !== n.id);
    if (verdict === 'perdona') {
      n.trust += 10; st.reputation += 2;
      return `Perdoni ${n.name}.`;
    }
    this.banish(n);
    return `${n.name} è bandit${o(n)} dal campo.`;
  },
  banish(n) {
    const st = this.story;
    n.state = 'solo'; n.banned = true; n.trust -= 40; n.asking = false;
    st.stats.banished++;
    for (const a of this.allies()) a.trust += 3; // le regole valgono per tutti
    st.judge = st.judge.filter(id => id !== n.id);
    this.makeCamp(n);
  },

  // ---------- Naufraghi attaccati dagli animali ----------
  // Naufrago esposto (fuori dalla zona sicura) vicino al nemico.
  npcPrey(e) {
    let best = null, bd = Infinity;
    for (const n of this.aliveNpcs()) {
      if (this.inSafeZone(n.x, n.y)) continue;
      const d = Math.hypot(n.x - e.x, n.y - e.y) / TILE;
      if (d < (e.tgt === n.id ? 8 : 5) && d < bd) { bd = d; best = n; }
    }
    return best;
  },
  npcHurt(n, dmg, e) {
    n.hp -= dmg;
    n.lastHurt = this.time;
    e.lastPrey = n.id; // se lo uccidi tu, il naufrago te ne è grato
    this.floaters.push({ x: n.x, y: n.y - 30, text: `-${dmg}`, t: 0, color: '#ff8a7a' });
    if (n.hp <= 0) {
      const lines = [];
      this.npcDies(n, `per l'attacco di un ${ENEMIES[e.type].name.toLowerCase()}`, lines);
      this.ui.toast(lines[0], 'level');
      e.tgt = null; e.state = 'wander';
    }
  },

  // ---------- Naufraghi ----------
  maybeArrival() {
    const st = this.story;
    if (st.day < 2 || (st.day - 2) % ARRIVAL_EVERY !== 0 || st.npcs.length >= NPC_MAX) return null;
    const shore = this.findShore(12, 26);
    if (!shore) return null;
    const r = Math.random();
    const trait = r < 0.45 ? 'fiducioso' : r < 0.8 ? 'diffidente' : 'opportunista';
    const i = st.npcs.length;
    const n = {
      id: st.nextId++, name: NPC_NAMES[i % NPC_NAMES.length][0], g: NPC_NAMES[i % NPC_NAMES.length][1], color: NPC_COLORS[i % NPC_COLORS.length],
      trait, state: trait === 'fiducioso' ? 'waiting' : 'solo',
      x: shore.x, y: shore.y, cx: shore.x, cy: shore.y, tx: shore.x, ty: shore.y,
      food: trait === 'fiducioso' ? 3 : 6, items: { legno: 4 + (i % 3) * 2, corda: 2 },
      health: NPC_HEALTH, hungry: 0, role: 'cibo', robbed: false, asking: trait === 'fiducioso',
      trust: NPC_TRAITS[trait].startTrust + Math.round(st.reputation / 2), arrivedDay: st.day,
      fx: 1, step: 0,
    };
    st.npcs.push(n);
    if (n.state === 'waiting') this.sendToBase(n);
    const dir = this.direction(shore.x, shore.y);
    return n.state === 'waiting'
      ? `Una scialuppa è approdata a ${dir}: ${n.name} sta venendo verso il campo a chiedere aiuto.`
      : `Una scialuppa è approdata a ${dir}: ${n.name} si è accampat${o(n)} sulla spiaggia e non si è avvicinat${o(n)}.`;
  },
  direction(x, y) {
    const mag = this.struct('magazzino') || this.player;
    const a = Math.atan2(y - mag.y, x - mag.x) * 180 / Math.PI;
    const dirs = ['est', 'sud-est', 'sud', 'sud-ovest', 'ovest', 'nord-ovest', 'nord', 'nord-est'];
    return dirs[Math.round(((a + 360) % 360) / 45) % 8];
  },
  // Tessera di spiaggia vicino all'acqua, a una certa distanza dal magazzino.
  findShore(minT, maxT) {
    const mag = this.struct('magazzino') || this.player;
    const W = this.world, out = [];
    for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
      if (W.tiles[y * MAP_W + x] !== T.SAND || W.nodeAt[y * MAP_W + x] !== -1) continue;
      const water = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !isWalkableTile(W.tiles[(y + dy) * MAP_W + x + dx]));
      if (!water) continue;
      const px = x * TILE + TILE / 2, py = y * TILE + TILE / 2;
      const d = Math.hypot(px - mag.x, py - mag.y) / TILE;
      if (d < minT || d > maxT) continue;
      if (this.story.npcs.some(n => Math.hypot(n.cx - px, n.cy - py) < 5 * TILE)) continue;
      out.push({ x: px, y: py, tx: x, ty: y });
    }
    return out.length ? out[Math.floor(Math.random() * out.length)] : null;
  },
  sendToBase(n) {
    const mag = this.struct('magazzino') || this.player;
    const a = Math.atan2(n.y - mag.y, n.x - mag.x);
    n.tx = mag.x + Math.cos(a) * 4 * TILE; n.ty = mag.y + Math.sin(a) * 4 * TILE;
  },
  makeCamp(n) {
    const shore = this.findShore(10, 26);
    if (shore) { n.cx = shore.x; n.cy = shore.y; }
    n.tx = n.cx; n.ty = n.cy;
    n.asking = false;
  },

  updateNpcs(dt) {
    const mag = this.struct('magazzino');
    for (const n of this.story.npcs) {
      if (n.state === 'dead' || n.state === 'gone') continue;
      // Gli alleati gironzolano attorno al magazzino, gli altri attorno al loro campo.
      n.wait = (n.wait || 0) - dt;
      if (n.wait <= 0 && n.state !== 'waiting') {
        n.wait = 3 + Math.random() * 4;
        const cx = n.state === 'ally' && mag ? mag.x : n.cx, cy = n.state === 'ally' && mag ? mag.y : n.cy;
        const rad = n.state === 'ally' ? 3 * TILE : 1.5 * TILE;
        for (let k = 0; k < 6; k++) {
          const tx = cx + (Math.random() - 0.5) * 2 * rad, ty = cy + (Math.random() - 0.5) * 2 * rad;
          if (!isWalkableTile(tileAt(this.world, tx, ty))) continue;
          if (n.banned && this.inSafeZone(tx, ty)) continue; // chi è bandito non entra
          n.tx = tx; n.ty = ty; break;
        }
      }
      // Vita: torna piano piano, subito nella zona sicura.
      if (n.hp < NPC_HP && (this.inSafeZone(n.x, n.y) || this.time - (n.lastHurt || -99) > 5)) {
        n.hp = Math.min(NPC_HP, n.hp + (this.inSafeZone(n.x, n.y) ? 6 : 1) * dt);
      }
      const dx = n.tx - n.x, dy = n.ty - n.y, d = Math.hypot(dx, dy);
      if (d > 3) {
        const sp = (n.state === 'waiting' ? 70 : 35) * dt;
        const nx = n.x + dx / d * Math.min(sp, d), ny = n.y + dy / d * Math.min(sp, d);
        if (isWalkableTile(tileAt(this.world, nx, ny))) { n.x = nx; n.y = ny; }
        else { n.x = n.tx; n.y = n.ty; } // scavalca ostacoli d'acqua piccoli
        n.step += Math.min(sp, d);
        if (Math.abs(dx) > 0.5) n.fx = Math.sign(dx);
      }
    }
    // Naufrago con cui parlare vicino a te.
    const p = this.player;
    let best = null, bd = 40;
    for (const n of this.story.npcs) {
      if (n.state === 'dead' || n.state === 'gone') continue;
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d < bd) { bd = d; best = n; }
    }
    this.nearNpc = best;
  },

  // ---------- Scelte ----------
  // Ogni scelta restituisce il testo di quello che succede.
  npcChoices(n) {
    const st = this.story, food = this.foodUnits(), out = [];
    const give = 4;
    const lo = o(n) === 'a' ? 'la' : 'lo', gli = o(n) === 'a' ? 'le' : 'gli';
    if (n.state === 'waiting') {
      out.push({ id: 'accogli', label: `Accogli${lo} nel campo`, note: `Una bocca in più a cena (${RATION_PER_PERSON} razioni al giorno). Lavorerà per il campo.` });
      out.push({ id: 'dona', label: `Da${gli} ${give} razioni e lascia${lo} andare`, note: `Scorta: ${food} razioni.`, disabled: food < give });
      out.push({ id: 'manda', label: `Manda${lo} via a mani vuote` });
      out.push({ id: 'ruba', label: 'Prendi quello che ha', note: `Ha con sé ${n.food} razioni e qualche materiale.` });
    } else if (n.state === 'solo' && n.banned) {
      out.push({ id: 'revoca', label: 'Revoca il bando', note: 'Potrà di nuovo entrare nella zona sicura.' });
      out.push({ id: 'dona', label: `Porta ${give} razioni`, note: `Scorta: ${food} razioni.`, disabled: food < give });
      out.push({ id: 'ruba', label: 'Prendi le sue scorte', note: `Ha ${n.food} razioni e qualche materiale.` });
    } else if (n.state === 'solo') {
      out.push({ id: 'proponi', label: 'Proponi di unirsi al campo' });
      out.push({ id: 'dona', label: `Porta ${give} razioni`, note: `Scorta: ${food} razioni.`, disabled: food < give });
      out.push({ id: 'ruba', label: 'Prendi le sue scorte', note: `Ha ${n.food} razioni e qualche materiale.` });
    } else if (n.state === 'hostile') {
      out.push({ id: 'pace', label: 'Prova a fare pace: lasciagli 6 razioni', note: `Scorta: ${food} razioni.`, disabled: food < 6 });
    } else if (n.state === 'ally') {
      for (const [k, r] of Object.entries(ROLES)) out.push({ id: 'ruolo:' + k, label: r.name, selected: n.role === k });
      if (st.judge.includes(n.id)) {
        out.push({ id: 'perdona', label: `Perdona${lo}`, note: `Ha preso cibo dalla scorta comune.` });
      }
      out.push({ id: 'allontana', label: `Allontana${lo} dal campo`, note: 'Una bocca in meno a cena.' });
      out.push({ id: 'bandisci', label: `Bandisci${lo} dal campo`, note: 'Non potrà più entrare nella zona sicura. Gli altri vedono che le regole valgono per tutti.' });
    }
    return out;
  },
  npcSays(n) {
    const hungry = n.food <= 0 || n.hungry > 0;
    switch (n.state) {
      case 'waiting': return n.robbed ? '«…»' : hungry ? '«Non mangio da giorni. Ti prego.»' : '«Ho perso tutto in mare. Posso restare con voi?»';
      case 'solo': if (n.banned) return '«Al campo non mi volete. Va bene.»';
        return n.trait === 'diffidente' ? '«Me la cavo da solo. Cosa vuoi?»' : n.trait === 'opportunista' ? '«Bel magazzino, il tuo.»' : '«Tiro avanti.»';
      case 'hostile': return '«Ancora tu?»';
      case 'ally': {
        const mood = n.savedYou && n.trust > 0 ? 'Ti ha salvato la vita.' : n.trust > 40 ? 'Si fida di te.' : n.trust > 0 ? 'È tranquillo.' : n.trust > -25 ? 'È teso.' : 'Ti guarda con sospetto.';
        return `${mood} ${n.hungry ? 'Ha fame.' : ''}`;
      }
    }
    return '';
  },
  npcStatus(n) {
    const days = Math.floor(n.food / RATION_PER_PERSON);
    const health = ['allo stremo', 'molto debole', 'debole', 'in forze'][Math.max(0, Math.min(3, n.health))];
    if (n.state === 'ally') return `Al campo da ${this.story.day - (n.joinedDay || n.arrivedDay)} giorni · ${health}`;
    return `${health} · ${n.food > 0 ? `scorte per circa ${days} giorn${days === 1 ? 'o' : 'i'}` : 'senza cibo'}`;
  },

  choose(n, id) {
    const st = this.story;
    const allies = () => this.allies().filter(a => a !== n);
    let msg = '';
    if (id === 'accogli' || (id === 'proponi')) {
      const need = n.robbed ? 20 : n.trait === 'diffidente' ? 0 : n.trait === 'opportunista' ? -15 : -30;
      if (id === 'proponi' && n.trust + st.reputation / 2 < need) {
        n.trust += 3;
        return `${n.name} rifiuta. «Non ti conosco abbastanza.»`;
      }
      n.state = 'ally'; n.joinedDay = st.day; n.asking = false; n.role = 'cibo'; n.trust += 15;
      st.reputation += 5; st.stats.helped++;
      this.addFood(Math.max(0, n.food)); n.food = 0;
      for (const k in n.items) this.store[k] = this.inStore(k) + n.items[k];
      n.items = {};
      msg = `${n.name} si unisce al campo e mette le sue cose nel magazzino.`;
    } else if (id === 'dona') {
      this.takeFood(4); n.food += 4; n.trust += 20; st.reputation += 3; st.stats.mealsGiven += 4;
      if (n.state === 'waiting') { n.state = 'solo'; this.makeCamp(n); }
      n.asking = false;
      msg = `Dai 4 razioni a ${n.name}.`;
    } else if (id === 'manda') {
      n.state = 'solo'; n.trust -= 15; st.reputation -= 2; st.stats.sentAway++;
      this.makeCamp(n);
      msg = `${n.name} se ne va verso la spiaggia.`;
    } else if (id === 'ruba') {
      const food = n.food; n.food = 0;
      this.addFood(food);
      const got = [];
      for (const k in n.items) { this.store[k] = this.inStore(k) + n.items[k]; got.push(`${n.items[k]} ${ITEMS[k].name.toLowerCase()}`); }
      n.items = {};
      n.robbed = true; n.trust -= 60; n.state = 'hostile'; n.asking = false;
      st.reputation -= 15; st.stats.robbed++;
      for (const a of allies()) a.trust -= 10;
      this.makeCamp(n);
      msg = `Prendi a ${n.name} ${plural(food, 'razione', 'razioni')}${got.length ? ' e ' + got.join(', ') : ''}. Al campo l'hanno visto.`;
    } else if (id === 'pace') {
      this.takeFood(6); n.food += 6; n.trust += 40; st.stats.mealsGiven += 6;
      if (n.trust > -10) { n.state = 'solo'; msg = `${n.name} prende il cibo. Per ora non ti considera più un nemico.`; }
      else msg = `${n.name} prende il cibo senza dire niente.`;
    } else if (id === 'perdona' || id === 'bandisci') {
      msg = this.judge(n, id);
    } else if (id === 'revoca') {
      n.banned = false; n.trust += 10;
      msg = `${n.name} può tornare nella zona sicura.`;
    } else if (id.startsWith('ruolo:')) {
      n.role = id.slice(6);
      msg = `${n.name}: ${ROLES[n.role].name.toLowerCase()}.`;
    } else if (id === 'allontana') {
      n.state = 'solo'; n.food = 2; n.trust -= 30; st.reputation -= 5; st.stats.sentAway++;
      for (const a of allies()) a.trust -= 5;
      this.makeCamp(n);
      msg = `${n.name} prende 2 razioni e lascia il campo.`;
    }
    this.save();
    return msg;
  },

  // ---------- Barca e partenza ----------
  addSeat() {
    for (const [k, q] of Object.entries(SEAT_COST)) if (this.total(k) < q) return false;
    for (const [k, q] of Object.entries(SEAT_COST)) {
      const fromStore = Math.min(q, this.inStore(k));
      this.store[k] = this.inStore(k) - fromStore;
      this.back[k] = this.onBack(k) - (q - fromStore);
    }
    this.story.seats++;
    this.save();
    return true;
  },
  // Chi può salire: alleati vivi e chi vive da solo e accetta di venire.
  boardCandidates() {
    return this.story.npcs.filter(n => n.state === 'ally' || (n.state === 'solo' && n.trust > -20) || n.state === 'waiting');
  },

  depart(ids) {
    const st = this.story;
    const crew = st.npcs.filter(n => ids.includes(n.id));
    this.takeFood(TRIP_RATIONS * (crew.length + 1));
    const left = st.npcs.filter(n => !ids.includes(n.id) && n.state !== 'dead');
    const dead = st.npcs.filter(n => n.state === 'dead');
    const L = [];
    L.push(`Hai lasciato l'isola il giorno ${st.day}.`);
    L.push(crew.length ? `Con te sulla barca: ${crew.map(n => n.name).join(', ')}.` : 'Sei partito senza nessuno.');
    for (const n of crew) {
      if (n.robbed) L.push(`${n.name} è salit${o(n)} sulla barca, anche se una volta gli avevi preso tutto.`);
      else if (n.hungry > 0) L.push(`${n.name} è partit${o(n)} debole per la fame.`);
    }
    for (const n of left) {
      const why = n.state === 'hostile' ? 'non voleva salire con te'
        : n.state === 'ally' ? `non c'era posto per ${lui(n)}`
        : n.trust <= -20 ? 'non si fidava abbastanza per seguirti' : 'non l\'hai portat' + o(n) + ' con te';
      const food = n.food > 0 ? `con scorte per qualche giorno` : 'senza cibo';
      L.push(`${n.name} resta sull'isola: ${why}, ${food}.`);
    }
    for (const n of dead) L.push(`${n.name} è mort${o(n)} ${n.cause} il giorno ${n.deathDay}.`);
    for (const v of st.pastLives) L.push(`Prima di te, un altro naufrago è morto su quest'isola il giorno ${v.day}, ${v.cause === 'fame' ? 'di fame' : 'per le ferite'}. Eri tu.`);
    const savers = st.npcs.filter(n => n.savedYou).map(n => n.name);
    if (savers.length) L.push(`Ti ${savers.length === 1 ? 'ha' : 'hanno'} salvato la vita: ${savers.join(', ')}.`);
    const banned = st.npcs.filter(n => n.banned && n.state !== 'dead').map(n => n.name);
    if (banned.length) L.push(`${plural(banned.length, 'persona bandita', 'persone bandite')} dal campo: ${banned.join(', ')}.`);
    if (st.stats.defended) L.push(`Hai difeso altri naufraghi dagli animali ${plural(st.stats.defended, 'volta', 'volte')}.`);
    if (st.stats.robbed) L.push(`Hai preso le scorte di qualcun altro ${plural(st.stats.robbed, 'volta', 'volte')}.`);
    if (st.stats.mealsGiven) L.push(`Hai dato ad altri ${plural(st.stats.mealsGiven, 'razione', 'razioni')}.`);
    if (st.stats.skippedMeals) L.push(`Al campo ${st.stats.skippedMeals === 1 ? 'si è saltato 1 pasto' : `si sono saltati ${st.stats.skippedMeals} pasti`}.`);
    const stole = st.npcs.reduce((a, n) => a + (n.stole || 0), 0);
    if (stole) L.push(`Dal tuo magazzino ${stole === 1 ? 'è sparita 1 razione' : `sono sparite ${stole} razioni`}.`);
    L.push(st.reputation >= 10
      ? 'Chi era con te racconterà di qualcuno che divideva il poco che c\'era.'
      : st.reputation <= -10
        ? 'Chi era sull\'isola racconterà di qualcuno che pensava prima a sé.'
        : 'Chi era sull\'isola ha di te ricordi diversi.');
    for (const n of crew) n.state = 'gone';
    st.ended = { day: st.day, lines: L, crew: crew.length };
    this.save();
    return st.ended;
  },
});

// ---------- Disegno ----------
function drawNpc(ctx, n, time) {
  const x = n.x, y = n.y;
  if (n.state === 'dead') { // tomba
    ctx.fillStyle = '#7a6a55'; ctx.fillRect(x - 1.5, y - 14, 3, 14); ctx.fillRect(x - 6, y - 10, 12, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(x - 8, y, 16, 4);
    return;
  }
  const bob = Math.sin(n.step * 0.35) * 1.2;
  shadow(ctx, x, y + 8, 8, 3);
  ctx.fillStyle = '#4a4a55'; ctx.fillRect(x - 4, y + 1, 3, 7); ctx.fillRect(x + 1, y + 1, 3, 7);
  ctx.fillStyle = n.color;
  ctx.beginPath(); ctx.ellipse(x, y - 3 + bob, 7, 7.5, 0, 0, Math.PI * 2); ctx.fill();
  circle(ctx, x, y - 13 + bob, 6, n.hungry > 0 ? '#d9b896' : '#f1c7a0');
  ctx.fillStyle = '#2a2a2a';
  ctx.fillRect(x - 2.5 + n.fx * 1.5, y - 14 + bob, 1.6, 2); ctx.fillRect(x + 1.2 + n.fx * 1.5, y - 14 + bob, 1.6, 2);
  const tag = n.state === 'hostile' ? '#e07a5f' : n.state === 'ally' ? '#7cc36e' : n.banned ? '#e9a15f' : '#f2efe6';
  ctx.font = '700 10px -apple-system, system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(20,24,30,0.6)';
  const w = ctx.measureText(n.name).width + 8;
  ctx.fillRect(x - w / 2, y - 33, w, 13);
  ctx.fillStyle = tag; ctx.fillText(n.name, x, y - 23);
  if (n.hp < NPC_HP) { // barra vita quando è ferito
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x - 12, y - 19, 24, 3);
    ctx.fillStyle = n.hp / NPC_HP > 0.35 ? '#7cc36e' : '#e07a5f';
    ctx.fillRect(x - 12, y - 19, 24 * Math.max(0, n.hp / NPC_HP), 3);
  }
  if (n.asking || n.state === 'waiting') { // ha bisogno di parlarti
    const b = Math.sin(time * 4) * 2;
    ctx.fillStyle = '#e9b949';
    ctx.beginPath(); ctx.arc(x, y - 44 + b, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1a1a1a'; ctx.fillText('!', x, y - 40 + b);
  }
}

function drawCamp(ctx, n) {
  if (n.state === 'ally' || n.state === 'gone') return;
  const x = n.cx + 22, y = n.cy - 6;
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x - 13, y + 6, 26, 4);
  ctx.fillStyle = n.state === 'dead' ? '#8a8478' : '#c9b48a';
  ctx.beginPath(); ctx.moveTo(x - 13, y + 7); ctx.lineTo(x, y - 12); ctx.lineTo(x + 13, y + 7); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.moveTo(x - 3, y + 7); ctx.lineTo(x, y - 4); ctx.lineTo(x + 3, y + 7); ctx.closePath(); ctx.fill();
}
