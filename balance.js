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
    herbs:    { name: L10N.t('Herbs'),    kind: 'material', color: '#5f7a3a' },
    minerals: { name: L10N.t('Minerals'), kind: 'material', color: '#7a6a58' },
    salts:    { name: L10N.t('Salts'),    kind: 'material', color: '#c9c2b0' },
    lead:     { name: L10N.t('Lead'),     kind: 'metal',    color: '#4a4a52', planet: 'saturn' },
    tin:      { name: L10N.t('Tin'),      kind: 'metal',    color: '#9aa7ad', planet: 'jupiter' },
    iron:     { name: L10N.t('Iron'),     kind: 'metal',    color: '#8c3b25', planet: 'mars' },
    essence:  { name: L10N.t('Essence'),  kind: 'essence',  color: '#b8862b' },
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
    lead: { name: L10N.t('Calcination'),   desc: L10N.t('Herbs and minerals, burnt to a black calx.'),
            in: { herbs: 3, minerals: 2 },          out: { lead: 1, essence: 1 }, time: 3,
            unlock: {} },
    tin:  { name: L10N.t('Dissolution'),   desc: L10N.t('Lead dissolved in brine, reborn as tin.'),
            in: { lead: 2, salts: 3 },              out: { tin: 1, essence: 2 },   time: 12,
            unlock: { books: ['liberJovis'] } },
    iron: { name: L10N.t('Fixation'),      desc: L10N.t('Tin fixed with salt and stone into iron.'),
            in: { tin: 3, minerals: 8, salts: 6 },  out: { iron: 1, essence: 5 },  time: 26,
            unlock: { books: ['liberMartis'] } },
  },

  // ---- Music: loops in music/ (.ogg, with .mp3 for browsers without ogg). Each plays `repeats` times, fades, then a pause.
  music: { repeats: 3, fadeSeconds: 5, pauseSeconds: 25, tracks: [
    { file: 'bards-tale', title: L10N.t('The Bard\u2019s Tale') },
    { file: 'old-tower-inn', title: L10N.t('The Old Tower Inn') },
  ] },

  // ---- Opening story: paintings in art/, one line each. cam = [zoom, x%, y%] at the start and at the end
  // (keep zoom >= 1.08: the paintings have torn edges); glow = centre of the flame and size, in % of the picture.
  intro: [
    { file: 'intro-1', seconds: 7, text: L10N.t('Florence, 1503. My master is dying.'), cam: [[1.1, -2, 1], [1.28, 5, 2]], glow: [42.7, 30, 26] },
    { file: 'intro-2', seconds: 9, text: L10N.t('He gives me his book. \u201CI turned lead into tin, and tin into iron. Never into gold.\u201D'), cam: [[1.32, 0, -4], [1.1, 0, 0]], glow: [61.4, 26, 30] },
    { file: 'intro-3', seconds: 7, text: L10N.t('He is gone. The last page is blank.'), cam: [[1.1, 3, 0], [1.34, 5, -6]], glow: [50.8, 30, 28] },
    { file: 'intro-4', seconds: 0, text: L10N.t('The furnace is cold. I light it again.'), cam: [[1.12, 4, -4], [1.34, -6, -12]], glow: [64, 78, 36], button: L10N.t('Light the furnace') },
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
    { id: 'saturn',  name: L10N.t('Saturn'),  glyph: '\u2644', effect: 'recipe', target: 'lead',    text: L10N.t('Lead matures faster') },
    { id: 'jupiter', name: L10N.t('Jupiter'), glyph: '\u2643', effect: 'recipe', target: 'tin',     text: L10N.t('Tin matures faster') },
    { id: 'mars',    name: L10N.t('Mars'),    glyph: '\u2642', effect: 'recipe', target: 'iron',    text: L10N.t('Iron matures faster') },
    { id: 'sun',     name: L10N.t('Sun'),     glyph: '\u2609', effect: 'essence',                   text: L10N.t('More essence from every firing') },
    { id: 'venus',   name: L10N.t('Venus'),   glyph: '\u2640', effect: 'apprentices',               text: L10N.t('Apprentices work harder') },
    { id: 'mercury', name: L10N.t('Mercury'), glyph: '\u263F', effect: 'speed',                     text: L10N.t('All alembics work faster') },
    { id: 'moon',    name: L10N.t('Moon'),    glyph: '\u263D', effect: 'herbs',                     text: L10N.t('Herbs grow abundant') },
  ],

  // ---- Will-o'-the-wisp: a spark that sometimes rises from the furnace.
  // Click it before it fades for a random blessing.
  spark: {
    unlock: { made: { lead: 3 } },
    firstDelay: 25,             // seconds before the very first spark
    minDelay: 50, maxDelay: 100, // seconds between sparks
    life: 10,                   // seconds it stays clickable
    blessings: [
      { id: 'fervor',  weight: 4, seconds: 30, mult: 2, text: L10N.t('Fervor! Alembics work twice as fast for 30 s') },
      { id: 'essence', weight: 3, pct: 0.15, min: 10, text: L10N.t('A breath of quintessence') },
      { id: 'harvest', weight: 3, seconds: 45, min: 15, text: L10N.t('Bountiful harvest') },
    ],
  },

  // ---- Instruments (leveled upgrades) ------------------------------------
  // effect types: click (+value per click of target), speed (+value fraction),
  //               batch (+value), vessel (+1 alembic), clickMult (x value)
  tools: {
    sickle:    { name: L10N.t('Bronze Sickle'),    desc: L10N.t('+1 herb per gather, Herb Gatherers +25%.'),
                 effect: 'click', target: 'herbs', value: 1, apprBonus: 0.25,
                 cost: { lead: 2 }, growth: 1.55, max: 15, unlock: { made: { lead: 1 } } },
    pick:      { name: L10N.t("Miner's Pick"),     desc: L10N.t('+1 mineral per gather, Stone Diggers +25%.'),
                 effect: 'click', target: 'minerals', value: 1, apprBonus: 0.25,
                 cost: { lead: 3 }, growth: 1.55, max: 15, unlock: { made: { lead: 2 } } },
    bellows:   { name: L10N.t('Leather Bellows'),  desc: L10N.t('Alembics work 15% faster.'),
                 effect: 'speed', value: 0.15,
                 cost: { lead: 5, essence: 3 }, growth: 1.9, max: 10, unlock: { made: { lead: 4 } } },
    glassware: { name: L10N.t('Venetian Glass'),   desc: L10N.t('Each firing does one more batch (uses more ingredients too).'),
                 effect: 'batch', value: 1,
                 cost: { lead: 7, essence: 5 }, growth: 2.1, max: 12, unlock: { made: { lead: 6 } } },
    cucurbit:  { name: L10N.t('Second Alembic'),   desc: L10N.t('Another vessel on the furnace.'),
                 effect: 'vessel', value: 1,
                 cost: { lead: 10, essence: 5 }, growth: 1, max: 1, unlock: { made: { lead: 5 } } },
    saltpan:   { name: L10N.t('Salt Pan'),         desc: L10N.t('+1 salt per gather, Brine Boilers +25%.'),
                 effect: 'click', target: 'salts', value: 1, apprBonus: 0.25,
                 cost: { lead: 5, tin: 1 }, growth: 1.55, max: 15, unlock: { books: ['liberJovis'] } },
    athanor:   { name: L10N.t('Athanor'),          desc: L10N.t('A tower furnace: a third vessel.'),
                 effect: 'vessel', value: 1,
                 cost: { tin: 190, essence: 1800 }, growth: 1, max: 1, unlock: { made: { tin: 22 } } },
    ironTools: { name: L10N.t('Iron Tools'),       desc: L10N.t('Every gather yields double, all apprentices +50%.'),
                 effect: 'clickMult', value: 2, apprAll: 1.5,
                 cost: { iron: 35, tin: 150 }, growth: 3, max: 3, unlock: { made: { iron: 1 } } },
    crucible:  { name: L10N.t('Iron Crucible'),    desc: L10N.t('Fourth vessel, forged in iron.'),
                 effect: 'vessel', value: 1,
                 cost: { iron: 170, essence: 14000 }, growth: 1, max: 1, unlock: { made: { iron: 8 } } },
  },

  // ---- Apprentices (hire many; they work on their own) -------------------
  // rate = resource per second per apprentice. Stokers re-fire one alembic each.
  apprentices: {
    gatherer: { name: L10N.t('Herb Gatherer'), desc: L10N.t('Picks herbs in the cloister garden.'),
                produces: 'herbs', rate: 0.8,
                cost: { lead: 5 }, growth: 1.5, max: 50, unlock: { made: { lead: 3 } } },
    digger:   { name: L10N.t('Stone Digger'),  desc: L10N.t('Breaks minerals out of the hillside.'),
                produces: 'minerals', rate: 0.6,
                cost: { lead: 6 }, growth: 1.5, max: 50, unlock: { made: { lead: 5 } } },
    stoker:   { name: L10N.t('Furnace Boy'),   desc: L10N.t('Keeps one alembic fired and decanted, forever.'),
                produces: null, rate: 0,
                cost: { lead: 10, essence: 6 }, growth: 2.4, max: 4, unlock: { made: { lead: 8 } } },
    boiler:   { name: L10N.t('Brine Boiler'),  desc: L10N.t('Boils sea water down to salt.'),
                produces: 'salts', rate: 0.5,
                cost: { lead: 6, tin: 1 }, growth: 1.5, max: 50, unlock: { books: ['liberJovis'] } },
  },

  // ---- Library (books bought once) ---------------------------------------
  // effect types: unlockRecipe, apprMult, essenceMult, speedMult, astrolabe,
  //               win (ends the Nigredo)
  books: {
    liberJovis:  { name: L10N.t('Liber Jovis'),            effect: 'unlockRecipe', target: 'tin',
                   desc: L10N.t('Unlocks Dissolution (tin), salts and the Brine Boiler.'),
                   quote: L10N.t('That which is below is like that which is above.'),
                   cost: { lead: 60, essence: 60 }, unlock: { made: { lead: 16 } } },
    lens:        { name: L10N.t('The Burning Lens'),       effect: 'essenceMult', value: 1.5,
                   desc: L10N.t('Essence from every firing x1.5.'),
                   quote: L10N.t('Separate the earth from the fire, the subtle from the gross.'),
                   cost: { lead: 90, essence: 120 }, unlock: { made: { lead: 60 } } },
    astrolabe:   { name: L10N.t('Brass Astrolabe'),        effect: 'astrolabe',
                   desc: L10N.t('Planetary hours give x3 instead of x2.'),
                   quote: L10N.t('It ascends from the earth to the heaven, and descends again.'),
                   cost: { tin: 40, essence: 350 }, unlock: { made: { tin: 8 } } },
    tabula:      { name: L10N.t('Tabula Smaragdina'),      effect: 'apprMult', value: 2,
                   desc: L10N.t('Apprentices gather twice as much.'),
                   quote: L10N.t('So shall you have the glory of the whole world.'),
                   cost: { tin: 100, essence: 900 }, unlock: { made: { tin: 14 } } },
    liberMartis: { name: L10N.t('Liber Martis'),           effect: 'unlockRecipe', target: 'iron',
                   desc: L10N.t('Unlocks Fixation (iron).'),
                   quote: L10N.t('Its force is entire if it be turned into earth.'),
                   cost: { tin: 380, essence: 3800 }, unlock: { made: { tin: 28 } } },
    rosarium:    { name: L10N.t('Rosarium Philosophorum'), effect: 'speedMult', value: 1.5,
                   desc: L10N.t('All alembics x1.5 faster.'),
                   quote: L10N.t('Make a round circle of the man and woman.'),
                   cost: { iron: 80, essence: 7000 }, unlock: { made: { iron: 4 } } },
    turba:       { name: L10N.t('Turba Philosophorum'),    effect: 'essenceMult', value: 2,
                   desc: L10N.t('Essence from every firing x2.'),
                   quote: L10N.t('Nature rejoices in nature, nature conquers nature.'),
                   cost: { iron: 280, essence: 20000 }, unlock: { made: { iron: 14 } } },
    opusNigrum:  { name: L10N.t('Opus Nigrum'),            effect: 'win',
                   desc: L10N.t('Complete the Blackening. The Nigredo ends here.'),
                   quote: L10N.t('Our stone is the dragon that devours its own tail.'),
                   cost: { iron: 750, tin: 1100, essence: 75000 }, unlock: { made: { iron: 40 } } },
  },

  // ---- Dreams. A visitor (who) asks how you read a dream; every reading has a good and a bad side and
  // lasts for the whole chapter. One waits at a time, at least dreamGap seconds after the last answer.
  // mods multiply: speed (alembics), essence, appr (apprentices), risk (chance to crack), heat (seconds to
  // full heat), cool (seconds to cool), push (pushed speed). planet is added to the planetary bonus.
  // gift is added at once; lose is the share of a resource lost at once.
  dreamGap: 45,
  dreamers: {
    doctor: { name: L10N.t('The Doctor of Souls'),
      intro: L10N.t('You wake by the cold furnace. A man in strange clothes sits there with a notebook on his knee. He is a doctor of souls, he says, from a city beyond the Alps, four hundred years from now. \u201CTell me what you dreamt. No reading is wrong, but you will have to live with it.\u201D') },
  },
  dreams: [
    { id: 'dog', who: 'doctor', name: L10N.t('The Black Dog'), when: { made: { tin: 50 } },
      text: L10N.t('All night a black dog follows me through Florence. When I finally turn around, it has my face.'),
      readings: [
        { text: L10N.t('It is mine. I let it in.'), mods: { risk: 0.5, push: 0.8 },
          say: L10N.t('\u201CThen it will sleep by the fire, and warn you.\u201D') },
        { text: L10N.t('It hunts me. I run.'), mods: { speed: 1.08, risk: 1.6 },
          say: L10N.t('\u201CYou are quick. So is the dog.\u201D') },
        { text: L10N.t('I ask it what it wants.'), mods: { heat: 1.4, cool: 1.5 },
          say: L10N.t('\u201CA slow conversation. Those are the ones that change us.\u201D') },
      ] },
    { id: 'cellar', who: 'doctor', name: L10N.t('The Flooded Cellar'), when: { tools: { athanor: 1 } },
      text: L10N.t('Under the laboratory there is a stair I never built. The cellar is full of black water, and something shines at the bottom.'),
      readings: [
        { text: L10N.t('I dive for it.'), mods: { essence: 1.2, appr: 0.85 },
          say: L10N.t('\u201CAnd who minds the shop while you are down there?\u201D') },
        { text: L10N.t('I call the others and we drain it.'), mods: { appr: 1.3, essence: 0.92 },
          say: L10N.t('\u201CA dry cellar. Useful. And the thing that shone?\u201D') },
      ] },
    { id: 'king', who: 'doctor', name: L10N.t('The Drowning King'), when: { tools: { ironTools: 1 } },
      text: L10N.t('An old king is drowning in the sea. He calls to me: pull me out, and half of my kingdom is yours.'),
      readings: [
        { text: L10N.t('I pull him out.'), gift: { tin: 2000, essence: 40000 }, mods: { speed: 0.94 },
          say: L10N.t('\u201CA grateful king. He will want to go on ruling, of course.\u201D') },
        { text: L10N.t('I let him sink.'), lose: { lead: 0.5, tin: 0.5 }, mods: { speed: 1.1 },
          say: L10N.t('\u201CSomething old must dissolve first. You knew that already, alchemist.\u201D') },
      ] },
    { id: 'well', who: 'doctor', name: L10N.t('The Woman at the Well'), when: { books: ['rosarium'] },
      text: L10N.t('A woman at a well hands me a mirror. In it she wears my apron, and her hands are burnt like mine.'),
      readings: [
        { text: L10N.t('I look until I know her.'), mods: { planet: 1, heat: 0.75 },
          say: L10N.t('\u201CShe knows the hours better than you do. She is also less patient.\u201D') },
        { text: L10N.t('I put down the mirror and help her draw water.'), mods: { appr: 1.3, planet: -0.5 },
          say: L10N.t('\u201CWork is a kind of answer. Not the whole answer.\u201D') },
      ] },
    { id: 'sun', who: 'doctor', name: L10N.t('The Black Sun'), when: { books: ['turba'] },
      text: L10N.t('The sun rises black over the city. Nobody else looks up.'),
      readings: [
        { text: L10N.t('It is an ending. I sit down in the dark.'), mods: { essence: 1.3, speed: 0.93 },
          say: L10N.t('\u201CMost people light a candle too soon. You did not.\u201D') },
        { text: L10N.t('It is a beginning. I light every fire.'), mods: { speed: 1.12, essence: 0.92 },
          say: L10N.t('\u201CThen the black was only the first colour.\u201D') },
      ] },
  ],

  // ---- Discoveries: side achievements. Each one makes every alembic a bit faster.
  discoveryBonus: 0.03,          // +3% alembic speed per discovery
  discoveries: [
    { id: 'herbs',    name: L10N.t('Green Thumb'),         desc: L10N.t('Gather 500 herbs'),                          cond: { gathered: { herbs: 500 } } },
    { id: 'stone',    name: L10N.t('Stonebreaker'),        desc: L10N.t('Gather 500 minerals'),                       cond: { gathered: { minerals: 500 } } },
    { id: 'hands',    name: L10N.t('Patient Hands'),       desc: L10N.t('Gather by hand 300 times'),                  cond: { clicks: 300 } },
    { id: 'fires',    name: L10N.t('A Hundred Fires'),     desc: L10N.t('Fire the alembics 100 times'),               cond: { stats: { fires: 100 } } },
    { id: 'stars',    name: L10N.t('Child of the Planets'), desc: L10N.t('Fire 15 batches under their own planet'),   cond: { stats: { boosted: 15 } } },
    { id: 'wisp',     name: L10N.t('Wisp Hunter'),         desc: L10N.t('Catch 5 will-o\u2019-the-wisps'),            cond: { stats: { sparks: 5 } } },
    { id: 'crowd',    name: L10N.t('A Busy Workshop'),     desc: L10N.t('Have 15 apprentices'),                       cond: { apprTotal: 15 } },
    { id: 'stokers',  name: L10N.t('Keeper of Fires'),     desc: L10N.t('Hire 4 Furnace Boys'),                       cond: { appr: { stoker: 4 } } },
    { id: 'glass',    name: L10N.t('Glassblower'),         desc: L10N.t('Venetian Glass at level 5'),                 cond: { tools: { glassware: 5 } } },
    { id: 'blast',    name: L10N.t('Master of Bellows'),   desc: L10N.t('Finish 100 batches with the fire pushed'),  cond: { stats: { pushed: 100 } } },
    { id: 'cracked',  name: L10N.t('A Lesson in Glass'),   desc: L10N.t('Crack a vessel by pushing too hard'),       cond: { stats: { cracks: 1 } } },
    { id: 'dreamer',  name: L10N.t('The Dreamer'),         desc: L10N.t('Tell the doctor 5 dreams'),                 cond: { stats: { dreams: 5 } } },
    { id: 'lead500',  name: L10N.t('Saturn\u2019s Hoard'),  desc: L10N.t('Make 500 lead'),                             cond: { made: { lead: 500 } } },
    { id: 'tin100',   name: L10N.t('Jupiter\u2019s Favour'), desc: L10N.t('Make 100 tin'),                             cond: { made: { tin: 100 } } },
    { id: 'iron50',   name: L10N.t('Mars Unbowed'),        desc: L10N.t('Make 50 iron'),                              cond: { made: { iron: 50 } } },
  ],

  // ---- Goals (the "Next goal" bar), in order. Reward is added on completion.
  goals: [
    { text: L10N.t('Gather 3 herbs and 2 minerals'),   cond: { gathered: { herbs: 3, minerals: 2 } }, reward: {} },
    { text: L10N.t('Click the alembic to make lead'), cond: { made: { lead: 1 } },          reward: { herbs: 6, minerals: 4 } },
    { text: L10N.t('Buy the Bronze Sickle'),           cond: { tools: { sickle: 1 } },               reward: { essence: 2 } },
    { text: L10N.t('Hire a Herb Gatherer'),            cond: { appr: { gatherer: 1 } },              reward: { lead: 2 } },
    { text: L10N.t('Set up a Second Alembic'),         cond: { tools: { cucurbit: 1 } },             reward: { lead: 4 } },
    { text: L10N.t('Hire a Furnace Boy to tend a vessel'), cond: { appr: { stoker: 1 } },            reward: { lead: 6 } },
    { text: L10N.t('Study the Liber Jovis in the Library'),          cond: { books: ['liberJovis'] },              reward: { salts: 10 } },
    { text: L10N.t('Make your first tin (pick Tin on an alembic)'), cond: { made: { tin: 1 } },                 reward: { essence: 5 } },
    { text: L10N.t('Hire a Brine Boiler: tin needs salt'), cond: { appr: { boiler: 1 } },              reward: { salts: 20 } },
    { text: L10N.t('Have 6 apprentices at work'),      cond: { apprTotal: 6 },                       reward: { essence: 15 } },
    { text: L10N.t('Make 12 tin'),                     cond: { made: { tin: 12 } },                   reward: { essence: 10 } },
    { text: L10N.t('Fire 2 batches in the hour of their own planet'), cond: { stats: { boosted: 2 } }, reward: { essence: 20 } },
    { text: L10N.t('Study the Brass Astrolabe in the Library'),      cond: { books: ['astrolabe'] },               reward: { tin: 3 } },
    { text: L10N.t('Push the fire and finish 5 batches while it roars'), cond: { stats: { pushed: 5 } }, reward: { essence: 15 } },
    { text: L10N.t('A dream troubles you: tell it to the doctor'), cond: { stats: { dreams: 1 } }, reward: { essence: 40 } },
    { text: L10N.t('Study the Tabula Smaragdina'),     cond: { books: ['tabula'] },                  reward: { tin: 5 } },
    { text: L10N.t('Build the Athanor, a third vessel'), cond: { tools: { athanor: 1 } },            reward: { essence: 60 } },
    { text: L10N.t('Study the Liber Martis'),          cond: { books: ['liberMartis'] },             reward: { minerals: 40 } },
    { text: L10N.t('Make your first iron (pick Iron on an alembic)'),            cond: { made: { iron: 1 } },                  reward: { essence: 30 } },
    { text: L10N.t('Forge the Iron Tools'),            cond: { tools: { ironTools: 1 } },            reward: { iron: 2 } },
    { text: L10N.t('Study the Rosarium Philosophorum'), cond: { books: ['rosarium'] },               reward: { tin: 10 } },
    { text: L10N.t('Cast the Iron Crucible, the last vessel'), cond: { tools: { crucible: 1 } },     reward: { essence: 200 } },
    { text: L10N.t('Study the Turba Philosophorum'),   cond: { books: ['turba'] },                   reward: { tin: 20 } },
    { text: L10N.t('Make 800 iron'),                   cond: { made: { iron: 800 } },                reward: { essence: 500 } },
    { text: L10N.t('Complete the Opus Nigrum'),        cond: { books: ['opusNigrum'] },              reward: {} },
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
  function text(t, c) {   // "Make 15 tin" -> "Make 150 tin" / "制造 15 锡" -> "制造 150 锡"
    return c && c.made ? t.replace(/^(Make|制造)\s*(\d+)/, function (_, verb, n) { return verb + ' ' + n * K; }) : t;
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
