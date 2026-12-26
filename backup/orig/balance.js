// =====================================================================
//  LEAD TO GOLD — balance.js
//  Every cost, time and rate in the game lives in this file.
//  Change numbers here; you never need to touch game.js or ui.js.
//
//  Cost objects:   { lead: 10, essence: 5 }  (resource ids below)
//  Leveled costs:  cost = base * growth ^ level   (rounded up)
//  Conditions:     { made:{lead:5}, gathered:{herbs:10}, tools:{sickle:1},
//                    appr:{gatherer:1}, apprTotal:2, books:['liberJovis'],
//                    vessels:2, clicks:20 }   (all must be true)
// =====================================================================
var BALANCE = {
  version: 1,

  // ---- General ---------------------------------------------------------
  autosaveSeconds: 30,          // autosave interval
  offlineCapHours: 8,           // max offline progress
  // Rebirth ("Calcinate the workshop"): after the first Opus Nigrum you may start the
  // Nigredo again and keep Philosophical Salt, earned from all essence made in the run.
  // salt = floor(sqrt(essence made / saltDivisor)); each salt makes apprentices,
  // vessels and hands this much faster, forever.
  rebirth: { saltDivisor: 6000, bonusPerSalt: 0.10,
    // "Ash memories": from the Nth calcination on, every new run starts with these
    headStart: [
      { after: 1, kind: 'tool', id: 'sickle' },
      { after: 2, kind: 'appr', id: 'gatherer' },
      { after: 3, kind: 'tool', id: 'cucurbit' },
      { after: 4, kind: 'appr', id: 'stoker' },
      { after: 5, kind: 'appr', id: 'digger' },
    ] },
  offlineMinSeconds: 60,        // below this, no "while you were away" popup
  tickMs: 100,                  // simulation step in the browser

  // ---- Resources (order = display order) -------------------------------
  resources: {
    herbs:    { name: 'Herbs',    kind: 'material', color: '#5f7a3a' },
    minerals: { name: 'Minerals', kind: 'material', color: '#7a6a58' },
    salts:    { name: 'Salts',    kind: 'material', color: '#c9c2b0' },
    lead:     { name: 'Lead',     kind: 'metal',    color: '#4a4a52', planet: 'saturn' },
    tin:      { name: 'Tin',      kind: 'metal',    color: '#9aa7ad', planet: 'jupiter' },
    iron:     { name: 'Iron',     kind: 'metal',    color: '#8c3b25', planet: 'mars' },
    essence:  { name: 'Essence',  kind: 'essence',  color: '#b8862b' },
  },

  // ---- Gathering (click on the shelf) ----------------------------------
  // perClick is the base amount; tools add to it.
  gather: {
    herbs:    { perClick: 1, unlock: {} },
    minerals: { perClick: 1, unlock: {} },
    salts:    { perClick: 1, unlock: { books: ['liberJovis'] } },
  },

  // ---- Alembic recipes --------------------------------------------------
  // time = seconds per batch at base speed. Batch size multiplies in & out.
  recipes: {
    lead: { name: 'Calcination',   desc: 'Herbs and minerals, burnt to a black calx.',
            in: { herbs: 3, minerals: 2 },          out: { lead: 1, essence: 1 }, time: 3,
            unlock: {} },
    tin:  { name: 'Dissolution',   desc: 'Lead dissolved in brine, reborn as tin.',
            in: { lead: 2, salts: 3 },              out: { tin: 1, essence: 2 },   time: 12,
            unlock: { books: ['liberJovis'] } },
    iron: { name: 'Fixation',      desc: 'Tin fixed with salt and stone into iron.',
            in: { tin: 3, minerals: 8, salts: 6 },  out: { iron: 1, essence: 5 },  time: 26,
            unlock: { books: ['liberMartis'] } },
  },

  // ---- Music: loops in music/ (.ogg, with .mp3 for browsers without ogg). Each plays `repeats` times, fades, then a pause.
  music: { repeats: 3, fadeSeconds: 5, pauseSeconds: 25, tracks: [
    { file: 'bards-tale', title: 'The Bard\u2019s Tale' },
    { file: 'old-tower-inn', title: 'The Old Tower Inn' },
  ] },

  // ---- Opening story: paintings in art/, one line each. cam = [zoom, x%, y%] at the start and at the end
  // (keep zoom >= 1.08: the paintings have torn edges); glow = centre of the flame and size, in % of the picture.
  intro: [
    { file: 'intro-1', seconds: 7, text: 'Florence, 1503. My master is dying.', cam: [[1.1, -2, 1], [1.28, 5, 2]], glow: [42.7, 30, 26] },
    { file: 'intro-2', seconds: 9, text: 'He gives me his book. \u201CI turned lead into tin, and tin into iron. Never into gold.\u201D', cam: [[1.32, 0, -4], [1.1, 0, 0]], glow: [61.4, 26, 30] },
    { file: 'intro-3', seconds: 7, text: 'He is gone. The last page is blank.', cam: [[1.1, 3, 0], [1.34, 5, -6]], glow: [50.8, 30, 28] },
    { file: 'intro-4', seconds: 0, text: 'The furnace is cold. I light it again.', cam: [[1.12, 4, -4], [1.34, -6, -12]], glow: [64, 78, 36], button: 'Light the furnace' },
  ],

  // ---- Risk: push the fire. A pushed vessel works mult times faster, but its heat rises
  // (full after heatSeconds pushed) and every second it may crack: chance = risk * heat^curve.
  // A crack loses the batch and the vessel rests crackSeconds. Released, it cools in coolSeconds.
  push: { unlock: { books: ['astrolabe'] }, mult: 3, heatSeconds: 12, coolSeconds: 10, risk: 0.6, curve: 3, crackSeconds: 12 },
  handsPerSecond: 3,            // useful gathering clicks per second: clicking faster than this gives nothing more
  baseVessels: 1,               // alembics at the start
  baseBatch: 1,                 // items per firing at the start

  // ---- Planetary hours ---------------------------------------------------
  // The clock turns through the 7 planets (Chaldean order).
  // Each hour lasts hourSeconds of game time.
  planetsUnlock: { made: { tin: 12 } },   // the clock (and its bonuses) appear from here on: after tin has had time to sink in
  planetHourSeconds: 30,
  planetBonusBase: 2,           // multiplier during a planet's hour
  planetBonusAstrolabe: 3,      // multiplier once the Astrolabe is owned
  planets: [
    { id: 'saturn',  name: 'Saturn',  glyph: '\u2644', effect: 'recipe', target: 'lead',    text: 'Lead matures faster' },
    { id: 'jupiter', name: 'Jupiter', glyph: '\u2643', effect: 'recipe', target: 'tin',     text: 'Tin matures faster' },
    { id: 'mars',    name: 'Mars',    glyph: '\u2642', effect: 'recipe', target: 'iron',    text: 'Iron matures faster' },
    { id: 'sun',     name: 'Sun',     glyph: '\u2609', effect: 'essence',                   text: 'More essence from every firing' },
    { id: 'venus',   name: 'Venus',   glyph: '\u2640', effect: 'apprentices',               text: 'Apprentices work harder' },
    { id: 'mercury', name: 'Mercury', glyph: '\u263F', effect: 'speed',                     text: 'All alembics work faster' },
    { id: 'moon',    name: 'Moon',    glyph: '\u263D', effect: 'herbs',                     text: 'Herbs grow abundant' },
  ],

  // ---- Will-o'-the-wisp: a spark that sometimes rises from the furnace.
  // Click it before it fades for a random blessing.
  spark: {
    unlock: { made: { lead: 3 } },
    firstDelay: 25,             // seconds before the very first spark
    minDelay: 50, maxDelay: 100, // seconds between sparks
    life: 10,                   // seconds it stays clickable
    blessings: [
      { id: 'fervor',  weight: 4, seconds: 30, mult: 2, text: 'Fervor! Alembics work twice as fast for 30 s' },
      { id: 'essence', weight: 3, pct: 0.15, min: 10, text: 'A breath of quintessence' },
      { id: 'harvest', weight: 3, seconds: 45, min: 15, text: 'Bountiful harvest' },
    ],
  },

  // ---- Instruments (leveled upgrades) ------------------------------------
  // effect types: click (+value per click of target), speed (+value fraction),
  //               batch (+value), vessel (+1 alembic), clickMult (x value)
  tools: {
    sickle:    { name: 'Bronze Sickle',    desc: '+1 herb per gather, Herb Gatherers +25%.',
                 effect: 'click', target: 'herbs', value: 1, apprBonus: 0.25,
                 cost: { lead: 2 }, growth: 1.55, max: 15, unlock: { made: { lead: 1 } } },
    pick:      { name: "Miner's Pick",     desc: '+1 mineral per gather, Stone Diggers +25%.',
                 effect: 'click', target: 'minerals', value: 1, apprBonus: 0.25,
                 cost: { lead: 3 }, growth: 1.55, max: 15, unlock: { made: { lead: 2 } } },
    bellows:   { name: 'Leather Bellows',  desc: 'Alembics work 15% faster.',
                 effect: 'speed', value: 0.15,
                 cost: { lead: 5, essence: 3 }, growth: 1.9, max: 10, unlock: { made: { lead: 4 } } },
    glassware: { name: 'Venetian Glass',   desc: 'Each firing does one more batch (uses more ingredients too).',
                 effect: 'batch', value: 1,
                 cost: { lead: 7, essence: 5 }, growth: 2.1, max: 12, unlock: { made: { lead: 6 } } },
    cucurbit:  { name: 'Second Alembic',   desc: 'Another vessel on the furnace.',
                 effect: 'vessel', value: 1,
                 cost: { lead: 10, essence: 5 }, growth: 1, max: 1, unlock: { made: { lead: 5 } } },
    saltpan:   { name: 'Salt Pan',         desc: '+1 salt per gather, Brine Boilers +25%.',
                 effect: 'click', target: 'salts', value: 1, apprBonus: 0.25,
                 cost: { lead: 5, tin: 1 }, growth: 1.55, max: 15, unlock: { books: ['liberJovis'] } },
    athanor:   { name: 'Athanor',          desc: 'A tower furnace: a third vessel.',
                 effect: 'vessel', value: 1,
                 cost: { tin: 190, essence: 1800 }, growth: 1, max: 1, unlock: { made: { tin: 22 } } },
    ironTools: { name: 'Iron Tools',       desc: 'Every gather yields double, all apprentices +50%.',
                 effect: 'clickMult', value: 2, apprAll: 1.5,
                 cost: { iron: 35, tin: 150 }, growth: 3, max: 3, unlock: { made: { iron: 1 } } },
    crucible:  { name: 'Iron Crucible',    desc: 'Fourth vessel, forged in iron.',
                 effect: 'vessel', value: 1,
                 cost: { iron: 170, essence: 14000 }, growth: 1, max: 1, unlock: { made: { iron: 8 } } },
  },

  // ---- Apprentices (hire many; they work on their own) -------------------
  // rate = resource per second per apprentice. Stokers re-fire one alembic each.
  apprentices: {
    gatherer: { name: 'Herb Gatherer', desc: 'Picks herbs in the cloister garden.',
                produces: 'herbs', rate: 0.8,
                cost: { lead: 5 }, growth: 1.5, max: 50, unlock: { made: { lead: 3 } } },
    digger:   { name: 'Stone Digger',  desc: 'Breaks minerals out of the hillside.',
                produces: 'minerals', rate: 0.6,
                cost: { lead: 6 }, growth: 1.5, max: 50, unlock: { made: { lead: 5 } } },
    stoker:   { name: 'Furnace Boy',   desc: 'Keeps one alembic fired and decanted, forever.',
                produces: null, rate: 0,
                cost: { lead: 10, essence: 6 }, growth: 2.4, max: 4, unlock: { made: { lead: 8 } } },
    boiler:   { name: 'Brine Boiler',  desc: 'Boils sea water down to salt.',
                produces: 'salts', rate: 0.5,
                cost: { lead: 6, tin: 1 }, growth: 1.5, max: 50, unlock: { books: ['liberJovis'] } },
  },

  // ---- Library (books bought once) ---------------------------------------
  // effect types: unlockRecipe, apprMult, essenceMult, speedMult, astrolabe,
  //               win (ends the Nigredo)
  books: {
    liberJovis:  { name: 'Liber Jovis',            effect: 'unlockRecipe', target: 'tin',
                   desc: 'Unlocks Dissolution (tin), salts and the Brine Boiler.',
                   quote: 'That which is below is like that which is above.',
                   cost: { lead: 60, essence: 60 }, unlock: { made: { lead: 16 } } },
    lens:        { name: 'The Burning Lens',       effect: 'essenceMult', value: 1.5,
                   desc: 'Essence from every firing x1.5.',
                   quote: 'Separate the earth from the fire, the subtle from the gross.',
                   cost: { lead: 90, essence: 120 }, unlock: { made: { lead: 60 } } },
    astrolabe:   { name: 'Brass Astrolabe',        effect: 'astrolabe',
                   desc: 'Planetary hours give x3 instead of x2.',
                   quote: 'It ascends from the earth to the heaven, and descends again.',
                   cost: { tin: 40, essence: 350 }, unlock: { made: { tin: 8 } } },
    tabula:      { name: 'Tabula Smaragdina',      effect: 'apprMult', value: 2,
                   desc: 'Apprentices gather twice as much.',
                   quote: 'So shall you have the glory of the whole world.',
                   cost: { tin: 100, essence: 900 }, unlock: { made: { tin: 14 } } },
    liberMartis: { name: 'Liber Martis',           effect: 'unlockRecipe', target: 'iron',
                   desc: 'Unlocks Fixation (iron).',
                   quote: 'Its force is entire if it be turned into earth.',
                   cost: { tin: 380, essence: 3800 }, unlock: { made: { tin: 28 } } },
    rosarium:    { name: 'Rosarium Philosophorum', effect: 'speedMult', value: 1.5,
                   desc: 'All alembics x1.5 faster.',
                   quote: 'Make a round circle of the man and woman.',
                   cost: { iron: 80, essence: 7000 }, unlock: { made: { iron: 4 } } },
    turba:       { name: 'Turba Philosophorum',    effect: 'essenceMult', value: 2,
                   desc: 'Essence from every firing x2.',
                   quote: 'Nature rejoices in nature, nature conquers nature.',
                   cost: { iron: 280, essence: 20000 }, unlock: { made: { iron: 14 } } },
    opusNigrum:  { name: 'Opus Nigrum',            effect: 'win',
                   desc: 'Complete the Blackening. The Nigredo ends here.',
                   quote: 'Our stone is the dragon that devours its own tail.',
                   cost: { iron: 750, tin: 1100, essence: 75000 }, unlock: { made: { iron: 40 } } },
  },

  // ---- Dreams. A visitor (who) asks how you read a dream; every reading has a good and a bad side and
  // lasts for the whole chapter. One waits at a time, at least dreamGap seconds after the last answer.
  // mods multiply: speed (alembics), essence, appr (apprentices), risk (chance to crack), heat (seconds to
  // full heat), cool (seconds to cool), push (pushed speed). planet is added to the planetary bonus.
  // gift is added at once; lose is the share of a resource lost at once.
  dreamGap: 45,
  dreamers: {
    doctor: { name: 'The Doctor of Souls',
      intro: 'You wake by the cold furnace. A man in strange clothes sits there with a notebook on his knee. He is a doctor of souls, he says, from a city beyond the Alps, four hundred years from now. \u201CTell me what you dreamt. No reading is wrong, but you will have to live with it.\u201D' },
  },
  dreams: [
    { id: 'dog', who: 'doctor', name: 'The Black Dog', when: { made: { tin: 50 } },
      text: 'All night a black dog follows me through Florence. When I finally turn around, it has my face.',
      readings: [
        { text: 'It is mine. I let it in.', mods: { risk: 0.5, push: 0.8 },
          say: '\u201CThen it will sleep by the fire, and warn you.\u201D' },
        { text: 'It hunts me. I run.', mods: { speed: 1.08, risk: 1.6 },
          say: '\u201CYou are quick. So is the dog.\u201D' },
        { text: 'I ask it what it wants.', mods: { heat: 1.4, cool: 1.5 },
          say: '\u201CA slow conversation. Those are the ones that change us.\u201D' },
      ] },
    { id: 'cellar', who: 'doctor', name: 'The Flooded Cellar', when: { tools: { athanor: 1 } },
      text: 'Under the laboratory there is a stair I never built. The cellar is full of black water, and something shines at the bottom.',
      readings: [
        { text: 'I dive for it.', mods: { essence: 1.2, appr: 0.85 },
          say: '\u201CAnd who minds the shop while you are down there?\u201D' },
        { text: 'I call the others and we drain it.', mods: { appr: 1.3, essence: 0.92 },
          say: '\u201CA dry cellar. Useful. And the thing that shone?\u201D' },
      ] },
    { id: 'king', who: 'doctor', name: 'The Drowning King', when: { tools: { ironTools: 1 } },
      text: 'An old king is drowning in the sea. He calls to me: pull me out, and half of my kingdom is yours.',
      readings: [
        { text: 'I pull him out.', gift: { tin: 2000, essence: 40000 }, mods: { speed: 0.94 },
          say: '\u201CA grateful king. He will want to go on ruling, of course.\u201D' },
        { text: 'I let him sink.', lose: { lead: 0.5, tin: 0.5 }, mods: { speed: 1.1 },
          say: '\u201CSomething old must dissolve first. You knew that already, alchemist.\u201D' },
      ] },
    { id: 'well', who: 'doctor', name: 'The Woman at the Well', when: { books: ['rosarium'] },
      text: 'A woman at a well hands me a mirror. In it she wears my apron, and her hands are burnt like mine.',
      readings: [
        { text: 'I look until I know her.', mods: { planet: 1, heat: 0.75 },
          say: '\u201CShe knows the hours better than you do. She is also less patient.\u201D' },
        { text: 'I put down the mirror and help her draw water.', mods: { appr: 1.3, planet: -0.5 },
          say: '\u201CWork is a kind of answer. Not the whole answer.\u201D' },
      ] },
    { id: 'sun', who: 'doctor', name: 'The Black Sun', when: { books: ['turba'] },
      text: 'The sun rises black over the city. Nobody else looks up.',
      readings: [
        { text: 'It is an ending. I sit down in the dark.', mods: { essence: 1.3, speed: 0.93 },
          say: '\u201CMost people light a candle too soon. You did not.\u201D' },
        { text: 'It is a beginning. I light every fire.', mods: { speed: 1.12, essence: 0.92 },
          say: '\u201CThen the black was only the first colour.\u201D' },
      ] },
  ],

  // ---- Discoveries: side achievements. Each one makes every alembic a bit faster.
  discoveryBonus: 0.03,          // +3% alembic speed per discovery
  discoveries: [
    { id: 'herbs',    name: 'Green Thumb',         desc: 'Gather 500 herbs',                          cond: { gathered: { herbs: 500 } } },
    { id: 'stone',    name: 'Stonebreaker',        desc: 'Gather 500 minerals',                       cond: { gathered: { minerals: 500 } } },
    { id: 'hands',    name: 'Patient Hands',       desc: 'Gather by hand 300 times',                  cond: { clicks: 300 } },
    { id: 'fires',    name: 'A Hundred Fires',     desc: 'Fire the alembics 100 times',               cond: { stats: { fires: 100 } } },
    { id: 'stars',    name: 'Child of the Planets', desc: 'Fire 15 batches under their own planet',   cond: { stats: { boosted: 15 } } },
    { id: 'wisp',     name: 'Wisp Hunter',         desc: 'Catch 5 will-o\u2019-the-wisps',            cond: { stats: { sparks: 5 } } },
    { id: 'crowd',    name: 'A Busy Workshop',     desc: 'Have 15 apprentices',                       cond: { apprTotal: 15 } },
    { id: 'stokers',  name: 'Keeper of Fires',     desc: 'Hire 4 Furnace Boys',                       cond: { appr: { stoker: 4 } } },
    { id: 'glass',    name: 'Glassblower',         desc: 'Venetian Glass at level 5',                 cond: { tools: { glassware: 5 } } },
    { id: 'blast',    name: 'Master of Bellows',   desc: 'Finish 100 batches with the fire pushed',  cond: { stats: { pushed: 100 } } },
    { id: 'cracked',  name: 'A Lesson in Glass',   desc: 'Crack a vessel by pushing too hard',       cond: { stats: { cracks: 1 } } },
    { id: 'dreamer',  name: 'The Dreamer',         desc: 'Tell the doctor 5 dreams',                 cond: { stats: { dreams: 5 } } },
    { id: 'lead500',  name: 'Saturn\u2019s Hoard',  desc: 'Make 500 lead',                             cond: { made: { lead: 500 } } },
    { id: 'tin100',   name: 'Jupiter\u2019s Favour', desc: 'Make 100 tin',                             cond: { made: { tin: 100 } } },
    { id: 'iron50',   name: 'Mars Unbowed',        desc: 'Make 50 iron',                              cond: { made: { iron: 50 } } },
  ],

  // ---- Goals (the "Next goal" bar), in order. Reward is added on completion.
  goals: [
    { text: 'Gather 3 herbs and 2 minerals',   cond: { gathered: { herbs: 3, minerals: 2 } }, reward: {} },
    { text: 'Click the alembic to make lead', cond: { made: { lead: 1 } },          reward: { herbs: 6, minerals: 4 } },
    { text: 'Buy the Bronze Sickle',           cond: { tools: { sickle: 1 } },               reward: { essence: 2 } },
    { text: 'Hire a Herb Gatherer',            cond: { appr: { gatherer: 1 } },              reward: { lead: 2 } },
    { text: 'Set up a Second Alembic',         cond: { tools: { cucurbit: 1 } },             reward: { lead: 4 } },
    { text: 'Hire a Furnace Boy to tend a vessel', cond: { appr: { stoker: 1 } },            reward: { lead: 6 } },
    { text: 'Study the Liber Jovis in the Library',          cond: { books: ['liberJovis'] },              reward: { salts: 10 } },
    { text: 'Make your first tin (pick Tin on an alembic)', cond: { made: { tin: 1 } },                 reward: { essence: 5 } },
    { text: 'Hire a Brine Boiler: tin needs salt', cond: { appr: { boiler: 1 } },              reward: { salts: 20 } },
    { text: 'Have 6 apprentices at work',      cond: { apprTotal: 6 },                       reward: { essence: 15 } },
    { text: 'Make 12 tin',                     cond: { made: { tin: 12 } },                   reward: { essence: 10 } },
    { text: 'Fire 2 batches in the hour of their own planet', cond: { stats: { boosted: 2 } }, reward: { essence: 20 } },
    { text: 'Study the Brass Astrolabe in the Library',      cond: { books: ['astrolabe'] },               reward: { tin: 3 } },
    { text: 'Push the fire and finish 5 batches while it roars', cond: { stats: { pushed: 5 } }, reward: { essence: 15 } },
    { text: 'A dream troubles you: tell it to the doctor', cond: { stats: { dreams: 1 } }, reward: { essence: 40 } },
    { text: 'Study the Tabula Smaragdina',     cond: { books: ['tabula'] },                  reward: { tin: 5 } },
    { text: 'Build the Athanor, a third vessel', cond: { tools: { athanor: 1 } },            reward: { essence: 60 } },
    { text: 'Study the Liber Martis',          cond: { books: ['liberMartis'] },             reward: { minerals: 40 } },
    { text: 'Make your first iron (pick Iron on an alembic)',            cond: { made: { iron: 1 } },                  reward: { essence: 30 } },
    { text: 'Forge the Iron Tools',            cond: { tools: { ironTools: 1 } },            reward: { iron: 2 } },
    { text: 'Study the Rosarium Philosophorum', cond: { books: ['rosarium'] },               reward: { tin: 10 } },
    { text: 'Cast the Iron Crucible, the last vessel', cond: { tools: { crucible: 1 } },     reward: { essence: 200 } },
    { text: 'Study the Turba Philosophorum',   cond: { books: ['turba'] },                   reward: { tin: 20 } },
    { text: 'Make 800 iron',                   cond: { made: { iron: 800 } },                reward: { essence: 500 } },
    { text: 'Complete the Opus Nigrum',        cond: { books: ['opusNigrum'] },              reward: {} },
  ],
};

// ---- Metal scale --------------------------------------------------------
// Every amount of metal and essence above is written small for readability and
// multiplied here, so numbers on screen grow big and fast (+10 lead per batch).
// Materials (herbs, minerals, salts) are not scaled.
(function scaleMetals(B, K) {
  var M = { lead: 1, tin: 1, iron: 1, essence: 1 };
  function sc(o) { if (o) for (var r in o) if (M[r]) o[r] = o[r] * K; }
  function cond(c) { if (c) sc(c.made); }
  function text(t, c) {   // "Make 15 tin" -> "Make 150 tin"
    return c && c.made ? t.replace(/^Make (\d+)/, function (_, n) { return 'Make ' + n * K; }) : t;
  }
  var k;
  for (k in B.recipes) { sc(B.recipes[k].in); sc(B.recipes[k].out); cond(B.recipes[k].unlock); }
  ['tools', 'apprentices', 'books'].forEach(function (g) { for (var id in B[g]) { sc(B[g][id].cost); cond(B[g][id].unlock); } });
  cond(B.spark.unlock); cond(B.planetsUnlock);
  B.dreams.forEach(function (d) { cond(d.when); });
  B.spark.blessings.forEach(function (b) { if (b.id === 'essence') b.min *= K; });
  B.goals.forEach(function (g) {
    // "make your first X" keeps meaning one batch
    if (g.cond.made) for (var r in g.cond.made) if (g.cond.made[r] > 1) g.cond.made[r] *= K; else g.cond.made[r] = K;
    g.text = text(g.text, g.cond);
    sc(g.reward);
  });
  (B.discoveries || []).forEach(function (d) { cond(d.cond); d.desc = text(d.desc, d.cond); });
})(BALANCE, BALANCE.metalScale = 10);

if (typeof module !== 'undefined') module.exports = BALANCE;
