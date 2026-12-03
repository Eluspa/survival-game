// Dati di gioco: oggetti, risorse, abilità, strutture, ricette.
'use strict';

const TILE = 32;

// L'ordine qui è anche l'ordine delle colonne della pila sulla schiena.
const ITEMS = {
  ramo:     { name: 'Ramo' },
  sasso:    { name: 'Sasso' },
  fibra:    { name: 'Fibra' },
  legno:    { name: 'Legno' },
  pietra:   { name: 'Pietra' },
  carbone:  { name: 'Carbone' },
  ferro:    { name: 'Ferro grezzo' },
  oro:      { name: 'Oro' },
  corda:    { name: 'Corda' },
  manico:   { name: 'Manico' },
  lingotto: { name: 'Lingotto' },
};

const ITEM_COLORS = {
  ramo: '#7a5230', sasso: '#9b978d', fibra: '#5c9e3f', corda: '#c9a86a', legno: '#a07548',
  pietra: '#7d7a72', carbone: '#2a2a2a', ferro: '#c26b3a', lingotto: '#b8bcc4', oro: '#f2c230',
  manico: '#d4a86e',
};

const TOOL_NAMES = {
  ascia:   ['Mani', 'Ascia rudimentale', 'Ascia di pietra', 'Ascia di ferro'],
  piccone: ['Mani', 'Piccone rudimentale', 'Piccone di pietra', 'Piccone di ferro'],
  arma:    ['Pugni', 'Clava', 'Lancia di pietra', 'Spada di ferro'],
};
// Danno di base per livello di arma.
const WEAPON_DMG = [4, 8, 13, 22];

// Risorse sulla mappa.
// tool/tier: attrezzo e livello minimo richiesto (null = a mani nude).
// time: secondi di raccolta di base. respawn: secondi prima di ricrescere.
const NODES = {
  rametti: { name: 'Rametti', skill: 'raccolta', tool: null, tier: 0, time: 0.8, xp: 2, respawn: 45,
             drops: [['ramo', 1, 2]], block: 0 },
  sassi:   { name: 'Sassi', skill: 'raccolta', tool: null, tier: 0, time: 0.9, xp: 2, respawn: 50,
             drops: [['sasso', 1, 2]], block: 0 },
  erba:    { name: 'Erba alta', skill: 'raccolta', tool: null, tier: 0, time: 0.7, xp: 2, respawn: 40,
             drops: [['fibra', 1, 2]], block: 0 },
  palma:   { name: 'Palma', skill: 'taglio', tool: 'ascia', tier: 1, time: 1.8, xp: 4, respawn: 120,
             drops: [['legno', 1, 2], ['fibra', 0, 2]], block: 8 },
  albero:  { name: 'Albero', skill: 'taglio', tool: 'ascia', tier: 1, time: 2.0, xp: 5, respawn: 120,
             drops: [['legno', 2, 3], ['ramo', 0, 1]], block: 10 },
  quercia: { name: 'Quercia secolare', skill: 'taglio', tool: 'ascia', tier: 2, time: 3.0, xp: 12, respawn: 240,
             drops: [['legno', 5, 7]], block: 14 },
  roccia:  { name: 'Roccia', skill: 'miniera', tool: 'piccone', tier: 1, time: 2.2, xp: 6, respawn: 150,
             drops: [['pietra', 2, 3], ['sasso', 0, 1]], block: 12 },
  carbone: { name: 'Vena di carbone', skill: 'miniera', tool: 'piccone', tier: 2, time: 3.0, xp: 12, respawn: 240,
             drops: [['carbone', 2, 3], ['pietra', 0, 1]], block: 12 },
  ferro:   { name: 'Vena di ferro', skill: 'miniera', tool: 'piccone', tier: 2, time: 3.5, xp: 15, respawn: 300,
             drops: [['ferro', 1, 2], ['pietra', 0, 1]], block: 12 },
  oro:     { name: "Vena d'oro", skill: 'miniera', tool: 'piccone', tier: 3, time: 4.5, xp: 30, respawn: 480,
             drops: [['oro', 1, 1]], block: 12 },
};

const SKILLS = {
  raccolta:  { name: 'Raccoglitore', desc: 'Rami, sassi, erba: più veloce e più resa.' },
  taglio:    { name: 'Taglialegna',  desc: 'Alberi: più veloce e più resa.' },
  miniera:   { name: 'Minatore',     desc: 'Rocce e vene: più veloce e più resa.' },
  guerriero: { name: 'Guerriero',    desc: 'Combattere: più danni e più vita.' },
  forza:     { name: 'Forza',        desc: 'Portare e scaricare pezzi: la pila contiene di più.' },
  artigiano: { name: 'Artigiano',    desc: 'Botteghe e cantieri: risparmi materiali, impari ricette.' },
  esplora:   { name: 'Esploratore',  desc: 'Camminare: ti muovi più veloce.' },
};
const SKILL_MAX = 20;

// XP necessari per passare dal livello L al livello L+1.
function xpForLevel(L) { return Math.round(10 * Math.pow(L, 1.6)); }

// Capienza della pila: base + Forza + contenitori.
const STACK_BASE = 6;
const STACK_PER_LEVEL = 2;
const UPGRADES = {
  gerla: { name: 'Gerla', bonus: 4 },
  cesta: { name: 'Cesta grande', bonus: 6 },
};

// Strutture. pad: zona a terra calpestabile (niente collisione).
// station: bottega che si usa con il pulsante quando sei vicino.
const STRUCTS = {
  magazzino:   { name: 'Magazzino', pad: true, desc: 'Passaci sopra per scaricare la pila.' },
  ceppo:       { name: 'Ceppo da lavoro', radius: 12, station: true, desc: 'Corda e attrezzi rudimentali.' },
  falo:        { name: 'Falò', radius: 12, station: true, desc: 'Trasforma il legno in carbone.' },
  falegnameria:{ name: 'Falegnameria', radius: 16, station: true, desc: 'Manici, attrezzi di pietra, contenitori.' },
  fornace:     { name: 'Fornace', radius: 14, station: true, desc: 'Fonde il ferro in lingotti.' },
  forgia:      { name: 'Forgia', radius: 15, station: true, desc: 'Il fabbro: attrezzi di ferro.' },
  rifugio:     { name: 'Rifugio', radius: 22, desc: '+10% esperienza in tutte le abilità.', xpBonus: 0.10 },
  totem:       { name: "Totem d'oro", radius: 10, desc: '+25% esperienza in tutte le abilità.', xpBonus: 0.25 },
};

const STATION_REACH = 46;

// ---------- Nemici ----------
// Zona sicura attorno al magazzino (in tessere). Fuori ci sono i nemici.
const SAFE_RADIUS = 9;
// Fascia subito fuori dalla zona sicura dove i nemici non compaiono (in tessere).
const SPAWN_BUFFER = 3;
// Livello dei nemici: +1 ogni DANGER_PER_LEVEL punti di pericolo e ogni DIST_PER_LEVEL tessere oltre il confine.
const DANGER_PER_LEVEL = 12;
const DIST_PER_LEVEL = 6;
// Crescita del nemico per livello.
const ENEMY_HP_GROWTH = 0.3;
const ENEMY_DMG_GROWTH = 0.2;
// Anche tu ti rafforzi con l'esperienza: per ogni punto di pericolo.
const HP_PER_DANGER = 2;
const DMG_PER_DANGER = 0.02;
// Nemici insieme al massimo: 1 + 1 ogni ENEMIES_PER_DANGER punti di pericolo, fino a MAX_ENEMIES.
const ENEMIES_PER_DANGER = 8;
const MAX_ENEMIES = 6;
// Statistiche al livello 1. Crescono con il livello del nemico.
const ENEMIES = {
// minDanger: pericolo minimo. minDist: tessere oltre il confine della zona sicura.
  lupo:      { name: 'Lupo',      hp: 20, dmg: 5,  speed: 95, r: 9,  xp: 6,  minDanger: 0,  minDist: 0 },
  cinghiale: { name: 'Cinghiale', hp: 36, dmg: 8,  speed: 75, r: 11, xp: 10, minDanger: 6,  minDist: 5, charge: 175 },
  golem:     { name: 'Golem',     hp: 80, dmg: 14, speed: 48, r: 13, xp: 22, minDanger: 12, minDist: 10 },
};
const PLAYER_HP_BASE = 50;
const PLAYER_HP_PER_LEVEL = 10;
const ATTACK_RANGE = 34;
const ATTACK_COOLDOWN = 0.6;

// Ricette.
// out: { item, qty } | { tool, tier } | { upgrade } | { struct }.
// station: bottega dove si crea. Le strutture ({ struct }) diventano cantieri sulla mappa.
// learn: condizione per impararla. learnText: cosa fare per impararla.
const RECIPES = [
  // Ceppo da lavoro
  { id: 'corda', name: 'Corda', station: 'ceppo', out: { item: 'corda', qty: 1 },
    cost: { fibra: 3 }, xp: 2,
    learn: s => s.got.fibra >= 4, learnText: 'Raccogli 4 fibre' },
  { id: 'ascia1', name: TOOL_NAMES.ascia[1], station: 'ceppo', out: { tool: 'ascia', tier: 1 },
    cost: { ramo: 3, sasso: 2, fibra: 2 }, xp: 6, desc: 'Abbatte alberi e palme.',
    learn: s => s.got.ramo >= 4, learnText: 'Raccogli 4 rami' },
  { id: 'piccone1', name: TOOL_NAMES.piccone[1], station: 'ceppo', out: { tool: 'piccone', tier: 1 },
    cost: { ramo: 3, sasso: 3, fibra: 2 }, xp: 6, desc: 'Spacca le rocce.',
    learn: s => s.got.sasso >= 4, learnText: 'Raccogli 4 sassi' },
  { id: 'clava', name: TOOL_NAMES.arma[1], station: 'ceppo', out: { tool: 'arma', tier: 1 },
    cost: { legno: 3, ramo: 2, fibra: 2 }, xp: 6, desc: `Arma: danno ${WEAPON_DMG[1]}.`,
    learn: s => s.got.legno >= 3, learnText: 'Raccogli 3 legni' },
  { id: 'gerla', name: UPGRADES.gerla.name, station: 'ceppo', out: { upgrade: 'gerla' },
    cost: { fibra: 10, ramo: 6 }, xp: 8, desc: `Pila +${UPGRADES.gerla.bonus} pezzi.`,
    learn: s => s.level('forza') >= 2, learnText: 'Forza livello 2' },

  // Cantieri
  { id: 'falo', name: STRUCTS.falo.name, out: { struct: 'falo' },
    cost: { ramo: 6, sasso: 4 }, xp: 6, desc: STRUCTS.falo.desc,
    learn: s => s.got.ramo >= 10, learnText: 'Raccogli 10 rami' },
  { id: 'falegnameria', name: STRUCTS.falegnameria.name, out: { struct: 'falegnameria' },
    cost: { legno: 8, sasso: 4, corda: 2 }, xp: 10, desc: STRUCTS.falegnameria.desc,
    learn: s => s.level('taglio') >= 2, learnText: 'Taglialegna livello 2' },
  { id: 'fornace', name: STRUCTS.fornace.name, out: { struct: 'fornace' },
    cost: { pietra: 12, sasso: 6, legno: 4 }, xp: 15, desc: STRUCTS.fornace.desc,
    learn: s => s.level('miniera') >= 4, learnText: 'Minatore livello 4' },
  { id: 'forgia', name: STRUCTS.forgia.name, out: { struct: 'forgia' },
    cost: { pietra: 10, legno: 6, lingotto: 2 }, xp: 20, desc: STRUCTS.forgia.desc,
    learn: s => s.has('fornace'), learnText: 'Costruisci una fornace' },
  { id: 'rifugio', name: STRUCTS.rifugio.name, out: { struct: 'rifugio' },
    cost: { legno: 25, pietra: 10, corda: 6 }, xp: 25, desc: STRUCTS.rifugio.desc,
    learn: s => s.level('artigiano') >= 4, learnText: 'Artigiano livello 4' },
  { id: 'totem', name: STRUCTS.totem.name, out: { struct: 'totem' },
    cost: { oro: 4, pietra: 10, lingotto: 2 }, xp: 40, desc: STRUCTS.totem.desc,
    learn: s => s.got.oro >= 1, learnText: "Trova dell'oro" },

  // Falò
  { id: 'carbonella', name: 'Carbone di legna', station: 'falo', out: { item: 'carbone', qty: 1 },
    cost: { legno: 3 }, xp: 3,
    learn: s => s.has('falo'), learnText: 'Costruisci un falò' },

  // Falegnameria
  { id: 'manico', name: 'Manico', station: 'falegnameria', out: { item: 'manico', qty: 1 },
    cost: { legno: 2 }, xp: 3,
    learn: s => s.has('falegnameria'), learnText: 'Costruisci la falegnameria' },
  { id: 'ascia2', name: TOOL_NAMES.ascia[2], station: 'falegnameria', out: { tool: 'ascia', tier: 2 },
    cost: { manico: 1, pietra: 3, corda: 2 }, xp: 12, desc: 'Abbatte le querce secolari.',
    learn: s => s.level('taglio') >= 3, learnText: 'Taglialegna livello 3' },
  { id: 'piccone2', name: TOOL_NAMES.piccone[2], station: 'falegnameria', out: { tool: 'piccone', tier: 2 },
    cost: { manico: 1, pietra: 4, corda: 2 }, xp: 12, desc: 'Estrae carbone e ferro.',
    learn: s => s.level('miniera') >= 3, learnText: 'Minatore livello 3' },
  { id: 'lancia', name: TOOL_NAMES.arma[2], station: 'falegnameria', out: { tool: 'arma', tier: 2 },
    cost: { manico: 1, pietra: 3, corda: 2 }, xp: 12, desc: `Arma: danno ${WEAPON_DMG[2]}.`,
    learn: s => s.level('guerriero') >= 3, learnText: 'Guerriero livello 3' },
  { id: 'cesta', name: UPGRADES.cesta.name, station: 'falegnameria', out: { upgrade: 'cesta' },
    cost: { legno: 8, corda: 4 }, xp: 12, desc: `Pila +${UPGRADES.cesta.bonus} pezzi.`,
    learn: s => s.level('forza') >= 4, learnText: 'Forza livello 4' },

  // Fornace
  { id: 'lingotto', name: 'Lingotto di ferro', station: 'fornace', out: { item: 'lingotto', qty: 1 },
    cost: { ferro: 2, carbone: 1 }, xp: 4,
    learn: s => s.has('fornace'), learnText: 'Costruisci una fornace' },

  // Forgia
  { id: 'ascia3', name: TOOL_NAMES.ascia[3], station: 'forgia', out: { tool: 'ascia', tier: 3 },
    cost: { manico: 1, lingotto: 3 }, xp: 20, desc: 'Taglia molto più veloce.',
    learn: s => s.has('forgia'), learnText: 'Costruisci la forgia' },
  { id: 'piccone3', name: TOOL_NAMES.piccone[3], station: 'forgia', out: { tool: 'piccone', tier: 3 },
    cost: { manico: 1, lingotto: 4 }, xp: 20, desc: "Estrae l'oro.",
    learn: s => s.has('forgia'), learnText: 'Costruisci la forgia' },
  { id: 'spada', name: TOOL_NAMES.arma[3], station: 'forgia', out: { tool: 'arma', tier: 3 },
    cost: { manico: 1, lingotto: 3, corda: 1 }, xp: 20, desc: `Arma: danno ${WEAPON_DMG[3]}.`,
    learn: s => s.has('forgia') && s.level('guerriero') >= 4, learnText: 'Forgia e Guerriero livello 4' },
];
