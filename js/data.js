// Dati di gioco: oggetti, risorse, abilità, strutture, ricette.
'use strict';

const TILE = 32;

const ITEMS = {
  ramo:     { name: 'Ramo' },
  sasso:    { name: 'Sasso' },
  fibra:    { name: 'Fibra' },
  corda:    { name: 'Corda' },
  legno:    { name: 'Legno' },
  pietra:   { name: 'Pietra' },
  carbone:  { name: 'Carbone' },
  ferro:    { name: 'Ferro grezzo' },
  lingotto: { name: 'Lingotto' },
  oro:      { name: 'Oro' },
};

const TOOL_NAMES = {
  ascia:   ['Mani', 'Ascia rudimentale', 'Ascia di pietra', 'Ascia di ferro'],
  piccone: ['Mani', 'Piccone rudimentale', 'Piccone di pietra', 'Piccone di ferro'],
};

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
  artigiano: { name: 'Artigiano',    desc: 'Crafting: risparmi materiali, impari ricette.' },
  esplora:   { name: 'Esploratore',  desc: 'Camminare: ti muovi più veloce.' },
};
const SKILL_MAX = 20;

// XP necessari per passare dal livello L al livello L+1.
function xpForLevel(L) { return Math.round(10 * Math.pow(L, 1.6)); }

const STRUCTS = {
  falo:    { name: 'Falò', radius: 12, desc: 'Permette di fare carbone di legna.' },
  banco:   { name: 'Banco da lavoro', radius: 14, desc: 'Serve per attrezzi avanzati e costruzioni.' },
  fornace: { name: 'Fornace', radius: 14, desc: 'Fonde il ferro in lingotti.' },
  rifugio: { name: 'Rifugio', radius: 22, desc: '+10% esperienza in tutte le abilità.', xpBonus: 0.10 },
  totem:   { name: "Totem d'oro", radius: 10, desc: '+25% esperienza in tutte le abilità.', xpBonus: 0.25 },
};

const NEAR_DIST = 3.5 * TILE;

// Ricette. learn: condizione per impararla. learnText: cosa fare per impararla.
// out: { item, qty } | { tool, tier } | { struct }.
const RECIPES = [
  { id: 'corda', name: 'Corda', out: { item: 'corda', qty: 1 },
    cost: { fibra: 3 }, xp: 2,
    learn: s => s.got.fibra >= 4, learnText: 'Raccogli 4 fibre' },
  { id: 'ascia1', name: TOOL_NAMES.ascia[1], out: { tool: 'ascia', tier: 1 },
    cost: { ramo: 3, sasso: 2, fibra: 2 }, xp: 6, desc: 'Abbatte alberi e palme.',
    learn: s => s.got.ramo >= 4, learnText: 'Raccogli 4 rami' },
  { id: 'piccone1', name: TOOL_NAMES.piccone[1], out: { tool: 'piccone', tier: 1 },
    cost: { ramo: 3, sasso: 3, fibra: 2 }, xp: 6, desc: 'Spacca le rocce.',
    learn: s => s.got.sasso >= 4, learnText: 'Raccogli 4 sassi' },
  { id: 'falo', name: STRUCTS.falo.name, out: { struct: 'falo' },
    cost: { ramo: 6, sasso: 4 }, xp: 6, desc: STRUCTS.falo.desc,
    learn: s => s.got.ramo >= 10, learnText: 'Raccogli 10 rami' },
  { id: 'banco', name: STRUCTS.banco.name, out: { struct: 'banco' },
    cost: { legno: 8, sasso: 4, corda: 2 }, xp: 10, desc: STRUCTS.banco.desc,
    learn: s => s.level('taglio') >= 2, learnText: 'Taglialegna livello 2' },
  { id: 'carbonella', name: 'Carbone di legna', out: { item: 'carbone', qty: 1 },
    cost: { legno: 3 }, xp: 3, near: 'falo',
    learn: s => s.level('artigiano') >= 2 && s.has('falo'), learnText: 'Artigiano liv. 2 e un falò' },
  { id: 'ascia2', name: TOOL_NAMES.ascia[2], out: { tool: 'ascia', tier: 2 },
    cost: { legno: 3, pietra: 3, corda: 2 }, xp: 12, near: 'banco', desc: 'Abbatte le querce secolari.',
    learn: s => s.level('taglio') >= 3, learnText: 'Taglialegna livello 3' },
  { id: 'piccone2', name: TOOL_NAMES.piccone[2], out: { tool: 'piccone', tier: 2 },
    cost: { legno: 3, pietra: 4, corda: 2 }, xp: 12, near: 'banco', desc: 'Estrae carbone e ferro.',
    learn: s => s.level('miniera') >= 3, learnText: 'Minatore livello 3' },
  { id: 'fornace', name: STRUCTS.fornace.name, out: { struct: 'fornace' },
    cost: { pietra: 12, sasso: 6, legno: 4 }, xp: 15, near: 'banco', desc: STRUCTS.fornace.desc,
    learn: s => s.level('miniera') >= 4, learnText: 'Minatore livello 4' },
  { id: 'lingotto', name: 'Lingotto di ferro', out: { item: 'lingotto', qty: 1 },
    cost: { ferro: 2, carbone: 1 }, xp: 4, near: 'fornace',
    learn: s => s.has('fornace'), learnText: 'Costruisci una fornace' },
  { id: 'rifugio', name: STRUCTS.rifugio.name, out: { struct: 'rifugio' },
    cost: { legno: 25, pietra: 10, corda: 6 }, xp: 25, near: 'banco', desc: STRUCTS.rifugio.desc,
    learn: s => s.level('artigiano') >= 4, learnText: 'Artigiano livello 4' },
  { id: 'ascia3', name: TOOL_NAMES.ascia[3], out: { tool: 'ascia', tier: 3 },
    cost: { legno: 4, lingotto: 3, corda: 2 }, xp: 20, near: 'banco', desc: 'Taglia molto più veloce.',
    learn: s => s.level('artigiano') >= 5, learnText: 'Artigiano livello 5' },
  { id: 'piccone3', name: TOOL_NAMES.piccone[3], out: { tool: 'piccone', tier: 3 },
    cost: { legno: 4, lingotto: 4, corda: 2 }, xp: 20, near: 'banco', desc: "Estrae l'oro.",
    learn: s => s.level('artigiano') >= 5, learnText: 'Artigiano livello 5' },
  { id: 'totem', name: STRUCTS.totem.name, out: { struct: 'totem' },
    cost: { oro: 4, pietra: 10, lingotto: 2 }, xp: 40, desc: STRUCTS.totem.desc,
    learn: s => s.got.oro >= 1, learnText: "Trova dell'oro" },
];
