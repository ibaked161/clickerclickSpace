"use strict";
/* =========================================================
   PIXEL SLAY – Spiellogik
   Aufbau:
     1. Spieldaten (Waffen, Rüstungen, Pets, Monster, Bosse, Welten …)
     2. Formeln (HP, Gold, Schaden, Kosten)
     3. Spielstand (Laden, Speichern, Export/Import, Offline-Gold)
     4. Tagesbelohnungen, Truhen, Prestige, Erfolge
     5. Sound
     6. Kampf (Tippen, Auto-Klinge, Pet, Bosse)
     7. Darstellung (Szene + Panel)
     8. Start
   Bilder liegen in window.ASSETS (ganz unten in der Datei).
   ========================================================= */

/* =========================================================
   1. SPIELDATEN
   ========================================================= */

const SAVE_KEY = "pixel-slay-save-v1";
const PRESTIGE_BONUS = 0.2;      // +20 % Schaden & Gold je Sternenkern
const ELITE_HP_MULT = 2.5;       // 5. Gegner jeder Stufe ist ein Elite
const BOSS_TIME_MS = 30000;      // Zeitlimit für Bosse
const PET_INTERVAL_MS = 1000;
const COMBO_WINDOW_MS = 1600;
const COMBO_HIDDEN = true;      // Combo komplett aus (kein Zähler, keine Anzeige)
const KILLS_PER_STAGE = 5;
const BOSS_EVERY = 5;            // jede 5. Stufe ist ein Boss
const MONSTERS_PER_CHEST = 25;
const MAX_OFFLINE_S = 86400;     // Offline-Gold höchstens 24 h
const LOOT_DROP_CHANCE = 0.04;   // 4 % Chance auf Beute pro Monster
// Truhen-Gegner (Typ "Mimik"): mehr Gold und öfter Ausrüstung
const MIMIC_GOLD_MULT = 5;
const MIMIC_LOOT_CHANCE = 0.15;
const isMimic = (m) => m?.type === "Mimik";
const PRESTIGE_STAGES = 20;      // je 20 Stufen ein Sternenkern

const RARITY = {
  green:  { name: "GRÜN",   label: "Grün" },
  blue:   { name: "BLAU",   label: "Blau" },
  red:    { name: "ROT",    label: "Rot" },
  orange: { name: "ORANGE", label: "Orange" },
};

/** Schussmuster: Winkel-Versatz und Verzögerung je Projektil */
const SHOT_PATTERNS = {
  bolt:   { angles: [0], delays: [0], ms: 180 },
  spread: { angles: [-12, -6, 0, 6, 12], delays: [0, 0, 0, 0, 0], ms: 220 },
  beam:   { angles: [0], delays: [0], ms: 240 },
  burst:  { angles: [0, 0, 0], delays: [0, 85, 170], ms: 180 },
  orb:    { angles: [0], delays: [0], ms: 380 },
};

// cost: null = nur als Beute erhältlich
const WEAPONS = [
  { id: "blaster", name: "Dschungel-Blaster",   desc: "Dein treuer Starter",                   cost: 0,     dmgMult: 1,   rarity: "green",  pattern: "bolt",   shot: "c-accent" },
  { id: "plasma",  name: "Plasma-Gewehr",       desc: "3-Schuss-Salve · ×1.6 Schaden",         cost: 500,   dmgMult: 1.6, rarity: "green",  pattern: "burst",  shot: "c-hp" },
  { id: "shotgun", name: "Donner-Schrotflinte", desc: "5 Schrotkugeln · ×1.9 Gesamtschaden",   cost: 1500,  dmgMult: 1.9, rarity: "blue",   pattern: "spread", shot: "c-gold" },
  { id: "laser",   name: "Laser-Pistole",       desc: "Sofortiger Laserstrahl · ×2.2 Schaden", cost: 3000,  dmgMult: 2.2, rarity: "blue",   pattern: "beam",   shot: "c-accent" },
  { id: "frost",   name: "Frost-Kanone",        desc: "Frostkugel · ×2.5 Schaden",             cost: 5000,  dmgMult: 2.5, rarity: "blue",   pattern: "orb",    shot: "c-ink" },
  { id: "star",    name: "Sternen-Laser",       desc: "Laserstrahl · ×4 Schaden",              cost: 60000, dmgMult: 4,   rarity: "red",    pattern: "beam",   shot: "c-gold" },
  { id: "gatling", name: "Inferno-Gatling",     desc: "Salvenfeuer · ×3.6 Schaden",            cost: 25000, dmgMult: 3.6, rarity: "red",    pattern: "burst",  shot: "c-crit" },
  { id: "tesla",   name: "Tesla-Spule",         desc: "Blitzstrahl · ×5.5 Schaden",            cost: 180000,dmgMult: 5.5, rarity: "red",    pattern: "beam",   shot: "c-accent" },
  { id: "phoenix", name: "Phönix-Kanone",       desc: "Feuerkugel · ×9 Schaden · seltene Beute", cost: null, dmgMult: 9, rarity: "orange", pattern: "orb",    shot: "c-gold" },
  { id: "void",    name: "Leere-Zerstörer",     desc: "×7 Schaden · seltene Beute",            cost: null,  dmgMult: 7,   rarity: "orange", pattern: "orb",    shot: "c-magic" },
  { id: "vine",    name: "Titanen-Ranke",       desc: "×3.2 Schaden · seltene Beute",              cost: null,  dmgMult: 3.2, rarity: "blue",   pattern: "burst",  shot: "c-hp", bossId: "slime-titan" },

  // ---- Waffen-Erweiterung: Effekte = critAdd (Krit-Chance in %), critDmgAdd (+× Krit-Schaden), goldMult (Gold-Faktor) ----
  { id: "spaeher",        name: "Späher-Pistole",         cost: 200,     dmgMult: 1.3, critAdd: 3,                   rarity: "green",  pattern: "bolt",   shot: "c-hp" },
  { id: "brandsatz",      name: "Brandsatz-Werfer",       cost: 1200,    dmgMult: 1.5, critDmgAdd: 0.5,              rarity: "green",  pattern: "burst",  shot: "c-crit" },
  { id: "voltpistole",    name: "Volt-Pistole",           cost: 2500,    dmgMult: 1.6, critAdd: 4,                   rarity: "green",  pattern: "bolt",   shot: "c-gold" },
  { id: "goldcolt",       name: "Goldener Colt",          cost: 4000,    dmgMult: 1.8, goldMult: 1.2,                rarity: "blue",   pattern: "bolt",   shot: "c-gold" },
  { id: "arktis",         name: "Arktis-Pulsgewehr",      cost: 8000,    dmgMult: 2,   critAdd: 5,                   rarity: "blue",   pattern: "beam",   shot: "c-accent" },
  { id: "steinschloss",   name: "Piraten-Steinschloss",   cost: 12000,   dmgMult: 1.6, goldMult: 1.4,                rarity: "blue",   pattern: "bolt",   shot: "c-gold" },
  { id: "giftwerfer",     name: "Gift-Werfer",            cost: 15000,   dmgMult: 2.1, critDmgAdd: 0.5,              rarity: "blue",   pattern: "orb",    shot: "c-hp" },
  { id: "neonmp",         name: "Neon-MP",                cost: 20000,   dmgMult: 2,   critAdd: 8,                   rarity: "blue",   pattern: "burst",  shot: "c-magic" },
  { id: "muskete",        name: "Messing-Muskete",        cost: 28000,   dmgMult: 2.4, critDmgAdd: 0.75,             rarity: "blue",   pattern: "bolt",   shot: "c-gold" },
  { id: "leererevolver",  name: "Leere-Revolver",         cost: 35000,   dmgMult: 2.2, critAdd: 10,                  rarity: "blue",   pattern: "bolt",   shot: "c-magic" },
  { id: "minigun",        name: "Sturm-Minigun",          cost: 45000,   dmgMult: 3.2, critAdd: 5,                   rarity: "red",    pattern: "burst",  shot: "c-gold" },
  { id: "gletscher",      name: "Gletscher-Splitter",     cost: 70000,   dmgMult: 3,   critDmgAdd: 1,                rarity: "red",    pattern: "spread", shot: "c-ink" },
  { id: "doppelflinte",   name: "Nacht-Doppelflinte",     cost: 90000,   dmgMult: 3.4, critAdd: 5,                   rarity: "red",    pattern: "spread", shot: "c-magic" },
  { id: "blutmond",       name: "Blutmond-Flinte",        cost: 120000,  dmgMult: 3.8, critDmgAdd: 1.25,             rarity: "red",    pattern: "spread", shot: "c-crit" },
  { id: "panzerfaust",    name: "Panzerfaust-X",          cost: 150000,  dmgMult: 4.5, critDmgAdd: 1,                rarity: "red",    pattern: "orb",    shot: "c-gold" },
  { id: "drachenatem",    name: "Drachenatem-Büchse",     cost: 220000,  dmgMult: 4.2, critAdd: 8, critDmgAdd: 1,    rarity: "red",    pattern: "beam",   shot: "c-crit" },
  { id: "scharfschuetze", name: "Phantom-Scharfschütze",  cost: 300000,  dmgMult: 4,   critAdd: 12, critDmgAdd: 1.5, rarity: "red",    pattern: "beam",   shot: "c-accent" },
  { id: "plasmamk2",      name: "Plasma-Kanone MK2",      cost: 500000,  dmgMult: 5.5, critAdd: 6,                   rarity: "red",    pattern: "beam",   shot: "c-accent" },
  { id: "railgun",        name: "Quanten-Railgun",        cost: 1200000, dmgMult: 6.5, critAdd: 8, critDmgAdd: 1.5,  rarity: "red",    pattern: "beam",   shot: "c-accent" },
  { id: "runen",          name: "Runen-Handkanone",       cost: null,    dmgMult: 10,  critAdd: 12, critDmgAdd: 2.5, rarity: "orange", pattern: "orb",    shot: "c-gold" },
  { id: "tentakel",       name: "Tentakel-Strahler",      cost: null,    dmgMult: 8.5, critAdd: 15,                  rarity: "orange", pattern: "beam",   shot: "c-magic" },
  { id: "bluetenranke",   name: "Blütenranke",            cost: null,    dmgMult: 7,   critDmgAdd: 1, goldMult: 1.5, rarity: "orange", pattern: "spread", shot: "c-hp",    bossId: "spore-colossus" },
  { id: "xenoschlund",    name: "Xeno-Schlund",           cost: null,    dmgMult: 8,   critAdd: 10, critDmgAdd: 1.5, rarity: "orange", pattern: "orb",    shot: "c-magic", bossId: "xeno-hunter" },
  { id: "lavawerfer",     name: "Lava-Granatwerfer",      cost: null,    dmgMult: 9.5, critDmgAdd: 2, goldMult: 1.25, rarity: "orange", pattern: "orb",   shot: "c-crit",  bossId: "magma-golem" },
  { id: "dampfkanone",    name: "Dampf-Kanone",           cost: null,    dmgMult: 9,   critDmgAdd: 2, goldMult: 1.3, rarity: "orange", pattern: "orb",    shot: "c-gold",  bossId: "rust-colossus" },
  // ---- Shop-Erweiterung 2 (Spätspiel, ab 2 Mio. Gold) ----
  { id: "rostflinte", name: "Rost-Flinte", cost: 2000000, dmgMult: 7.0, critAdd: 8, rarity: "red", pattern: "spread", shot: "c-gold" },
  { id: "sturmgewehr", name: "Taktik-Sturmgewehr", cost: 3800000, dmgMult: 7.5, critDmgAdd: 1.58, rarity: "red", pattern: "burst", shot: "c-crit" },
  { id: "praezision", name: "Präzisions-Sniper", cost: 7200000, dmgMult: 8.1, goldMult: 1.4, rarity: "red", pattern: "beam", shot: "c-accent" },
  { id: "vulkangatling", name: "Vulkan-Gatling", cost: 14000000, dmgMult: 8.6, critAdd: 9, rarity: "red", pattern: "burst", shot: "c-gold" },
  { id: "pulsar", name: "Pulsar-Gewehr", cost: 26000000, dmgMult: 9.2, critDmgAdd: 1.83, rarity: "red", pattern: "beam", shot: "c-accent" },
  { id: "trommelmp", name: "Trommel-MP", cost: 50000000, dmgMult: 9.7, goldMult: 1.55, rarity: "red", pattern: "burst", shot: "c-gold" },
  { id: "magnum", name: "Magnum", cost: 94000000, dmgMult: 10.2, critAdd: 10, rarity: "red", pattern: "bolt", shot: "c-gold" },
  { id: "flammenwerfer", name: "Flammenwerfer", cost: 180000000, dmgMult: 10.8, critDmgAdd: 2.08, rarity: "red", pattern: "spread", shot: "c-crit" },
  { id: "granatwerfer", name: "Granatwerfer", cost: 340000000, dmgMult: 11.3, goldMult: 1.7, rarity: "red", pattern: "orb", shot: "c-gold" },
  { id: "funkenwerfer", name: "Funken-Werfer", cost: 650000000, dmgMult: 11.9, critAdd: 11, rarity: "red", pattern: "beam", shot: "c-accent" },
  { id: "jagdflinte", name: "Doppelläufige Jagdflinte", cost: 1200000000, dmgMult: 12.4, critDmgAdd: 2.33, rarity: "red", pattern: "spread", shot: "c-gold" },
  { id: "donnerbuechse", name: "Messing-Donnerbüchse", cost: 2300000000, dmgMult: 13.0, goldMult: 1.85, rarity: "red", pattern: "spread", shot: "c-gold" },
  { id: "leeregewehr", name: "Leere-Gewehr", cost: 4400000000, dmgMult: 13.5, critAdd: 12, rarity: "red", pattern: "beam", shot: "c-magic" },
  { id: "kryowerfer", name: "Kryo-Werfer", cost: 8400000000, dmgMult: 14.0, critDmgAdd: 2.58, rarity: "red", pattern: "orb", shot: "c-ink" },
  { id: "raketenwerfer", name: "Raketen-Werfer", cost: 16000000000, dmgMult: 14.6, goldMult: 2.0, rarity: "red", pattern: "orb", shot: "c-crit" },
  { id: "dienstpistole", name: "Dienst-Pistole", cost: 30000000000, dmgMult: 15.1, critAdd: 13, rarity: "red", pattern: "bolt", shot: "c-accent" },
  { id: "cyberkarabiner", name: "Cyber-Karabiner", cost: 58000000000, dmgMult: 15.7, critDmgAdd: 2.83, rarity: "red", pattern: "beam", shot: "c-accent" },
  { id: "toxinkanone", name: "Toxin-Kanone", cost: 110000000000, dmgMult: 16.2, goldMult: 2.15, rarity: "orange", pattern: "orb", shot: "c-hp" },
  { id: "knochenbuechse", name: "Knochen-Büchse", cost: 210000000000, dmgMult: 16.8, critAdd: 14, rarity: "orange", pattern: "burst", shot: "c-ink" },
  { id: "goldtrichter", name: "Gold-Trichter", cost: 400000000000, dmgMult: 17.3, critDmgAdd: 3.08, rarity: "orange", pattern: "spread", shot: "c-gold" },
  { id: "feldmg", name: "Feld-MG", cost: 750000000000, dmgMult: 17.8, goldMult: 2.3, rarity: "orange", pattern: "burst", shot: "c-gold" },
  { id: "urkanone", name: "Ur-Kanone", cost: 1400000000000, dmgMult: 18.4, critAdd: 15, rarity: "orange", pattern: "orb", shot: "c-accent" },
  { id: "pumpgun", name: "Pump-Gun", cost: 2700000000000, dmgMult: 18.9, critDmgAdd: 3.33, rarity: "orange", pattern: "spread", shot: "c-crit" },
  { id: "photonenpistole", name: "Photonen-Pistole", cost: 5200000000000, dmgMult: 19.5, goldMult: 2.45, rarity: "orange", pattern: "beam", shot: "c-accent" },
  { id: "sturmkanone", name: "Sturm-Kanone", cost: 9800000000000, dmgMult: 20.0, critAdd: 16, rarity: "orange", pattern: "burst", shot: "c-crit" },  // ---- Shop-Erweiterung 3 (Endspiel, ab 18 Billionen Gold) ----
  { id: "lavaaxt", name: "Lava-Axtkanone", cost: 18600000000000, dmgMult: 20.6, critDmgAdd: 3.5, rarity: "orange", pattern: "orb", shot: "c-crit" },
  { id: "mondsichel", name: "Mondsichel-Blaster", cost: 35000000000000, dmgMult: 21.2, critAdd: 17, rarity: "orange", pattern: "beam", shot: "c-magic" },
  { id: "morgenstern", name: "Morgenstern-Kanone", cost: 66000000000000, dmgMult: 21.7, goldMult: 2.6, rarity: "orange", pattern: "orb", shot: "c-gold" },
  { id: "drachenpistole", name: "Jadedrachen-Pistole", cost: 125000000000000, dmgMult: 22.3, critAdd: 12, critDmgAdd: 1.5, rarity: "orange", pattern: "bolt", shot: "c-accent" },
  { id: "kreissaege", name: "Dampf-Kreissäge", cost: 240000000000000, dmgMult: 22.8, goldMult: 2.75, rarity: "orange", pattern: "spread", shot: "c-gold" },
  { id: "korallenharpune", name: "Korallen-Harpune", cost: 450000000000000, dmgMult: 23.4, critDmgAdd: 3.8, rarity: "orange", pattern: "bolt", shot: "c-accent" },
  { id: "skarabaeus", name: "Skarabäus-Blitzer", cost: 860000000000000, dmgMult: 23.9, critAdd: 18, rarity: "orange", pattern: "beam", shot: "c-gold" },
  { id: "totenkopfkanone", name: "Seelenschädel-Kanone", cost: 1600000000000000, dmgMult: 24.5, critDmgAdd: 2.5, goldMult: 1.8, rarity: "orange", pattern: "orb", shot: "c-hp" },
  { id: "teslaklaue", name: "Tesla-Klaue", cost: 3100000000000000, dmgMult: 25.0, goldMult: 2.9, rarity: "orange", pattern: "beam", shot: "c-accent" },
  { id: "drachenfluegel", name: "Blutdrachen-Schwinge", cost: 5900000000000000, dmgMult: 25.6, critAdd: 14, critDmgAdd: 2, rarity: "orange", pattern: "burst", shot: "c-crit" },
  // ---- Beute-Waffen (Welle 5) ----
  { id: "spulenblaster", name: "Spulen-Blaster", cost: null, dmgMult: 1.8, rarity: "green", pattern: "bolt", shot: "c-accent", },
  { id: "kryokarabiner", name: "Kryo-Karabiner", cost: null, dmgMult: 2, critAdd: 3, rarity: "green", pattern: "bolt", shot: "c-ink", },
  { id: "railgewehr", name: "Rail-Gewehr", cost: null, dmgMult: 3, critAdd: 6, rarity: "blue", pattern: "beam", shot: "c-gold", },
  { id: "glutkanone", name: "Glut-Kanone", cost: null, dmgMult: 3.4, critDmgAdd: 0.8, rarity: "blue", pattern: "orb", shot: "c-crit", },
  { id: "raketensalve", name: "Raketen-Salve", cost: null, dmgMult: 3.8, rarity: "blue", pattern: "burst", shot: "c-gold", },
  { id: "toxinwerfer", name: "Toxin-Werfer", cost: null, dmgMult: 5, goldMult: 1.3, rarity: "red", pattern: "spread", shot: "c-hp", },
  { id: "praezisionssniper", name: "Präzisions-Sniper", cost: null, dmgMult: 5.5, critAdd: 12, rarity: "red", pattern: "beam", shot: "c-accent", },
  { id: "plasmamoerser", name: "Plasma-Mörser", cost: null, dmgMult: 6, critDmgAdd: 1.2, rarity: "red", pattern: "orb", shot: "c-accent", },
  { id: "lasersniper", name: "Laser-Sniper", cost: null, dmgMult: 8, critAdd: 14, rarity: "orange", pattern: "beam", shot: "c-magic", },
  { id: "giftgatling", name: "Gift-Gatling", cost: null, dmgMult: 9, goldMult: 1.4, rarity: "orange", pattern: "burst", shot: "c-hp", },
  // ---- Battle Pass Saison 1 (nach Saisonende: Boss-Beute) ----
  { id: "helixgewehr", name: "Helix-Gewehr", cost: null, dmgMult: 4, critAdd: 6, rarity: "blue", pattern: "beam", shot: "c-accent", season: 1, },
  { id: "sonnenlanze", name: "Sonnen-Lanze", cost: null, dmgMult: 6, critAdd: 8, rarity: "red", pattern: "beam", shot: "c-gold", season: 1, },
  { id: "frostkanone", name: "Frost-Kanone", cost: null, dmgMult: 7, critDmgAdd: 1.5, rarity: "red", pattern: "orb", shot: "c-ink", season: 1, },
  { id: "donnerschrot", name: "Donner-Schrot", cost: null, dmgMult: 8, critAdd: 8, rarity: "red", pattern: "spread", shot: "c-accent", season: 1, },
  { id: "goldgatling", name: "Gold-Gatling", cost: null, dmgMult: 11, goldMult: 1.6, rarity: "orange", pattern: "burst", shot: "c-gold", season: 1, },
  { id: "singularitaet", name: "Singularitäts-Werfer", cost: null, dmgMult: 6, critDmgAdd: 1.5, rarity: "red", pattern: "orb", shot: "c-magic", season: 1, },
  { id: "biostachler", name: "Bio-Stachler", cost: null, dmgMult: 6.5, goldMult: 1.3, rarity: "red", pattern: "spread", shot: "c-hp", season: 1, },
  { id: "blitzgreifer", name: "Blitz-Greifer", cost: null, dmgMult: 7.5, critAdd: 10, rarity: "red", pattern: "beam", shot: "c-accent", season: 1, },
  { id: "schattenkanone", name: "Schatten-Kanone", cost: null, dmgMult: 9, critAdd: 10, rarity: "orange", pattern: "orb", shot: "c-magic", season: 1, },
  { id: "fusionswerfer", name: "Fusions-Werfer", cost: null, dmgMult: 10, critDmgAdd: 2, rarity: "orange", pattern: "orb", shot: "c-gold", season: 1, },
  { id: "feuergatling", name: "Feuer-Gatling", cost: null, dmgMult: 11, critAdd: 12, rarity: "orange", pattern: "burst", shot: "c-crit", season: 1, },
  { id: "leereklinge", name: "Leere-Klinge", cost: null, dmgMult: 12, critAdd: 12, critDmgAdd: 2, rarity: "orange", pattern: "beam", shot: "c-magic", season: 1, },
  { id: "amethystkarabiner", name: "Amethyst-Karabiner", cost: null, dmgMult: 13, critDmgAdd: 2.5, rarity: "orange", pattern: "burst", shot: "c-magic", season: 1, },
  { id: "sturmminigun", name: "Sturm-Minigun", cost: null, dmgMult: 14, critAdd: 14, goldMult: 1.4, rarity: "orange", pattern: "burst", shot: "c-crit", season: 1, },
  { id: "infernorohr", name: "Inferno-Rohr", cost: null, dmgMult: 16, critAdd: 15, critDmgAdd: 3, rarity: "orange", pattern: "orb", shot: "c-crit", season: 1, },
];

const PATTERN_LABEL = { bolt: "Einzelschuss", burst: "3er-Salve", spread: "5 Schrotkugeln", beam: "Strahl", orb: "Energiekugel" };
const BOSS_NAMES = { "slime-titan": "Moos-Titan", "storm-ghost": "Sturm-Phantom", "dragon-queen": "Glut-Königin",
  "xeno-hunter": "Xeno-Jäger", "spore-colossus": "Sporen-Koloss", "magma-golem": "Magma-Golem", "rust-colossus": "Rost-Koloss", "drill-worm": "Bohr-Wurm" };
/** Beschreibung aus den Werten erzeugen, z. B. "Strahl · ×4 Schaden · +8% Krit" */
function weaponDesc(w) {
  const parts = [PATTERN_LABEL[w.pattern], `×${w.dmgMult} Schaden`];
  if (w.critAdd) parts.push(`+${w.critAdd}% Krit-Chance`);
  if (w.critDmgAdd) parts.push(`+${w.critDmgAdd}× Krit-Schaden`);
  if (w.goldMult) parts.push(`+${Math.round((w.goldMult - 1) * 100)}% Gold`);
  if (w.season) parts.push(passSeason() > w.season ? `Boss-Beute (Battle Pass S${w.season})` : `Battle Pass Saison ${w.season}`);
  else if (w.cost === null) parts.push("seltene Beute");
  return parts.join(" · ");
}
WEAPONS.forEach((w) => { if (!w.desc) w.desc = weaponDesc(w); });
/** Leuchtfarbe der Waffe (für Skins) */
const WEAPON_TONE = { plasma: "var(--hp)", vine: "var(--hp)", shotgun: "var(--gold)", star: "var(--gold)", frost: "var(--ink)", void: "var(--magic)" };

// Rüstungen bestimmen das Aussehen des Helden
const ARMORS = [
  { id: "vest",    name: "Dschungel-Weste",    desc: "Leicht & bequem",                        cost: 0,      goldMult: 1,    critDmgAdd: 0,    dmgMult: 1,    rarity: "green",  img: "armor-vest" },
  { id: "neon",    name: "Neon-Panzer",        desc: "+25% Gold",                              cost: 800,    goldMult: 1.25, critDmgAdd: 0,    dmgMult: 1,    rarity: "green",  img: "armor-neon" },
  { id: "crystal", name: "Kristall-Rüstung",   desc: "+40% Gold · +0.75× Krit-Schaden",        cost: 9000,   goldMult: 1.4,  critDmgAdd: 0.75, dmgMult: 1,    rarity: "blue",   img: "armor-crystal" },
  { id: "dragon",  name: "Drachen-Rüstung",    desc: "+75% Gold · +1.5× Krit · +30% Schaden",  cost: 100000, goldMult: 1.75, critDmgAdd: 1.5,  dmgMult: 1.3,  rarity: "red",    img: "armor-dragon" },
  { id: "cyber",   name: "Cyber-Mech",         desc: "+55% Gold · +1× Krit · +10% Schaden",    cost: 35000,  goldMult: 1.55, critDmgAdd: 1,    dmgMult: 1.1,  rarity: "blue",   img: "armor-cyber" },
  { id: "shadow",  name: "Schatten-Assassine", desc: "+90% Gold · +2.5× Krit · +40% Schaden",  cost: 300000, goldMult: 1.9,  critDmgAdd: 2.5,  dmgMult: 1.4,  rarity: "red",    img: "armor-shadow" },
  { id: "paladin", name: "Sonnen-Paladin",     desc: "+150% Gold · +2.5× Krit · +90% Schaden", cost: 900000, goldMult: 2.5,  critDmgAdd: 2.5,  dmgMult: 1.9,  rarity: "red",    img: "armor-paladin" },
  { id: "ember",   name: "Glutkronen-Panzer",  desc: "+120% Gold · +2× Krit · +75% Schaden",   cost: null,   goldMult: 2.2,  critDmgAdd: 2,    dmgMult: 1.75, rarity: "orange", img: "armor-ember", bossId: "dragon-queen" },

  // ---- Rüstungs-Erweiterung: Effekte = goldMult, dmgMult, critAdd (%), critDmgAdd (×) ----
  { id: "abenteurer", name: "Abenteurer-Mantel", cost: 300, goldMult: 1.1, rarity: "green", img: "armor-abenteurer" },
  { id: "waldlaeufer", name: "Waldläufer-Kluft", cost: 600, goldMult: 1.1, critAdd: 2, rarity: "green", img: "armor-waldlaeufer" },
  { id: "bernstein", name: "Bernstein-Rüstung", cost: 1500, goldMult: 1.15, critDmgAdd: 0.25, rarity: "green", img: "armor-bernstein" },
  { id: "bronzeritter", name: "Bronze-Ritter", cost: 2500, dmgMult: 1.05, goldMult: 1.1, rarity: "green", img: "armor-bronzeritter" },
  { id: "smaragd", name: "Smaragd-Kämpfer", cost: 3500, goldMult: 1.2, critAdd: 2, rarity: "green", img: "armor-smaragd" },
  { id: "stahlritter", name: "Stahl-Ritter", cost: 5000, dmgMult: 1.1, goldMult: 1.15, rarity: "blue", img: "armor-stahlritter" },
  { id: "visierritter", name: "Visier-Ritter", cost: 7000, critAdd: 4, goldMult: 1.2, rarity: "blue", img: "armor-visierritter" },
  { id: "amethyst", name: "Amethyst-Ritter", cost: 12000, goldMult: 1.35, critDmgAdd: 0.75, dmgMult: 1.05, rarity: "blue", img: "armor-amethyst" },
  { id: "sandstein", name: "Sandstein-Ritter", cost: 15000, goldMult: 1.45, rarity: "blue", img: "armor-sandstein" },
  { id: "moorwaechter", name: "Moorwächter", cost: 18000, goldMult: 1.4, dmgMult: 1.1, rarity: "blue", img: "armor-moorwaechter" },
  { id: "nomade", name: "Wüsten-Nomade", cost: 22000, goldMult: 1.5, critAdd: 3, rarity: "blue", img: "armor-nomade" },
  { id: "saphir", name: "Saphir-Panzer", cost: 25000, critAdd: 5, critDmgAdd: 0.75, rarity: "blue", img: "armor-saphir" },
  { id: "giftanzug", name: "Gift-Schutzanzug", cost: 30000, goldMult: 1.55, dmgMult: 1.05, rarity: "blue", img: "armor-giftanzug" },
  { id: "taucher", name: "Tiefsee-Taucher", cost: 40000, goldMult: 1.6, rarity: "blue", img: "armor-taucher" },
  { id: "druide", name: "Druiden-Gewand", cost: 45000, goldMult: 1.7, critAdd: 4, rarity: "blue", img: "armor-druide" },
  { id: "koenigsgarde", name: "Königsgarde", cost: 60000, dmgMult: 1.2, goldMult: 1.5, critDmgAdd: 1, rarity: "red", img: "armor-koenigsgarde" },
  { id: "nachtsicht", name: "Nachtsicht-Agent", cost: 80000, critAdd: 8, critDmgAdd: 1, rarity: "red", img: "armor-nachtsicht" },
  { id: "grabwaechter", name: "Grabwächter", cost: 120000, critAdd: 6, goldMult: 1.6, rarity: "red", img: "armor-grabwaechter" },
  { id: "wikinger", name: "Wikinger-Jarl", cost: 120000, dmgMult: 1.3, critDmgAdd: 1, rarity: "red", img: "armor-wikinger" },
  { id: "knochenlord", name: "Knochen-Lord", cost: 140000, critDmgAdd: 1.75, dmgMult: 1.25, rarity: "red", img: "armor-knochenlord" },
  { id: "dampfmech", name: "Dampf-Mech", cost: 180000, dmgMult: 1.35, goldMult: 1.4, rarity: "red", img: "armor-dampfmech" },
  { id: "plasmaritter", name: "Plasma-Ritter", cost: 200000, critAdd: 8, dmgMult: 1.3, critDmgAdd: 1.25, rarity: "red", img: "armor-plasmaritter" },
  { id: "walkuere", name: "Gold-Walküre", cost: 250000, goldMult: 1.9, dmgMult: 1.3, critDmgAdd: 1.5, rarity: "red", img: "armor-walkuere" },
  { id: "sturmruestung", name: "Sturm-Rüstung", cost: 350000, critAdd: 10, critDmgAdd: 1.75, dmgMult: 1.35, rarity: "red", img: "armor-sturmruestung" },
  { id: "frostritter", name: "Frost-Ritter", cost: 400000, goldMult: 1.8, critDmgAdd: 2, dmgMult: 1.4, rarity: "red", img: "armor-frostritter" },
  { id: "schattenmoench", name: "Schattenmönch", cost: 450000, critAdd: 12, critDmgAdd: 2, dmgMult: 1.4, rarity: "red", img: "armor-schattenmoench" },
  { id: "gletscherpaladin", name: "Gletscher-Paladin", cost: 550000, goldMult: 1.9, critDmgAdd: 2, dmgMult: 1.5, rarity: "red", img: "armor-gletscherpaladin" },
  { id: "spartaner", name: "Spartaner", cost: 650000, dmgMult: 1.6, critDmgAdd: 2, goldMult: 1.6, rarity: "red", img: "armor-spartaner" },
  { id: "finsterritter", name: "Finsterer Ritter", cost: 750000, dmgMult: 1.6, critAdd: 8, critDmgAdd: 2, rarity: "red", img: "armor-finsterritter" },
  { id: "elfenbein", name: "Elfenbein-Ritter", cost: 800000, goldMult: 2.2, dmgMult: 1.55, critDmgAdd: 2, rarity: "red", img: "armor-elfenbein" },
  { id: "jaegerpanzer", name: "Jäger-Panzer", cost: 900000, critAdd: 12, dmgMult: 1.6, goldMult: 1.7, rarity: "red", img: "armor-jaegerpanzer" },
  { id: "samurai", name: "Lila Samurai", cost: 1000000, dmgMult: 1.7, critAdd: 10, critDmgAdd: 2.25, rarity: "red", img: "armor-samurai" },
  { id: "eisandroid", name: "Eis-Android", cost: 1100000, dmgMult: 1.75, critAdd: 8, goldMult: 1.9, rarity: "red", img: "armor-eisandroid" },
  { id: "daemonenritter", name: "Dämonen-Ritter", cost: 1300000, dmgMult: 1.85, critDmgAdd: 2.5, goldMult: 2, rarity: "red", img: "armor-daemonenritter" },
  { id: "himmelswaechter", name: "Himmels-Wächter", cost: 1500000, goldMult: 2.6, critDmgAdd: 2.75, dmgMult: 2, rarity: "red", img: "armor-himmelswaechter" },
  { id: "neonninja", name: "Neon-Ninja", cost: 1600000, critAdd: 15, critDmgAdd: 2.5, dmgMult: 1.8, rarity: "red", img: "armor-neonninja" },
  { id: "goldmech", name: "Gold-Mech", cost: 2000000, goldMult: 2.5, dmgMult: 1.9, critDmgAdd: 2.5, rarity: "red", img: "armor-goldmech" },
  { id: "arktismech", name: "Arktis-Mech", cost: 2500000, dmgMult: 2, critAdd: 10, critDmgAdd: 2.75, goldMult: 2.3, rarity: "red", img: "armor-arktismech" },
  { id: "leerefuerst", name: "Leere-Fürst", cost: null, dmgMult: 2, critAdd: 10, critDmgAdd: 3, goldMult: 2, rarity: "orange", img: "armor-leerefuerst" },
  { id: "shogun", name: "Schatten-Shogun", cost: null, dmgMult: 2.1, critAdd: 12, critDmgAdd: 3, goldMult: 1.8, rarity: "orange", img: "armor-shogun" },
  { id: "sonnenkoenig", name: "Sonnenkönig", cost: null, goldMult: 3, dmgMult: 1.8, critDmgAdd: 2.5, rarity: "orange", img: "armor-sonnenkoenig" },
  { id: "weltraumpilot", name: "Weltraum-Pilot", cost: null, dmgMult: 2.3, critAdd: 10, critDmgAdd: 3, goldMult: 2.2, rarity: "orange", img: "armor-weltraumpilot" },
  // ---- Shop-Erweiterung 2 (Spätspiel, ab 3 Mio. Gold) ----
  { id: "kupferkessel", name: "Kupfer-Kessel", cost: 3000000, goldMult: 3.0, dmgMult: 1.7, critDmgAdd: 2.0, rarity: "red", img: "armor-kupferkessel" },
  { id: "aqualaeufer", name: "Aqua-Läufer", cost: 4400000, dmgMult: 2.46, critDmgAdd: 2.3, goldMult: 1.97, rarity: "red", img: "armor-aqualaeufer" },
  { id: "nordritter", name: "Ritter des Nordens", cost: 6300000, critAdd: 10, critDmgAdd: 2.86, dmgMult: 1.68, rarity: "red", img: "armor-nordritter" },
  { id: "mantispanzer", name: "Mantis-Panzer", cost: 9100000, goldMult: 3.23, dmgMult: 1.83, critDmgAdd: 2.12, rarity: "red", img: "armor-mantispanzer" },
  { id: "drachenschuppe", name: "Drachenschuppe", cost: 13000000, dmgMult: 2.64, critDmgAdd: 2.43, goldMult: 2.12, rarity: "red", img: "armor-drachenschuppe" },
  { id: "obsidianwache", name: "Obsidian-Wache", cost: 19000000, critAdd: 11, critDmgAdd: 3.03, dmgMult: 1.8, rarity: "red", img: "armor-obsidianwache" },
  { id: "hoplit", name: "Bronze-Hoplit", cost: 28000000, goldMult: 3.46, dmgMult: 1.96, critDmgAdd: 2.24, rarity: "red", img: "armor-hoplit" },
  { id: "eiskristall", name: "Eiskristall-Krieger", cost: 40000000, dmgMult: 2.83, critDmgAdd: 2.57, goldMult: 2.26, rarity: "red", img: "armor-eiskristall" },
  { id: "veteran", name: "Veteran", cost: 59000000, critAdd: 12, critDmgAdd: 3.2, dmgMult: 1.93, rarity: "red", img: "armor-veteran" },
  { id: "violettgarde", name: "Violett-Garde", cost: 85000000, goldMult: 3.69, dmgMult: 2.09, critDmgAdd: 2.37, rarity: "red", img: "armor-violettgarde" },
  { id: "dunklerfuerst", name: "Dunkler Fürst", cost: 120000000, dmgMult: 3.01, critDmgAdd: 2.71, goldMult: 2.41, rarity: "red", img: "armor-dunklerfuerst" },
  { id: "blitzlaeufer", name: "Blitz-Läufer", cost: 180000000, critAdd: 12, critDmgAdd: 3.37, dmgMult: 2.05, rarity: "red", img: "armor-blitzlaeufer" },
  { id: "seraphim", name: "Seraphim", cost: 260000000, goldMult: 3.92, dmgMult: 2.22, critDmgAdd: 2.49, rarity: "red", img: "armor-seraphim" },
  { id: "lavakruste", name: "Lava-Kruste", cost: 380000000, dmgMult: 3.2, critDmgAdd: 2.85, goldMult: 2.56, rarity: "red", img: "armor-lavakruste" },
  { id: "echsenmensch", name: "Echsenmensch", cost: 540000000, critAdd: 13, critDmgAdd: 3.54, dmgMult: 2.17, rarity: "red", img: "armor-echsenmensch" },
  { id: "flammengarde", name: "Flammen-Garde", cost: 790000000, goldMult: 4.15, dmgMult: 2.35, critDmgAdd: 2.61, rarity: "red", img: "armor-flammengarde" },
  { id: "frostherold", name: "Frost-Herold", cost: 1100000000, dmgMult: 3.38, critDmgAdd: 2.98, goldMult: 2.7, rarity: "red", img: "armor-frostherold" },
  { id: "geisterhuelle", name: "Geisterhülle", cost: 1700000000, critAdd: 13, critDmgAdd: 3.7, dmgMult: 2.29, rarity: "red", img: "armor-geisterhuelle" },
  { id: "ronin", name: "Ronin", cost: 2400000000, goldMult: 4.38, dmgMult: 2.48, critDmgAdd: 2.73, rarity: "red", img: "armor-ronin" },
  { id: "erfinder", name: "Erfinder-Montur", cost: 3500000000, dmgMult: 3.56, critDmgAdd: 3.12, goldMult: 2.85, rarity: "red", img: "armor-erfinder" },
  { id: "totenkopfkoenig", name: "Totenkopf-König", cost: 5100000000, critAdd: 14, critDmgAdd: 3.87, dmgMult: 2.42, rarity: "red", img: "armor-totenkopfkoenig" },
  { id: "messingtaucher", name: "Messing-Taucher", cost: 7300000000, goldMult: 4.61, dmgMult: 2.61, critDmgAdd: 2.86, rarity: "red", img: "armor-messingtaucher" },
  { id: "laubtarnung", name: "Laubtarnung", cost: 11000000000, dmgMult: 3.75, critDmgAdd: 3.26, goldMult: 3.0, rarity: "red", img: "armor-laubtarnung" },
  { id: "neonlaeufer", name: "Neon-Läufer", cost: 15000000000, critAdd: 15, critDmgAdd: 4.04, dmgMult: 2.54, rarity: "red", img: "armor-neonlaeufer" },
  { id: "schwanenwalkuere", name: "Schwanen-Walküre", cost: 22000000000, goldMult: 4.84, dmgMult: 2.74, critDmgAdd: 2.98, rarity: "red", img: "armor-schwanenwalkuere" },
  { id: "schattenninja", name: "Schatten-Ninja", cost: 32000000000, dmgMult: 3.93, critDmgAdd: 3.4, goldMult: 3.14, rarity: "red", img: "armor-schattenninja" },
  { id: "phoenixruestung", name: "Phönix-Rüstung", cost: 47000000000, critAdd: 15, critDmgAdd: 4.21, dmgMult: 2.66, rarity: "red", img: "armor-phoenixruestung" },
  { id: "rubin", name: "Rubin-Rüstung", cost: 68000000000, goldMult: 5.07, dmgMult: 2.87, critDmgAdd: 3.1, rarity: "red", img: "armor-rubin" },
  { id: "azurmech", name: "Azur-Mech", cost: 99000000000, dmgMult: 4.11, critDmgAdd: 3.54, goldMult: 3.29, rarity: "red", img: "armor-azurmech" },
  { id: "bienenpanzer", name: "Bienen-Panzer", cost: 140000000000, critAdd: 16, critDmgAdd: 4.38, dmgMult: 2.78, rarity: "red", img: "armor-bienenpanzer" },
  { id: "jadegeneral", name: "Jade-General", cost: 210000000000, goldMult: 5.3, dmgMult: 3.0, critDmgAdd: 3.22, rarity: "red", img: "armor-jadegeneral" },
  { id: "saphirwaechter", name: "Saphir-Wächter", cost: 300000000000, dmgMult: 4.3, critDmgAdd: 3.67, goldMult: 3.44, rarity: "red", img: "armor-saphirwaechter" },
  { id: "skelettkostuem", name: "Skelett-Kostüm", cost: 440000000000, critAdd: 17, critDmgAdd: 4.55, dmgMult: 2.91, rarity: "red", img: "armor-skelettkostuem" },
  { id: "toxikanzug", name: "Toxik-Anzug", cost: 630000000000, goldMult: 5.53, dmgMult: 3.13, critDmgAdd: 3.35, rarity: "red", img: "armor-toxikanzug" },
  { id: "kreuzritter", name: "Kreuzritter", cost: 920000000000, dmgMult: 4.48, critDmgAdd: 3.81, goldMult: 3.59, rarity: "red", img: "armor-kreuzritter" },
  { id: "pharao", name: "Pharao", cost: 1300000000000, critAdd: 17, critDmgAdd: 4.71, dmgMult: 3.03, rarity: "orange", img: "armor-pharao" },
  { id: "bollwerk", name: "Bollwerk", cost: 1900000000000, goldMult: 5.76, dmgMult: 3.26, critDmgAdd: 3.47, rarity: "orange", img: "armor-bollwerk" },
  { id: "androidenhuelle", name: "Androiden-Hülle", cost: 2800000000000, dmgMult: 4.67, critDmgAdd: 3.95, goldMult: 3.73, rarity: "orange", img: "armor-androidenhuelle" },
  { id: "teufelsritter", name: "Teufelsritter", cost: 4100000000000, critAdd: 18, critDmgAdd: 4.88, dmgMult: 3.15, rarity: "orange", img: "armor-teufelsritter" },
  { id: "tiefseemech", name: "Tiefsee-Mech", cost: 5900000000000, goldMult: 5.98, dmgMult: 3.39, critDmgAdd: 3.59, rarity: "orange", img: "armor-tiefseemech" },
  { id: "schamane", name: "Stammes-Schamane", cost: 8500000000000, dmgMult: 4.85, critDmgAdd: 4.09, goldMult: 3.88, rarity: "orange", img: "armor-schamane" },
  { id: "kosmos", name: "Kosmos-Rüstung", cost: 12000000000000, critAdd: 18, critDmgAdd: 5.05, dmgMult: 3.27, rarity: "orange", img: "armor-kosmos" },
  { id: "gladiator", name: "Gladiator", cost: 18000000000000, goldMult: 6.21, dmgMult: 3.52, critDmgAdd: 3.71, rarity: "orange", img: "armor-gladiator" },
  { id: "raketenanzug", name: "Raketen-Anzug", cost: 26000000000000, dmgMult: 5.03, critDmgAdd: 4.22, goldMult: 4.03, rarity: "orange", img: "armor-raketenanzug" },
  { id: "nachtklinge", name: "Nachtklinge", cost: 38000000000000, critAdd: 19, critDmgAdd: 5.22, dmgMult: 3.4, rarity: "orange", img: "armor-nachtklinge" },
  { id: "koenigderkoenige", name: "König der Könige", cost: 55000000000000, goldMult: 6.44, dmgMult: 3.65, critDmgAdd: 3.84, rarity: "orange", img: "armor-koenigderkoenige" },
  { id: "leeremoench", name: "Leere-Mönch", cost: 79000000000000, dmgMult: 5.22, critDmgAdd: 4.36, goldMult: 4.17, rarity: "orange", img: "armor-leeremoench" },
  { id: "sternenpilot", name: "Sternen-Pilot", cost: 120000000000000, critAdd: 20, critDmgAdd: 5.39, dmgMult: 3.52, rarity: "orange", img: "armor-sternenpilot" },
  { id: "glutchampion", name: "Glut-Champion", cost: 170000000000000, goldMult: 6.67, dmgMult: 3.78, critDmgAdd: 3.96, rarity: "orange", img: "armor-glutchampion" },
  { id: "stahlpionier", name: "Stahl-Pionier", cost: 240000000000000, dmgMult: 5.4, critDmgAdd: 4.5, goldMult: 4.32, rarity: "orange", img: "armor-stahlpionier" },
  // ---- Beute-Rüstungen (Welle 5) ----
  { id: "mantiskrieger", name: "Mantis-Krieger", cost: null, dmgMult: 1.15, critAdd: 3, rarity: "green", img: "armor-mantiskrieger", },
  { id: "wuestenwanderer", name: "Wüsten-Wanderer", cost: null, goldMult: 1.25, rarity: "green", img: "armor-wuestenwanderer", },
  { id: "sturmpanzer", name: "Sturm-Panzer", cost: null, dmgMult: 1.3, critDmgAdd: 0.5, rarity: "blue", img: "armor-sturmpanzer", },
  { id: "violettlaeufer", name: "Violett-Läufer", cost: null, critAdd: 6, goldMult: 1.2, rarity: "blue", img: "armor-violettlaeufer", },
  { id: "tiefseetaucher", name: "Tiefsee-Taucher", cost: null, goldMult: 1.4, dmgMult: 1.15, rarity: "blue", img: "armor-tiefseetaucher", },
  { id: "blitzpilot", name: "Blitz-Pilot", cost: null, critAdd: 8, critDmgAdd: 1, rarity: "red", img: "armor-blitzpilot", },
  { id: "rostmech", name: "Rost-Mech", cost: null, dmgMult: 1.5, goldMult: 1.3, rarity: "red", img: "armor-rostmech", },
  { id: "giftschutz", name: "Gift-Schutzanzug", cost: null, critDmgAdd: 1.5, goldMult: 1.4, rarity: "red", img: "armor-giftschutz", },
  { id: "sturmflieger", name: "Sturm-Flieger", cost: null, dmgMult: 1.8, critAdd: 10, critDmgAdd: 2, rarity: "orange", img: "armor-sturmflieger", },
  { id: "feldritter", name: "Feld-Ritter", cost: null, dmgMult: 2, critDmgAdd: 2.5, goldMult: 1.6, rarity: "orange", img: "armor-feldritter", },
  // ---- Battle Pass Saison 1 (nach Saisonende: Boss-Beute) ----
  { id: "jadekrieger", name: "Jade-Krieger", cost: null, dmgMult: 1.3, critAdd: 5, rarity: "blue", img: "armor-jadekrieger", season: 1, },
  { id: "waldtreant", name: "Wald-Treant", cost: null, goldMult: 1.6, dmgMult: 1.3, rarity: "red", img: "armor-waldtreant", season: 1, },
  { id: "dampftaucher", name: "Dampf-Taucher", cost: null, dmgMult: 1.5, critDmgAdd: 1.2, rarity: "red", img: "armor-dampftaucher", season: 1, },
  { id: "knochenkrieger", name: "Knochen-Krieger", cost: null, critAdd: 10, critDmgAdd: 1.5, rarity: "red", img: "armor-knochenkrieger", season: 1, },
  { id: "mondritter", name: "Mond-Ritter", cost: null, dmgMult: 2, critAdd: 10, critDmgAdd: 2.5, goldMult: 1.8, rarity: "orange", img: "armor-mondritter", season: 1, },
  { id: "nachtninja", name: "Nacht-Ninja", cost: null, critAdd: 8, critDmgAdd: 1, rarity: "red", img: "armor-nachtninja", season: 1, },
  { id: "frostkristall", name: "Frost-Kristall", cost: null, dmgMult: 1.5, goldMult: 1.4, rarity: "red", img: "armor-frostkristall", season: 1, },
  { id: "klingenmantis2", name: "Klingen-Mantis", cost: null, critAdd: 10, dmgMult: 1.4, rarity: "red", img: "armor-klingenmantis2", season: 1, },
  { id: "schattensamurai", name: "Schatten-Samurai", cost: null, dmgMult: 1.8, critAdd: 10, critDmgAdd: 2, rarity: "orange", img: "armor-schattensamurai", season: 1, },
  { id: "drachenschuppe2", name: "Drachenschuppen-Rüstung", cost: null, dmgMult: 1.9, critDmgAdd: 2.5, goldMult: 1.6, rarity: "orange", img: "armor-drachenschuppe2", season: 1, },
  { id: "magmafuerst", name: "Magma-Fürst", cost: null, dmgMult: 2.1, critAdd: 10, critDmgAdd: 2.5, rarity: "orange", img: "armor-magmafuerst", season: 1, },
  { id: "goldritter", name: "Gold-Ritter", cost: null, goldMult: 2.6, dmgMult: 1.8, critDmgAdd: 2.5, rarity: "orange", img: "armor-goldritter", season: 1, },
  { id: "seraphritter", name: "Seraph-Ritter", cost: null, dmgMult: 2.3, critAdd: 12, critDmgAdd: 3, goldMult: 2, rarity: "orange", img: "armor-seraphritter", season: 1, },
  { id: "prismaritter", name: "Prisma-Ritter", cost: null, dmgMult: 2.4, critAdd: 13, critDmgAdd: 3.2, goldMult: 2.2, rarity: "orange", img: "armor-prismaritter", season: 1, },
  { id: "koenigsritter", name: "Königs-Ritter", cost: null, dmgMult: 2.6, critAdd: 14, critDmgAdd: 3.5, goldMult: 2.5, rarity: "orange", img: "armor-koenigsritter", season: 1, },
];
/** Beschreibung aus den Werten erzeugen */
function armorDesc(a) {
  const parts = [];
  if (a.goldMult && a.goldMult !== 1) parts.push(`+${Math.round((a.goldMult - 1) * 100)}% Gold`);
  if (a.dmgMult && a.dmgMult !== 1) parts.push(`+${Math.round((a.dmgMult - 1) * 100)}% Schaden`);
  if (a.critAdd) parts.push(`+${a.critAdd}% Krit-Chance`);
  if (a.critDmgAdd) parts.push(`+${a.critDmgAdd}× Krit-Schaden`);
  if (a.season) parts.push(passSeason() > a.season ? `Boss-Beute (Battle Pass S${a.season})` : `Battle Pass Saison ${a.season}`);
  else if (a.cost === null) parts.push("seltene Beute");
  return parts.join(" · ");
}
ARMORS.forEach((a) => { if (!a.desc) a.desc = armorDesc(a); });

// attackShare = Anteil deines Tippschadens, den das Pet pro Sekunde macht
// Pet-Bilder sollen nach rechts (zum Gegner) schauen; facesLeft = Bild schaut nach links und wird gespiegelt
const PETS = [
  { id: "spark",  name: "Volt das Phantom",  desc: "Greift an (140%) · +15% Krit · +25% Schaden", cost: null, attackShare: 1.4, goldMult: 1,  critAdd: 15, dmgMult: 1.25, rarity: "red",   img: "boss-storm", shot: "c-accent", bossId: "storm-ghost", facesLeft: true },

  // ---- Pet-Erweiterung (Beschreibung wird aus den Werten erzeugt) ----
  { id: "sproessling",      name: "Sprössling",       cost: 600,     attackShare: 0.35, goldMult: 1.15,               rarity: "green",  img: "pet-sproessling",      shot: "c-hp" },
  { id: "pilzschnecke",     name: "Pilzschnecke",     cost: 900,     attackShare: 0.3,  goldMult: 1.25,               rarity: "green",  img: "pet-pilzschnecke",     shot: "c-gold" },
  { id: "chamaeleo",        name: "Chamäleo",         cost: 1500,    attackShare: 0.4,  critAdd: 4,                   rarity: "green",  img: "pet-chamaeleo",        shot: "c-hp" },
  { id: "qualli",           name: "Qualli",           cost: 2200,    attackShare: 0.45, critDmgAdd: 0.3,              rarity: "green",  img: "pet-qualli",           shot: "c-accent" },
  { id: "fluegelfrettchen", name: "Flügelfrettchen",  cost: 2800,    attackShare: 0.5,  goldMult: 1.2,                rarity: "green",  img: "pet-fluegelfrettchen", shot: "c-ink" },
  { id: "schildi",          name: "Bronze-Schildi",   cost: 6000,    attackShare: 0.55, dmgMult: 1.1,                 rarity: "blue",   img: "pet-schildi",          shot: "c-gold" },
  { id: "kupferkaefer",     name: "Kupferkäfer",      cost: 9000,    attackShare: 0.6,  critAdd: 5,                   rarity: "blue",   img: "pet-kupferkaefer",     shot: "c-gold" },
  { id: "ratterbot",        name: "Ratterbot",        cost: 14000,   attackShare: 0.7,  dmgMult: 1.1, critAdd: 3,     rarity: "blue",   img: "pet-ratterbot",        shot: "c-gold" },
  { id: "herbsthirsch",     name: "Herbsthirsch",     cost: 20000,   attackShare: 0.75, goldMult: 1.3,                rarity: "blue",   img: "pet-herbsthirsch",     shot: "c-crit" },
  { id: "sternfuchs",       name: "Sternfuchs",       cost: 28000,   attackShare: 0.8,  critAdd: 8,                   rarity: "blue",   img: "pet-sternfuchs",       shot: "c-magic" },
  { id: "kieselgolem",      name: "Kiesel-Golem",     cost: 36000,   attackShare: 0.9,  dmgMult: 1.15,                rarity: "blue",   img: "pet-kieselgolem",      shot: "c-gold" },
  { id: "augensonde",       name: "Augen-Sonde",      cost: 80000,   attackShare: 1.1,  critAdd: 10,                  rarity: "red",    img: "pet-augensonde",       shot: "c-crit" },
  { id: "taucherbot",       name: "Taucher-Bot",      cost: 120000,  attackShare: 1.2,  goldMult: 1.4,                rarity: "red",    img: "pet-taucherbot",       shot: "c-accent" },
  { id: "teufelchen",       name: "Teufelchen",       cost: 160000,  attackShare: 1.2,  critDmgAdd: 1,                rarity: "red",    img: "pet-teufelchen",       shot: "c-crit" },
  { id: "stachelanky",      name: "Stachel-Anky",     cost: 300000,  attackShare: 1.4,  dmgMult: 1.25,                rarity: "red",    img: "pet-stachelanky",      shot: "c-ink" },
  { id: "laternenspinne",   name: "Laternenspinne",   cost: 420000,  attackShare: 1.4,  goldMult: 1.6,                rarity: "red",    img: "pet-laternenspinne",   shot: "c-gold" },
  { id: "glutschwinge",     name: "Glutschwinge",     cost: 600000,  attackShare: 1.6,  dmgMult: 1.2, critDmgAdd: 0.5, rarity: "red",   img: "pet-glutschwinge",     shot: "c-crit" },
  { id: "nebelflamme",      name: "Nebelflämmchen",   cost: 850000,  attackShare: 1.6,  critAdd: 12,                  rarity: "red",    img: "pet-nebelflamme",      shot: "c-magic" },
  { id: "lavamolch",        name: "Lava-Molch",       cost: 1200000, attackShare: 1.8,  dmgMult: 1.3,                 rarity: "red",    img: "pet-lavamolch",        shot: "c-crit" },
  { id: "runenorbit",       name: "Runen-Orbit",      cost: null,    attackShare: 1.8,  goldMult: 2,                  rarity: "orange", img: "pet-runenorbit",       shot: "c-accent" },
  { id: "nachtschleim",     name: "Nachtschleim",     cost: null,    attackShare: 2,    critAdd: 15,                  rarity: "orange", img: "pet-nachtschleim",     shot: "c-magic" },
  { id: "phoenixkueken",    name: "Phönixküken",      cost: null,    attackShare: 2.2,  dmgMult: 1.3, critDmgAdd: 1,  rarity: "orange", img: "pet-phoenixkueken",    shot: "c-crit" },
  { id: "kerberos",         name: "Kerberos",         cost: null,    attackShare: 2.5,  dmgMult: 1.35,                rarity: "orange", img: "pet-kerberos",         shot: "c-crit", bossId: "drill-worm" },
];
/** Beschreibung aus den Werten erzeugen, z. B. "Greift an (80%) · +8% Krit-Chance" */
function petDesc(p) {
  const parts = [`Greift an (${Math.round(p.attackShare * 100)}%)`];
  if (p.dmgMult && p.dmgMult !== 1) parts.push(`+${Math.round((p.dmgMult - 1) * 100)}% Schaden`);
  if (p.critAdd) parts.push(`+${p.critAdd}% Krit-Chance`);
  if (p.critDmgAdd) parts.push(`+${p.critDmgAdd}× Krit-Schaden`);
  if (p.goldMult && p.goldMult !== 1) parts.push(`+${Math.round((p.goldMult - 1) * 100)}% Gold`);
  if (p.cost === null) parts.push("seltene Beute");
  return parts.join(" · ");
}
PETS.forEach((p) => { if (!p.desc) p.desc = petDesc(p); });

// Normale Gegner. Ohne "name" werden Bild + Name je Welt umgefärbt (monsterNames der Welt).
const MONSTERS = {
  rostkaefer:   { type: "Käfer",   img: "mon-rostkaefer",   name: "ROST-KÄFER" },
  schrottbot:   { type: "Roboter", img: "mon-schrottbot",   name: "SCHROTT-BOT" },
  drohne:       { type: "Drohne",  img: "mon-drohne",       name: "SPÄH-DROHNE" },
};
const CLASSIC = [];  // Klassiker (Schleim, Geist, Pilz, Dracho) entfernt

// Gegner-Erweiterung (100 Stück): [id, Name, Typ, Welt]. Bild = assets/images/mon-<id>.webp
const EXTRA_MONSTERS = [
  ["felsbrocken", "FELS-BROCKEN", "Golem", "ember"],
  ["minisonde", "MINI-SONDE", "Drohne", "frost"],
  ["glotzauge", "GLOTZ-AUGE", "Auge", "void"],
  ["hornteufel", "HORN-TEUFEL", "Dämon", "ember"],
  ["bombenbot", "BOMBEN-BOT", "Roboter", "frost"],
  ["blutfledermaus", "BLUT-FLEDERMAUS", "Fledermaus", "ember"],
  ["schaedelkrieger", "SCHÄDEL-KRIEGER", "Untoter", "void"],
  ["ringdrohne", "RING-DROHNE", "Drohne", "frost"],
  ["klingendroide", "KLINGEN-DROIDE", "Roboter", "frost"],
  ["feuergeist", "FEUER-GEIST", "Elementar", "ember"],
  ["flammenstier", "FLAMMEN-STIER", "Bestie", "ember"],
  ["waechterkugel", "WÄCHTER-KUGEL", "Drohne", "frost"],
  ["lavadaemon", "LAVA-DÄMON", "Dämon", "ember"],
  ["krabbelmech", "KRABBEL-MECH", "Roboter", "void"],
  ["magmaklotz", "MAGMA-KLOTZ", "Golem", "ember"],
  ["knochenspinne", "KNOCHEN-SPINNE", "Spinne", "ember"],
  ["feuerwyvern", "FEUER-WYVERN", "Drache", "ember"],
  ["rostkrieger", "ROST-KRIEGER", "Krieger", "ember"],
  ["nekromant", "NEKROMANT", "Magier", "void"],
  ["sicheldaemon", "SICHEL-DÄMON", "Dämon", "ember"],
  ["laeufermech", "LÄUFER-MECH", "Roboter", "frost"],
  ["minotaurus", "MINOTAURUS", "Krieger", "ember"],
  ["glutdrache", "GLUT-DRACHE", "Drache", "ember"],
  ["amethystdruse", "AMETHYST-DRUSE", "Kristall", "void"],
  ["flammenschaedel", "FLAMMEN-SCHÄDEL", "Untoter", "ember"],
  ["schildkrieger", "SCHILD-KRIEGER", "Krieger", "ember"],
  ["fluegelauge", "FLÜGEL-AUGE", "Auge", "void"],
  // Austausch-Set (25)
  ["uhrwerkeule", "UHRWERK-EULE", "Vogel", "void"],
  ["kristallschaedel", "KRISTALL-SCHÄDEL", "Untoter", "frost"],
  ["kaktusbeisser", "KAKTUS-BEISSER", "Pflanze", "ember"],
  ["lavaskorpion", "LAVA-SKORPION", "Skorpion", "ember"],
  ["kanonenkrabbe", "KANONEN-KRABBE", "Krabbe", "ember"],
  ["mimiktruhe", "MIMIK-TRUHE", "Mimik", "void"],
  ["eisenkeiler", "EISEN-KEILER", "Maschine", "ember"],
  ["steingargoyle", "STEIN-GARGOYLE", "Dämon", "void"],
  ["sonnenauge", "SONNEN-AUGE", "Artefakt", "void"],
  ["knochenkaefer", "KNOCHEN-KÄFER", "Insekt", "void"],
  ["uhrwerkspinne", "UHRWERK-SPINNE", "Roboter", "void"],
  ["runengolem", "RUNEN-GOLEM", "Golem", "jungle"],
  ["infernodrache", "INFERNO-DRACHE", "Drache", "ember"],
  ["leereauge", "LEERE-AUGE", "Krake", "void"],
  ["obsidiangolem", "OBSIDIAN-GOLEM", "Golem", "ember"],
  // ---- Welle 4 ----
  ["taucherkrabbe", "TAUCHER-KRABBE", "Krabbe", "scrap"],
  ["flatterauge", "FLATTER-AUGE", "Auge", "void"],
  ["schnappblume", "SCHNAPP-BLUME", "Pflanze", "jungle"],
  ["magmawicht", "MAGMA-WICHT", "Golem", "ember"],
  ["uhrwerkkaefer", "UHRWERK-KÄFER", "Maschine", "scrap"],
  ["waldkobold", "WALD-KOBOLD", "Kobold", "jungle"],
  ["schatzmimik", "SCHATZ-MIMIK", "Mimik", "desert"],
  ["kaktusspaeher", "KAKTUS-SPÄHER", "Pflanze", "desert"],  // ---- Welle 5 ----
  ["schrottskorpion", "MESSING-SKORPION", "Skorpion", "desert"],
  ["runenschildkroete", "RUNEN-SCHILDKRÖTE", "Schildkröte", "desert"],
  ["aasgeier", "AAS-GEIER", "Vogel", "desert"],
  ["robohund", "ROBO-HUND", "Maschine", "scrap"],
  ["giftgoblin", "GIFT-GOBLIN", "Kobold", "scrap"],
  ["schattenbestie", "SCHATTEN-BESTIE", "Bestie", "void"],
  ["psiqualle", "PSI-QUALLE", "Qualle", "void"],
  ["lavaschnecke", "LAVA-SCHNECKE", "Schnecke", "ember"],
  ["krokokrieger", "KROKO-KRIEGER", "Echse", "jungle"],
  ["kuerbisscheuche", "KÜRBIS-SCHEUCHE", "Spuk", "frost"],  // ---- Welle 6 ----
  ["augenufo", "AUGEN-UFO", "Raumschiff", "scrap"],
  ["hirnlaeufer", "HIRN-LÄUFER", "Maschine", "scrap"],
  ["grauling", "GRAULING", "Außerirdischer", "void"],
  ["dornenkaefer", "DORNEN-KÄFER", "Käfer", "desert"],
  ["knochenwyvern", "KNOCHEN-WYVERN", "Drache", "desert"],
  ["krabbengolem", "KRABBEN-GOLEM", "Golem", "desert"],
  ["klingenmantis", "KLINGEN-MANTIS", "Insekt", "jungle"],
  ["schleimwurm", "SCHLEIM-WURM", "Schleim", "frost"],
  ["schlundmonster", "SCHLUND-MONSTER", "Bestie", "ember"],  // ---- Welle 7: Wüstenruinen ----
  ["obeliskgolem", "OBELISK-GOLEM", "Golem", "desert"],
  ["mumie", "MUMIE", "Untoter", "desert"],
  ["krugschlange", "KRUG-SCHLANGE", "Schlange", "desert"],
  ["flugskarabaeus", "FLUG-SKARABÄUS", "Käfer", "desert"],
  ["sanddschinn", "SAND-DSCHINN", "Geist", "desert"],
  ["schakalkrieger", "SCHAKAL-KRIEGER", "Untoter", "desert"],
  ["mistkaefer", "PILLEN-DREHER", "Käfer", "desert"],
  ["pharaonenmaske", "PHARAONEN-MASKE", "Fluch", "desert"],
  ["sphinx", "SPHINX", "Bestie", "desert"],
  ["wuestenwurm", "WÜSTEN-WURM", "Wurm", "desert"],  // ---- Welle 8: Glutwüste ----
  ["glutbock", "GLUT-BOCK", "Bestie", "ember"],
  ["glutwespe", "GLUT-WESPE", "Insekt", "ember"],
  ["flammenskelett", "FLAMMEN-SKELETT", "Untoter", "ember"],
  ["vulkanschildkroete", "VULKAN-KRÖTE", "Schildkröte", "ember"],
  ["feuerkaktus", "FEUER-KAKTUS", "Pflanze", "ember"],
  ["magmachamaeleon", "MAGMA-CHAMÄLEON", "Echse", "ember"],
  ["glutnashorn", "HORN-KÄFER", "Käfer", "ember"],
  ["feuergeier", "FEUER-GEIER", "Vogel", "ember"],
  ["glutwirbel", "GLUT-WIRBEL", "Elementar", "ember"],
  ["lavatausendfuessler", "GLUT-FÜSSLER", "Insekt", "ember"],  // ---- Welle 9: Schrottwerk ----
  ["fassbot", "FASS-BOT", "Maschine", "scrap"],
  ["saegetraktor", "SÄGE-TRAKTOR", "Maschine", "scrap"],
  ["schweissspinne", "SCHWEISS-SPINNE", "Maschine", "scrap"],
  ["schrottriese", "SCHROTT-RIESE", "Golem", "scrap"],
  ["briefkastendrohne", "POST-DROHNE", "Maschine", "scrap"],
  ["presslufthammer", "BOHR-HAMMER", "Maschine", "scrap"],
  ["akkuhund", "AKKU-HUND", "Maschine", "scrap"],
  ["klingelbot", "KLINGEL-BOT", "Maschine", "scrap"],
  ["schrottraupe", "RAUPEN-RAMME", "Maschine", "scrap"],
  ["topfgoblin", "TOPF-GOBLIN", "Kobold", "scrap"],  // ---- Welle 10: Smaragd-Dschungel (ersetzt 10 alte, pixelige) ----
  ["nashornkaefer", "NASHORN-KÄFER", "Käfer", "jungle"],
  ["froschkrieger", "FROSCH-KRIEGER", "Amphibie", "jungle"],
  ["dschungelpapagei", "KREISCH-PAPAGEI", "Vogel", "jungle"],
  ["moosgolem", "MOOS-GOLEM", "Golem", "jungle"],
  ["dschungeljaguar", "SMARAGD-JAGUAR", "Bestie", "jungle"],
  ["geiferblume", "GEIFER-BLUME", "Pflanze", "jungle"],
  ["tikimaske", "TIKI-MASKE", "Fluch", "jungle"],
  ["dornenfuessler", "DORNEN-FÜSSLER", "Insekt", "jungle"],
  ["rankenaffe", "RANKEN-AFFE", "Bestie", "jungle"],
  ["smaragdmotte", "SMARAGD-MOTTE", "Insekt", "jungle"],  // ---- Welle 11: Smaragd-Dschungel (ersetzt 10 alte) ----
  ["rankentreant", "RANKEN-TREANT", "Pflanze", "jungle"],
  ["ringelkobra", "RINGEL-KOBRA", "Schlange", "jungle"],
  ["moosvogelspinne", "MOOS-SPINNE", "Spinne", "jungle"],
  ["jadegolem", "JADE-GOLEM", "Golem", "jungle"],
  ["schleimhydra", "SCHLEIM-HYDRA", "Schleim", "jungle"],
  ["moosguerteltier", "MOOS-GÜRTELTIER", "Bestie", "jungle"],
  ["tukan", "TUKAN", "Vogel", "jungle"],
  ["pilzriese", "PILZ-RIESE", "Pilz", "jungle"],
  ["blattschrecke", "BLATT-SCHRECKE", "Insekt", "jungle"],
  ["sumpfalligator", "SUMPF-ALLIGATOR", "Echse", "jungle"],  // ---- Welle 12: Frostgipfel (ersetzt 17 alte) ----
  ["frostgolem", "FROST-GOLEM", "Golem", "frost"],
  ["schneeleopard", "SÄBEL-LEOPARD", "Bestie", "frost"],
  ["eiswidder", "EIS-WIDDER", "Bestie", "frost"],
  ["schneeeule", "SCHNEE-EULE", "Vogel", "frost"],
  ["eisyeti", "YETI", "Bestie", "frost"],
  ["frostguerteltier", "FROST-PANZERTIER", "Bestie", "frost"],
  ["eishexe", "EIS-HEXE", "Geist", "frost"],
  ["frostwyvern", "FROST-WYVERN", "Drache", "frost"],
  ["eiskrabbe", "EIS-KRABBE", "Krabbe", "frost"],
  ["schneewolf", "SCHNEE-WOLF", "Bestie", "frost"],
  ["frostmammut", "FROST-MAMMUT", "Bestie", "frost"],
  ["eiskristallgeist", "KRISTALL-GEIST", "Elementar", "frost"],
  ["frostmantis", "FROST-MANTIS", "Insekt", "frost"],
  ["eisbock", "EIS-BOCK", "Bestie", "frost"],
  ["frostkroete", "FROST-KRÖTE", "Amphibie", "frost"],
  ["eistroll", "EIS-TROLL", "Riese", "frost"],
  ["schneeadler", "SCHNEE-ADLER", "Vogel", "frost"],
  ["eisschlange", "EIS-SCHLANGE", "Schlange", "frost"],
  ["frostspinne", "FROST-STACHLER", "Insekt", "frost"],
  ["frostrunengolem", "RUNEN-WÄCHTER", "Golem", "frost"],  // ---- Welle 13: Leere-Nebel (ersetzt 10 alte) ----
  ["laternengeist", "LATERNEN-GEIST", "Geist", "void"],
  ["schattenpanther", "SCHATTEN-PANTHER", "Bestie", "void"],
  ["vielauge", "VIEL-AUGE", "Auge", "void"],
  ["nebelstier", "NEBEL-STIER", "Bestie", "void"],
  ["nachtmotte", "NACHT-MOTTE", "Insekt", "void"],
  ["schattenschleim", "SCHATTEN-SCHLEIM", "Schleim", "void"],
  ["nebelritter", "NEBEL-RITTER", "Untoter", "void"],
  ["nebelqualle", "NEBEL-QUALLE", "Qualle", "void"],
  ["nachtrabe", "NACHT-RABE", "Vogel", "void"],
  ["runengargoyle", "RUNEN-GARGOYLE", "Golem", "void"],  // ---- Welle 14: gemischt (ersetzt die 4 Klassiker) ----
  ["samuraikatze", "SAMURAI-KATZE", "Krieger", "ember"],
  ["punkskelett", "PUNK-SKELETT", "Untoter", "ember"],
  ["sternenhirsch", "STERNEN-HIRSCH", "Bestie", "void"],
  ["laternenfisch", "LATERNEN-FISCH", "Bestie", "void"],
  ["neonchamaeleon", "NEON-CHAMÄLEON", "Echse", "jungle"],
  ["jaguarkrieger", "JAGUAR-KRIEGER", "Krieger", "jungle"],
  ["tiefseekrake", "TIEFSEE-KRAKE", "Krake", "scrap"],
  ["arcadeautomat", "SPIELAUTOMAT", "Maschine", "scrap"],
  ["messingeule", "MESSING-EULE", "Maschine", "scrap"],
  ["origamidrache", "ORIGAMI-DRACHE", "Drache", "frost"],
];

const BOSSES = [
  { id: "slime-titan", name: "MOOS-TITAN",    type: "Dschungelboss", img: "boss-titan", attack: "WURZEL-SCHLAG", attackEveryMs: 7600, telegraphMs: 2300, interruptHits: 6,  reward: { kind: "weapon", id: "vine" } },
  { id: "storm-ghost", name: "STURM-PHANTOM", type: "Gewitterboss",  img: "boss-storm", attack: "BLITZ-STURM",   attackEveryMs: 7000, telegraphMs: 2200, interruptHits: 8,  reward: { kind: "pet", id: "spark" } },
  { id: "dragon-queen",name: "GLUT-KÖNIGIN",  type: "Drachenboss",   img: "boss-queen", attack: "METEOR-ATEM",   attackEveryMs: 6400, telegraphMs: 2100, interruptHits: 10, reward: { kind: "armor", id: "ember" } },
  { id: "xeno-hunter", name: "XENO-JÄGER",    type: "Leereboss",     img: "boss-xeno",  attack: "SÄURE-SPRUNG",  attackEveryMs: 5800, telegraphMs: 2000, interruptHits: 12, reward: { kind: "weapon", id: "xenoschlund" } },
  // Zweite Runde (Stufe 25–40), danach geht es wieder von vorne los
  { id: "spore-colossus", name: "SPOREN-KOLOSS", type: "Dschungelboss", img: "boss-sporen",  attack: "SPOREN-WOLKE",  attackEveryMs: 5600, telegraphMs: 2000, interruptHits: 13, reward: { kind: "weapon", id: "bluetenranke" } },
  { id: "drill-worm",     name: "BOHR-WURM",     type: "Maschinenboss", img: "boss-bohrwurm", attack: "TUNNEL-BOHRER", attackEveryMs: 5400, telegraphMs: 1950, interruptHits: 14, reward: { kind: "pet", id: "kerberos" } },
  { id: "magma-golem",    name: "MAGMA-GOLEM",   type: "Glutboss",      img: "boss-magma",   attack: "LAVA-FAUST",    attackEveryMs: 5200, telegraphMs: 1900, interruptHits: 15, reward: { kind: "weapon", id: "lavawerfer" } },
  { id: "rust-colossus",  name: "ROST-KOLOSS",   type: "Schrottboss",   img: "boss-rost",    attack: "GREIF-ZANGE",   attackEveryMs: 5000, telegraphMs: 1850, interruptHits: 16, reward: { kind: "weapon", id: "dampfkanone" } },
  // Dritte Welle (Stufe 45–165): passend zur Welt der Stufe, jeder etwas härter, Belohnung Gems
  { id: "sporenaltvater", name: "SPOREN-ALTVATER", type: "Dschungelboss", img: "boss-sporenaltvater", attack: "PILZ-REGEN", attackEveryMs: 6000, telegraphMs: 2400, interruptHits: 10, reward: { kind: "gems", amount: 55 } },
  { id: "frostlich", name: "FROST-LICH", type: "Frostboss", img: "boss-frostlich", attack: "SEELEN-FROST", attackEveryMs: 5940, telegraphMs: 2390, interruptHits: 10, reward: { kind: "gems", amount: 60 } },
  { id: "vulkangolem", name: "VULKAN-GOLEM", type: "Glutboss", img: "boss-vulkangolem", attack: "ERUPTION", attackEveryMs: 5880, telegraphMs: 2380, interruptHits: 10, reward: { kind: "gems", amount: 65 } },
  { id: "auge-der-leere", name: "AUGE DER LEERE", type: "Leereboss", img: "boss-auge-der-leere", attack: "LEERE-BLICK", attackEveryMs: 5820, telegraphMs: 2370, interruptHits: 11, reward: { kind: "gems", amount: 70 } },
  { id: "sumpfkrokodil", name: "SUMPF-KROKODIL", type: "Dschungelboss", img: "boss-sumpfkrokodil", attack: "TODESROLLE", attackEveryMs: 5760, telegraphMs: 2360, interruptHits: 11, reward: { kind: "gems", amount: 75 } },
  { id: "kristallpaladin", name: "KRISTALL-PALADIN", type: "Frostboss", img: "boss-kristallpaladin", attack: "KRISTALL-LANZE", attackEveryMs: 5700, telegraphMs: 2350, interruptHits: 11, reward: { kind: "gems", amount: 80 } },
  { id: "hoellenritter", name: "HÖLLEN-RITTER", type: "Glutboss", img: "boss-hoellenritter", attack: "FLAMMEN-KLINGE", attackEveryMs: 5640, telegraphMs: 2340, interruptHits: 12, reward: { kind: "gems", amount: 85 } },
  { id: "spinnenmatriarchin", name: "SPINNEN-MATRIARCHIN", type: "Leereboss", img: "boss-spinnenmatriarchin", attack: "NETZ-FALLE", attackEveryMs: 5580, telegraphMs: 2330, interruptHits: 12, reward: { kind: "gems", amount: 90 } },
  { id: "koenigsmantis", name: "KÖNIGS-MANTIS", type: "Dschungelboss", img: "boss-koenigsmantis", attack: "SENSEN-HIEB", attackEveryMs: 5520, telegraphMs: 2320, interruptHits: 12, reward: { kind: "gems", amount: 95 } },
  { id: "eistitan", name: "EIS-TITAN", type: "Frostboss", img: "boss-eistitan", attack: "LAWINEN-SCHLAG", attackEveryMs: 5460, telegraphMs: 2310, interruptHits: 13, reward: { kind: "gems", amount: 100 } },
  { id: "dampfkathedrale", name: "DAMPF-KATHEDRALE", type: "Glutboss", img: "boss-dampfkathedrale", attack: "DAMPF-HAMMER", attackEveryMs: 5400, telegraphMs: 2300, interruptHits: 13, reward: { kind: "gems", amount: 105 } },
  { id: "fleischkoloss", name: "FLEISCH-KOLOSS", type: "Leereboss", img: "boss-fleischkoloss", attack: "SÄURE-GALLE", attackEveryMs: 5340, telegraphMs: 2290, interruptHits: 13, reward: { kind: "gems", amount: 110 } },
  { id: "ruinenwaechter", name: "RUINEN-WÄCHTER", type: "Dschungelboss", img: "boss-ruinenwaechter", attack: "STEIN-BEBEN", attackEveryMs: 5280, telegraphMs: 2280, interruptHits: 14, reward: { kind: "gems", amount: 115 } },
  { id: "sturmkoloss", name: "STURM-KOLOSS", type: "Frostboss", img: "boss-sturmkoloss", attack: "DONNER-FAUST", attackEveryMs: 5220, telegraphMs: 2270, interruptHits: 14, reward: { kind: "gems", amount: 120 } },
  { id: "messingkoloss", name: "MESSING-KOLOSS", type: "Glutboss", img: "boss-messingkoloss", attack: "KESSEL-DRUCK", attackEveryMs: 5160, telegraphMs: 2260, interruptHits: 14, reward: { kind: "gems", amount: 125 } },
  { id: "kettensensenmann", name: "KETTEN-SENSENMANN", type: "Leereboss", img: "boss-kettensensenmann", attack: "SEELEN-KETTE", attackEveryMs: 5100, telegraphMs: 2250, interruptHits: 15, reward: { kind: "gems", amount: 130 } },
  { id: "chimaera", name: "CHIMÄRA", type: "Dschungelboss", img: "boss-chimaera", attack: "DREIFACH-BISS", attackEveryMs: 5040, telegraphMs: 2240, interruptHits: 15, reward: { kind: "gems", amount: 135 } },
  { id: "knochendrache", name: "KNOCHEN-DRACHE", type: "Frostboss", img: "boss-knochendrache", attack: "KNOCHEN-ATEM", attackEveryMs: 4980, telegraphMs: 2230, interruptHits: 15, reward: { kind: "gems", amount: 140 } },
  { id: "schrottkrabbe", name: "SCHROTT-KRABBE", type: "Glutboss", img: "boss-schrottkrabbe", attack: "SCHEREN-ZANGE", attackEveryMs: 4920, telegraphMs: 2220, interruptHits: 16, reward: { kind: "gems", amount: 145 } },
  { id: "nachtgargoyle", name: "NACHT-GARGOYLE", type: "Leereboss", img: "boss-nachtgargoyle", attack: "STURZFLUG", attackEveryMs: 4860, telegraphMs: 2210, interruptHits: 16, reward: { kind: "gems", amount: 150 } },
  { id: "hydra", name: "HYDRA", type: "Dschungelboss", img: "boss-hydra", attack: "GIFT-SALVE", attackEveryMs: 4800, telegraphMs: 2200, interruptHits: 16, reward: { kind: "gems", amount: 155 } },
  { id: "bohrschlange", name: "BOHR-SCHLANGE", type: "Frostboss", img: "boss-bohrschlange", attack: "SPIRAL-BOHRER", attackEveryMs: 4740, telegraphMs: 2190, interruptHits: 17, reward: { kind: "gems", amount: 160 } },
  { id: "kriegsmech", name: "KRIEGS-MECH", type: "Glutboss", img: "boss-kriegsmech", attack: "RAKETEN-HAGEL", attackEveryMs: 4680, telegraphMs: 2180, interruptHits: 17, reward: { kind: "gems", amount: 165 } },
  { id: "gefallenerengel", name: "GEFALLENER ENGEL", type: "Leereboss", img: "boss-gefallenerengel", attack: "HEILIGES FEUER", attackEveryMs: 4620, telegraphMs: 2170, interruptHits: 17, reward: { kind: "gems", amount: 170 } },
  { id: "minotaurusfuerst", name: "MINOTAURUS-FÜRST", type: "Dschungelboss", img: "boss-minotaurusfuerst", attack: "AXT-WIRBEL", attackEveryMs: 4560, telegraphMs: 2160, interruptHits: 18, reward: { kind: "gems", amount: 175 } },
  // ---- Welle 4 ----
  { id: "dreikopfdrache", name: "DREIKOPF-DRACHE", type: "", img: "boss-dreikopfdrache", attack: "FEUER-TRIAS", attackEveryMs: 4500, telegraphMs: 2150, interruptHits: 18, reward: { kind: "gems", amount: 180 } },
  { id: "dampftitan", name: "DAMPF-TITAN", type: "", img: "boss-dampftitan", attack: "DAMPFHAMMER", attackEveryMs: 4480, telegraphMs: 2150, interruptHits: 19, reward: { kind: "gems", amount: 180 } },
  { id: "sternenkrake", name: "STERNEN-KRAKE", type: "", img: "boss-sternenkrake", attack: "KOSMOS-GRIFF", attackEveryMs: 4460, telegraphMs: 2140, interruptHits: 19, reward: { kind: "gems", amount: 185 } },
  { id: "anubis", name: "ANUBIS", type: "", img: "boss-anubis", attack: "TOTENGERICHT", attackEveryMs: 4440, telegraphMs: 2140, interruptHits: 19, reward: { kind: "gems", amount: 185 } },
  { id: "urwaldriese", name: "URWALD-RIESE", type: "", img: "boss-urwaldriese", attack: "DORNEN-GRIFF", attackEveryMs: 4420, telegraphMs: 2130, interruptHits: 20, reward: { kind: "gems", amount: 190 } },
  { id: "krakenkapitaen", name: "KRAKEN-KAPITÄN", type: "", img: "boss-krakenkapitaen", attack: "ENTERHAKEN", attackEveryMs: 4400, telegraphMs: 2130, interruptHits: 20, reward: { kind: "gems", amount: 190 } },
  { id: "frostmech", name: "FROST-MECH", type: "", img: "boss-frostmech", attack: "EIS-SALVE", attackEveryMs: 4380, telegraphMs: 2120, interruptHits: 20, reward: { kind: "gems", amount: 195 } },
  { id: "daemonenfuerst", name: "DÄMONEN-FÜRST", type: "", img: "boss-daemonenfuerst", attack: "HÖLLENSCHWINGE", attackEveryMs: 4360, telegraphMs: 2120, interruptHits: 21, reward: { kind: "gems", amount: 195 } },
  { id: "seuchenspinne", name: "SEUCHEN-SPINNE", type: "", img: "boss-seuchenspinne", attack: "GIFT-NETZ", attackEveryMs: 4340, telegraphMs: 2110, interruptHits: 21, reward: { kind: "gems", amount: 200 } },
  { id: "sonnenseraph", name: "SONNEN-SERAPH", type: "", img: "boss-sonnenseraph", attack: "SONNENSTRAHL", attackEveryMs: 4320, telegraphMs: 2100, interruptHits: 22, reward: { kind: "gems", amount: 200 } },
];

// Welten wechseln alle 5 Stufen; dieselben Bilder werden per Farbfilter umgefärbt
const BIOMES = [
  { id: "jungle", name: "SMARAGD-DSCHUNGEL", bg: "bg", sceneFilter: "none", monsterFilter: "none", grassFilter: "brightness(1.4) saturate(0.8)", particle: "leaf", tone: 440,
    monsterNames: [], monsters: [] },   // nur noch neue Gegner (Klassiker gibt es hier nicht mehr)
  { id: "frost", name: "FROSTGIPFEL", bg: "bg", sceneFilter: "hue-rotate(150deg) saturate(0.65) brightness(1.12)", monsterFilter: "hue-rotate(150deg) saturate(0.9)", grassFilter: "hue-rotate(60deg) saturate(0.3) brightness(1.7)", particle: "snow", tone: 523,
    monsterNames: [], monsters: [] },   // Klassiker entfernt
  { id: "ember", name: "GLUTWÜSTE", bg: "bg-lavaschmiede", fg: "fg-lava", sceneFilter: "none", monsterFilter: "hue-rotate(-90deg) saturate(1.3)", grassFilter: "brightness(0.35) sepia(1) hue-rotate(-25deg) saturate(2.2)", particle: "ember", tone: 330,
    monsterNames: [], monsters: ["rostkaefer", "schrottbot"] },
  { id: "void", name: "LEERE-NEBEL", bg: "bg-pilztempel", fg: "fg-pilztempel", sceneFilter: "none", monsterFilter: "hue-rotate(230deg) saturate(1.4)", grassFilter: "hue-rotate(10deg) saturate(0.9) brightness(0.8)", particle: "spark", tone: 262,
    monsterNames: [], monsters: ["drohne"] },
  { id: "scrap", name: "SCHROTTWERK", bg: "bg-fabrik", fg: "fg-schrott", sceneFilter: "none", monsterFilter: "none", grassFilter: "sepia(0.7) saturate(0.6) brightness(0.75)", particle: "ember", tone: 294,
    monsterNames: [], monsters: [] },
  { id: "desert", name: "WÜSTENRUINEN", bg: "bg-wuestenruinen", fg: "fg-wueste", sceneFilter: "none", monsterFilter: "none", grassFilter: "sepia(0.9) saturate(1.3) hue-rotate(-10deg) brightness(1.05)", particle: "sand", tone: 349,
    monsterNames: [], monsters: [] },
];
/** Gegner, die in eine der neuen Welten umziehen (Technik → Schrottwerk, Wüstenwesen → Wüstenruinen) */
const MOVE_TO = {
  scrap: ["bombenbot", "ringdrohne", "klingendroide", "waechterkugel", "minisonde", "laeufermech", "schrottbot", "rostkaefer",
          "eisenkeiler", "kanonenkrabbe", "krabbelmech", "uhrwerkeule", "uhrwerkspinne", "drohne"],
  desert: ["kaktusbeisser", "lavaskorpion", "minotaurus", "schildkrieger", "felsbrocken", "knochenkaefer",
           "steingargoyle", "sonnenauge", "schaedelkrieger", "runengolem", "flammenstier", "knochenspinne"],
};
// Erweiterte Gegner in MONSTERS eintragen und gleichmäßig in die Liste ihrer Welt mischen
for (const [id, name, type, biome] of EXTRA_MONSTERS) {
  MONSTERS[id] = { type, img: "mon-" + id, name };
  BIOMES.find((b) => b.id === biome).monsters.push(id);
}
for (const [target, ids] of Object.entries(MOVE_TO)) {
  for (const id of ids) {
    if (!MONSTERS[id]) continue;
    for (const b of BIOMES) b.monsters = b.monsters.filter((x) => x !== id);
    BIOMES.find((b) => b.id === target).monsters.push(id);
  }
}

const UPGRADES = [
  { kind: "dmg",     key: "dmgLvl",     icon: "▲", iconClass: "ic-crit",  title: "Schaden",
    desc: (l) => `${fmt(tapDamage(l))} → ${fmt(tapDamage(l + 1))} pro Treffer` },
  { kind: "crit",    key: "critLvl",    icon: "✦", iconClass: "ic-gold",  title: "Krit-Chance",
    desc: (l) => `${critChance(l)}% → ${critChance(l + 1)}% kritisch` },
  { kind: "critDmg", key: "critDmgLvl", icon: "◆", iconClass: "ic-magic", title: "Krit-Schaden",
    desc: (l) => `${critMult(l).toFixed(2)}× → ${critMult(l + 1).toFixed(2)}× Schaden` },
];

const expGoal = (base, factor) => (tier) => Math.ceil(base * factor ** tier);
const ACHIEVEMENTS = [
  { id: "kills",   name: "MONSTERJÄGER", icon: "✦", tiers: 200, value: (s) => s.totalKills,      goal: expGoal(1, 1.12),   label: (g) => `Besiege ${fmt(g)} Monster` },
  { id: "stage",   name: "ENTDECKER",    icon: "▲", tiers: 200, value: (s) => s.maxStage,        goal: (t) => 2 + t * 2,   label: (g) => `Erreiche Stufe ${g}` },
  { id: "bosses",  name: "BOSSBRECHER",  icon: "♛", tiers: 200, value: (s) => s.bossesDefeated,  goal: (t) => t + 1,       label: (g) => `Besiege ${g} Bosse` },
  { id: "damage",  name: "ZERSTÖRER",    icon: "◆", tiers: 200, value: (s) => s.totalDamage,     goal: expGoal(100, 1.18), label: (g) => `Verursache ${fmt(g)} Schaden` },
  { id: "gold",    name: "SCHATZJÄGER",  icon: "●", tiers: 200, value: (s) => s.totalGoldEarned, goal: expGoal(50, 1.18),  label: (g) => `Verdiene ${fmt(g)} Gold` },
];
const ACHIEVEMENT_TOTAL = ACHIEVEMENTS.reduce((n, a) => n + a.tiers, 0);
const tierGemReward = (tier) => 1 + Math.floor(tier / 5);

const SKINS = [
  { id: "hero-shadow",    kind: "hero",   name: "Schatten-Agent", price: 2500, currency: "gold", filter: "grayscale(0.6) brightness(0.8) contrast(1.2)" },
  { id: "hero-solar",     kind: "hero",   name: "Solar-Ritter",   price: 30,   currency: "gems", filter: "sepia(0.5) saturate(1.8) hue-rotate(-15deg) brightness(1.1)" },
  { id: "hero-neon",      kind: "hero",   name: "Neon-Phantom",   price: 60,   currency: "gems", filter: "hue-rotate(250deg) saturate(1.6) brightness(1.1)" },
  { id: "weapon-gold",    kind: "weapon", name: "Goldglanz",      price: 4000, currency: "gold", tone: "var(--gold)" },
  { id: "weapon-crimson", kind: "weapon", name: "Blutmond",       price: 25,   currency: "gems", tone: "var(--crit)" },
  { id: "weapon-astral",  kind: "weapon", name: "Astral-Glühen",  price: 50,   currency: "gems", tone: "var(--magic)" },
  { id: "pet-ghost",      kind: "pet",    name: "Geisterhauch",   price: 1500, currency: "gold", filter: "opacity(0.75) brightness(1.3) saturate(0.4)" },
  { id: "pet-rainbow",    kind: "pet",    name: "Regenbogen",     price: 40,   currency: "gems", filter: "hue-rotate(120deg) saturate(1.8)" },
  // Nur im Battle Pass (nicht kaufbar)
  { id: "hero-frost",   kind: "hero",   name: "Frostwächter",    pass: true, filter: "hue-rotate(160deg) saturate(1.3) brightness(1.1)" },
  { id: "pet-gold",     kind: "pet",    name: "Goldglanz",       pass: true, filter: "sepia(1) saturate(3) hue-rotate(-10deg) brightness(1.1)" },
  { id: "weapon-toxic", kind: "weapon", name: "Giftgrün",        pass: true, tone: "var(--hp)" },
  { id: "hero-crimson", kind: "hero",   name: "Blutfürst",       pass: true, filter: "hue-rotate(-40deg) saturate(1.8) contrast(1.1)" },
  { id: "pet-void",     kind: "pet",    name: "Leerenseele",     pass: true, filter: "invert(0.85) hue-rotate(180deg) saturate(1.5)" },
  { id: "hero-gold",    kind: "hero",   name: "Goldene Legende", pass: true, filter: "sepia(0.9) saturate(2.6) hue-rotate(-12deg) brightness(1.15) contrast(1.1)" },
];
// Reiter im Skin-Shop -> Speicherplatz. Pet 1 und Pet 2 haben je einen eigenen Skin (gleiche Pet-Skins).
const SKIN_SLOT = { hero: "heroSkin", weapon: "weaponSkin", pet: "petSkin", pet2: "pet2Skin" };
const skinKind = (tab) => (tab === "pet2" ? "pet" : tab);

// Online-Rangliste (Supabase). Der Schlüssel ist öffentlich und darf im Spiel stehen;
// die Datenbank erlaubt damit nur die geprüften Funktionen submit_score, get_top und get_rank.
const ONLINE = {
  url: "https://hkkdukxogzzafrosercd.supabase.co",
  key: "sb_publishable_OiPAqMuNXvZaOYwuWualEg_NSS3EuMM",
  submitEveryMs: 60000,
};
const CHEST_ODDS = [
  { rarity: "green", chance: 60 }, { rarity: "blue", chance: 28 },
  { rarity: "red", chance: 10 },   { rarity: "orange", chance: 2 },
];
const CHEST_DUPLICATE_GEMS = { green: 5, blue: 15, red: 40, orange: 100 };
// Bosse: jedes Mal zufällige Beute – meist ein Teil (bessere Chancen als Truhen), manchmal Gems
const BOSS_ODDS = [
  { rarity: "green", chance: 20 }, { rarity: "blue", chance: 40 },
  { rarity: "red", chance: 28 },   { rarity: "orange", chance: 12 },
];
const BOSS_GEM_CHANCE = 0.2;
const DAILY_GIFTS = [5, 8, 10, 12, 15, 20, 30];  // Gems für Tag 1–7

/* ---- Battle Pass: Saisons à 4 Wochen, 50 Stufen, Gratis- und Premium-Reihe ---- */
const PASS = {
  epoch: Date.UTC(2026, 11, 13),   // Start Saison 1 (UTC) – gleicher Wert in passSeason()
  seasonDays: 28,
  levels: 50,
  xpPerLevel: 1000,
  premiumGems: 300,
  // XP: Kill durch eigenen Tipp, Kill durch Auto-Schaden/Pets (AFK), Boss zufällig min–max
  xp: { tapKill: 3, afkKill: 1, bossMin: 25, bossMax: 40 },
  offlineXpMax: 1500,               // höchstens so viel XP für Kills während man weg war
};
// Wochenaufgaben (neu jede Saisonwoche)
const PASS_QUESTS = [
  { id: "kills",  name: "1.500 Gegner besiegen", goal: 1500, xp: 1200 },
  { id: "bosses", name: "20 Bosse besiegen",     goal: 20,   xp: 1200 },
  { id: "taps",   name: "3.000 Treffer landen",  goal: 3000, xp: 1200 },
  { id: "chests", name: "10 Truhen öffnen",      goal: 10,   xp: 1200 },
  { id: "gifts",  name: "5 Tagesgeschenke holen", goal: 5,   xp: 1200 },
];
const PASS_SKIN_FREE = { 25: "hero-frost" };
const PASS_SKIN_PREMIUM = { 10: "pet-gold", 20: "weapon-toxic", 30: "hero-crimson", 40: "pet-void", 50: "hero-gold" };
/** Belohnung einer Pass-Stufe (gold = so viele Gegner-Kills auf der Höchststufe) */
// Waffen je Saison: Stufe -> Waffen-ID
// Teile je Saison: Stufe -> "art:id" (Waffe oder Rüstung)
const PASS_ITEMS = {
  1: { free: { 4: "armor:jadekrieger", 8: "weapon:helixgewehr", 14: "armor:waldtreant", 18: "weapon:sonnenlanze", 24: "armor:dampftaucher", 28: "weapon:frostkanone", 34: "armor:knochenkrieger", 38: "weapon:donnerschrot", 44: "armor:mondritter", 48: "weapon:goldgatling" },
       prem: { 2: "armor:nachtninja", 3: "weapon:singularitaet", 7: "weapon:biostachler", 9: "armor:frostkristall", 12: "armor:klingenmantis2", 13: "weapon:blitzgreifer", 17: "weapon:schattenkanone", 19: "armor:schattensamurai", 22: "armor:drachenschuppe2", 23: "weapon:fusionswerfer", 27: "weapon:feuergatling", 29: "armor:magmafuerst", 32: "armor:goldritter", 33: "weapon:leereklinge", 37: "weapon:amethystkarabiner", 39: "armor:seraphritter", 42: "armor:prismaritter", 43: "weapon:sturmminigun", 47: "weapon:infernorohr", 49: "armor:koenigsritter" } },
};
function passReward(level, premium, season = passSeason()) {
  const item = PASS_ITEMS[season]?.[premium ? "prem" : "free"]?.[level];
  if (item) { const [kind, id] = item.split(":"); return { item: { kind, id } }; }
  if (!premium) {
    if (PASS_SKIN_FREE[level]) return { skin: PASS_SKIN_FREE[level] };
    if (level % 10 === 0) return { gems: 25, chests: 2 };
    if (level % 5 === 0) return { chests: 1 };
    if (level % 2 === 0) return { gems: 5 };
    return { gold: 20 };
  }
  if (PASS_SKIN_PREMIUM[level]) return { skin: PASS_SKIN_PREMIUM[level] };
  if (level % 25 === 15 || level === 45 || level === 5 || level === 35) return { legend: 1 };
  if (level % 5 === 0) return { chests: 3 };
  if (level % 2 === 0) return { gems: 15 };
  return { gold: 60 };
}
const DAILY_QUESTS = [
  { id: "taps",   name: "100 Treffer landen",  goal: 100, gems: 10 },
  { id: "kills",  name: "25 Monster besiegen", goal: 25,  gems: 15 },
  { id: "bosses", name: "Einen Boss besiegen", goal: 1,   gems: 20 },
];
const WHEEL = [
  { label: "100 Gold", gold: 100, gems: 0,  chests: 0 },
  { label: "10 Gems",  gold: 0,   gems: 10, chests: 0 },
  { label: "1 Truhe",  gold: 0,   gems: 0,  chests: 1 },
  { label: "500 Gold", gold: 500, gems: 0,  chests: 0 },
  { label: "25 Gems",  gold: 0,   gems: 25, chests: 0 },
  { label: "2 Truhen", gold: 0,   gems: 0,  chests: 2 },
];

/* =========================================================
   2. FORMELN
   ========================================================= */

const isBossStage = (stage) => stage % BOSS_EVERY === 0;
const isElite = (stage, kills) => !isBossStage(stage) && kills === KILLS_PER_STAGE - 1;
/** Jeder Boss gehört zu einer Welt; auf jeder Boss-Stufe kommt der nächste Boss dieser Welt */
const BOSS_WORLD = {
  jungle: ["slime-titan", "spore-colossus", "sporenaltvater", "sumpfkrokodil", "koenigsmantis", "hydra", "urwaldriese", "seuchenspinne"],
  frost: ["storm-ghost", "frostlich", "kristallpaladin", "eistitan", "sturmkoloss", "knochendrache", "krakenkapitaen", "frostmech"],
  ember: ["dragon-queen", "magma-golem", "vulkangolem", "hoellenritter", "dreikopfdrache", "daemonenfuerst"],
  void: ["xeno-hunter", "auge-der-leere", "spinnenmatriarchin", "fleischkoloss", "kettensensenmann", "nachtgargoyle", "sternenkrake"],
  scrap: ["rust-colossus", "bohrschlange", "dampfkathedrale", "messingkoloss", "schrottkrabbe", "kriegsmech", "dampftitan"],
  desert: ["drill-worm", "ruinenwaechter", "chimaera", "minotaurusfuerst", "gefallenerengel", "anubis", "sonnenseraph"],
};
const BOSS_TYPE = { jungle: "Dschungelboss", frost: "Frostboss", ember: "Glutboss", void: "Leereboss", scrap: "Schrottboss", desert: "Wüstenboss" };
const BOSSES_BY_WORLD = Object.fromEntries(Object.entries(BOSS_WORLD).map(([w, ids]) =>
  [w, ids.map((id) => BOSSES.find((b) => b.id === id)).filter(Boolean).map((b) => ((b.type = BOSS_TYPE[w]), b))]));
function bossFor(stage) {
  if (!isBossStage(stage)) return null;
  const n = stage / BOSS_EVERY - 1;                       // 0 = erster Boss
  const world = BIOMES[n % BIOMES.length].id, list = BOSSES_BY_WORLD[world];
  return list[Math.floor(n / BIOMES.length) % list.length];
}
/** Welcher normale Gegner gerade dran ist: wechselt mit jedem Kill durch die Liste der Welt */
function monsterFor(stage, kills) {
  const biome = biomeFor(stage), id = biome.monsters[((stage - 1) * KILLS_PER_STAGE + kills) % biome.monsters.length];
  const m = MONSTERS[id], classic = CLASSIC.indexOf(id);
  return { ...m, id, recolor: !m.name, name: m.name ?? biome.monsterNames[classic] };
}
const biomeFor = (stage) => BIOMES[Math.floor((stage - 1) / BOSS_EVERY) % BIOMES.length];

function monsterHp(stage, elite = false) {
  const base = Math.floor(12 * 1.35 ** (stage - 1));
  if (isBossStage(stage)) return base * 6;
  return elite ? Math.floor(base * ELITE_HP_MULT) : base;
}
function monsterGold(stage, elite = false) {
  const base = Math.floor(5 * 1.22 ** (stage - 1)) + 3;
  return base * (isBossStage(stage) ? 5 : elite ? 3 : 1);
}
const bossPenalty = (gold) => Math.min(gold, Math.max(5, Math.floor(gold * 0.08)));
const tapDamage = (lvl) => 4 + lvl * 2;
const critChance = (lvl) => Math.min(5 + lvl * 3, 75);
const critMult = (lvl) => 2 + lvl * 0.25;
const prestigeMult = (s) => 1 + (s.engagement?.prestige || 0) * PRESTIGE_BONUS;
const autoDps = (s) => s.autoLvl * 3 * prestigeMult(s);

function upgradeCost(kind, lvl) {
  switch (kind) {
    case "dmg":     return Math.floor(10 * 1.35 ** lvl);
    case "crit":    return Math.floor(40 * 1.9 ** lvl);
    case "critDmg": return Math.floor(80 * 1.95 ** lvl);
    case "auto":    return Math.floor(60 * 1.55 ** lvl);
  }
}

const weaponById = (id) => WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];
const armorById = (id) => ARMORS.find((a) => a.id === id) ?? ARMORS[0];
const petById = (id) => PETS.find((p) => p.id === id) ?? null;
const skinById = (id) => SKINS.find((k) => k.id === id) ?? null;

/* ---------- Sterne: Doppelte werten ein Teil auf (★1 bis ★5, je Stern +25 % auf alle Werte) ---------- */
const MAX_STARS = 5;
const STAR_BONUS = 0.25;
const OWNED_LIST = { weapon: "weapons", armor: "armors", pet: "pets" };
const ITEM_LIST = { weapon: WEAPONS, armor: ARMORS, pet: PETS };
const starsOf = (s, kind, id) => Math.max(1, Math.min(MAX_STARS, Math.floor(Number(s.stars?.[kind + ":" + id]) || 1)));
const starMult = (stars) => 1 + STAR_BONUS * (stars - 1);
const starText = (n) => "★".repeat(n) + "☆".repeat(MAX_STARS - n);
const isMaxed = (s, kind, id) => s[OWNED_LIST[kind]].includes(id) && starsOf(s, kind, id) >= MAX_STARS;
/** Ein Teil mit seinen Sternen verstärkt: Multiplikatoren wachsen um ihren Bonusanteil, Zuschläge wachsen direkt */
function withStars(s, kind, item) {
  if (!item) return item;
  const m = starMult(starsOf(s, kind, item.id));
  if (m === 1) return item;
  const grow = (v) => (v == null ? v : 1 + (v - 1) * m);
  const out = { ...item, goldMult: grow(item.goldMult), critAdd: item.critAdd && item.critAdd * m, critDmgAdd: item.critDmgAdd && item.critDmgAdd * m };
  if (kind === "weapon") out.dmgMult = item.dmgMult * m;
  else out.dmgMult = grow(item.dmgMult);
  if (kind === "pet") out.attackShare = item.attackShare * m;
  return out;
}
/** Teil geben: neu freischalten oder einen Stern dazu. Gibt { save, isNew, stars } zurück, oder null wenn schon ★5 */
function grantItem(s, kind, id) {
  const list = OWNED_LIST[kind];
  if (!s[list].includes(id)) return { save: { ...s, [list]: [...s[list], id] }, isNew: true, stars: 1 };
  const st = starsOf(s, kind, id);
  if (st >= MAX_STARS) return null;
  return { save: { ...s, stars: { ...(s.stars || {}), [kind + ":" + id]: st + 1 } }, isNew: false, stars: st + 1 };
}

/** Die ausgerüsteten Pets (0, 1 oder 2) – Platz 1 = s.pet, Platz 2 = s.pet2 – inklusive Sterne */
const equippedPets = (s) => [s.pet, s.pet2].map(petById).filter(Boolean).map((p) => withPetLevel(s, withStars(s, "pet", p)));

/* ---------- Set-Boni: Waffe + Rüstung aus demselben Thema ---------- */
const SETS = [
  { id: "frost",  name: "Frost",        bonus: { dmgMult: 1.25, critAdd: 10 },
    weapons: ["kryowerfer", "kryokarabiner", "frostkanone"],
    armors: ["frostritter", "gletscherpaladin", "eisandroid", "arktismech", "eiskristall", "frostherold", "frostkristall", "nordritter"] },
  { id: "glut",   name: "Glut & Feuer", bonus: { dmgMult: 1.3, critDmgAdd: 1 },
    weapons: ["gatling", "vulkangatling", "flammenwerfer", "phoenix", "lavaaxt", "glutkanone", "feuergatling", "infernorohr"],
    armors: ["ember", "lavakruste", "flammengarde", "phoenixruestung", "glutchampion", "magmafuerst"] },
  { id: "gift",   name: "Gift",         bonus: { goldMult: 1.4, dmgMult: 1.2 },
    weapons: ["toxinkanone", "toxinwerfer", "giftgatling", "biostachler"],
    armors: ["giftanzug", "toxikanzug", "giftschutz"] },
  { id: "leere",  name: "Leere & Schatten", bonus: { critAdd: 15, critDmgAdd: 1.5 },
    weapons: ["leeregewehr", "singularitaet", "leereklinge", "schattenkanone", "amethystkarabiner"],
    armors: ["leerefuerst", "leeremoench", "shadow", "schattenmoench", "schattenninja", "nachtninja", "schattensamurai", "amethyst", "violettgarde"] },
  { id: "gold",   name: "Gold",         bonus: { goldMult: 1.6 },
    weapons: ["goldtrichter", "goldgatling", "sonnenlanze"],
    armors: ["walkuere", "goldmech", "goldritter", "sonnenkoenig", "paladin", "koenigderkoenige"] },
  { id: "dampf",  name: "Dampf & Messing", bonus: { dmgMult: 1.25, goldMult: 1.25 },
    weapons: ["donnerbuechse", "kreissaege", "teslaklaue"],
    armors: ["dampfmech", "messingtaucher", "kupferkessel", "erfinder", "dampftaucher"] },
  { id: "drache", name: "Drachen",      bonus: { dmgMult: 1.35, critAdd: 10 },
    weapons: ["drachenpistole", "drachenfluegel"],
    armors: ["dragon", "drachenschuppe", "drachenschuppe2", "echsenmensch"] },
  { id: "knochen", name: "Knochen",     bonus: { critDmgAdd: 2 },
    weapons: ["knochenbuechse", "totenkopfkanone"],
    armors: ["knochenlord", "skelettkostuem", "totenkopfkoenig", "knochenkrieger"] },
  { id: "tiefsee", name: "Tiefsee",     bonus: { goldMult: 1.3, dmgMult: 1.2 },
    weapons: ["korallenharpune"],
    armors: ["taucher", "tiefseetaucher", "tiefseemech", "aqualaeufer"] },
  { id: "sturm",  name: "Sturm & Blitz", bonus: { dmgMult: 1.25, critAdd: 12 },
    weapons: ["shotgun", "donnerschrot", "blitzgreifer", "sturmkanone", "sturmminigun"],
    armors: ["sturmruestung", "sturmpanzer", "blitzlaeufer", "blitzpilot", "sturmflieger"] },
  { id: "dschungel", name: "Dschungel", bonus: { goldMult: 1.2, dmgMult: 1.15 },
    weapons: ["blaster"],
    armors: ["vest", "waldlaeufer", "druide", "laubtarnung", "waldtreant", "jadekrieger", "smaragd", "jadegeneral", "moorwaechter"] },
  { id: "cyber",  name: "Neon & Cyber", bonus: { dmgMult: 1.2, critAdd: 8 },
    weapons: ["cyberkarabiner", "photonenpistole", "railgewehr", "spulenblaster", "lasersniper", "pulsar", "helixgewehr", "plasmamoerser", "fusionswerfer"],
    armors: ["neon", "cyber", "neonninja", "neonlaeufer", "androidenhuelle", "azurmech", "plasmaritter", "weltraumpilot", "sternenpilot", "kosmos", "raketenanzug"] },
  { id: "wueste", name: "Wüste",        bonus: { goldMult: 1.3, critAdd: 8 },
    weapons: ["skarabaeus"],
    armors: ["pharao", "sandstein", "nomade", "grabwaechter", "wuestenwanderer"] },
];
const SET_OF = {};
for (const set of SETS) { for (const w of set.weapons) SET_OF["weapon:" + w] = set; for (const a of set.armors) SET_OF["armor:" + a] = set; }
const setOf = (kind, id) => SET_OF[kind + ":" + id] ?? null;
/** Aktives Set: Waffe und Rüstung gehören zum selben Set */
const activeSet = (s) => { const w = setOf("weapon", s.weapon); return w && w === setOf("armor", s.armor) ? w : null; };
function bonusText(b) {
  const p = [];
  if (b.dmgMult) p.push(`+${Math.round((b.dmgMult - 1) * 100)} % Schaden`);
  if (b.goldMult) p.push(`+${Math.round((b.goldMult - 1) * 100)} % Gold`);
  if (b.critAdd) p.push(`+${b.critAdd} % Krit`);
  if (b.critDmgAdd) p.push(`+${b.critDmgAdd}× Krit-Schaden`);
  return p.join(" · ");
}

/* ---------- Bestiarium: jeder besiegte Gegner/Boss wird eingetragen ---------- */
const DEX_GOLD_PER_ENTRY = 0.005;   // +0,5 % Gold pro entdecktem Eintrag
const DEX_MILESTONES = [
  { n: 10, gems: 20, chests: 0 }, { n: 25, gems: 40, chests: 1 }, { n: 50, gems: 75, chests: 2 },
  { n: 75, gems: 100, chests: 2 }, { n: 100, gems: 150, chests: 3 }, { n: 125, gems: 200, chests: 3 },
  { n: 150, gems: 250, chests: 4 }, { n: 175, gems: 300, chests: 4 }, { n: 200, gems: 500, chests: 5, legend: true },
];
const dexKey = (boss, monster) => (boss ? "b:" + boss.id : "m:" + monster.id);
/** Alle Einträge des Bestiariums (Gegner nach Welt, dann Bosse) – wird beim ersten Zugriff gebaut */
let DEX_CACHE = null;
const dexEntries = () => DEX_CACHE ??= [
  ...[...new Map(BIOMES.flatMap((b) => b.monsters.map((id) => [id, b.id]))).entries()].map(([id, group]) =>
    ({ key: "m:" + id, group, name: MONSTERS[id].name, img: MONSTERS[id].img })),
  ...BOSSES.map((b) => ({ key: "b:" + b.id, group: "boss", name: b.name, img: b.img })),
];
const dexCount = (s) => Object.keys(s.dex || {}).length;
const dexGoldMult = (s) => 1 + dexCount(s) * DEX_GOLD_PER_ENTRY;

/* ---------- Pet-Level: ausgerüstete Pets sammeln XP durch Kills ---------- */
const PET_MAX_LEVEL = 50;
const PET_XP = { kill: 1, boss: 10 };
const PET_LEVEL_BONUS = 0.05;       // +5 % Angriff pro Level
const petLevel = (s, id) => Math.min(PET_MAX_LEVEL, 1 + Math.floor(Math.sqrt((s.petXp?.[id] || 0) / 20)));
const petLevelXp = (lvl) => 20 * (lvl - 1) ** 2;   // Gesamt-XP, ab der ein Level erreicht ist
const withPetLevel = (s, p) => (p ? { ...p, attackShare: p.attackShare * (1 + PET_LEVEL_BONUS * (petLevel(s, p.id) - 1)) } : p);

/** Gesamtboni aus Waffe, Rüstung, beiden Pets und Prestige */
function bonuses(s) {
  const w = withStars(s, "weapon", weaponById(s.weapon)), a = withStars(s, "armor", armorById(s.armor)), pets = equippedPets(s), pm = prestigeMult(s);
  const prod = (key) => pets.reduce((m, p) => m * (p[key] ?? 1), 1);
  const sum = (key) => pets.reduce((n, p) => n + (p[key] ?? 0), 0);
  const set = activeSet(s)?.bonus ?? {};
  return {
    dmgMult: w.dmgMult * (a.dmgMult ?? 1) * prod("dmgMult") * pm * (set.dmgMult ?? 1),
    goldMult: (a.goldMult ?? 1) * prod("goldMult") * (w.goldMult ?? 1) * pm * (set.goldMult ?? 1) * dexGoldMult(s),
    critAdd: sum("critAdd") + (w.critAdd ?? 0) + (a.critAdd ?? 0) + (set.critAdd ?? 0),
    critDmgAdd: (a.critDmgAdd ?? 0) + (w.critDmgAdd ?? 0) + sum("critDmgAdd") + (set.critDmgAdd ?? 0),
  };
}
const petDamage = (s, p) =>
  p ? Math.max(1, Math.round(tapDamage(s.dmgLvl) * bonuses(s).dmgMult * withPetLevel(s, withStars(s, "pet", p)).attackShare)) : 0;

/** Zahlen kurz schreiben: 1.2K, 35M … */
function fmt(n) {
  n = Number(n);
  if (!Number.isFinite(n) || n < 0) return "0";
  if (n < 1000) return String(Math.floor(n));
  const units = ["K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
  if (n >= 1e36) return n.toExponential(1).replace("+", "");  // jenseits von Dc: 1.2e37
  let i = -1;
  while (n >= 1000 && i < units.length - 1) { n /= 1000; i++; }
  return (n < 10 ? n.toFixed(1) : n.toFixed(0)) + units[i];
}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/* ---------- Online-Rangliste ---------- */

/* Gesperrte Namen (Deutsch/Englisch). Vergleich nach Vereinfachung: klein, Umlaute aufgelöst,
   1337-Ziffern zu Buchstaben, doppelte Buchstaben zusammengezogen, Leer-/Sonderzeichen entfernt.
   Dieselbe Liste prüft auch der Server. */
const BAD_PARTS = ["arschloch", "arschgeige", "arschgesicht", "wichser", "wixer", "wichs", "hurensohn", "hurenkind",
  "fotze", "schlampe", "missgeburt", "mistgeburt", "spast", "schwuchtel", "nutte", "fick", "bastard", "drecksau",
  "kanake", "neger", "nigger", "nigga", "scheisse", "scheiss", "kacke", "pisser", "spacko", "behindert", "vollidiot",
  "hitler", "nazi", "siegheil", "fuck", "shit", "bitch", "cunt", "whore", "slut", "fagot", "retard", "asshole",
  "dickhead", "motherf", "pussy", "penis", "vagina", "porn", "dildo", "wanker", "twat", "bollocks"];
const BAD_WORDS = ["arsch", "hure", "sau", "depp", "idiot", "opfer", "mongo", "penner", "dick", "cock", "ass", "fag", "kkk", "sex"];
function simplifyName(t) {
  return String(t).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[0@4]/g, (c) => ({ 0: "o", "@": "a", 4: "a" })[c]).replace(/[1!]/g, "i").replace(/3/g, "e")
    .replace(/[5$]/g, "s").replace(/7/g, "t").replace(/[^a-z ]/g, "").replace(/(.)\1+/g, "$1");
}
const BAD_PARTS_S = BAD_PARTS.map(simplifyName), BAD_WORDS_S = BAD_WORDS.map(simplifyName);
const nameError = (m) => /vergeben/.test(m) ? "Dieser Name ist schon vergeben" : /erlaubt/.test(m) ? "Dieser Name ist nicht erlaubt" : String(m).slice(0, 60);
function nameProblem(name) {
  const n = String(name || "").trim();
  if (n.length < 2) return "Bitte mindestens 2 Zeichen eingeben";
  if (n.length > 16) return "Höchstens 16 Zeichen";
  if (!/^[\p{L}\p{N} _.!?-]+$/u.test(n)) return "Nur Buchstaben, Zahlen und _ . ! ? -";
  const simple = simplifyName(n), joined = simple.replace(/ /g, "");
  if (BAD_PARTS_S.some((w) => joined.includes(w)) || simple.split(" ").concat(joined).some((w) => BAD_WORDS_S.includes(w)))
    return "Dieser Name ist nicht erlaubt";
  return "";
}

/* ---------- Welt-Boss: gemeinsamer Boss aller Spieler (jede Woche neu) ---------- */
const WB_REWARD = {
  defeated: { gems: 150, chests: 3, legend: true },
  survived: { gems: 40, chests: 1, legend: false },
  top3Gems: 100,
};
const WB_MAX_TAPS_PER_S = 12;
const WB = {
  state: null, prev: null, pending: 0, lastFetch: 0, busy: false, error: "", taps: [],
  perHit: (s) => 1 + Math.floor(s.maxStage / 10),
  boss: (cycle) => BOSSES[BOSSES.length - 10 + ((cycle - 1) % 10)],
  /** Antwort prüfen: nur erwartete Felder und Typen übernehmen */
  clean(j) {
    if (!j || typeof j !== "object") return null;
    const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    return {
      cycle: Math.max(1, Math.floor(num(j.cycle))), current: Math.max(1, Math.floor(num(j.current))),
      maxHp: Math.max(1, num(j.max_hp)), damage: num(j.damage), defeated: j.defeated === true,
      endsAt: num(j.ends_at), participants: num(j.participants),
      top: (Array.isArray(j.top) ? j.top : []).slice(0, 10).map((r) => ({ name: String(r?.name ?? "?").slice(0, 16), points: num(r?.points) })),
      myPoints: num(j.my_points), myRank: Number.isInteger(j.my_rank) ? j.my_rank : null,
    };
  },
  async refresh() {
    if (!S.online || this.busy) return;
    this.busy = true;
    try {
      this.state = this.clean(await Online.rpc("world_boss_state", { p_player: S.online.id }));
      if (this.state?.current > 1) this.prev = this.clean(await Online.rpc("world_boss_state", { p_player: S.online.id, p_cycle: this.state.current - 1 }));
      this.lastFetch = Date.now(); this.error = "";
    } catch (e) { this.error = String(e.message || e).slice(0, 80); }
    this.busy = false;
    requestRender();
  },
  /** Gesammelte Treffer an den Server schicken (alle 4 s) */
  async flush() {
    if (!S.online || this.busy || this.pending <= 0) return;
    const n = this.pending; this.pending = 0; this.busy = true;
    try {
      this.state = this.clean(await Online.rpc("world_boss_hit", { p_player: S.online.id, p_secret: S.online.secret, p_hits: n }));
      this.lastFetch = Date.now(); this.error = "";
    } catch (e) {
      this.error = /Unbekannter Spieler/.test(e.message) ? "Erst nach deiner ersten Ranglisten-Meldung möglich (ca. 1 Minute)." : String(e.message || e).slice(0, 80);
    }
    this.busy = false;
    requestRender();
  },
  /** Wochen mit Beitrag, deren Belohnung abholbar ist (besiegt oder vorbei) */
  claimable(s) {
    return [this.prev, this.state].filter((st) => st && st.myPoints > 0 && !s.wbClaimed.includes(st.cycle) && (st.defeated || st.cycle < st.current));
  },
};

const Online = {
  top: null, rank: null, loading: false, error: "", lastSubmit: 0, lastFetch: 0,

  async rpc(fn, body) {
    const res = await fetch(`${ONLINE.url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: ONLINE.key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || `Fehler ${res.status}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  },

  /** Zufällige Spieler-ID + geheimer Schlüssel (bleiben im Spielstand, auch beim Export) */
  newIdentity(name) {
    const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");
    const id = crypto.randomUUID ? crypto.randomUUID()
      : hex(16).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-4$3-a$4-$5").slice(0, 36);
    return { id, secret: hex(24), name };
  },

  /** Was gemeldet wird: höchste Stufe, Schaden pro Sekunde ohne Tippen (Auto-Klinge + Pets), Sternenkerne */
  stats(s) {
    const pets = equippedPets(s).reduce((n, p) => n + tapDamage(s.dmgLvl) * bonuses(s).dmgMult * p.attackShare, 0);
    return { stage: s.maxStage, dps: Math.round(autoDps(s) + pets), prestige: engagement(s).prestige };
  },

  /** Name wurde offline gewählt und vom Server später abgelehnt (vergeben/gesperrt): neu wählen lassen */
  nameRejected(message) {
    if (!/Name/.test(message) || !S.online) return false;
    UI.nameNote = nameError(message);
    setState({ ...S, online: null });
    saveGame();
    return true;
  },

  async submit(force = false) {
    const me = S.online;
    if (!me || !navigator.onLine) return;
    if (!force && Date.now() - this.lastSubmit < ONLINE.submitEveryMs) return;
    this.lastSubmit = Date.now();
    const st = this.stats(S);
    try {
      await this.rpc("submit_score", { p_player: me.id, p_secret: me.secret, p_name: me.name,
        p_stage: st.stage, p_dps: st.dps, p_prestige: st.prestige });
      this.error = "";
    } catch (e) {
      if (this.nameRejected(String(e.message))) { requestRender(); return; }
      this.error = String(e.message || e).slice(0, 80);
    }
  },

  async refresh() {
    if (this.loading) return;
    this.loading = true; requestRender();
    try {
      if (S.online) await this.submit(true);
      const [top, rank] = await Promise.all([
        this.rpc("get_top", { p_limit: 50 }),
        S.online ? this.rpc("get_rank", { p_player: S.online.id }) : Promise.resolve(null),
      ]);
      // Antwort des Servers nie blind vertrauen: nur erwartete Felder und Typen übernehmen
      this.top = (Array.isArray(top) ? top : []).slice(0, 100).map((r) => ({
        name: String(r?.name ?? "?").slice(0, 16), max_stage: Number(r?.max_stage) || 0,
        dps: Number(r?.dps) || 0, prestige: Number(r?.prestige) || 0 }));
      this.rank = Number.isInteger(rank) ? rank : null; this.lastFetch = Date.now();
      if (!this.error) this.error = "";
    } catch (e) {
      this.error = navigator.onLine ? "Rangliste gerade nicht erreichbar" : "Keine Internetverbindung";
    }
    this.loading = false; requestRender();
  },
};

/* =========================================================
   3. SPIELSTAND
   ========================================================= */

function newGame() {
  return {
    gold: 0, stage: 1, kills: 0, hp: monsterHp(1),
    dmgLvl: 0, critLvl: 0, critDmgLvl: 0, autoLvl: 0,
    totalKills: 0, bossesDefeated: 0, totalGoldEarned: 0, totalDamage: 0, maxStage: 1,
    gems: 0, lastOnline: 0, achievementTiers: {}, cosmetics: [],
    heroSkin: "none", weaponSkin: "none", petSkin: "none", pet2Skin: "none", sound: true,
    weapons: ["blaster"], armors: ["vest"], pets: [],
    weapon: "blaster", armor: "vest", pet: null, pet2: null, farmBoss: null, stars: {}, online: null,
  };
}

/** Prüft einen geladenen Spielstand und repariert fehlende/kaputte Werte */
function sanitize(raw) {
  const d = newGame();
  if (!raw || typeof raw !== "object") return d;
  const s = { ...d, ...raw };
  const known = (list, ids) => (Array.isArray(ids) ? [...new Set(ids)].filter((id) => list.some((x) => x.id === id)) : []);
  s.stage = Math.max(1, Math.floor(Number(s.stage)) || 1);
  s.weapons = known(WEAPONS, s.weapons); if (!s.weapons.length) s.weapons = [...d.weapons];
  s.armors = known(ARMORS, s.armors);    if (!s.armors.length) s.armors = [...d.armors];
  s.pets = known(PETS, s.pets);
  if (!s.weapons.includes(s.weapon)) s.weapon = s.weapons[0];
  if (!s.armors.includes(s.armor)) s.armor = s.armors[0];
  if (s.pet && !s.pets.includes(s.pet)) s.pet = null;
  if (!s.pet2 || !s.pets.includes(s.pet2) || s.pet2 === s.pet) s.pet2 = null;
  if (!s.pet && s.pet2) { s.pet = s.pet2; s.pet2 = null; }
  // Bestiarium: nur bekannte Gegner/Bosse; Pet-XP: nur bekannte Pets
  const dex = {};
  if (s.dex && typeof s.dex === "object") for (const [k, v] of Object.entries(s.dex)) {
    const [t, id] = k.split(":");
    if ((t === "m" && MONSTERS[id]) || (t === "b" && BOSSES.some((b) => b.id === id))) dex[k] = Math.min(1e12, Math.max(1, Math.floor(Number(v)) || 1));
  }
  s.dex = dex;
  s.wbClaimed = Array.isArray(s.wbClaimed) ? [...new Set(s.wbClaimed)].filter((n) => Number.isInteger(n) && n > 0 && n < 1e6).slice(-60) : [];
  s.dexClaimed = Array.isArray(s.dexClaimed) ? [...new Set(s.dexClaimed)].filter((n) => DEX_MILESTONES.some((m) => m.n === n)) : [];
  const petXp = {};
  if (s.petXp && typeof s.petXp === "object") for (const [id, v] of Object.entries(s.petXp)) if (petById(id)) { const x = Number(v); petXp[id] = Number.isFinite(x) ? Math.min(petLevelXp(PET_MAX_LEVEL), Math.max(0, Math.floor(x))) : 0; }
  s.petXp = petXp;
  // Sterne: nur gültige Einträge (Teil vorhanden, 2–5)
  const stars = {};
  if (s.stars && typeof s.stars === "object") for (const [k, v] of Object.entries(s.stars)) {
    const [kind, id] = k.split(":"), n = Math.floor(Number(v));
    if (OWNED_LIST[kind] && s[OWNED_LIST[kind]].includes(id) && n >= 2) stars[k] = Math.min(MAX_STARS, n);
  }
  s.stars = stars;
  // Online-Konto: nur gültige Werte übernehmen
  const o = s.online;
  s.online = o && typeof o.id === "string" && /^[0-9a-f-]{36}$/i.test(o.id) && typeof o.secret === "string" && o.secret.length >= 20
    ? { id: o.id, secret: o.secret, name: String(o.name || "Spieler").slice(0, 16) } : null;
  // Farm-Modus nur gültig, wenn ein Boss vor uns liegt
  s.farmBoss = Number.isInteger(s.farmBoss) && isBossStage(s.farmBoss) && s.farmBoss > s.stage ? s.farmBoss : null;
  s.kills = Math.max(0, Math.min(KILLS_PER_STAGE - 1, Math.floor(Number(s.kills)) || 0));
  s.cosmetics = Array.isArray(s.cosmetics) ? s.cosmetics.filter((c) => typeof c === "string") : [];
  s.pass = passState(s);
  // Früher galt der Pet-Skin für beide Pets: alte Spielstände behalten das Aussehen
  if (raw.pet2Skin === undefined) s.pet2Skin = s.petSkin;
  for (const [tab, slot] of Object.entries(SKIN_SLOT)) {
    const k = skinById(s[slot]);
    if (s[slot] !== "none" && !(k && k.kind === skinKind(tab) && s.cosmetics.includes(k.id))) s[slot] = "none";
  }
  s.achievementTiers = s.achievementTiers && typeof s.achievementTiers === "object" ? s.achievementTiers : {};
  s.maxStage = Math.max(Number(s.maxStage) || 1, s.stage);
  for (const k of ["gems", "totalDamage", "lastOnline", "gold", "totalKills", "bossesDefeated", "totalGoldEarned",
                   "dmgLvl", "critLvl", "critDmgLvl", "autoLvl"]) s[k] = Number(s[k]) || 0;
  const maxHp = monsterHp(s.stage, isElite(s.stage, s.kills));
  s.hp = Number(s.hp) > 0 ? Math.min(Number(s.hp), maxHp) : maxHp;
  return s;
}

function loadGame() {
  const raw = localStorage.getItem(SAVE_KEY);
  return raw ? sanitize(JSON.parse(raw)) : null;
}
function saveGame() {
  if (!UI.loaded) return;   // nie einen leeren Stand über einen echten speichern
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...S, lastOnline: Date.now() }));
    UI.lastSave = Date.now();
  } catch {}
}

/** Bittet den Browser, den Speicher nicht automatisch zu löschen (klappt v. a. als Home-Bildschirm-App) */
async function requestPersistentStorage() {
  try {
    if (!navigator.storage?.persist) return;
    UI.storagePersisted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
    requestRender();
  } catch {}
}

/** Spielstand als Textdatei herunterladen */
function downloadBackup() {
  saveGame();
  const blob = new Blob([exportCode(S)], { type: "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `pixel-slay-backup-${new Date().toISOString().slice(0, 10)}.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
let saveTimer = 0;
function scheduleSave() {
  if (!saveTimer) saveTimer = setTimeout(() => { saveTimer = 0; saveGame(); }, 500);
}

function exportCode(s) {
  const bytes = new TextEncoder().encode(JSON.stringify(s));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}
function importCode(code) {
  const t = code.trim();
  const json = t.startsWith("{") ? t : new TextDecoder().decode(Uint8Array.from(atob(t), (c) => c.charCodeAt(0)));
  const data = JSON.parse(json);
  if (!data || typeof data !== "object" || !("stage" in data)) throw new Error("Kein Pixel-Slay-Spielstand");
  return sanitize(data);
}

/** Was Auto-Klinge und Pet erledigt haben, während das Spiel zu war */
function offlineEarnings(s, now) {
  if (!s.lastOnline) return null;
  const seconds = Math.min(MAX_OFFLINE_S, Math.floor((now - s.lastOnline) / 1000));
  if (seconds < 60) return null;
  const dps = autoDps(s) + equippedPets(s).reduce((n, p) => n + tapDamage(s.dmgLvl) * bonuses(s).dmgMult * p.attackShare, 0);
  const kills = Math.floor((dps * seconds) / monsterHp(s.stage));
  return { seconds, kills, gold: Math.floor(kills * monsterGold(s.stage) * bonuses(s).goldMult) };
}
function fmtDuration(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return h ? `${h} Std ${m} Min` : `${m} Min`;
}

/* =========================================================
   4. TÄGLICHES, TRUHEN, PRESTIGE, ERFOLGE, BEUTE
   ========================================================= */

const todayUTC = (t) => new Date(t).toISOString().slice(0, 10);
const nonNeg = (v) => Math.max(0, Math.floor(Number(v) || 0));

/** Tages-/Truhen-/Prestige-Daten; Tageszähler starten jeden UTC-Tag neu */
function engagement(s, now = Date.now()) {
  const e = s.engagement, day = todayUTC(now), same = e?.day === day;
  return {
    day,
    giftDay: typeof e?.giftDay === "string" ? e.giftDay : "",
    giftCount: nonNeg(e?.giftCount),
    wheelDay: typeof e?.wheelDay === "string" ? e.wheelDay : "",
    taps: same ? nonNeg(e?.taps) : 0,
    kills: same ? nonNeg(e?.kills) : 0,
    bosses: same ? nonNeg(e?.bosses) : 0,
    quests: same && Array.isArray(e?.quests) ? e.quests : [],
    chests: nonNeg(e?.chests),
    chestProgress: nonNeg(e?.chestProgress) % MONSTERS_PER_CHEST,
    prestige: nonNeg(e?.prestige),
  };
}

/** Battle-Pass-Zustand der laufenden Saison (neue Saison/Woche setzt zurück) */
// Funktionsdeklaration (wird vorgezogen), weil schon die Waffenliste beim Laden die Saison braucht
function passSeason(now = Date.now()) { return Math.max(1, Math.floor((now - Date.UTC(2026, 11, 13)) / (28 * 864e5)) + 1); }
const passSeasonEnd = (season) => PASS.epoch + season * PASS.seasonDays * 864e5;
const passWeek = (now = Date.now()) => Math.max(0, Math.floor((now - PASS.epoch) / (7 * 864e5)));
function passState(s, now = Date.now()) {
  const p = s.pass, season = passSeason(now), week = passWeek(now);
  const same = p?.season === season, sameWeek = same && p?.week === week;
  const lv = (a) => (Array.isArray(a) ? a.filter((n) => Number.isInteger(n) && n >= 1 && n <= PASS.levels) : []);
  const q = {};
  for (const x of PASS_QUESTS) q[x.id] = sameWeek ? nonNeg(p?.q?.[x.id]) : 0;
  return {
    season, week,
    xp: same ? Math.min(nonNeg(p?.xp), PASS.levels * PASS.xpPerLevel) : 0,
    premium: same && p?.premium === true,
    free: same ? lv(p?.free) : [], prem: same ? lv(p?.prem) : [],
    q, done: sameWeek && Array.isArray(p?.done) ? p.done.filter((id) => PASS_QUESTS.some((x) => x.id === id)) : [],
  };
}
const passLevel = (p) => Math.min(PASS.levels, Math.floor(p.xp / PASS.xpPerLevel));
/** Zähler für Wochenaufgaben + XP hinzufügen */
function passTrack(s, counter, n = 1, xp = 0) {
  const p = passState(s);
  if (counter) p.q[counter] += n;
  p.xp = Math.min(PASS.levels * PASS.xpPerLevel, p.xp + xp);
  return { ...s, pass: p };
}

/** Zählt Treffer, Kills und Bosse für Quests, Truhen und den Battle Pass.
    by: "tap" = letzter Treffer per Klick, sonst AFK (Auto-Schaden/Pets) */
function track(s, what, now = Date.now(), by = "afk") {
  const e = engagement(s, now);
  if (what === "tap") e.taps++;
  else {
    e.kills++;
    if (what === "boss") { e.bosses++; e.chests++; }
    if (++e.chestProgress >= MONSTERS_PER_CHEST) { e.chests++; e.chestProgress = 0; }
  }
  const next = { ...s, engagement: e };
  if (what === "tap") return passTrack(next, "taps");
  if (what === "boss") {
    const xp = PASS.xp.bossMin + Math.floor(Math.random() * (PASS.xp.bossMax - PASS.xp.bossMin + 1));
    return passTrack(passTrack(next, "kills"), "bosses", 1, xp);
  }
  return passTrack(next, "kills", 1, by === "tap" ? PASS.xp.tapKill : PASS.xp.afkKill);
}

function claimPassQuest(s, id) {
  const p = passState(s), q = PASS_QUESTS.find((x) => x.id === id);
  if (!q || p.done.includes(id) || p.q[id] < q.goal) return s;
  p.done = [...p.done, id];
  p.xp = Math.min(PASS.levels * PASS.xpPerLevel, p.xp + q.xp);
  return { ...s, pass: p };
}
function buyPassPremium(s) {
  const p = passState(s);
  if (p.premium || s.gems < PASS.premiumGems) return s;
  p.premium = true;
  return { ...s, gems: s.gems - PASS.premiumGems, pass: p };
}
/** Eine Belohnung gutschreiben; gibt { save, text } zurück */
function grantPassReward(s, r) {
  if (r.skin) {
    const k = skinById(r.skin);
    return { save: s.cosmetics.includes(r.skin) ? { ...s, gems: s.gems + 50 } : { ...s, cosmetics: [...s.cosmetics, r.skin] },
             text: s.cosmetics.includes(r.skin) ? "50 Gems" : `Skin „${k.name}“` };
  }
  if (r.item) {
    const it = ITEM_LIST[r.item.kind].find((x) => x.id === r.item.id);
    const g = grantItem(s, r.item.kind, it.id);
    return { save: g.save, text: `${it.name}${g.isNew ? " (neu!)" : ` ★${g.stars}`}` };
  }
  if (r.legend) {
    const pick = randomItem(s, "orange");
    if (!pick) return { save: { ...s, gems: s.gems + 100 }, text: "100 Gems" };
    const g = grantItem(s, pick.kind, pick.id);
    return { save: g.save, text: `${pick.name}${g.isNew ? " (neu!)" : ` ★${g.stars}`}` };
  }
  const gold = r.gold ? Math.floor(passGoldBase(s) * r.gold) : 0;
  const e = engagement(s);
  if (r.chests) e.chests += r.chests;
  return {
    save: { ...s, gold: s.gold + gold, totalGoldEarned: s.totalGoldEarned + gold, gems: s.gems + (r.gems || 0), engagement: e },
    text: passRewardText(r, s),
  };
}
/** Gold eines normalen Gegners auf der Höchststufe (ohne Boss-/Elite-Bonus) */
const passGoldBase = (s) => monsterGold(Math.max(1, s.maxStage - (isBossStage(s.maxStage) ? 1 : 0)));
function passRewardText(r, s = S) {
  if (r.skin) return `Skin: ${skinById(r.skin).name}`;
  if (r.item) return `${r.item.kind === "weapon" ? "Waffe" : "Rüstung"}: ${ITEM_LIST[r.item.kind].find((x) => x.id === r.item.id).name}`;
  if (r.legend) return "Legendäres Teil";
  const parts = [];
  if (r.gold) parts.push(`${fmt(passGoldBase(s) * r.gold)} Gold`);
  if (r.gems) parts.push(`${r.gems} Gems`);
  if (r.chests) parts.push(`${r.chests} ${r.chests > 1 ? "Truhen" : "Truhe"}`);
  return parts.join(" + ");
}
/** Alle freigeschalteten, noch nicht abgeholten Stufen abholen */
function claimPassAll(s) {
  let p = passState(s), save = { ...s, pass: p }, texts = [];
  const lvl = passLevel(p);
  for (let l = 1; l <= lvl; l++) {
    for (const premium of [false, true]) {
      const list = premium ? "prem" : "free";
      if (premium && !p.premium) continue;
      if (p[list].includes(l)) continue;
      const r = grantPassReward(save, passReward(l, premium, p.season));
      p = { ...p, [list]: [...p[list], l] };
      save = { ...r.save, pass: p };
      texts.push(r.text);
    }
  }
  return { save, texts };
}

function claimDailyGift(s) {
  const e = engagement(s);
  if (e.giftDay === e.day) return s;
  const gems = DAILY_GIFTS[e.giftCount % DAILY_GIFTS.length];
  e.giftDay = e.day;
  e.giftCount++;
  if (e.giftCount % 7 === 0) e.chests++;
  return passTrack({ ...s, gems: s.gems + gems, engagement: e }, "gifts");
}

function claimQuest(s, id) {
  const e = engagement(s), q = DAILY_QUESTS.find((x) => x.id === id);
  if (!q || e.quests.includes(id) || e[q.id] < q.goal) return s;
  e.quests = [...e.quests, id];
  return { ...s, gems: s.gems + q.gems, engagement: e };
}

function spinWheel(s, index) {
  const e = engagement(s), prize = WHEEL[index];
  if (e.wheelDay === e.day || !prize) return s;
  e.wheelDay = e.day;
  e.chests += prize.chests;
  return { ...s, gold: s.gold + prize.gold, totalGoldEarned: s.totalGoldEarned + prize.gold, gems: s.gems + prize.gems, engagement: e };
}

function openChest(s) {
  const e = engagement(s);
  if (!e.chests) return { save: s, reward: null };
  e.chests--;
  // Seltenheit auswürfeln
  const rarity = rollRarity(CHEST_ODDS);
  // Neue Teile werden freigeschaltet, doppelte bekommen einen Stern
  const pick = randomItem(s, rarity);
  if (!pick) {
    const gems = CHEST_DUPLICATE_GEMS[rarity];
    return { save: { ...s, gems: s.gems + gems, engagement: e }, reward: { name: `${gems} Gems`, rarity, gems } };
  }
  const g = grantItem(s, pick.kind, pick.id);
  return {
    save: { ...g.save, engagement: e },
    reward: { name: pick.name, rarity, kind: pick.kind, id: pick.id, isNew: g.isNew, stars: g.stars },
  };
}

const prestigeGain = (s) => Math.floor(s.stage / PRESTIGE_STAGES);
function ascend(s) {
  const gain = prestigeGain(s);
  if (!gain) return s;
  const e = engagement(s);
  e.prestige += gain;
  return {
    ...s, gold: 0, stage: 1, kills: 0, hp: monsterHp(1),
    dmgLvl: 0, critLvl: 0, critDmgLvl: 0, autoLvl: 0,
    weapon: "blaster", armor: "vest", pet: null, pet2: null, farmBoss: null,   // Sammlung und Sterne bleiben
    lastOnline: Date.now(), engagement: e,
  };
}

const achTier = (s, a) => {
  const n = Number(s.achievementTiers[a.id]);
  return Number.isFinite(n) ? Math.max(0, Math.min(a.tiers, Math.floor(n))) : 0;
};
function achReady(s, a) {
  const v = a.value(s), start = achTier(s, a);
  let t = start;
  while (t < a.tiers && v >= a.goal(t)) t++;
  return t - start;
}
const achDone = (s) => ACHIEVEMENTS.reduce((n, a) => n + achTier(s, a), 0);
function claimAchievements(s) {
  const tiers = { ...s.achievementTiers };
  let gems = 0;
  for (const a of ACHIEVEMENTS) {
    const from = achTier(s, a), ready = achReady(s, a);
    for (let t = from; t < from + ready; t++) gems += tierGemReward(t);
    tiers[a.id] = from + ready;
  }
  return { ...s, achievementTiers: tiers, gems: s.gems + gems };
}

function rollRarity(odds) {
  let roll = Math.random() * 100;
  for (const o of odds) { if (roll < o.chance) return o.rarity; roll -= o.chance; }
  return odds[odds.length - 1].rarity;
}
/** Zufälliges Teil (Waffe, Rüstung oder Pet), das noch nicht ★5 ist – optional nur einer Seltenheit */
/** Battle-Pass-Teile: während ihrer Saison nur im Pass, danach nur als Boss-Beute */
const inPool = (x, source) => !x.season || (source === "boss" && passSeason() > x.season);
function randomItem(s, rarity, source = "any") {
  const pool = Object.entries(ITEM_LIST).flatMap(([kind, list]) =>
    list.filter((x) => inPool(x, source) && (!rarity || x.rarity === rarity) && !isMaxed(s, kind, x.id)).map((x) => ({ kind, id: x.id, name: x.name })));
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}
const bossGems = (stage) => Math.min(250, 30 + Math.floor(stage / BOSS_EVERY) * 5);

/** Beute nach einem Kill: jeder Boss gibt zufällige Beute, normale Gegner zu 4 % */
function rollLoot(s, boss, mimic = false) {
  if (boss) {
    const gems = { kind: "gems", amount: bossGems(s.stage), name: `${bossGems(s.stage)} Gems` };
    if (Math.random() < BOSS_GEM_CHANCE) return gems;
    return randomItem(s, rollRarity(BOSS_ODDS), "boss") || randomItem(s, null, "boss") || gems;
  }
  if (Math.random() >= (mimic ? MIMIC_LOOT_CHANCE : LOOT_DROP_CHANCE)) return null;
  return randomItem(s);
}

/* =========================================================
   5. SOUND (kleine Chiptune-Töne per Web Audio)
   ========================================================= */

const Sound = {
  ctx: null, muted: false, musicTimer: null, step: 0,
  melody: [220, 0, 330, 440, 262, 0, 392, 330, 196, 0, 294, 392, 262, 330, 294, 0],
  sfx: {
    hit:   { mult: [1], dur: 0.05, type: "square", vol: 0.03 },
    crit:  { mult: [1.5, 2], dur: 0.06, type: "square", vol: 0.05 },
    kill:  { mult: [1, 1.25, 1.5], dur: 0.07, type: "triangle", vol: 0.08 },
    boss:  { mult: [0.5, 0.75, 1, 1.5, 2], dur: 0.09, type: "sawtooth", vol: 0.06 },
    biome: { mult: [1, 1.5, 2, 3], dur: 0.14, type: "triangle", vol: 0.07 },
  },
  /** Muss nach einer Nutzeraktion aufgerufen werden (Browser-Regel) */
  unlock() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    if (this.ctx.state === "suspended") this.ctx.resume();
    this.setEnabled(!this.muted);
  },
  setEnabled(on) {
    this.muted = !on;
    if (!on && this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
    if (on && this.ctx && !this.musicTimer) this.musicTimer = setInterval(() => this.musicStep(), 300);
  },
  tone(freq, start, dur, type, vol) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(1e-4, start + dur);
    o.connect(g).connect(c.destination);
    o.start(start); o.stop(start + dur + 0.02);
  },
  musicStep() {
    if (this.muted || !this.ctx || document.hidden) return;
    const f = this.melody[this.step++ % this.melody.length];
    if (f) this.tone(f, this.ctx.currentTime, 0.25, "triangle", 0.018);
  },
  play(name, base) {
    if (this.muted || !this.ctx) return;
    const s = this.sfx[name], t = this.ctx.currentTime;
    s.mult.forEach((m, i) => this.tone(base * m, t + i * s.dur, s.dur, s.type, s.vol));
  },
};

/* =========================================================
   6. KAMPF
   ========================================================= */

let S = newGame();          // gespeicherter Spielstand
const UI = {                // alles, was nicht gespeichert wird
  loaded: false,
  tab: "up",
  preview: null,            // Skin-Vorschau
  skinTab: "hero",
  gearTab: "weapons",
  dead: false,              // Monster stirbt gerade (keine Treffer)
  generation: 0,            // ändert sich bei Kill/Reset → verspätete Schüsse verfallen
  epoch: 0,                 // ändert sich bei Reset/Prestige
  combo: 0, comboLast: 0, comboTimer: 0,
  bossAttack: null,         // { id, hits } während ein Bossangriff lädt
  bossTimedOut: false,
  bossEnd: 0, bossLeft: BOSS_TIME_MS,
  bossTimers: [],
  attackSeq: 0,
  lastSave: 0,
  storagePersisted: false,
  modal: null,              // { type: "welcome" | "chest" | "prestige", ... }
  wheel: null,              // { index, turns }
  wheelSpinning: false,
  dailyMsg: "",
  settingsMsg: "",
  onlineMsg: "",
};

/** Spielstand ändern + neu zeichnen + speichern */
function setState(next) {
  S = next;
  scheduleSave();
  requestRender();
}

function addCombo(now) {
  UI.combo = now - UI.comboLast <= COMBO_WINDOW_MS ? UI.combo + 1 : 1;
  UI.comboLast = now;
  clearTimeout(UI.comboTimer);
  UI.comboTimer = setTimeout(() => { UI.combo = 0; requestRender(); }, COMBO_WINDOW_MS);
}

/** Schaden am aktuellen Monster anwenden */
function dealDamage(amount, by = "afk") {
  UI.lastHitBy = by;
  const dealt = Math.min(S.hp, amount);
  const hp = S.hp - amount;
  setState({ ...S, totalDamage: S.totalDamage + dealt, hp: Math.max(0, hp) });
  if (hp <= 0) killMonster();
}

/** Spieler tippt auf das Monster */
function onTap(clientX, clientY) {
  if (UI.dead || !UI.loaded) return;
  Sound.unlock();
  const now = Date.now();
  if (!COMBO_HIDDEN) addCombo(now);   // Combo vorerst ganz aus
  S = track(S, "tap", now);

  // Bossangriff durch schnelles Tippen unterbrechen
  const boss = bossFor(S.stage);
  if (boss && UI.bossAttack) {
    UI.bossAttack.hits++;
    if (UI.bossAttack.hits >= boss.interruptHits) {
      UI.bossAttack = null;
      showMessage("ANGRIFF UNTERBROCHEN!", 1200);
    }
  }

  const b = bonuses(S);
  const isCrit = Math.random() * 100 < Math.min(critChance(S.critLvl) + b.critAdd, 90);
  const dmg = Math.max(1, Math.round(tapDamage(S.dmgLvl) * b.dmgMult * (isCrit ? critMult(S.critDmgLvl) + b.critDmgAdd : 1)));
  Sound.play(isCrit ? "crit" : "hit", biomeFor(S.stage).tone);
  if (isCrit) fx.criticalImpact();
  fx.heroFire();

  const rect = el.arena.getBoundingClientRect();
  const x = clientX - rect.left, y = clientY - rect.top;
  fx.shoot(x, y, "hero");

  // Schaden auf die Projektile des Musters aufteilen
  const weapon = weaponById(S.weapon), pat = SHOT_PATTERNS[weapon.pattern], n = pat.angles.length;
  const gen = UI.generation;
  const px = (x / rect.width) * 100, py = (y / rect.height) * 100;
  pat.angles.forEach((angle, i) => {
    const part = Math.floor(dmg / n) + (i < dmg % n ? 1 : 0);
    if (part <= 0) return;
    const hit = () => {
      if (UI.dead || UI.generation !== gen) return;
      // Eine Zahl pro Tipp (Gesamtschaden), nicht eine pro Kugel – sonst entsteht eine lange Zahlenreihe
      if (i === 0) fx.float(px, py, fmt(dmg), isCrit ? "crit" : "dmg");
      fx.monsterHit();
      dealDamage(part, "tap");
    };
    pat.delays[i] ? setTimeout(hit, pat.delays[i]) : hit();
  });
  requestRender();
}

/** Automatische Treffer (Auto-Klinge oder Pet) */
function autoHit(amount, source) {
  if (UI.dead || amount <= 0 || !UI.loaded) return;
  const r = el.arena.getBoundingClientRect();
  const pet = source !== "hero";
  fx.shoot(r.width / 2 + (Math.random() - 0.5) * 40, r.height * (pet ? 0.5 : 0.48), source);
  fx.float(pet ? 35 + Math.random() * 30 : 30 + Math.random() * 40,
           pet ? 40 + Math.random() * 14 : 34 + Math.random() * 16, fmt(amount), "dmg");
  fx.monsterHit();
  dealDamage(amount);
}

function killMonster() {
  if (UI.dead) return;
  const boss = bossFor(S.stage);
  const monster = monsterFor(S.stage, S.kills);
  const effect = burstFor(boss, monster);
  const mimic = !boss && isMimic(monster);
  const gold = Math.floor(monsterGold(S.stage, isElite(S.stage, S.kills)) * bonuses(S).goldMult * (mimic ? MIMIC_GOLD_MULT : 1));
  UI.dead = true;
  UI.generation++;
  UI.bossAttack = null;
  Sound.play(boss ? "boss" : "kill", biomeFor(S.stage).tone);

  const loot = rollLoot(S, boss, mimic);
  let next = {
    ...S, hp: 0, gold: S.gold + gold,
    totalKills: S.totalKills + 1,
    bossesDefeated: S.bossesDefeated + (boss ? 1 : 0),
    totalGoldEarned: S.totalGoldEarned + gold,
  };
  if (loot) {
    let label = "BEUTE!", sub = esc(loot.name);
    if (loot.kind === "gems") next.gems += loot.amount;
    else {
      const g = grantItem(next, loot.kind, loot.id);
      if (g) {
        next = g.save;
        label = g.isNew ? "NEUE BEUTE!" : "AUFGEWERTET!";
        if (!g.isNew) sub += ` <span class="gold">${starText(g.stars)}</span>`;
      }
    }
    showBanner(el.lootBanner, `<div class="loot-banner stage-banner"><div class="pixel t10 gold">${label}</div><div class="ink" style="margin-top:4px">${sub}</div></div>`, 2600);
  }
  // Bestiarium-Eintrag + Pet-XP
  const key = dexKey(boss, monster), firstTime = !next.dex?.[key];
  next = { ...next, dex: { ...next.dex, [key]: (next.dex?.[key] || 0) + 1 } };
  if (firstTime && !loot) showBanner(el.lootBanner, `<div class="loot-banner stage-banner"><div class="pixel t9 magic">NEU IM BESTIARIUM</div><div class="ink" style="margin-top:4px">${esc(boss ? boss.name : monster.name)}</div></div>`, 1800);
  const pxp = boss ? PET_XP.boss : PET_XP.kill, petXp = { ...next.petXp };
  for (const id of [next.pet, next.pet2]) if (id) {
    const before = petLevel(next, id);
    petXp[id] = (petXp[id] || 0) + pxp;
    if (petLevel({ petXp }, id) > before) showBanner(el.lootBanner, `<div class="loot-banner stage-banner"><div class="pixel t9 accent">PET LEVEL UP!</div><div class="ink" style="margin-top:4px">${esc(petById(id).name)} · Lv. ${petLevel({ petXp }, id)}</div></div>`, 2000);
  }
  next = { ...next, petXp };
  setState(track(next, boss ? "boss" : "kill", Date.now(), UI.lastHitBy));
  for (let i = 0; i < 3; i++) fx.float(38 + Math.random() * 24, 46 + Math.random() * 10, `+${fmt(gold)}`, "coin");
  fx.death(!!boss, effect);

  // Nach kurzer Pause: nächstes Monster bzw. nächste Stufe
  const epoch = UI.epoch;
  setTimeout(() => {
    if (UI.epoch !== epoch) return;
    const kills = S.kills + 1;
    // Farm-Modus (nach verlorenem Boss): Stufe wiederholt sich, bis du per Button zum Boss gehst
    const farming = !!S.farmBoss && !isBossStage(S.stage);
    const levelUp = isBossStage(S.stage) || (kills >= KILLS_PER_STAGE && !farming);
    const stage = levelUp ? S.stage + 1 : S.stage;
    const k = levelUp || kills >= KILLS_PER_STAGE ? 0 : kills;
    if (levelUp && biomeFor(stage).id !== biomeFor(S.stage).id) Sound.play("biome", biomeFor(stage).tone);
    UI.dead = false;
    setState({ ...S, stage, kills: k, hp: monsterHp(stage, isElite(stage, k)), maxStage: Math.max(S.maxStage, stage) });
    if (levelUp) {
      showBanner(el.stageBanner, `<div class="stage-banner center"><div class="pixel stage-big">STUFE ${stage}</div><div class="dim" style="margin-top:12px">Neue Monster warten!</div></div>`, 1600);
      startBossFight();
    }
  }, 650);
}

/** Startet Zeitlimit und Angriffe, wenn die aktuelle Stufe ein Boss ist */
function startBossFight() {
  UI.bossTimers.forEach((t) => (clearTimeout(t), clearInterval(t)));
  UI.bossTimers = [];
  UI.bossAttack = null;
  UI.bossTimedOut = false;
  const boss = bossFor(S.stage);
  if (!boss) return;

  UI.bossEnd = Date.now() + BOSS_TIME_MS;
  UI.bossLeft = BOSS_TIME_MS;

  const telegraph = () => {
    if (UI.dead || UI.bossTimedOut) return;
    const id = ++UI.attackSeq;
    UI.bossAttack = { id, hits: 0 };
    requestRender();
    // Wird der Angriff nicht rechtzeitig unterbrochen, kostet er Gold
    UI.bossTimers.push(setTimeout(() => {
      if (!UI.bossAttack || UI.bossAttack.id !== id) return;
      UI.bossAttack = null;
      const loss = bossPenalty(S.gold);
      setState({ ...S, gold: Math.max(0, S.gold - loss) });
      showMessage(`GETROFFEN · -${fmt(loss)} GOLD`, 1400);
    }, boss.telegraphMs));
  };
  UI.bossTimers.push(setTimeout(telegraph, 2400));
  UI.bossTimers.push(setInterval(telegraph, boss.attackEveryMs));

  UI.bossTimers.push(setInterval(() => {
    if (UI.dead) return;
    UI.bossLeft = Math.max(0, UI.bossEnd - Date.now());
    if (!UI.bossLeft) {
      UI.bossTimers.forEach((t) => (clearTimeout(t), clearInterval(t)));
      UI.bossTimers = [];
      UI.dead = true;
      UI.generation++;
      UI.bossAttack = null;
      UI.bossTimedOut = true;
      // Kurz die Meldung zeigen, dann eine Stufe zurück zum Gold sammeln
      const epoch = UI.epoch, bossStage = S.stage;
      setTimeout(() => {
        if (UI.epoch !== epoch) return;
        const stage = Math.max(1, bossStage - 1);
        resetFight({ ...S, stage, kills: 0, hp: monsterHp(stage), farmBoss: bossStage });
      }, 2200);
    }
    requestRender();
  }, 100));
}

/** Setzt Kampf-Zustand zurück (Import, Neustart, Prestige, Boss-Wiederholung) */
function resetFight(next) {
  UI.epoch++;
  UI.generation++;
  UI.dead = false;
  UI.combo = 0;
  UI.preview = null;
  setState(next);
  startBossFight();
}

/* ---------- Kauf & Ausrüstung ---------- */

function buyUpgrade(kind, key) {
  const cost = upgradeCost(kind, S[key]);
  if (S.gold >= cost) setState({ ...S, gold: S.gold - cost, [key]: S[key] + 1 });
}

/** Pet an-/ablegen: aktives Pet antippen = ablegen; sonst freier Platz, bei vollen Plätzen wird Platz 2 ersetzt */
function togglePet(s, id) {
  if (s.pet === id) return { ...s, pet: s.pet2, pet2: null };
  if (s.pet2 === id) return { ...s, pet2: null };
  if (!s.pet) return { ...s, pet: id };
  return { ...s, pet2: id };
}

/** Besitzt du das Teil: anlegen. Sonst kaufen + anlegen. */
function gearClick(kind, id) {
  const list = { weapon: [WEAPONS, "weapons"], armor: [ARMORS, "armors"], pet: [PETS, "pets"] }[kind];
  const item = list[0].find((x) => x.id === id);
  if (!item) return;
  const equip = (s) => (kind === "pet" ? togglePet(s, id) : { ...s, [kind]: id });
  if (S[list[1]].includes(id)) {
    setState(equip(S));
  } else if (item.cost !== null && S.gold >= item.cost) {
    setState(equip({ ...S, gold: S.gold - item.cost, [list[1]]: [...S[list[1]], id] }));
  }
}

function buySkin(id, tab) {
  const k = skinById(id);
  if (!k || k.pass || S.cosmetics.includes(id) || S[k.currency] < k.price) return;
  UI.preview = null;
  const slot = SKIN_SLOT[tab && skinKind(tab) === k.kind ? tab : k.kind];
  setState({ ...S, [k.currency]: S[k.currency] - k.price, cosmetics: [...S.cosmetics, id], [slot]: id });
}
function equipSkin(tab, id) {
  if (!SKIN_SLOT[tab]) return;
  if (id !== "none" && (!S.cosmetics.includes(id) || skinById(id)?.kind !== skinKind(tab))) return;
  UI.preview = null;
  setState({ ...S, [SKIN_SLOT[tab]]: id });
}

/* =========================================================
   7. DARSTELLUNG
   ========================================================= */

const $ = (id) => document.getElementById(id);
const el = {};
const img = (name) => (window.ASSETS && window.ASSETS[name]) || "";

const ICONS = {
  volume: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.8"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.67 4.14a2.34 2.34 0 0 1 4.66 0 2.34 2.34 0 0 0 3.32 1.91 2.34 2.34 0 0 1 2.33 4.03 2.34 2.34 0 0 0 0 3.84 2.34 2.34 0 0 1-2.33 4.03 2.34 2.34 0 0 0-3.32 1.91 2.34 2.34 0 0 1-4.66 0 2.34 2.34 0 0 0-3.32-1.91 2.34 2.34 0 0 1-2.33-4.03 2.34 2.34 0 0 0 0-3.84 2.34 2.34 0 0 1 2.33-4.03 2.34 2.34 0 0 0 3.32-1.91"/><circle cx="12" cy="12" r="3"/></svg>',
  gem: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 3 8 9l4 13 4-13-2.5-6"/><path d="M17 3a2 2 0 0 1 1.6.8l3 4a2 2 0 0 1 0 2.4l-8 11a2 2 0 0 1-3.2 0l-8-11a2 2 0 0 1 0-2.4l3-4A2 2 0 0 1 7 3z"/><path d="M2 9h20"/></svg>',
  chest: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-9"/><path d="M15.17 2.21a1.67 1.67 0 0 1 1.63 0L21 4.57a1.93 1.93 0 0 1 0 3.36L8.82 14.79a1.66 1.66 0 0 1-1.64 0L3 12.43a1.93 1.93 0 0 1 0-3.36z"/><path d="M20 13v3.87a2.06 2.06 0 0 1-1.11 1.83l-6 3.08a1.93 1.93 0 0 1-1.78 0l-6-3.08A2.06 2.06 0 0 1 4 16.87V13"/><path d="M21 12.43a1.93 1.93 0 0 0 0-3.36L8.83 2.2a1.64 1.64 0 0 0-1.63 0L3 4.57a1.93 1.93 0 0 0 0 3.36l12.18 6.86a1.64 1.64 0 0 0 1.63 0z"/></svg>',
  gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 7v14"/><path d="M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"/><path d="M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5"/><rect x="3" y="7" width="18" height="4" rx="1"/></svg>',
  spin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>',
  sparkles: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 2.8a1 1 0 0 1 2 0l1 5.6a2 2 0 0 0 1.6 1.6l5.6 1a1 1 0 0 1 0 2l-5.6 1a2 2 0 0 0-1.6 1.6l-1 5.6a1 1 0 0 1-2 0l-1-5.6a2 2 0 0 0-1.6-1.6l-5.6-1a1 1 0 0 1 0-2l5.6-1a2 2 0 0 0 1.6-1.6z"/><path d="M20 2v4"/><path d="M22 4h-4"/><circle cx="4" cy="20" r="2"/></svg>',
  trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14.66v1.63a2 2 0 0 1-.98 1.7A5 5 0 0 0 7 21.98"/><path d="M14 14.66v1.63a2 2 0 0 0 .98 1.7A5 5 0 0 1 17 21.98"/><path d="M18 9h1.5a1 1 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"/><path d="M6 9H4.5a1 1 0 0 1 0-5H6"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
};

/* ---------- Effekte (kurzlebige DOM-Elemente) ---------- */

/** Fügt ein Element ein und entfernt es nach ms wieder */
function spawn(parent, html, ms) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  const node = t.content.firstChild;
  parent.appendChild(node);
  setTimeout(() => node.remove(), ms);
  return node;
}
function restartAnim(node, cls) {
  node.classList.remove(cls);
  void node.offsetWidth;
  node.classList.add(cls);
}

const fx = {
  float(x, y, text, kind) {
    if (el.floats.childElementCount > 18) el.floats.firstElementChild.remove();
    spawn(el.floats, `<div class="float ${kind}" style="left:${x}%;top:${y}%"><span>${esc(text)}</span></div>`, 1100);
  },
  heroFire() { restartAnim(el.heroBody, "fire"); },
  monsterHit() { if (!UI.dead) restartAnim(el.monHit, "monster-hit"); },
  criticalImpact() { spawn(el.sceneFx, `<div class="critical-impact"></div>`, 300); },

  /** Schuss vom Helden (oder Pet) zum Zielpunkt im Kampfbereich */
  shoot(tx, ty, source) {
    const arena = el.arena.getBoundingClientRect();
    const from = (source === "pet" ? el.petImg : source === "pet2" ? el.pet2Img : el.heroImg).getBoundingClientRect();
    if (!from.width) return;
    const anchor = source === "hero" ? { x: 1.01, y: 0.365 } : { x: 0.8, y: 0.5 };  // Laufmündung
    const sx = from.left + from.width * anchor.x - arena.left;
    const sy = from.top + from.height * anchor.y - arena.top;
    const dx = tx - sx, dy = ty - sy, dist = Math.hypot(dx, dy);
    const baseAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const weapon = weaponById(S.weapon);
    const patternName = source === "hero" ? weapon.pattern : "bolt";
    const pat = SHOT_PATTERNS[patternName];
    const color = source === "hero" ? weapon.shot : petById(source === "pet" ? S.pet : S.pet2)?.shot ?? "c-accent";
    if (el.shots.childElementCount > 30) el.shots.firstElementChild.remove();
    pat.angles.forEach((a, i) => {
      const inner = patternName === "beam"
        ? `<span class="beam ${color}" style="width:${dist}px"></span>`
        : `<span class="projectile ${patternName === "spread" ? "pellet" : patternName === "orb" ? "orb" : ""} ${color}" style="--dist:${dist}px;--delay:${pat.delays[i]}ms;--duration:${pat.ms}ms"></span>`;
      spawn(el.shots,
        `<div class="shot" style="left:${sx}px;top:${sy}px"><span class="muzzle"></span><span class="shot-rot" style="transform:rotate(${baseAngle + a}deg)">${inner}</span></div>`,
        pat.ms + Math.max(...pat.delays) + 60);
    });
  },

  /** Gegner zerplatzt: Sprite-Animation passend zum Gegnertyp (Schleim, Explosion oder Blut) + Goldregen */
  death(isBoss, effect) {
    const size = Math.round(el.monImg.getBoundingClientRect().width * (isBoss ? 1.35 : 1.25)) || 220;
    spawn(el.deathFx, `<div>${isBoss ? '<span class="shockwave"></span>' : ""}<span class="burst" style="width:${size}px;height:${size}px;background-image:url(${img("burst-" + effect)})"></span></div>`, 900);
    let gold = "<div>";
    for (let i = 0, m = isBoss ? 24 : 12; i < m; i++) {
      gold += `<span class="gold-piece" style="left:${35 + ((i * 17) % 35)}%;--dx:${(i % 2 ? 1 : -1) * (30 + i * 11)}px;--dy:${80 + i * 9}px;animation-delay:${(i % 5) * 30}ms"></span>`;
    }
    spawn(el.sceneFx, gold + "</div>", 900);
  },
};

/** Welcher Zerplatz-Effekt zu welchem Gegnertyp passt */
const BURST_BY_TYPE = {
  schleim: ["Slime", "Pflanze", "Pilz", "Insekt", "Virus", "Qualle", "Larve", "Krake"],
  feuer: ["Roboter", "Drohne", "Maschine", "Golem", "Elementar", "Artefakt", "Raumschiff", "Energie", "Kristall", "Geist", "Mimik"],
};
function burstFor(boss, monster) {
  if (boss) return "feuer";
  for (const [fx, types] of Object.entries(BURST_BY_TYPE)) if (types.includes(monster.type)) return fx;
  return "blut";
}

const bannerTimers = new Map();
function showBanner(node, html, ms) {
  node.innerHTML = html;
  node.hidden = false;
  clearTimeout(bannerTimers.get(node));
  bannerTimers.set(node, setTimeout(() => (node.hidden = true), ms));
}
function showMessage(text, ms) {
  showBanner(el.msgBanner, `<div class="msg-banner stage-banner pixel t10">${esc(text)}</div>`, ms);
}

/* ---------- DOM-Abgleich: aktualisiert nur, was sich geändert hat ---------- */

function morph(from, to) {
  const oldKids = [...from.childNodes], newKids = [...to.childNodes];
  newKids.forEach((n, i) => {
    const o = oldKids[i];
    if (!o) return from.appendChild(n);
    if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName || (o.nodeType === 1 && o.getAttribute("data-key") !== n.getAttribute("data-key"))) {
      return from.replaceChild(n, o);
    }
    if (o.nodeType === 3) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    if (o.nodeType !== 1) return;
    for (const a of [...o.attributes]) if (!n.hasAttribute(a.name)) o.removeAttribute(a.name);
    for (const a of [...n.attributes]) if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value);
    if (o.tagName === "BUTTON") o.disabled = n.hasAttribute("disabled");
    if (o.tagName !== "TEXTAREA") morph(o, n);   // Texteingabe nicht überschreiben
  });
  for (let i = newKids.length; i < oldKids.length; i++) oldKids[i].remove();
}
function patch(node, html) {
  const t = document.createElement(node.tagName);
  t.innerHTML = html;
  morph(node, t);
}

let renderQueued = false;
function requestRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; render(); });
}

/* ---------- Szene ---------- */

let lastBiome = null;
function renderScene() {
  const biome = biomeFor(S.stage);
  const boss = bossFor(S.stage);
  const elite = isElite(S.stage, S.kills);
  const maxHp = monsterHp(S.stage, elite);
  const monster = monsterFor(S.stage, S.kills);

  // Skins (mit Vorschau)
  const pv = UI.preview;
  const heroSkin = pv?.kind === "hero" ? pv : skinById(S.heroSkin);
  const weaponSkin = pv?.kind === "weapon" ? pv : skinById(S.weaponSkin);
  const petSkin = pv?.kind === "pet" && pv.target !== "pet2" ? pv : skinById(S.petSkin);
  const pet2Skin = pv?.kind === "pet" && pv.target === "pet2" ? pv : skinById(S.pet2Skin);

  el.goldText.textContent = fmt(S.gold);
  el.gemText.textContent = fmt(S.gems);
  el.stageText.textContent = String(S.stage).padStart(2, "0");
  el.soundBtn.innerHTML = S.sound ? ICONS.volume : ICONS.mute;

  if (lastBiome !== biome.id) {
    lastBiome = biome.id;
    el.sceneBg.style.backgroundImage = `url(${img(biome.bg)})`;
    // Vordergrund: eigener Streifen der Welt oder das eingefärbte Standard-Gras
    el.grass.style.backgroundImage = `url(${img(biome.fg || "grass")})`;
    el.grass.classList.toggle("fg-scene", !!biome.fg);
    el.sceneBg.style.filter = biome.sceneFilter;
    el.grass.style.filter = biome.fg ? "none" : biome.grassFilter;
    const fall = biome.particle === "ember" || biome.particle === "spark" ? "rise" : "fall";
    let html = "";
    for (let i = 0; i < 18; i++) {
      html += `<span class="biome-particle ${fall} p-${biome.particle} ${biome.particle === "leaf" ? "leaf" : ""}" style="left:${(i * 37) % 100}%;animation-delay:${(i * 0.73) % 6}s;animation-duration:${6 + ((i * 1.3) % 5)}s;opacity:${0.35 + ((i * 7) % 5) / 10}"></span>`;
    }
    el.particles.innerHTML = html;
  }

  setSrc(el.heroImg, img(armorById(S.armor).img));
  el.heroImg.style.filter = heroSkin?.filter ?? "saturate(1.05) brightness(1.08)";
  const w = weaponById(S.weapon);
  setSrc(el.weaponImg, img("wpn-" + w.id));
  el.weaponImg.classList.toggle("weapon-toned", !!weaponSkin?.tone);
  el.weaponImg.style.setProperty("--tone", weaponSkin?.tone ?? WEAPON_TONE[w.id] ?? "var(--accent)");

  for (const [wrap, image, id, skin] of [[el.petWrap, el.petImg, S.pet, petSkin], [el.pet2Wrap, el.pet2Img, S.pet2, pet2Skin]]) {
    const pet = petById(id);
    wrap.hidden = !pet;
    if (!pet) continue;
    setSrc(image, img(pet.img));
    image.style.filter = skin?.filter ?? "";
    image.classList.toggle("flip", !!pet.facesLeft);
  }

  // Monster
  el.bossTag.hidden = !boss;
  el.monName.textContent = boss ? boss.name : monster.name;
  fitMonName();
  el.monInfo.textContent = `${biome.name} · ${elite ? "ELITE" : boss ? boss.type : isMimic(monster) ? "SCHATZ!" : monster.type} ·\u00a0Lv.\u00a0${S.stage}`;
  el.hpText.textContent = fmt(Math.max(0, S.hp));
  el.hpMax.textContent = `HP / ${fmt(maxHp)}`;
  el.hpBar.style.width = `${Math.max(0, Math.min(100, (S.hp / maxHp) * 100))}%`;
  el.bossRow.hidden = !boss;
  if (boss) el.bossTimer.textContent = `${Math.ceil(UI.bossLeft / 1000)}s`;
  setSrc(el.monImg, img(boss ? boss.img : monster.img));
  el.monImg.alt = el.monName.textContent;
  el.monImg.classList.toggle("boss", !!boss);
  el.monImg.classList.toggle("dead", UI.dead && !UI.bossTimedOut);
  el.monIdle.classList.toggle("elite", elite);
  el.monHit.style.filter = !boss && monster.recolor ? biome.monsterFilter : "";

  // Combo-Anzeige (vorerst ausgeblendet – die Combo bringt keinen Bonus)
  el.combo.hidden = COMBO_HIDDEN || UI.combo < 3;
  if (!COMBO_HIDDEN && UI.combo >= 3 && el.combo.dataset.c !== String(UI.combo)) {
    el.combo.dataset.c = UI.combo;
    const word = UI.combo >= 30 ? "LEGENDE!" : UI.combo >= 15 ? "UNAUFHALTSAM!" : UI.combo >= 8 ? "PERFEKT!" : "WEITER SO!";
    el.combo.innerHTML = `<div class="pixel t12 gold" data-c="${UI.combo}">${UI.combo}× COMBO</div><div class="ink" style="font-size:16px">${word}</div>`;
  }

  // Bossangriff
  const atk = boss && UI.bossAttack;
  el.telegraph.hidden = !atk;
  if (atk) {
    const key = String(UI.bossAttack.id);
    if (el.telegraph.dataset.id !== key) {
      el.telegraph.dataset.id = key;
      el.telegraph.innerHTML = `<div class="pixel t10 ink">${esc(boss.attack)}</div><div class="ink" style="font-size:16px;margin-top:4px">Schnell tippen: <span id="atkHits">0</span>/${boss.interruptHits}</div><div class="charge-track"><div class="charge" style="animation-duration:${boss.telegraphMs}ms"></div></div>`;
    }
    $("atkHits").textContent = UI.bossAttack.hits;
  }
  el.timeoutOverlay.hidden = !UI.bossTimedOut;
  if (UI.bossTimedOut) el.timeoutStage.textContent = Math.max(1, S.stage - 1);
  el.bossBtn.hidden = !S.farmBoss || UI.bossTimedOut;
  if (S.farmBoss) el.bossBtnStage.textContent = S.farmBoss;
}
function setSrc(node, src) { if (node.getAttribute("src") !== src) node.src = src; }

/* ---------- Panel ---------- */

const TABS = [
  ["up", "UPGRADES"], ["gear", "AUSRÜSTUNG"], ["pets", "PETS"],
  ["achievements", "ERFOLGE"], ["shop", "SKINS"], ["leaderboard", "RANGLISTE"],
  ["daily", "TÄGLICH"], ["chests", "TRUHEN"], ["prestige", "PRESTIGE"],
  ["bestiary", "BESTIARIUM"], ["worldboss", "WELT-BOSS"], ["sets", "SETS"],
  ["pass", "BATTLE PASS"],
];

function renderPanel() {
  const chests = engagement(S).chests;
  const tabs = TABS.map(([id, label]) =>
    `<button class="tab ${UI.tab === id ? "active" : ""}" data-action="tab" data-arg="${id}">${label}${id === "chests" ? ` (${chests})` : ""}</button>`).join("");
  const body = (PANELS[UI.tab] || PANELS.up)();
  const footer = `<div class="dim center">${bossFor(S.stage) ? "Bossbeute wartet"
    : S.farmBoss ? `Farm-Modus · Boss wartet auf Stufe ${S.farmBoss}`
    : `${S.kills}/${KILLS_PER_STAGE} Gegner besiegt`}</div>`;
  patch(el.panel, `<nav class="tabs">${tabs}</nav><div class="col" data-key="tab-${UI.tab}">${body}</div>${footer}`);
}

/**
 * Liste mit freigeschalteten Teilen oben: zuerst die ausgerüsteten, dann der Rest deiner Sammlung
 * (stärkste zuerst), darunter der Shop nach Preis und zum Schluss die Beute-Teile.
 */
function ownedFirst(list, ownedIds, equippedIds, rowFn) {
  const order = { green: 0, blue: 1, red: 2, orange: 3 };
  const worth = (x) => (x.cost === null ? Infinity : x.cost);
  const owned = list.filter((x) => ownedIds.includes(x.id)).sort((a, b) =>
    (equippedIds.indexOf(b.id) >= 0) - (equippedIds.indexOf(a.id) >= 0) ||
    equippedIds.indexOf(a.id) - equippedIds.indexOf(b.id) ||
    worth(b) - worth(a) || order[b.rarity] - order[a.rarity]);
  const rest = list.filter((x) => !ownedIds.includes(x.id)).sort((a, b) =>
    (a.cost === null) - (b.cost === null) || (a.cost ?? 0) - (b.cost ?? 0) || order[a.rarity] - order[b.rarity]);
  const head = (t) => `<div class="pixel t8 dim" style="margin-top:6px">${t}</div>`;
  return head(`FREIGESCHALTET · ${owned.length}/${list.length}`) + owned.map(rowFn).join("") +
    (rest.length ? head("SHOP & BEUTE") + rest.map(rowFn).join("") : "");
}

/** Eine Zeile für Waffe, Rüstung oder Pet */
function gearRow(kind, item, owned, equipped, iconHtml, activeLabel = null) {
  const lootOnly = !owned && item.cost === null;
  const usable = owned || (item.cost !== null && S.gold >= item.cost);
  const right = equipped ? `<span class="accent">${activeLabel ?? "AKTIV"}</span>`
    : owned ? `<span class="ink">Anlegen</span>`
    : lootOnly ? `<span class="magic">Beute</span>`
    : `<span class="gold">◆ ${fmt(item.cost)}</span>`;
  return `<button class="item rb-${item.rarity} ${equipped ? "rr-" + item.rarity : ""}" data-action="gear" data-kind="${kind}" data-arg="${item.id}" ${lootOnly || !usable ? "disabled" : ""}>
    <div class="icon-box">${iconHtml}</div>
    <div class="grow">
      <div class="row" style="gap:8px;flex-wrap:wrap"><span class="ink">${esc(item.name)}</span><span class="pixel t7 r-${item.rarity}">${RARITY[item.rarity].name}</span>${owned ? `<span class="stars">${starText(starsOf(S, kind, item.id))}</span>` : ""}${owned && kind === "pet" ? petLevelTag(item.id) : ""}</div>
      ${setOf(kind, item.id) ? `<div class="pixel t7 ${activeSet(S) === setOf(kind, item.id) ? "hp" : "magic"}" style="margin-top:4px">SET: ${esc(setOf(kind, item.id).name.toUpperCase())}</div>` : ""}
      <div class="dim" style="font-size:16px;margin-top:4px">${esc(item.desc)}${owned && starsOf(S, kind, item.id) > 1 ? ` <span class="gold">· Sterne: +${Math.round((starsOf(S, kind, item.id) - 1) * STAR_BONUS * 100)} % auf alle Werte</span>` : ""}</div>
    </div>
    <div style="font-size:16px;flex-shrink:0;text-align:right">${right}</div>
  </button>`;
}
/** Pet-Level mit Fortschritt zum nächsten Level */
function petLevelTag(id) {
  const lvl = petLevel(S, id), xp = S.petXp?.[id] || 0;
  if (lvl >= PET_MAX_LEVEL) return `<span class="pixel t7 accent">LV. MAX</span>`;
  const from = petLevelXp(lvl), to = petLevelXp(lvl + 1);
  return `<span class="pixel t7 accent">LV. ${lvl}</span><span class="pet-xp"><i style="width:${((xp - from) / (to - from)) * 100}%"></i></span>`;
}
const weaponIcon = (w, tone, cls = "wpn") =>
  `<img class="${cls} weapon-sprite pixelated ${tone ? "weapon-toned" : ""}" style="--tone:${tone || "var(--accent)"}" src="${img("wpn-" + w.id)}" alt="${esc(w.name)}">`;

/** Zeilen der Rangliste; der eigene Platz wird hervorgehoben */
function leaderRows(list, myRank) {
  if (!list.length) return `<div class="dim center">Noch keine Einträge – sei der Erste!</div>`;
  return list.map((p, i) => {
    const mine = myRank === i + 1;
    return `<div class="card row ${mine ? "sel" : ""}" ${mine ? 'style="background:#55caf426"' : ""}>
      <span class="pixel t10 ${i < 3 ? "gold" : "dim"}" style="width:40px">#${i + 1}</span>
      <span class="grow ink" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</span>
      ${Number(p.prestige) > 0 ? `<span class="magic" style="font-size:15px">✧${fmt(p.prestige)}</span>` : ""}
      <span class="accent" style="font-size:16px">Stufe ${fmt(p.max_stage)}</span>
      <span class="dim" style="font-size:16px;width:60px;text-align:right">${fmt(p.dps)}/s</span>
    </div>`;
  }).join("");
}

const PANELS = {
  up() {
    const ups = UPGRADES.map((u) => {
      const lvl = S[u.key], cost = upgradeCost(u.kind, lvl);
      return `<button class="item upgrade" data-action="upgrade" data-kind="${u.kind}" data-arg="${u.key}" ${S.gold < cost ? "disabled" : ""}>
        <div class="icon-box upg-icon ${u.iconClass}">${u.icon}</div>
        <div class="grow"><div class="ink">${u.title}</div><div class="dim" style="margin-top:4px">${u.desc(lvl)}</div></div>
        <div style="text-align:right;flex-shrink:0"><div class="gold">◆ ${fmt(cost)}</div><div class="dim" style="margin-top:4px">LV ${lvl}</div></div>
      </button>`;
    }).join("");
    const autoCost = upgradeCost("auto", S.autoLvl);
    return ups + `<button class="auto-btn" data-action="upgrade" data-kind="auto" data-arg="autoLvl" ${S.gold < autoCost ? "disabled" : ""}>
      AUTO-KLINGE +3/s · ◆ ${fmt(autoCost)}
      <span style="display:block;margin-top:4px;opacity:.6">LV ${S.autoLvl} · aktuell ${fmt(autoDps(S))}/s</span>
    </button>`;
  },

  gear() {
    const sub = [["weapons", `WAFFEN ${S.weapons.length}/${WEAPONS.length}`], ["armors", `RÜSTUNGEN ${S.armors.length}/${ARMORS.length}`]]
      .map(([k, l]) => `<button class="btn sm ${UI.gearTab === k ? "" : "secondary"} pixel" data-action="gearTab" data-arg="${k}">${l}</button>`).join("");
    const rows = UI.gearTab === "armors"
      ? ownedFirst(ARMORS, S.armors, [S.armor], (a) => gearRow("armor", a, S.armors.includes(a.id), S.armor === a.id, `<img class="pixelated" src="${img(a.img)}" alt="">`))
      : ownedFirst(WEAPONS, S.weapons, [S.weapon], (w) => gearRow("weapon", w, S.weapons.includes(w.id), S.weapon === w.id, weaponIcon(w)));
    const set = activeSet(S);
    const setCard = set
      ? `<div class="card sel"><div class="pixel t8 hp">SET AKTIV: ${esc(set.name.toUpperCase())}</div><div class="ink" style="font-size:16px;margin-top:4px">${bonusText(set.bonus)}</div></div>`
      : `<div class="dim center" style="font-size:15px">Waffe + Rüstung aus demselben Set geben einen Bonus – siehe Reiter SETS.</div>`;
    return `${setCard}<div class="grid2">${sub}</div><div class="col" data-key="gear-${UI.gearTab}">${rows}</div>`;
  },

  pets() {
    return `<div class="dim">Bis zu 2 Begleiter kämpfen an deiner Seite. Aktives Pet antippen legt es ab. Sind beide Plätze belegt, ersetzt ein neues Pet das zweite.</div>` +
      `<div class="dim" style="font-size:15px">Ausgerüstete Pets sammeln XP (1 pro Gegner, 10 pro Boss) und machen pro Level +${PET_LEVEL_BONUS * 100} % mehr Schaden (max. Lv. ${PET_MAX_LEVEL}).</div>` +
      ownedFirst(PETS, S.pets, [S.pet, S.pet2], (p) => gearRow("pet", p, S.pets.includes(p.id), S.pet === p.id || S.pet2 === p.id,
        `<img class="pixelated" src="${img(p.img)}" alt="">`, S.pet === p.id ? "AKTIV 1" : S.pet2 === p.id ? "AKTIV 2" : null));
  },

  achievements() {
    const ready = ACHIEVEMENTS.reduce((n, a) => n + achReady(S, a), 0);
    const rows = ACHIEVEMENTS.map((a) => {
      const tier = achTier(S, a), done = tier >= a.tiers, goal = a.goal(Math.min(tier, a.tiers - 1));
      const val = a.value(S), pct = done ? 100 : Math.min(100, (val / goal) * 100), r = achReady(S, a);
      return `<div class="card ${r ? "hot" : ""}">
        <div class="row">
          <div class="icon-box gold" style="font-size:24px">${a.icon}</div>
          <div class="grow">
            <div class="row between pixel t8"><span class="ink">${a.name}</span><span class="dim">${tier}/${a.tiers}</span></div>
            <div class="dim" style="font-size:16px;margin-top:4px">${done ? "Alle Stufen abgeschlossen!" : `${a.label(goal)} · ${fmt(Math.min(val, goal))}/${fmt(goal)}`}</div>
          </div>
          <div class="magic" style="font-size:16px">✧${tierGemReward(tier)}</div>
        </div>
        <div class="track" style="margin-top:8px"><div class="fill" style="width:${pct}%;background:var(--gold)"></div></div>
      </div>`;
    }).join("");
    return `<div class="row between dim"><span>${achDone(S)} / ${ACHIEVEMENT_TOTAL} Erfolge</span>
      <button class="btn sm pixel t8" data-action="claimAch" ${ready ? "" : "disabled"}>${ready ? `${ready} EINSAMMELN` : "NICHTS BEREIT"}</button></div>${rows}`;
  },

  shop() {
    const tab = UI.skinTab, kind = skinKind(tab), slot = S[SKIN_SLOT[tab]], armor = armorById(S.armor);
    const pet = petById(tab === "pet2" ? S.pet2 : S.pet);
    const kinds = [["hero", "HELD"], ["weapon", "WAFFE"], ["pet", "PET 1"], ["pet2", "PET 2"]].map(([k, l]) =>
      `<button class="btn sm ${UI.skinTab === k ? "" : "secondary"} pixel t8" data-action="skinTab" data-arg="${k}">${l}</button>`).join("");
    const rows = SKINS.filter((k) => k.kind === kind).map((k) => {
      const owned = S.cosmetics.includes(k.id), active = slot === k.id, money = k.currency === "gold" ? S.gold : S.gems;
      const priceText = k.pass ? `<span class="magic">Battle Pass</span>` : k.currency === "gold" ? `● ${fmt(k.price)} Gold` : `✧ ${k.price} Gems`;
      const icon = k.kind === "weapon" ? weaponIcon(weaponById(S.weapon), k.tone)
        : `<img class="pixelated" src="${img(k.kind === "pet" ? pet?.img ?? armor.img : armor.img)}" style="filter:${k.filter}" alt="">`;
      return `<div class="card row ${active ? "sel" : ""}">
        <div class="icon-box">${icon}</div>
        <div class="grow"><div class="ink">${esc(k.name)}</div><div class="dim" style="font-size:16px;margin-top:4px">${priceText}</div></div>
        <div class="col" style="gap:4px">
          <button class="btn sm secondary" data-action="preview" data-arg="${k.id}">${UI.preview?.id === k.id ? "Ende" : "Vorschau"}</button>
          ${owned ? `<button class="btn sm" data-action="equipSkin" data-kind="${tab}" data-arg="${k.id}" ${active ? "disabled" : ""}>${active ? "Aktiv" : "Anlegen"}</button>`
                  : k.pass ? `<button class="btn sm" disabled>Im Pass</button>`
                  : `<button class="btn sm" data-action="buySkin" data-kind="${tab}" data-arg="${k.id}" ${money < k.price ? "disabled" : ""}>Kaufen</button>`}
        </div>
      </div>`;
    }).join("");
    const petHint = kind === "pet" && !pet
      ? `<div class="dim center" style="font-size:16px">${tab === "pet2" ? "Kein zweites Pet ausgerüstet – der Skin gilt, sobald du eines ausrüstest." : "Kein Pet ausgerüstet."}</div>`
      : kind === "pet" ? `<div class="dim center" style="font-size:16px">Skin für ${esc(pet.name)} · gekaufte Pet-Skins gelten für Pet 1 und Pet 2</div>` : "";
    return `<div class="grid4">${kinds}</div>${petHint}
      ${UI.preview ? `<div class="card sel accent center" style="font-size:16px">Vorschau: ${esc(UI.preview.name)} – siehe Kampfszene</div>` : ""}
      <button class="item ${slot === "none" ? "rr-blue" : ""}" style="justify-content:space-between" data-action="equipSkin" data-kind="${tab}" data-arg="none">
        <span class="ink">Standard</span><span class="accent">${slot === "none" ? "AKTIV" : "Anlegen"}</span>
      </button>
      ${rows}<div class="dim center" style="font-size:16px">Gems verdienst du mit Erfolgen und Tagesbelohnungen.</div>`;
  },

  leaderboard() {
    const me = S.online;
    if (!me) {
      return `<div class="pixel t10 gold">ONLINE-RANGLISTE</div>
        <div class="dim" style="font-size:18px">Wähle zuerst deinen Spielernamen.</div>
        ${Online.top ? leaderRows(Online.top, null) : ""}`;
    }
    const st = Online.stats(S);
    const status = Online.loading ? "Lädt …" : Online.error ? Online.error
      : Online.lastFetch ? `Stand ${new Date(Online.lastFetch).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}` : "";
    return `<div class="row between"><span class="pixel t10 gold">ONLINE-RANGLISTE</span>
        <button class="btn sm secondary" data-action="refreshOnline" ${Online.loading ? "disabled" : ""}>${ICONS.spin}</button></div>
      <div class="card sel row between" style="background:#55caf426">
        <span class="ink">${esc(me.name)}</span>
        <span class="pixel t10 gold">${Online.rank ? "#" + Online.rank : "–"}</span>
      </div>
      <div class="dim" style="font-size:16px">Deine Werte: Stufe ${st.stage} · ${fmt(st.dps)}/s · ✧ ${st.prestige} Sternenkerne · ${esc(status)}</div>
      ${Online.top ? leaderRows(Online.top, Online.rank) : ""}
      <div class="dim center" style="font-size:15px">Dein Name ist fest und kann nicht geändert werden.</div>`;
  },

  daily() {
    const now = Date.now(), e = engagement(S, now), claimed = e.giftDay === e.day, idx = e.giftCount % 7;
    const left = Math.ceil((Date.parse(`${e.day}T00:00:00Z`) + 864e5 - now) / 1000);
    const days = DAILY_GIFTS.map((g, i) => `<div class="day ${i === idx && !claimed ? "today" : ""}">
      <span style="font-size:12px">${i + 1}</span>${ICONS.gem}<span>${g}</span>${i === 6 ? ICONS.chest : ""}</div>`).join("");
    const quests = DAILY_QUESTS.map((q) => {
      const done = e.quests.includes(q.id), prog = Math.min(e[q.id], q.goal);
      return `<div class="card">
        <div class="row"><span class="grow ink">${q.name}</span>
          <button class="btn sm secondary" data-action="quest" data-arg="${q.id}" ${done || prog < q.goal ? "disabled" : ""}>${done ? ICONS.check : `${ICONS.gem}${q.gems}`}</button></div>
        <div class="track thin" style="margin-top:8px"><div class="fill" style="width:${(prog / q.goal) * 100}%;background:var(--hp)"></div></div>
        <div class="dim" style="font-size:16px;margin-top:4px">${prog}/${q.goal}</div>
      </div>`;
    }).join("");
    const spun = e.wheelDay === e.day, w = UI.wheel;
    const angle = w ? w.turns * 360 + 330 - w.index * 60 : 0;
    return `<div class="row between dim" style="font-size:16px"><span>TAGESBELOHNUNGEN</span><span>Neu in ${Math.floor(left / 3600)}h ${Math.floor((left % 3600) / 60)}m · UTC</span></div>
      <div class="days">${days}</div>
      <button class="btn" data-action="gift" ${claimed ? "disabled" : ""}>${ICONS.gift}${claimed ? "Heute eingesammelt" : "Tagesgeschenk abholen"}</button>
      <div class="dim" style="font-size:16px">Tag 7: zusätzliche Truhe. Pausen kosten keine Belohnung.</div>
      ${quests}
      <div class="pixel t9 gold" style="margin-top:8px">GLÜCKSRAD</div>
      <div class="wheel-box"><span class="wheel-pointer ink">▼</span><div class="wheel" style="transform:rotate(${angle}deg)">${ICONS.sparkles}</div></div>
      <div class="grid2 dim" style="font-size:16px">${WHEEL.map((p, i) => `<span class="${w?.index === i && !UI.wheelSpinning ? "gold" : ""}">${i + 1}. ${p.label}</span>`).join("")}</div>
      <div class="dim center" style="font-size:16px">Kostenlos · 1× täglich · je 1/6 Chance</div>
      <button class="btn" data-action="spin" ${UI.wheelSpinning || spun ? "disabled" : ""}>${ICONS.spin}${UI.wheelSpinning ? "Dreht …" : spun ? "Morgen wieder verfügbar" : "Kostenlos drehen"}</button>
      ${w && !UI.wheelSpinning ? `<div class="gold center" role="status">Gewonnen: ${WHEEL[w.index].label}</div>` : ""}
      ${UI.dailyMsg ? `<div class="magic center" role="status">${UI.dailyMsg}</div>` : ""}`;
  },

  worldboss() {
    if (!S.online) return `<div class="pixel t10 gold">WELT-BOSS</div><div class="dim">Wähle zuerst deinen Spielernamen.</div>`;
    const st = WB.state;
    if (!st) return `<div class="pixel t10 gold">WELT-BOSS</div><div class="dim center">${WB.error ? esc(WB.error) : "Lade …"}</div>`;
    const boss = WB.boss(st.cycle), per = WB.perHit(S), hp = Math.max(0, st.maxHp - st.damage);
    const left = Math.max(0, st.endsAt - Date.now()), days = Math.floor(left / 864e5), hours = Math.floor((left % 864e5) / 36e5);
    const claims = WB.claimable(S).map((c) => {
      const r = c.defeated ? WB_REWARD.defeated : WB_REWARD.survived, top = c.myRank && c.myRank <= 3;
      return `<div class="card hot"><div class="pixel t9 gold">WOCHE ${c.cycle} · ${c.defeated ? "BESIEGT!" : "VORBEI"}</div>
        <div class="ink" style="font-size:16px;margin-top:4px">Dein Beitrag: ${fmt(c.myPoints)} Punkte${c.myRank ? ` · Platz ${c.myRank}` : ""}</div>
        <div class="magic" style="font-size:16px">${r.gems + (top ? WB_REWARD.top3Gems : 0)} Gems · ${r.chests} Truhe${r.chests > 1 ? "n" : ""}${r.legend ? " · legendäres Teil" : ""}</div>
        <button class="btn" style="margin-top:8px" data-action="wbClaim" data-arg="${c.cycle}">Belohnung abholen</button></div>`;
    }).join("");
    const top = st.top.length ? st.top.map((r, i) => `<div class="row between" style="font-size:16px;padding:3px 0">
        <span class="${i < 3 ? "gold" : "dim"}">#${i + 1}</span><span class="grow ink" style="margin-left:10px">${esc(r.name)}</span><span class="accent">${fmt(r.points)}</span></div>`).join("")
      : `<div class="dim center">Noch niemand hat angegriffen – sei der Erste!</div>`;
    return `<div class="row between"><span class="pixel t10 gold">WELT-BOSS · WOCHE ${st.cycle}</span><span class="dim" style="font-size:15px">noch ${days}T ${hours}h</span></div>
      ${claims}
      <button class="wb-arena ${st.defeated ? "down" : ""}" data-action="wbHit" ${st.defeated ? "disabled" : ""}>
        <img src="${img(boss.img)}" alt="">
        <div class="pixel t10 ${st.defeated ? "hp" : "crit"}">${esc(boss.name)}</div>
        <div class="track" style="margin-top:6px;width:100%"><div class="fill" style="width:${(hp / st.maxHp) * 100}%;background:var(--crit)"></div></div>
        <div class="ink" style="font-size:15px;margin-top:4px">${st.defeated ? "BESIEGT! Belohnung oben abholen." : `${fmt(hp)} / ${fmt(st.maxHp)} HP`}</div>
        ${st.defeated ? "" : `<div class="dim" style="font-size:14px">Tippen zum Angreifen · ${per} Punkte pro Treffer</div>`}
      </button>
      <div class="card"><div class="row between"><span class="ink">Dein Beitrag</span><span class="accent">${fmt(st.myPoints + WB.pending * per)} Punkte</span></div>
        <div class="dim" style="font-size:15px;margin-top:4px">${st.myRank ? `Platz ${st.myRank} von ${st.participants}` : `${st.participants} Spieler dabei`} · max. 3.000 Treffer pro Tag</div>
        <div class="dim" style="font-size:15px">Beute für alle, die mitmachen – noch mehr, wenn der Boss fällt. Top 3: +${WB_REWARD.top3Gems} Gems.</div></div>
      ${WB.error ? `<div class="crit center" style="font-size:15px">${esc(WB.error)}</div>` : ""}
      <div class="pixel t8 dim">TOP 10 DIESE WOCHE</div><div class="card">${top}</div>`;
  },

  bestiary() {
    const n = dexCount(S), total = dexEntries().length;
    const groups = [...BIOMES.map((b) => [b.id, b.name]), ["boss", "BOSSE"]];
    const tab = UI.dexTab ?? biomeFor(S.stage).id;
    const tabs = groups.map(([id, name]) => {
      const list = dexEntries().filter((e) => e.group === id), got = list.filter((e) => S.dex[e.key]).length;
      return `<button class="btn sm ${tab === id ? "" : "secondary"}" style="font-size:14px" data-action="dexTab" data-arg="${id}">${esc(name)} ${got}/${list.length}</button>`;
    }).join("");
    const cards = dexEntries().filter((e) => e.group === tab).map((e) => {
      const kills = S.dex[e.key] || 0;
      return `<div class="dex-card ${kills ? "" : "unknown"}"><img src="${img(e.img)}" alt="" style="${kills ? e.filter ?? "" : ""}">
        <div class="dex-name">${kills ? esc(e.name) : "???"}</div><div class="dim" style="font-size:13px">${kills ? `${fmt(kills)}× besiegt` : "unentdeckt"}</div></div>`;
    }).join("");
    const ms = DEX_MILESTONES.map((m) => {
      const got = S.dexClaimed.includes(m.n), ready = !got && n >= m.n;
      return `<div class="dex-ms ${got ? "got" : ready ? "ready" : ""}"><b>${m.n}</b><span>✧${m.gems}${m.chests ? ` +${m.chests} Truhe${m.chests > 1 ? "n" : ""}` : ""}${m.legend ? " +Legendär" : ""}</span></div>`;
    }).join("");
    const ready = DEX_MILESTONES.filter((m) => n >= m.n && !S.dexClaimed.includes(m.n)).length;
    return `<div class="card"><div class="row between"><span class="pixel t12 ink">${n} / ${total}</span><span class="gold" style="font-size:16px">+${Math.round(n * DEX_GOLD_PER_ENTRY * 100)} % Gold</span></div>
        <div class="track" style="margin-top:8px"><div class="fill" style="width:${(n / total) * 100}%;background:var(--magic)"></div></div>
        <div class="dim" style="font-size:15px;margin-top:6px">Jeder neu besiegte Gegner oder Boss wird eingetragen und gibt dauerhaft +0,5 % Gold.</div></div>
      <div class="dex-mss">${ms}</div>
      <button class="btn secondary" data-action="dexClaim" ${ready ? "" : "disabled"}>${ready ? `${ready} Belohnung${ready > 1 ? "en" : ""} abholen` : "Nächste Belohnung bei " + (DEX_MILESTONES.find((m) => n < m.n)?.n ?? "–")}</button>
      ${UI.dexMsg ? `<div class="gold center" role="status" style="font-size:16px">${esc(UI.dexMsg)}</div>` : ""}
      <div class="dex-tabs">${tabs}</div>
      <div class="dex-grid" data-key="dex-${tab}">${cards}</div>`;
  },

  sets() {
    const cur = activeSet(S);
    return `<div class="dim" style="font-size:16px">Trägst du Waffe und Rüstung aus demselben Set, bekommst du den Set-Bonus zusätzlich.</div>` +
      SETS.map((set) => {
        const ow = set.weapons.filter((id) => S.weapons.includes(id)).length, oa = set.armors.filter((id) => S.armors.includes(id)).length;
        const names = (list, kind) => list.map((id) => {
          const it = ITEM_LIST[kind].find((x) => x.id === id), has = OWNED_LIST[kind] && S[OWNED_LIST[kind]].includes(id);
          return `<span class="${has ? "ink" : "dim"}">${esc(it?.name ?? id)}</span>`;
        }).join(", ");
        return `<div class="card ${cur === set ? "sel" : ""}">
          <div class="row between"><span class="pixel t9 ${cur === set ? "hp" : "gold"}">${esc(set.name.toUpperCase())}${cur === set ? " · AKTIV" : ""}</span><span class="dim" style="font-size:14px">${ow}/${set.weapons.length} W · ${oa}/${set.armors.length} R</span></div>
          <div class="accent" style="font-size:16px;margin-top:4px">${bonusText(set.bonus)}</div>
          <div style="font-size:14px;margin-top:6px"><span class="dim">Waffen:</span> ${names(set.weapons, "weapon")}</div>
          <div style="font-size:14px;margin-top:2px"><span class="dim">Rüstungen:</span> ${names(set.armors, "armor")}</div></div>`;
      }).join("");
  },

  pass() {
    const now = Date.now(), p = passState(S, now), lvl = passLevel(p);
    const left = passSeasonEnd(p.season) - now, days = Math.floor(left / 864e5), hours = Math.floor((left % 864e5) / 36e5);
    const inLevel = lvl >= PASS.levels ? PASS.xpPerLevel : p.xp % PASS.xpPerLevel;
    const open = (() => { let n = 0; for (let l = 1; l <= lvl; l++) { if (!p.free.includes(l)) n++; if (p.premium && !p.prem.includes(l)) n++; } return n; })();
    const quests = PASS_QUESTS.map((q) => {
      const done = p.done.includes(q.id), prog = Math.min(p.q[q.id], q.goal);
      return `<div class="card">
        <div class="row"><span class="grow ink">${q.name}</span>
          <button class="btn sm secondary" data-action="passQuest" data-arg="${q.id}" ${done || prog < q.goal ? "disabled" : ""}>${done ? ICONS.check : `+${fmt(q.xp)} XP`}</button></div>
        <div class="track thin" style="margin-top:8px"><div class="fill" style="width:${(prog / q.goal) * 100}%;background:var(--magic)"></div></div>
        <div class="dim" style="font-size:16px;margin-top:4px">${fmt(prog)}/${fmt(q.goal)}</div></div>`;
    }).join("");
    const cell = (l, premium) => {
      const r = passReward(l, premium, p.season), list = premium ? p.prem : p.free;
      const got = list.includes(l), locked = l > lvl || (premium && !p.premium);
      const special = r.skin || r.legend || r.item;
      const mark = got ? ICONS.check : premium && !p.premium ? "🔒" : "";
      if (r.item) {
        const it = ITEM_LIST[r.item.kind].find((x) => x.id === r.item.id), isW = r.item.kind === "weapon";
        return `<div class="pass-cell wpn ${premium ? "prem" : ""} ${got ? "got" : locked ? "locked" : "ready"} special">
          <div class="row" style="gap:4px">${mark}<img class="${isW ? "pass-wpn" : "pass-arm"}" src="${img(isW ? "wpn-" + it.id : it.img)}" alt=""></div>
          <span>${esc(it.name)}</span></div>`;
      }
      return `<div class="pass-cell ${premium ? "prem" : ""} ${got ? "got" : locked ? "locked" : "ready"} ${special ? "special" : ""}">
        ${mark}<span>${esc(passRewardText(r))}</span></div>`;
    };
    // Zuerst die Stufen um den aktuellen Stand, damit man nicht weit scrollen muss
    const rows = Array.from({ length: PASS.levels }, (_, i) => i + 1).map((l) =>
      `<div class="pass-row ${l <= lvl ? "reached" : ""}"><div class="pass-lv pixel t9">${l}</div>${cell(l, false)}${cell(l, true)}</div>`).join("");
    return `<div class="row between"><span class="pixel t10 gold">SAISON ${p.season}</span><span class="dim" style="font-size:16px">endet in ${days}T ${hours}h</span></div>
      <div class="card"><div class="row between"><span class="pixel t12 ink">STUFE ${lvl}/${PASS.levels}</span>
        <span class="magic" style="font-size:16px">${lvl >= PASS.levels ? "MAX" : `${fmt(inLevel)}/${fmt(PASS.xpPerLevel)} XP`}</span></div>
        <div class="track" style="margin-top:8px"><div class="fill" style="width:${(inLevel / PASS.xpPerLevel) * 100}%;background:var(--magic)"></div></div>
        <div class="dim" style="font-size:15px;margin-top:6px">XP: ${PASS.xp.tapKill} pro Klick-Kill · ${PASS.xp.afkKill} pro AFK-Kill · ${PASS.xp.bossMin}–${PASS.xp.bossMax} pro Boss · Wochenaufgaben</div></div>
      ${p.premium ? `<div class="card sel gold center pixel t9">★ PREMIUM AKTIV ★</div>`
        : `<button class="btn" data-action="passPremium" ${S.gems < PASS.premiumGems ? "disabled" : ""}>Premium freischalten · ✧ ${PASS.premiumGems} Gems</button>
           <div class="dim center" style="font-size:15px">Premium gilt für diese Saison und schaltet auch alle schon erreichten Premium-Stufen frei.</div>`}
      <button class="btn secondary" data-action="passClaimAll" ${open ? "" : "disabled"}>${open ? `${open} Belohnung${open > 1 ? "en" : ""} abholen` : "Nichts abzuholen"}</button>
      ${UI.passMsg ? `<div class="gold center" role="status" style="font-size:16px">${esc(UI.passMsg)}</div>` : ""}
      <div class="row between dim" style="font-size:16px;margin-top:6px"><span>WOCHENAUFGABEN</span><span>neu in ${Math.ceil(((passWeek(now) + 1) * 7 * 864e5 + PASS.epoch - now) / 864e5)}T</span></div>
      ${quests}
      <div class="pass-row pass-head dim"><div class="pass-lv">LV</div><div>GRATIS</div><div class="gold">PREMIUM</div></div>
      ${rows}`;
  },

  chests() {
    const e = engagement(S);
    return `<div class="row" style="padding:12px 0"><span class="gold svgbox" style="width:48px;height:48px">${ICONS.chest}</span>
        <div><div class="pixel t10 ink">BEUTETRUHEN</div><div class="gold" style="margin-top:8px">${e.chests} verfügbar</div></div></div>
      <button class="btn" data-action="openChest" ${e.chests ? "" : "disabled"}>${ICONS.chest}Truhe öffnen</button>
      <div class="dim" style="font-size:16px">Eine Truhe pro ${MONSTERS_PER_CHEST} Monster und für jeden Boss.</div>
      <div class="track"><div class="fill" style="width:${(e.chestProgress / MONSTERS_PER_CHEST) * 100}%;background:var(--gold)"></div></div>
      <div class="gold" style="font-size:16px">${e.chestProgress}/${MONSTERS_PER_CHEST} bis zur nächsten Truhe</div>
      <div class="pixel t9 dim" style="margin-top:8px">BEUTECHANCEN</div>
      ${CHEST_ODDS.map((o) => `<div class="row between r-${o.rarity}"><span>${RARITY[o.rarity].label}</span><span>${o.chance}%</span></div>`).join("")}
      <div class="dim" style="font-size:16px">Du bekommst Ausrüstung oder ein Pet der gezogenen Seltenheit. Neue Teile werden freigeschaltet, doppelte bekommen einen Stern (bis ★5, je Stern +25 % auf alle Werte). Ist alles auf ★5, gibt es 5 / 15 / 40 / 100 Gems.</div>`;
  },

  prestige() {
    const e = engagement(S), gain = prestigeGain(S);
    return `<div class="gold svgbox" style="width:64px;height:64px;margin:12px auto">${ICONS.trophy}</div>
      <div class="pixel t12 gold center">PRESTIGE</div>
      <div class="ink center">${e.prestige} Sternenkerne</div>
      <div class="accent center">Dauerhaft +${Math.round(e.prestige * PRESTIGE_BONUS * 100)}% Schaden & Gold</div>
      <div class="dim">Aufstieg ab Stufe ${PRESTIGE_STAGES}. Je ${PRESTIGE_STAGES} aktuelle Stufen gibt es einen Sternenkern mit +20% Schaden und Gold.</div>
      <div class="card ink">Bleibt erhalten: Ausrüstung, Pets, Skins, Gems, Erfolge, Truhen und Tagesbelohnungen.<br><span class="crit">Zurückgesetzt: Stufe, Gold und Upgrades. Du startest mit Blaster und Weste.</span></div>
      <button class="btn" data-action="askPrestige" ${gain ? "" : "disabled"}>${ICONS.sparkles}${gain ? `Aufsteigen · +${gain} Sternenkerne` : `Erreiche Stufe ${PRESTIGE_STAGES}`}</button>`;
  },

  settings() {
    return `<div class="pixel t9 dim">EINSTELLUNGEN</div>
      <button class="btn secondary" data-action="toggleSound">Sound: ${S.sound ? "AN" : "AUS"}</button>
      <div class="pixel t9 dim" style="margin-top:4px">SPIELSTAND</div>
      <div class="dim" style="font-size:16px">Wird automatisch auf diesem Gerät gespeichert${UI.lastSave ? ` · zuletzt ${new Date(UI.lastSave).toLocaleTimeString("de-DE")}` : ""}.</div>
      ${UI.storagePersisted ? `<div class="hpc" style="font-size:16px">✓ Dauerhafter Speicher aktiv</div>`
        : `<div class="card gold" style="font-size:16px">Tipp: Füge das Spiel zum Home-Bildschirm hinzu (Safari: Teilen → „Zum Home-Bildschirm“). Dann löscht der Browser den Spielstand nicht, wenn du länger nicht spielst.</div>`}
      <div class="grid2"><button class="btn secondary" data-action="downloadBackup">Backup speichern</button><button class="btn secondary" data-action="pickBackup">Backup laden</button></div>
      <input id="backupFile" type="file" accept=".txt,.json,text/plain,application/json" hidden>
      <div class="dim" style="font-size:16px;margin-top:4px">Oder per Code (z. B. um den Spielstand auf ein anderes Gerät zu übertragen):</div>
      <textarea id="saveCode" rows="4" placeholder="Spielstand-Code hier einfügen …"></textarea>
      <div class="grid2"><button class="btn secondary" data-action="export">Exportieren</button><button class="btn secondary" data-action="import">Importieren</button></div>
      <button class="btn danger" data-action="reset">Neu starten</button>
      ${UI.settingsMsg ? `<div class="accent center" style="font-size:16px">${esc(UI.settingsMsg)}</div>` : ""}`;
  },
};

/* ---------- Dialoge ---------- */

/** Gegnername immer einzeilig: bei Bedarf Schrift verkleinern (mind. 7 px) */
let fittedName = "";
function fitMonName(force = false) {
  const e = el.monName, key = e.textContent + "|" + e.parentElement.clientWidth;
  if (!force && key === fittedName) return;
  fittedName = key;
  e.style.fontSize = "";
  const full = parseFloat(getComputedStyle(e).fontSize);
  if (e.scrollWidth > e.clientWidth + 1) e.style.fontSize = Math.max(7, Math.floor(full * e.clientWidth / e.scrollWidth * 10) / 10) + "px";
}
addEventListener("resize", () => fitMonName(true));

function renderModal() {
  // Ohne Spielernamen geht es nicht weiter: Namensabfrage (nach einem evtl. Willkommen-Dialog)
  if (!UI.modal && !S.online && UI.loaded) UI.modal = { type: "name" };
  const m = UI.modal;
  el.modal.hidden = !m;
  if (!m) { el.modal.innerHTML = ""; el.modal.dataset.type = ""; return; }
  let html = "";
  if (m.type === "welcome") {
    html = `<h2 class="pixel gold" style="font-size:14px">WILLKOMMEN ZURÜCK!</h2>
      <p class="dim">${fmtDuration(m.seconds)}</p><p class="gold">+${fmt(m.gold)} Gold</p><p class="dim">${fmt(m.kills)} Monster besiegt</p>${m.passXp ? `<p class="magic">+${fmt(m.passXp)} Battle-Pass-XP</p>` : ""}
      <button class="btn" data-action="closeModal">Weiterkämpfen</button>`;
  } else if (m.type === "chest") {
    const r = m.reward;
    let pic = `<span>${ICONS.gem}</span>`;
    if (r.kind === "weapon") pic = weaponIcon(weaponById(r.id), null, "wpn");
    else if (r.kind === "armor") pic = `<img class="pixelated" src="${img(armorById(r.id).img)}" alt="">`;
    else if (r.kind === "pet") pic = `<img class="pixelated" src="${img(petById(r.id).img)}" alt="">`;
    html = `<div class="pixel t12 gold">TRUHE GEÖFFNET!</div><div class="dim" style="font-size:18px">Deine Beute wurde eingesammelt.</div>
      <div class="loot-reveal"><div class="loot-glow">${pic}</div><div class="pixel t11 r-${r.rarity}" style="line-height:2">${esc(r.name)}</div>
        ${r.kind ? `<div class="${r.isNew ? "accent" : "gold"}" style="font-size:20px">${r.isNew ? "NEU FREIGESCHALTET" : `Aufgewertet: ${starText(r.stars)} (+${Math.round((r.stars - 1) * STAR_BONUS * 100)} %)`}</div>` : ""}</div>
      <button class="btn" data-action="closeModal">Weiter</button>`;
  } else if (m.type === "name") {
    html = `<div class="pixel t12 gold">WIE HEISST DU?</div>
      <div class="dim" style="font-size:18px">Wähle deinen Spielernamen für die Online-Rangliste (2–16 Zeichen). <b class="ink">Der Name kann später nicht mehr geändert werden.</b></div>
      <input id="nameInput" class="text-input" maxlength="16" placeholder="Dein Spielername" autocomplete="off" autocapitalize="off" enterkeyhint="done">
      <div id="nameMsg" class="crit center" style="font-size:16px;min-height:18px">${esc(UI.nameNote || "")}</div>
      <button class="btn" id="nameBtn" data-action="chooseName">Los geht's</button>`;
  } else if (m.type === "prestige") {
    html = `<div class="pixel t12 gold">AUFSTIEG BESTÄTIGEN</div>
      <div class="dim" style="font-size:18px">Stufe, Gold und Upgrades werden zurückgesetzt. Deine Sammlung bleibt erhalten. Du bekommst ${prestigeGain(S)} Sternenkerne.</div>
      <button class="btn" data-action="doPrestige">Jetzt aufsteigen</button>
      <button class="btn secondary" data-action="closeModal">Abbrechen</button>`;
  }
  if (el.modal.dataset.type !== m.type + (m.key || "")) {
    el.modal.dataset.type = m.type + (m.key || "");
    el.modal.innerHTML = `<div class="dialog" role="dialog" aria-modal="true">${html}</div>`;
  }
}

function render() {
  renderScene();
  renderPanel();
  renderModal();
}

/* ---------- Bedienung ---------- */

const ACTIONS = {
  tab(id) {
    if (id === "leaderboard" && Date.now() - Online.lastFetch > 15000) Online.refresh();
    if (id === "worldboss" && Date.now() - WB.lastFetch > 10000) WB.refresh();
    UI.tab = UI.tab === id && id === "settings" ? "up" : id;
    UI.preview = null;
    UI.settingsMsg = "";
  },
  toggleSound() { Sound.unlock(); setState({ ...S, sound: !S.sound }); Sound.setEnabled(S.sound); },
  upgrade(key, btn) { buyUpgrade(btn.dataset.kind, key); },
  gear(id, btn) { gearClick(btn.dataset.kind, id); },
  claimAch() { setState(claimAchievements(S)); },
  gearTab(k) { UI.gearTab = k; },
  skinTab(k) { UI.skinTab = k; UI.preview = null; },
  preview(id) { UI.preview = UI.preview?.id === id ? null : { ...skinById(id), target: UI.skinTab }; },
  buySkin(id, btn) { buySkin(id, btn.dataset.kind); },
  equipSkin(id, btn) { equipSkin(btn.dataset.kind, id); },
  gift() {
    const e = engagement(S), idx = e.giftCount % 7;
    if (e.giftDay === e.day) return;
    setState(claimDailyGift(S));
    UI.dailyMsg = `+${DAILY_GIFTS[idx]} Gems${idx === 6 ? " · +1 Truhe" : ""}`;
  },
  quest(id) {
    const before = S;
    setState(claimQuest(S, id));
    if (S !== before) UI.dailyMsg = `+${DAILY_QUESTS.find((q) => q.id === id).gems} Gems`;
  },
  spin() {
    const e = engagement(S);
    if (UI.wheelSpinning || e.wheelDay === e.day) return;
    const index = Math.floor(Math.random() * WHEEL.length);
    setState(spinWheel(S, index));
    UI.wheel = { index, turns: (UI.wheel?.turns ?? 0) + 5 };
    UI.wheelSpinning = true;
    setTimeout(() => { UI.wheelSpinning = false; requestRender(); }, 2200);
  },
  wbHit() {
    if (!WB.state || WB.state.defeated) return;
    const now = Date.now();
    WB.taps = WB.taps.filter((t) => now - t < 1000);
    if (WB.taps.length >= WB_MAX_TAPS_PER_S) return;
    WB.taps.push(now); WB.pending++;
    el.panel.querySelector(".wb-arena img")?.animate([{ transform: "scale(1)" }, { transform: "scale(0.94) rotate(-2deg)" }, { transform: "scale(1)" }], { duration: 140 });
  },
  wbClaim(cycle) {
    const c = WB.claimable(S).find((x) => x.cycle === Number(cycle));
    if (!c) return;
    const r = c.defeated ? WB_REWARD.defeated : WB_REWARD.survived, top = c.myRank && c.myRank <= 3;
    const e = engagement(S); e.chests += r.chests;
    let save = { ...S, gems: S.gems + r.gems + (top ? WB_REWARD.top3Gems : 0), engagement: e, wbClaimed: [...S.wbClaimed, c.cycle] };
    if (r.legend) save = grantPassReward(save, { legend: 1 }).save;
    setState(save);
  },
  dexTab(id) { UI.dexTab = id; },
  dexClaim() {
    const n = dexCount(S); let save = S; const got = [];
    for (const m of DEX_MILESTONES) {
      if (n < m.n || save.dexClaimed.includes(m.n)) continue;
      const e = engagement(save); e.chests += m.chests;
      save = { ...save, gems: save.gems + m.gems, engagement: e, dexClaimed: [...save.dexClaimed, m.n] };
      if (m.legend) { const r = grantPassReward(save, { legend: 1 }); save = r.save; got.push(r.text); }
      got.push(`${m.gems} Gems${m.chests ? ` + ${m.chests} Truhe${m.chests > 1 ? "n" : ""}` : ""}`);
    }
    if (!got.length) return;
    setState(save); UI.dexMsg = got.join(" · ");
  },
  passQuest(id) { setState(claimPassQuest(S, id)); },
  passPremium() {
    if (!confirm(`Premium-Pass für ${PASS.premiumGems} Gems freischalten?`)) return;
    setState(buyPassPremium(S)); UI.passMsg = "Premium freigeschaltet!";
  },
  passClaimAll() {
    const r = claimPassAll(S);
    if (!r.texts.length) return;
    setState(r.save);
    UI.passMsg = r.texts.length > 3 ? `${r.texts.length} Belohnungen erhalten` : r.texts.join(" · ");
  },
  openChest() {
    const r = openChest(S);
    if (!r.reward) return;
    setState(passTrack(r.save, "chests"));
    UI.modal = { type: "chest", reward: r.reward, key: Date.now() };
  },
  askPrestige() { if (prestigeGain(S)) UI.modal = { type: "prestige" }; },
  doPrestige() {
    const next = ascend(S);
    UI.modal = null;
    if (next !== S) { resetFight(next); Sound.play("biome", biomeFor(1).tone); }
  },
  closeModal() { UI.modal = null; },
  /** Aus dem Farm-Modus zurück zum Boss */
  goBoss() {
    if (!S.farmBoss) return;
    const stage = S.farmBoss;
    resetFight({ ...S, stage, kills: 0, hp: monsterHp(stage), farmBoss: null });
    showBanner(el.stageBanner, `<div class="stage-banner center"><div class="pixel stage-big">STUFE ${stage}</div><div class="dim" style="margin-top:12px">Auf ein Neues!</div></div>`, 1600);
  },
  export() {
    const code = exportCode(S), box = $("saveCode");
    if (box) box.value = code;
    UI.settingsMsg = "Code erstellt";
    navigator.clipboard?.writeText(code).then(() => { UI.settingsMsg = "Code kopiert!"; requestRender(); }, () => {});
  },
  downloadBackup() { downloadBackup(); UI.settingsMsg = "Backup-Datei gespeichert"; },
  pickBackup() { $("backupFile")?.click(); },
  import() {
    const box = $("saveCode");
    if (!box || !box.value.trim()) { UI.settingsMsg = "Bitte zuerst einen Code einfügen"; return; }
    try { resetFight(importCode(box.value)); UI.settingsMsg = "Spielstand geladen!"; box.value = ""; }
    catch { UI.settingsMsg = "Ungültiger Spielstand-Code"; }
  },
  /** Name beim ersten Start festlegen (danach nicht mehr änderbar) */
  async chooseName() {
    const input = $("nameInput"), msg = $("nameMsg"), btn = $("nameBtn");
    if (!input || btn.disabled || S.online) return;
    const name = input.value.trim().replace(/\s+/g, " ");
    const problem = nameProblem(name);
    if (problem) { msg.textContent = problem; return; }
    const me = Online.newIdentity(name);
    btn.disabled = true; msg.textContent = ""; btn.textContent = "Moment …";
    if (navigator.onLine) {
      try {
        await Online.rpc("submit_score", { p_player: me.id, p_secret: me.secret, p_name: me.name, ...(({ stage, dps, prestige }) =>
          ({ p_stage: stage, p_dps: dps, p_prestige: prestige }))(Online.stats(S)) });
        Online.lastSubmit = Date.now();
      } catch (e) {
        // Vom Server abgelehnter Name: neu wählen. Andere Fehler (Netz, Limit): trotzdem weiterspielen, Meldung folgt später.
        if (/Name/.test(e.message)) { msg.textContent = nameError(e.message);
          btn.disabled = false; btn.textContent = "Los geht's"; return; }
      }
    }
    UI.modal = null; UI.nameNote = "";
    setState({ ...S, online: me });
    saveGame();
    Online.refresh();
    requestRender();
  },
  refreshOnline() { Online.refresh(); },
  reset() {
    if (!confirm("Wirklich alles zurücksetzen?")) return;
    UI.modal = null;
    resetFight({ ...newGame(), online: S.online });   // Online-Konto bleibt
    UI.settingsMsg = "Neues Spiel gestartet";
  },
};

function bindEvents() {
  document.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-action]");
    if (!btn || btn.disabled) return;
    const fn = ACTIONS[btn.dataset.action];
    if (!fn) return;
    fn(btn.dataset.arg, btn);
    requestRender();
  });
  el.arena.addEventListener("pointerdown", (ev) => { ev.preventDefault(); onTap(ev.clientX, ev.clientY); });
  el.arena.addEventListener("keydown", (ev) => {
    if (ev.key !== " " && ev.key !== "Enter") return;
    ev.preventDefault();
    const r = el.arena.getBoundingClientRect();
    onTap(r.left + r.width / 2, r.top + r.height / 2);
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && ev.target.id === "nameInput") { ev.preventDefault(); ACTIONS.chooseName(); }
  });
  // Beim Verlassen sofort speichern
  document.addEventListener("change", async (ev) => {
    if (ev.target.id !== "backupFile" || !ev.target.files[0]) return;
    try {
      resetFight(importCode(await ev.target.files[0].text()));
      UI.settingsMsg = "Backup geladen!";
    } catch { UI.settingsMsg = "Diese Datei ist kein gültiges Backup"; }
    ev.target.value = "";
    requestRender();
  });
  // Kein Zoomen (Zwei-Finger-Geste in Safari) und kein Menü bei langem Drücken
  for (const type of ["gesturestart", "gesturechange", "gestureend"]) {
    document.addEventListener(type, (ev) => ev.preventDefault(), { passive: false });
  }
  document.addEventListener("touchmove", (ev) => { if (ev.touches.length > 1) ev.preventDefault(); }, { passive: false });
  document.addEventListener("contextmenu", (ev) => { if (!["TEXTAREA", "INPUT"].includes(ev.target.tagName)) ev.preventDefault(); });
  document.addEventListener("dragstart", (ev) => ev.preventDefault());
  window.addEventListener("pagehide", saveGame);
  document.addEventListener("visibilitychange", () => document.hidden && saveGame());
}

/* =========================================================
   8. START
   ========================================================= */

/** Eingebettete Bilder einmal in Blob-URLs umwandeln (kurze URLs → schnelleres Zeichnen) */
function prepareImages() {
  for (const [key, uri] of Object.entries(window.ASSETS || {})) {
    if (!uri.startsWith("data:image")) continue;
    const [head, b64] = uri.split(",");
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    window.ASSETS[key] = URL.createObjectURL(new Blob([bytes], { type: head.slice(5, head.indexOf(";")) }));
  }
}

function loadFonts() {
  const fonts = [["Press Start 2P", "font-pixel"], ["VT323", "font-body"]];
  for (const [family, key] of fonts) {
    if (!img(key)) continue;
    const f = new FontFace(family, `url(${img(key)})`);
    f.load().then((loaded) => { document.fonts.add(loaded); requestRender(); }).catch(() => {});
  }
}

function init() {
  for (const id of ["goldText", "gemText", "stageText", "soundBtn", "settingsBtn", "sceneBg", "particles", "sceneFx", "combo",
    "heroBody", "heroImg", "weaponImg", "petWrap", "petImg", "pet2Wrap", "pet2Img", "grass", "bossTag", "monName", "monInfo", "hpText", "hpMax", "bossRow",
    "bossTimer", "hpBar", "arena", "shots", "floats", "deathFx", "monIdle", "monHit", "monImg", "telegraph", "msgBanner",
    "lootBanner", "stageBanner", "timeoutOverlay", "timeoutStage", "bossBtn", "bossBtnStage", "panel", "modal"]) el[id] = $(id);

  prepareImages();
  loadFonts();
  el.grass.style.backgroundImage = `url(${img("grass")})`;
  el.settingsBtn.innerHTML = ICONS.settings;

  // Spielstand laden + Offline-Belohnung
  try {
    const saved = loadGame();
    if (saved) {
      const off = offlineEarnings(saved, Date.now());
      S = off ? { ...saved, gold: saved.gold + off.gold, totalKills: saved.totalKills + off.kills, totalGoldEarned: saved.totalGoldEarned + off.gold } : saved;
      // AFK-Kills während man weg war: 1 XP pro Kill (gedeckelt)
      if (off?.kills) { off.passXp = Math.min(PASS.offlineXpMax, off.kills * PASS.xp.afkKill); S = passTrack(S, null, 0, off.passXp); }
      if (off && off.gold > 0) UI.modal = { type: "welcome", ...off };
    }
  } catch {}
  UI.loaded = true;
  Sound.muted = !S.sound;

  bindEvents();
  startBossFight();

  // Auto-Klinge: jede Sekunde
  setInterval(() => autoHit(autoDps(S), "hero"), 1000);
  // Pet: jede Sekunde
  setInterval(() => autoHit(petDamage(S, petById(S.pet)), "pet"), PET_INTERVAL_MS);
  // Zweites Pet leicht versetzt, damit nicht beide gleichzeitig schießen
  setTimeout(() => setInterval(() => autoHit(petDamage(S, petById(S.pet2)), "pet2"), PET_INTERVAL_MS), PET_INTERVAL_MS / 2);
  // Sicherheits-Speichern + Countdown im Tages-Tab
  setInterval(() => { saveGame(); }, 5000);
  // Online-Rangliste: regelmäßig melden (nur wenn mitgemacht wird)
  setInterval(() => Online.submit(), 15000);
  // Welt-Boss: Treffer alle 4 s melden, Stand alle 20 s neu laden (nur wenn der Reiter offen ist)
  setInterval(() => { if (WB.pending > 0) WB.flush(); else if (UI.tab === "worldboss" && Date.now() - WB.lastFetch > 20000) WB.refresh(); }, 4000);
  setTimeout(() => Online.submit(true), 3000);
  requestPersistentStorage();
  setInterval(() => { if (UI.tab === "daily") requestRender(); }, 1000);

  saveGame();
  render();
}

document.addEventListener("DOMContentLoaded", init);
