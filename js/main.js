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
    ui.toast('Sei naufragato su un\'isola. Trascina il dito per camminare.');
  }

  window.addEventListener('newgame', () => {
    game = Game.fresh();
    ui.attach(game);
    ui.close();
    game.save();
    ui.toast('Nuova isola!');
  });

  // Input: il personaggio segue il dito finché resta premuto.
  const input = { active: false, id: null, sx: 0, sy: 0, dx: 0, dy: 0 };
  canvas.addEventListener('pointerdown', e => {
    if (ui.isOpen) return;
    input.active = true; input.id = e.pointerId; input.sx = e.clientX; input.sy = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== input.id) return;
    input.sx = e.clientX; input.sy = e.clientY;
    e.preventDefault();
  });
  const end = e => { if (e.pointerId === input.id) { input.active = false; input.id = null; } };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  document.addEventListener('touchmove', e => { if (!e.target.closest('#panel-body')) e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', e => e.preventDefault());

  // Ciclo di gioco.
  let last = performance.now();
  let saveTimer = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // Il personaggio sta al centro dello schermo: la direzione è dito - centro.
    input.dx = input.sx - vw / 2;
    input.dy = input.sy - (vh / 2 - 6);
    game.update(dt, ui.isOpen ? { active: false } : input);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    game.render(ctx, vw, vh);
    ui.updateHint(game.hint);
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
