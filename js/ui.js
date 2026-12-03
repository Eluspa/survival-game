// Interfaccia HTML sopra il canvas: pannelli, notifiche, icone.
'use strict';

const ITEM_COLORS = {
  ramo: '#7a5230', sasso: '#9b978d', fibra: '#5c9e3f', corda: '#c9a86a', legno: '#a07548',
  pietra: '#7d7a72', carbone: '#2a2a2a', ferro: '#c26b3a', lingotto: '#b8bcc4', oro: '#f2c230',
};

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
    this.game = game;
    this.panel = document.getElementById('panel');
    this.title = document.getElementById('panel-title');
    this.body = document.getElementById('panel-body');
    this.toastsEl = document.getElementById('toasts');
    this.hintEl = document.getElementById('hint');
    this.toolsEl = document.getElementById('tools');
    this.badge = document.getElementById('craft-badge');
    this.open = null;
    this.lastHint = undefined;
    this.resetArmed = false;

    document.querySelectorAll('.hud-btn').forEach(b => {
      b.addEventListener('click', () => this.show(b.dataset.panel));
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
    this.toastsEl.prepend(el);
    while (this.toastsEl.children.length > 4) this.toastsEl.lastChild.remove();
    setTimeout(() => el.classList.add('fade'), 2600);
    setTimeout(() => el.remove(), 3100);
    this.refresh();
  }

  updateHint(hint) {
    if (hint === this.lastHint) return;
    this.lastHint = hint;
    this.hintEl.textContent = hint || '';
    this.hintEl.classList.toggle('hidden', !hint);
  }

  refresh() {
    const g = this.game;
    const n = g.newRecipes;
    this.badge.textContent = n;
    this.badge.classList.toggle('hidden', !n);
    this.toolsEl.innerHTML = '';
    for (const t of ['ascia', 'piccone']) {
      if (!g.tools[t]) continue;
      const d = document.createElement('div');
      d.className = 'tool';
      d.textContent = TOOL_NAMES[t][g.tools[t]];
      this.toolsEl.appendChild(d);
    }
    if (this.open) this.render();
  }

  show(name) {
    this.open = name;
    this.resetArmed = false;
    if (name === 'craft') this.game.newRecipes = 0;
    this.panel.classList.remove('hidden');
    this.render();
    this.refresh();
  }
  close() {
    this.open = null;
    this.panel.classList.add('hidden');
    this.game.save();
  }

  render() {
    const fn = { inventory: this.renderInventory, craft: this.renderCraft, skills: this.renderSkills, menu: this.renderMenu }[this.open];
    const scroll = this.body.scrollTop;
    this.body.innerHTML = '';
    fn.call(this);
    this.body.scrollTop = scroll;
  }

  h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  renderInventory() {
    const g = this.game;
    this.title.textContent = 'Zaino';
    const items = Object.keys(ITEMS).filter(k => g.count(k) > 0);
    if (!items.length) {
      this.body.appendChild(this.h('p', 'muted', 'Vuoto. Usa il joystick per camminare: vicino a rami, sassi ed erba raccogli da solo.'));
    } else {
      const grid = this.h('div', 'grid');
      for (const k of items) {
        const it = this.h('div', 'item');
        it.appendChild(itemIcon(k));
        const col = this.h('div');
        col.appendChild(this.h('div', 'qty', g.count(k)));
        col.appendChild(this.h('div', 'name', ITEMS[k].name));
        it.appendChild(col);
        grid.appendChild(it);
      }
      this.body.appendChild(grid);
    }
    this.body.appendChild(this.h('div', 'section-title', 'Attrezzi'));
    for (const t of ['ascia', 'piccone']) {
      this.body.appendChild(this.h('div', 'muted', TOOL_NAMES[t][g.tools[t]] + (g.tools[t] ? '' : ` (nessun ${t})`)));
    }
    if (g.structs.length) {
      this.body.appendChild(this.h('div', 'section-title', 'Base'));
      const counts = {};
      for (const s of g.structs) counts[s.t] = (counts[s.t] || 0) + 1;
      for (const [t, c] of Object.entries(counts)) this.body.appendChild(this.h('div', 'muted', `${STRUCTS[t].name} × ${c}`));
      const m = g.xpMult();
      if (m > 1) this.body.appendChild(this.h('div', 'muted', `Bonus esperienza: +${Math.round((m - 1) * 100)}%`));
    }
  }

  renderCraft() {
    const g = this.game;
    this.title.textContent = 'Crea';
    const known = RECIPES.filter(r => g.learned.has(r.id));
    const unknown = RECIPES.filter(r => !g.learned.has(r.id));
    if (!known.length) this.body.appendChild(this.h('p', 'muted', 'Non conosci ancora ricette. Raccogli risorse per imparare.'));
    const sorted = known.map(r => ({ r, st: g.craftStatus(r) }))
      .sort((a, b) => (b.st.ok - a.st.ok) || (a.st.already - b.st.already));
    for (const { r, st } of sorted) {
      const card = this.h('div', 'recipe' + (st.already ? ' locked' : ''));
      const top = this.h('div', 'recipe-top');
      const left = this.h('div');
      left.appendChild(this.h('div', 'recipe-name', r.name + (r.out.qty > 1 ? ` ×${r.out.qty}` : '')));
      if (r.desc) left.appendChild(this.h('div', 'recipe-desc', r.desc));
      top.appendChild(left);
      const btn = this.h('button', 'btn', st.already ? 'Fatto' : 'Crea');
      btn.disabled = !st.ok;
      btn.addEventListener('click', () => { g.craft(r); this.refresh(); });
      top.appendChild(btn);
      card.appendChild(top);
      const cost = this.h('div', 'cost');
      for (const [item, q] of Object.entries(r.cost)) {
        const have = g.count(item);
        cost.appendChild(this.h('span', have >= q ? 'have' : 'miss', `${ITEMS[item].name} ${have}/${q}`));
      }
      card.appendChild(cost);
      if (r.near) {
        const req = this.h('div', 'req');
        req.appendChild(this.h('span', st.needNear ? 'miss' : '', `Vicino a: ${STRUCTS[r.near].name}`));
        card.appendChild(req);
      }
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
      else eff = `Velocità +${8 * (L - 1)}% · Resa extra ${Math.round(Math.min(60, 4 * (L - 1)))}%`;
      const xpTxt = L >= SKILL_MAX ? 'Massimo' : `${Math.floor(pr.cur)}/${pr.need} XP`;
      card.appendChild(this.h('div', 'skill-desc', `${s.desc} ${eff}. ${xpTxt}`));
      this.body.appendChild(card);
    }
    const m = g.xpMult();
    if (m > 1) this.body.appendChild(this.h('p', 'muted', `Bonus esperienza dalla base: +${Math.round((m - 1) * 100)}%`));
  }

  renderMenu() {
    const g = this.game;
    this.title.textContent = 'Menu';
    this.body.appendChild(this.h('p', 'muted',
      'Appoggia il dito ovunque: compare un joystick, spostalo per camminare. Vicino a una risorsa raccogli da solo. ' +
      'Più fai una cosa, più migliori. Le ricette si imparano con la pratica.'));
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
