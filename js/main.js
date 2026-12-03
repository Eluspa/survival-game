// Avvio: canvas, input touch, ciclo di gioco, service worker.
'use strict';

(function () {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let vw = 0, vh = 0, dpr = 1;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    vw = window.innerWidth; vh = window.innerHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    canvas.style.width = vw + 'px';
    canvas.style.height = vh + 'px';
  }
  window.addEventListener('resize', resize);
  resize();

  let game = Game.load() || Game.fresh();
  const ui = new UI(game);
  game.checkLearn();
  if (!Object.values(game.got).some(v => v > 0)) {
    ui.toast('Sei naufragato su un\'isola. Appoggia il dito e muovi il joystick.');
    ui.toast('Raccogli, poi scarica la pila sul magazzino.');
  }

  window.addEventListener('newgame', () => {
    game = Game.fresh();
    ui.attach(game);
    ui.close();
    game.save();
    ui.toast('Nuova isola!');
  });

  // Input: joystick virtuale flottante. Appare dove appoggi il dito,
  // la manopola segue il dito entro JOY_R. Se esci dal raggio, la base ti segue.
  const JOY_R = 55;
  const input = { active: false, id: null, bx: 0, by: 0, sx: 0, sy: 0, dx: 0, dy: 0 };
  function moveStick(x, y) {
    input.sx = x; input.sy = y;
    const ox = x - input.bx, oy = y - input.by;
    const d = Math.hypot(ox, oy);
    if (d > JOY_R) {
      input.bx = x - ox / d * JOY_R;
      input.by = y - oy / d * JOY_R;
    }
    input.dx = (input.sx - input.bx) / JOY_R;
    input.dy = (input.sy - input.by) / JOY_R;
  }
  canvas.addEventListener('pointerdown', e => {
    if (ui.isOpen || input.active) return;
    input.active = true; input.id = e.pointerId;
    input.bx = e.clientX; input.by = e.clientY;
    moveStick(e.clientX, e.clientY);
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== input.id) return;
    moveStick(e.clientX, e.clientY);
    e.preventDefault();
  });
  const end = e => {
    if (e.pointerId !== input.id) return;
    input.active = false; input.id = null; input.dx = input.dy = 0;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  function drawJoystick() {
    if (!input.active) return;
    ctx.beginPath(); ctx.arc(input.bx, input.by, JOY_R, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,24,30,0.25)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(input.bx + input.dx * JOY_R, input.by + input.dy * JOY_R, 24, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
  }
  document.addEventListener('touchmove', e => { if (!e.target.closest('#panel-body')) e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', e => e.preventDefault());

  // Controller (Gamepad API, mappatura standard):
  // levetta sinistra o croce = muoversi, A = usa bottega / conferma, B = chiudi,
  // X = Ricette, Y = Magazzino, Select = Abilità, Start = Menu.
  const pad = { connected: false, prev: [], navCd: 0 };
  window.addEventListener('gamepadconnected', e => ui.toast(`Controller collegato: ${e.gamepad.id.slice(0, 40)}`, 'learn'));
  window.addEventListener('gamepaddisconnected', () => ui.toast('Controller scollegato'));
  function pollPad(dt) {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const g of list) if (g && g.connected) { gp = g; break; }
    pad.connected = !!gp;
    ui.padConnected = pad.connected;
    if (!gp) return null;
    const btn = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const pressed = i => btn(i) && !pad.prev[i];
    let ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    if (btn(14)) ax = -1; if (btn(15)) ax = 1;
    if (btn(12)) ay = -1; if (btn(13)) ay = 1;
    let move = null;
    if (!ui.isOpen) {
      if (Math.hypot(ax, ay) > 0.2) move = { active: true, dx: Math.max(-1, Math.min(1, ax)), dy: Math.max(-1, Math.min(1, ay)) };
      if (pressed(0) && game.nearStation) ui.show('station');
      else if (pressed(3)) ui.show('inventory');
      else if (pressed(2)) ui.show('craft');
      else if (pressed(8)) ui.show('skills');
      else if (pressed(9)) ui.show('menu');
    } else {
      pad.navCd -= dt;
      if (pressed(1) || pressed(9)) ui.close();
      else if (pressed(0)) ui.padPress();
      else if (pad.navCd <= 0 && Math.abs(ay) > 0.6) { ui.padMove(ay > 0 ? 1 : -1); pad.navCd = 0.22; }
      else if (Math.abs(ay) < 0.3) pad.navCd = 0;
    }
    pad.prev = gp.buttons.map(b => b.pressed);
    return move;
  }

  // Ciclo di gioco.
  let last = performance.now();
  let saveTimer = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const padMove = pollPad(dt);
    const control = input.active ? input : (padMove || input);
    game.update(dt, ui.isOpen ? { active: false, paused: true } : control);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    game.render(ctx, vw, vh);
    drawJoystick();
    ui.tick();
    saveTimer += dt;
    if (saveTimer > 5) { saveTimer = 0; game.save(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  document.addEventListener('visibilitychange', () => { if (document.hidden) game.save(); });
  window.addEventListener('pagehide', () => game.save());

  // Funzionamento offline.
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  window.__game = () => game; // per i test
})();
