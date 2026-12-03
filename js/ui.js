// Interfaccia HTML sopra il canvas: pannelli, notifiche, icone.
'use strict';

function itemIcon(item, size = 28) {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = c.height = size * dpr;
  c.style.width = c.style.height = size + 'px';
  const g = c.getContext('2d');
  g.scale(dpr * size / 28, dpr * size / 28);
  const col = ITEM_COLORS[item] || '#888';
  g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round';
  switch (item) {
    case 'ramo': g.lineWidth = 3; g.beginPath(); g.moveTo(5, 22); g.lineTo(23, 6); g.moveTo(14, 14); g.lineTo(20, 18); g.stroke(); break;
    case 'sasso': case 'pietra':
      g.beginPath(); g.moveTo(5, 20); g.lineTo(8, 9); g.lineTo(16, 6); g.lineTo(23, 11); g.lineTo(22, 21); g.closePath(); g.fill();
      if (item === 'pietra') { g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(8, 10, 8, 3); }
      break;
    case 'fibra': g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 5; i++) { g.moveTo(8 + i * 3, 24); g.lineTo(6 + i * 4, 5 + Math.abs(i - 2) * 3); } g.stroke(); break;
    case 'corda': g.lineWidth = 3; g.beginPath(); g.arc(14, 14, 8, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(14, 14, 4, 0, Math.PI * 2); g.stroke(); break;
    case 'manico': g.lineWidth = 4; g.beginPath(); g.moveTo(6, 22); g.lineTo(22, 6); g.stroke(); break;
    case 'legno': g.fillRect(4, 9, 20, 10); g.fillStyle = '#d4a86e'; g.beginPath(); g.ellipse(23, 14, 3, 5, 0, 0, Math.PI * 2); g.fill(); break;
    case 'carbone': case 'ferro': case 'oro':
      g.fillStyle = '#7d7a72'; g.beginPath(); g.arc(14, 15, 10, 0, Math.PI * 2); g.fill();
      g.fillStyle = col; [[10, 12], [17, 10], [15, 18], [9, 18]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill(); });
      break;
    case 'lingotto':
      g.beginPath(); g.moveTo(4, 20); g.lineTo(8, 10); g.lineTo(22, 10); g.lineTo(25, 20); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(9, 11, 12, 3); break;
    default: g.beginPath(); g.arc(14, 14, 9, 0, Math.PI * 2); g.fill();
  }
  return c;
}

class UI {
  constructor(game) {
    this.panel = document.getElementById('panel');
    this.title = document.getElementById('panel-title');
    this.body = document.getElementById('panel-body');
    this.toastsEl = document.getElementById('toasts');
    this.hintEl = document.getElementById('hint');
    this.toolsEl = document.getElementById('tools');
    this.badge = document.getElementById('craft-badge');
    this.stackEl = document.getElementById('stack-count');
    this.actionEl = document.getElementById('action');
    this.open = null;
    this.lastHint = undefined;
    this.lastStack = '';
    this.lastStation = undefined;
    this.resetArmed = false;
    this.padConnected = false;
    this.padFocus = 0;

    document.querySelectorAll('.hud-btn').forEach(b => {
      b.addEventListener('click', () => this.show(b.dataset.panel));
    });
    this.actionEl.addEventListener('click', () => this.primaryAction());
    this.dayEl = document.getElementById('day-chip');
    document.getElementById('panel-close').addEventListener('click', () => this.close());
    this.panel.addEventListener('click', e => { if (e.target === this.panel) this.close(); });
    this.attach(game);
  }

  attach(game) {
    this.game = game;
    game.ui = { toast: (t, k) => this.toast(t, k), refresh: () => this.refresh() };
    this.refresh();
  }

  get isOpen() { return this.open !== null; }

  toast(text, kind) {
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = text;
    this.toastsEl.appendChild(el);
    while (this.toastsEl.children.length > 2) this.toastsEl.firstChild.remove();
    setTimeout(() => el.classList.add('fade'), 2600);
    setTimeout(() => el.remove(), 3100);
    this.refresh();
  }

  // Chiamata a ogni frame: aggiorna il DOM solo se qualcosa cambia.
  tick() {
    const g = this.game;
    const hint = g.hint;
    if (hint !== this.lastHint) {
      this.lastHint = hint;
      this.hintEl.textContent = hint || '';
      this.hintEl.classList.toggle('hidden', !hint);
    }
    const n = g.backTotal(), cap = g.capacity();
    const txt = `Pila ${n}/${cap}`;
    if (txt !== this.lastStack) {
      this.lastStack = txt;
      this.stackEl.textContent = txt;
      this.stackEl.classList.toggle('full', n >= cap);
    }
    // Pulsante d'azione: parlare con un naufrago ha la precedenza sulla bottega.
    const npc = g.nearNpc && g.nearNpc.state !== 'dead' ? g.nearNpc : null;
    const label = this.isOpen ? '' : npc ? `Parla: ${npc.name}` : g.nearStation ? `Usa: ${STRUCTS[g.nearStation].name}` : '';
    const full = label ? `${this.padConnected ? '(A) ' : ''}${label}` : '';
    if (full !== this.lastStation) {
      this.lastStation = full;
      this.actionEl.textContent = full;
      this.actionEl.classList.toggle('hidden', !full);
    }
    // Giorno, cibo, carestia.
    const st = g.story;
    const day = `Giorno ${st.day} · Cibo ${g.foodUnits()}${g.famine() ? ' · Carestia' : ''}${st.hungerDays ? ' · Fame' : ''}`;
    if (day !== this.lastDay) {
      this.lastDay = day;
      this.dayEl.textContent = day;
      this.dayEl.classList.toggle('alert', g.famine() || st.hungerDays > 0);
    }
    const pct = Math.round(100 * st.dayT / DAY_LENGTH);
    if (pct !== this.lastPct) { this.lastPct = pct; this.dayEl.style.setProperty('--p', pct + '%'); }
    // Riepilogo della notte o finale in attesa.
    if (!this.isOpen && st.report) this.show('report');
    if (!this.isOpen && st.downed) this.show('downed');
    if (!this.isOpen && st.ended) this.show('ending');
  }

  primaryAction() {
    const g = this.game;
    if (this.isOpen) return;
    if (g.nearNpc && g.nearNpc.state !== 'dead') { this.npc = g.nearNpc; this.npcMsg = ''; this.show('npc'); }
    else if (g.nearStation) this.show('station');
  }

  refresh() {
    const g = this.game;
    const n = g.newRecipes;
    this.badge.textContent = n;
    this.badge.classList.toggle('hidden', !n);
    this.toolsEl.innerHTML = '';
    for (const t of ['ascia', 'piccone', 'arma']) {
      if (!g.tools[t]) continue;
      const d = document.createElement('div');
      d.className = 'tool';
      d.textContent = TOOL_NAMES[t][g.tools[t]];
      this.toolsEl.appendChild(d);
    }
    if (this.open) this.render();
  }

  // Navigazione col controller dentro i pannelli.
  padItems() { return [...this.body.querySelectorAll('.btn:not([disabled])'), document.getElementById('panel-close')]; }
  padApply() {
    const items = this.padItems();
    document.querySelectorAll('.pad-focus').forEach(e => e.classList.remove('pad-focus'));
    if (!this.padConnected || !items.length) return;
    this.padFocus = Math.max(0, Math.min(items.length - 1, this.padFocus));
    const el = items[this.padFocus];
    el.classList.add('pad-focus');
    el.scrollIntoView({ block: 'nearest' });
  }
  padMove(dir) { this.padFocus += dir; this.padApply(); }
  padPress() {
    const el = this.padItems()[this.padFocus];
    if (el) el.click();
  }

  show(name) {
    this.padFocus = 0;
    this.open = name;
    this.station = name === 'station' ? this.game.nearStation : null;
    this.resetArmed = false;
    this.departArmed = false;
    if (name === 'craft') this.game.newRecipes = 0;
    this.panel.classList.remove('hidden');
    this.body.scrollTop = 0;
    this.render();
    this.refresh();
  }
  close() {
    if (this.open === 'ending') return; // dal finale si esce solo tornando al titolo
    if (this.open === 'downed' && this.game.story.downed) return; // prima scegli cosa fare
    if (this.open === 'report' && this.game.story.judge.length) return; // prima giudica
    if (this.open === 'report') this.game.story.report = null;
    this.open = null;
    this.panel.classList.add('hidden');
    this.game.save();
  }

  render() {
    const fn = {
      inventory: this.renderInventory, craft: this.renderCraft, skills: this.renderSkills,
      menu: this.renderMenu, station: this.renderStation,
      npc: this.renderNpc, report: this.renderReport, ending: this.renderEnding, downed: this.renderDowned,
    }[this.open];
    const scroll = this.body.scrollTop;
    this.body.innerHTML = '';
    fn.call(this);
    this.body.scrollTop = scroll;
    this.padApply();
  }

  h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  itemGrid(counts) {
    const grid = this.h('div', 'grid');
    for (const k of Object.keys(ITEMS)) {
      if (!(counts[k] > 0)) continue;
      const it = this.h('div', 'item');
      it.appendChild(itemIcon(k));
      const col = this.h('div');
      col.appendChild(this.h('div', 'qty', counts[k]));
      col.appendChild(this.h('div', 'name', ITEMS[k].name));
      it.appendChild(col);
      grid.appendChild(it);
    }
    return grid;
  }

  renderInventory() {
    const g = this.game;
    this.title.textContent = 'Magazzino';
    const st = g.story;
    const allies = g.allies();
    this.body.appendChild(this.h('div', 'section-title', `Campo: ${allies.length + 1} persone, ${(allies.length + 1) * RATION_PER_PERSON} razioni a cena`));
    this.body.appendChild(this.h('p', 'muted', `Scorta: ${g.foodUnits()} razioni (bacche 1, pasto cotto 3). ${allies.length ? 'Al campo: ' + allies.map(a => a.name).join(', ') + '.' : ''}`));
    const pol = this.h('div', 'cost');
    for (const [k, label] of [['uguale', 'Parti uguali'], ['prima_io', 'Prima io'], ['prima_altri', 'Prima gli altri']]) {
      const b = this.h('button', 'btn', label);
      if (st.policy !== k) { b.style.background = '#444a52'; b.style.color = '#f2efe6'; }
      b.addEventListener('click', () => { st.policy = k; this.render(); });
      pol.appendChild(b);
    }
    this.body.appendChild(this.h('div', 'muted', 'Se il cibo non basta, a cena:'));
    this.body.appendChild(pol);
    this.body.appendChild(this.h('p', 'muted', {
      uguale: 'Si divide tutto in parti uguali: se non basta per tutti, nessuno è sazio.',
      prima_io: 'Mangi tu per primo, poi gli altri finché c\'è cibo.',
      prima_altri: 'Mangiano prima gli altri, tu per ultimo.',
    }[st.policy]));
    this.body.appendChild(this.h('div', 'section-title', `Sulla schiena: ${g.backTotal()}/${g.capacity()}`));
    if (g.backTotal()) this.body.appendChild(this.itemGrid(g.back));
    else this.body.appendChild(this.h('p', 'muted', 'Niente. Avvicinati a rami, sassi ed erba: li raccogli da solo e si impilano sulla schiena.'));
    this.body.appendChild(this.h('div', 'section-title', 'Nel magazzino'));
    const any = Object.values(g.store).some(v => v > 0);
    if (any) this.body.appendChild(this.itemGrid(g.store));
    else this.body.appendChild(this.h('p', 'muted', 'Vuoto. Passa sopra la pedana del magazzino per scaricare la pila.'));
    this.body.appendChild(this.h('div', 'section-title', 'Attrezzi'));
    for (const t of ['ascia', 'piccone']) {
      this.body.appendChild(this.h('div', 'muted', TOOL_NAMES[t][g.tools[t]] + (g.tools[t] ? '' : ` (nessun ${t})`)));
    }
    this.body.appendChild(this.h('div', 'muted', `Arma: ${TOOL_NAMES.arma[g.tools.arma || 0]} (danno ${Math.round(g.attackDamage())})`));
    this.body.appendChild(this.h('div', 'muted', `Vita: ${Math.ceil(g.hp)}/${g.maxHp()}`));
    for (const u of g.upgrades) this.body.appendChild(this.h('div', 'muted', `${UPGRADES[u].name}: pila +${UPGRADES[u].bonus}`));
    const built = g.structs.filter(s => s.t !== 'magazzino');
    if (built.length || g.sites.length) {
      this.body.appendChild(this.h('div', 'section-title', 'Base'));
      for (const s of built) this.body.appendChild(this.h('div', 'muted', STRUCTS[s.t].name));
      for (const s of g.sites) this.body.appendChild(this.h('div', 'muted', `${STRUCTS[s.t].name}: cantiere aperto`));
      const m = g.xpMult();
      if (m > 1) this.body.appendChild(this.h('div', 'muted', `Bonus esperienza: +${Math.round((m - 1) * 100)}%`));
    }
  }

  costRow(r) {
    const g = this.game;
    const cost = this.h('div', 'cost');
    for (const [item, q] of Object.entries(r.cost)) {
      const have = g.total(item);
      cost.appendChild(this.h('span', have >= q ? 'have' : 'miss', `${ITEMS[item].name} ${have}/${q}`));
    }
    return cost;
  }

  // Elenco di tutte le ricette e di dove si fanno. Si crea solo nelle botteghe.
  renderCraft() {
    const g = this.game;
    this.title.textContent = 'Ricette';
    this.body.appendChild(this.h('p', 'muted',
      'Gli attrezzi si fanno nelle botteghe: avvicinati e tocca il pulsante giallo. ' +
      'Le strutture si costruiscono nei cantieri: passaci sopra con i materiali.'));
    const where = r => r.out.struct ? 'Cantiere vicino al magazzino' : STRUCTS[r.station].name;
    const known = RECIPES.filter(r => g.learned.has(r.id));
    const unknown = RECIPES.filter(r => !g.learned.has(r.id));
    for (const r of known) {
      let done = false;
      if (r.out.tool) done = g.tools[r.out.tool] >= r.out.tier;
      if (r.out.upgrade) done = g.upgrades.has(r.out.upgrade);
      if (r.out.struct) done = g.has(r.out.struct);
      const card = this.h('div', 'recipe' + (done ? ' locked' : ''));
      card.appendChild(this.h('div', 'recipe-name', r.name + (done ? ' (fatto)' : '')));
      if (r.desc) card.appendChild(this.h('div', 'recipe-desc', r.desc));
      card.appendChild(this.costRow(r));
      card.appendChild(this.h('div', 'req', `Dove: ${where(r)}`));
      this.body.appendChild(card);
    }
    if (unknown.length) {
      this.body.appendChild(this.h('div', 'section-title', 'Da scoprire'));
      for (const r of unknown) {
        const card = this.h('div', 'recipe locked');
        card.appendChild(this.h('div', 'recipe-name', '???'));
        card.appendChild(this.h('div', 'recipe-desc', r.learnText));
        this.body.appendChild(card);
      }
    }
  }

  // Bottega: ricette che si creano qui. Materiali dal magazzino e poi dalla pila.
  // ---------- Naufraghi ----------
  renderNpc() {
    const g = this.game, n = this.npc;
    this.title.textContent = n.name;
    const state = n.banned ? `bandit${o(n)} dal campo` : { waiting: 'chiede aiuto', solo: 'vive per conto suo', hostile: 'ostile', ally: 'al campo' }[n.state] || '';
    this.body.appendChild(this.h('div', 'muted', `${n.trait === 'fiducioso' ? 'fiducios' + o(n) : NPC_TRAITS[n.trait].name} · ${state} · ${g.npcStatus(n)}`));
    this.body.appendChild(this.h('p', 'say', g.npcSays(n)));
    if (this.npcMsg) this.body.appendChild(this.h('p', 'result', this.npcMsg));
    for (const c of g.npcChoices(n)) {
      const card = this.h('div', 'recipe' + (c.selected ? ' locked' : ''));
      const top = this.h('div', 'recipe-top');
      const left = this.h('div');
      left.appendChild(this.h('div', 'recipe-name', c.label + (c.selected ? ' (attuale)' : '')));
      if (c.note) left.appendChild(this.h('div', 'recipe-desc', c.note));
      top.appendChild(left);
      const btn = this.h('button', 'btn', 'Scegli');
      btn.disabled = !!c.disabled || !!c.selected;
      btn.addEventListener('click', () => { this.npcMsg = g.choose(n, c.id); this.render(); this.refresh(); });
      top.appendChild(btn);
      card.appendChild(top);
      this.body.appendChild(card);
    }
  }

  renderReport() {
    const r = this.game.story.report;
    this.title.textContent = `Notte del giorno ${r.day}`;
    for (const l of r.lines) this.body.appendChild(this.h('p', 'line', l));
    // Regole del campo: chi ha rubato dalla scorta comune va giudicato.
    const g = this.game, st = g.story;
    for (const id of st.judge) {
      const n = st.npcs.find(x => x.id === id);
      if (!n) continue;
      const card = this.h('div', 'recipe');
      card.appendChild(this.h('div', 'recipe-name', `Cosa fai con ${n.name}?`));
      card.appendChild(this.h('div', 'recipe-desc', 'Ha preso cibo dalla scorta comune. Gli altri guardano cosa decidi.'));
      const row = this.h('div', 'recipe-top');
      row.style.marginTop = '8px';
      for (const [v, label] of [['perdona', 'Perdona'], ['bandisci', 'Bandisci']]) {
        const b = this.h('button', 'btn' + (v === 'bandisci' ? ' danger' : ''), label);
        b.style.flex = '1';
        b.addEventListener('click', () => { r.lines.push(g.judge(n, v)); g.save(); this.render(); });
        row.appendChild(b);
      }
      card.appendChild(row);
      this.body.appendChild(card);
    }
    const btn = this.h('button', 'btn wide', `Inizia il giorno ${r.day + 1}`);
    btn.disabled = st.judge.length > 0;
    btn.addEventListener('click', () => this.close());
    this.body.appendChild(btn);
  }

  // Svenuto: gli altri hanno deciso. Ti rialzi o ricominci.
  renderDowned() {
    const g = this.game, d = g.story.downed;
    if (!d) { this.close(); return; }
    this.title.textContent = 'Sei a terra';
    for (const l of d.lines) this.body.appendChild(this.h('p', 'line', l));
    if (d.saved) {
      const btn = this.h('button', 'btn wide', 'Riprenditi');
      btn.addEventListener('click', () => { g.wakeUp(); this.close(); });
      this.body.appendChild(btn);
    } else {
      this.body.appendChild(this.h('p', 'result', 'Non ce la fai. Sull\'isola arriva un nuovo naufrago: le costruzioni restano, ma abilità, attrezzi e ricette ripartono da zero. Gli altri non ti conoscono.'));
      const btn = this.h('button', 'btn wide danger', 'Ricomincia come nuovo naufrago');
      btn.addEventListener('click', () => { g.newLife(); this.close(); });
      this.body.appendChild(btn);
    }
  }

  renderEnding() {
    const e = this.game.story.ended;
    this.title.textContent = 'Hai lasciato l\'isola';
    for (const l of e.lines) this.body.appendChild(this.h('p', 'line', l));
    const btn = this.h('button', 'btn wide', 'Torna al titolo');
    btn.addEventListener('click', () => window.dispatchEvent(new CustomEvent('totitle')));
    this.body.appendChild(btn);
  }

  // Barca: posti e partenza.
  renderBoat() {
    const g = this.game, st = g.story;
    this.title.textContent = 'Barca';
    this.body.appendChild(this.h('p', 'muted', `Posti: ${st.seats} (tu compreso). Per il viaggio servono ${TRIP_RATIONS} razioni a persona. Scorta: ${g.foodUnits()} razioni.`));
    const seat = this.h('div', 'recipe');
    const top = this.h('div', 'recipe-top');
    top.appendChild(this.h('div', 'recipe-name', 'Aggiungi un posto'));
    const add = this.h('button', 'btn', 'Costruisci');
    add.disabled = st.seats >= BOAT_MAX_SEATS || Object.entries(SEAT_COST).some(([k, q]) => g.total(k) < q);
    add.addEventListener('click', () => { g.addSeat(); this.render(); });
    top.appendChild(add);
    seat.appendChild(top);
    seat.appendChild(this.costRow({ cost: SEAT_COST }));
    this.body.appendChild(seat);

    this.body.appendChild(this.h('div', 'section-title', 'Chi parte con te'));
    this.crew = this.crew || new Set();
    const cands = g.boardCandidates();
    for (const id of [...this.crew]) if (!cands.some(n => n.id === id)) this.crew.delete(id);
    if (!cands.length) this.body.appendChild(this.h('p', 'muted', 'Nessuno è disposto a partire con te.'));
    for (const n of cands) {
      const on = this.crew.has(n.id);
      const card = this.h('div', 'recipe');
      const row = this.h('div', 'recipe-top');
      const left = this.h('div');
      left.appendChild(this.h('div', 'recipe-name', n.name));
      left.appendChild(this.h('div', 'recipe-desc', `${n.state === 'ally' ? 'al campo' : 'vive per conto suo'} · ${g.npcStatus(n)}`));
      row.appendChild(left);
      const b = this.h('button', 'btn', on ? 'A bordo' : 'Lascia');
      if (!on) b.style.background = '#444a52', b.style.color = '#f2efe6';
      b.disabled = !on && this.crew.size >= st.seats - 1;
      b.addEventListener('click', () => { on ? this.crew.delete(n.id) : this.crew.add(n.id); this.render(); });
      row.appendChild(b);
      card.appendChild(row);
      this.body.appendChild(card);
    }
    const people = this.crew.size + 1, need = TRIP_RATIONS * people;
    const go = this.h('button', 'btn wide', this.departArmed ? `Conferma: partite in ${people}` : `Parti (${people} a bordo, ${need} razioni)`);
    go.disabled = g.foodUnits() < need;
    if (go.disabled) this.body.appendChild(this.h('p', 'muted', `Mancano ${need - g.foodUnits()} razioni per il viaggio.`));
    go.addEventListener('click', () => {
      if (!this.departArmed) { this.departArmed = true; this.render(); return; }
      this.departArmed = false;
      g.depart([...this.crew]);
      this.open = null; this.show('ending');
    });
    this.body.appendChild(go);
  }

  renderStation() {
    const g = this.game, st = this.station;
    if (st === 'barca') return this.renderBoat();
    this.title.textContent = STRUCTS[st].name;
    this.body.appendChild(this.h('p', 'muted', STRUCTS[st].desc + ' I materiali si prendono dal magazzino e dalla pila.'));
    const here = RECIPES.filter(r => r.station === st);
    const known = here.filter(r => g.learned.has(r.id));
    if (!known.length) this.body.appendChild(this.h('p', 'muted', 'Non sai ancora fare niente qui.'));
    for (const r of known) {
      const status = g.craftStatus(r);
      const card = this.h('div', 'recipe' + (status.already ? ' locked' : ''));
      const top = this.h('div', 'recipe-top');
      const left = this.h('div');
      left.appendChild(this.h('div', 'recipe-name', r.name + (r.out.qty > 1 ? ` ×${r.out.qty}` : '')));
      if (r.desc) left.appendChild(this.h('div', 'recipe-desc', r.desc));
      top.appendChild(left);
      const btn = this.h('button', 'btn', status.already ? 'Fatto' : 'Crea');
      btn.disabled = !status.ok;
      btn.addEventListener('click', () => { g.craft(r); this.refresh(); });
      top.appendChild(btn);
      card.appendChild(top);
      card.appendChild(this.costRow(r));
      this.body.appendChild(card);
    }
    const unknown = here.filter(r => !g.learned.has(r.id));
    for (const r of unknown) {
      const card = this.h('div', 'recipe locked');
      card.appendChild(this.h('div', 'recipe-name', '???'));
      card.appendChild(this.h('div', 'recipe-desc', r.learnText));
      this.body.appendChild(card);
    }
  }

  renderSkills() {
    const g = this.game;
    this.title.textContent = 'Abilità';
    for (const [k, s] of Object.entries(SKILLS)) {
      const pr = g.levelProgress(k);
      const card = this.h('div', 'skill');
      const top = this.h('div', 'skill-top');
      top.appendChild(this.h('span', '', s.name));
      top.appendChild(this.h('span', '', `Liv. ${pr.L}`));
      card.appendChild(top);
      const bar = this.h('div', 'bar');
      const fill = this.h('div');
      fill.style.width = Math.round(100 * pr.cur / pr.need) + '%';
      bar.appendChild(fill);
      card.appendChild(bar);
      let eff;
      const L = pr.L;
      if (k === 'esplora') eff = `Velocità +${3 * (L - 1)}%`;
      else if (k === 'artigiano') eff = `Risparmio materiali ${Math.round(Math.min(30, 3 * (L - 1)))}%`;
      else if (k === 'guerriero') eff = `Danni +${6 * (L - 1)}% · Vita ${PLAYER_HP_BASE + PLAYER_HP_PER_LEVEL * (L - 1)}`;
      else if (k === 'forza') eff = `Pila +${STACK_PER_LEVEL * (L - 1)} pezzi`;
      else eff = `Velocità +${8 * (L - 1)}% · Resa extra ${Math.round(Math.min(60, 4 * (L - 1)))}%`;
      const xpTxt = L >= SKILL_MAX ? 'Massimo' : `${Math.floor(pr.cur)}/${pr.need} XP`;
      card.appendChild(this.h('div', 'skill-desc', `${s.desc} ${eff}. ${xpTxt}`));
      this.body.appendChild(card);
    }
    const m = g.xpMult();
    if (m > 1) this.body.appendChild(this.h('p', 'muted', `Bonus esperienza dalla base: +${Math.round((m - 1) * 100)}%`));
    const D = g.danger();
    this.body.appendChild(this.h('p', 'muted',
      `Pericolo: ${D}. Cresce con i tuoi livelli: nemici più forti e più numerosi fuori dalla zona sicura (il cerchio tratteggiato attorno al magazzino).`));
  }

  renderMenu() {
    const g = this.game;
    this.title.textContent = 'Menu';
    this.body.appendChild(this.h('p', 'muted',
      'Appoggia il dito ovunque: compare un joystick, spostalo per camminare. ' +
      'Vicino a una risorsa raccogli da solo e i pezzi si impilano sulla schiena. ' +
      'Passa sul magazzino per scaricarli, sui cantieri per costruire. ' +
      'Nelle botteghe crei gli attrezzi. Fuori dal cerchio attorno al magazzino ci sono i nemici: ' +
      'attacchi da solo quelli vicini. Se vieni sconfitto svieni: chi ti trova decide se salvarti o derubarti.'));
    this.body.appendChild(this.h('p', 'muted',
      `Controller: ${this.padConnected ? 'collegato' : 'non rilevato'}. Levetta sinistra o croce: muoversi. ` +
      'A: usa bottega / conferma. B: chiudi. X: Ricette. Y: Magazzino. Select: Abilità. Start: Menu.'));
    this.body.appendChild(this.h('p', 'muted', `Isola n. ${g.world.seed}, slot ${g.slot}. Il gioco si salva da solo.`));
    const tt = this.h('button', 'btn wide', 'Torna al titolo (salva)');
    tt.addEventListener('click', () => { g.save(); window.dispatchEvent(new CustomEvent('totitle')); });
    this.body.appendChild(tt);
    const btn = this.h('button', 'btn danger wide', this.resetArmed ? 'Tocca ancora per confermare' : 'Nuova isola (cancella i progressi)');
    btn.addEventListener('click', () => {
      if (!this.resetArmed) { this.resetArmed = true; this.render(); return; }
      this.resetArmed = false;
      window.dispatchEvent(new CustomEvent('newgame'));
    });
    this.body.appendChild(btn);
  }
}
