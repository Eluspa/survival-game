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
    this.actionEl.addEventListener('click', () => {
      if (this.game.nearStation) this.show('station');
    });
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
    const st = this.isOpen ? null : g.nearStation;
    if (st !== this.lastStation) {
      this.lastStation = st;
      this.actionEl.textContent = st ? `${this.padConnected ? '(A) ' : ''}Usa: ${STRUCTS[st].name}` : '';
      this.actionEl.classList.toggle('hidden', !st);
    }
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
    if (name === 'craft') this.game.newRecipes = 0;
    this.panel.classList.remove('hidden');
    this.body.scrollTop = 0;
    this.render();
    this.refresh();
  }
  close() {
    this.open = null;
    this.panel.classList.add('hidden');
    this.game.save();
  }

  render() {
    const fn = {
      inventory: this.renderInventory, craft: this.renderCraft, skills: this.renderSkills,
      menu: this.renderMenu, station: this.renderStation,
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
  renderStation() {
    const g = this.game, st = this.station;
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
      'attacchi da solo quelli vicini. Se vieni sconfitto perdi la pila.'));
    this.body.appendChild(this.h('p', 'muted',
      `Controller: ${this.padConnected ? 'collegato' : 'non rilevato'}. Levetta sinistra o croce: muoversi. ` +
      'A: usa bottega / conferma. B: chiudi. X: Ricette. Y: Magazzino. Select: Abilità. Start: Menu.'));
    this.body.appendChild(this.h('p', 'muted', `Isola n. ${g.world.seed}. Il gioco si salva da solo.`));
    const btn = this.h('button', 'btn danger wide', this.resetArmed ? 'Tocca ancora per confermare' : 'Nuova isola (cancella i progressi)');
    btn.addEventListener('click', () => {
      if (!this.resetArmed) { this.resetArmed = true; this.render(); return; }
      this.resetArmed = false;
      window.dispatchEvent(new CustomEvent('newgame'));
    });
    this.body.appendChild(btn);
  }
}
