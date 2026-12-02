// Static game data: powers, upgrades, lore, collectibles.

export const POWERS = {
  telekinesis: {
    name: 'Telekinesis',
    key: '1',
    color: '#7fe6ff',
    region: 'Midori Ward',
    desc: 'Face a stone, crate or rune mechanism and hold Right Click to seize it. Turn the camera to carry it, scroll to push or pull it, Left Click to hurl it, release to drop. Thrown objects shatter bark armour.',
    combat: 'Thrown objects deal heavy damage and crack bark-armoured foes.',
    puzzle: 'Carry blocks onto plates, stack them to reach ledges, turn distant mechanisms.',
  },
  fire: {
    name: 'Fire',
    key: '2',
    color: '#ffa14a',
    region: 'Midori Ward',
    desc: 'Right Click to cast an ember bolt where the camera faces (it homes onto the nearest target). Ignites lanterns, burns brambles and roots, and sets thorn creatures ablaze.',
    combat: 'Thornlings and roots take double damage and keep burning.',
    puzzle: 'Light lanterns, burn away brambles and corrupted roots.',
  },
  frost: {
    name: 'Frost',
    key: '3',
    color: '#b8d8ff',
    region: 'Frozen Veil',
    desc: 'Sealed. Said to sleep beneath the ice of the Frozen Veil.',
  },
  blink: {
    name: 'Blink',
    key: '4',
    color: '#c99bff',
    region: 'Void Sanctuary',
    desc: 'Sealed. Echoes of it drift between the islands of the Void Sanctuary.',
  },
}
export const POWER_ORDER = ['telekinesis', 'fire', 'frost', 'blink']

export const UPGRADES = {
  fire: {
    name: 'Ember Mastery',
    power: 'fire',
    max: 3,
    ranks: ['Ember Bolt', 'Wildfire: bolts burst in a 2.5m blast, +25% damage', 'Ember Heart: -35% energy cost, longer burns'],
  },
  tk: {
    name: 'Mind Grip',
    power: 'telekinesis',
    max: 3,
    ranks: ['Telekinesis', 'Force Hurl: +60% throw damage, +4m reach', 'Featherlift: holding costs 45% less energy'],
  },
  vitality: { name: 'Vitality', max: 3, ranks: ['+20 max health', '+20 max health', '+20 max health'] },
  focus: { name: 'Focus', max: 3, ranks: ['+20 max energy, faster regen', '+20 max energy, faster regen', '+20 max energy, faster regen'] },
  blade: { name: 'Edge of Echoes', max: 3, ranks: ['+20% blade damage', '+20% blade damage', '+20% blade damage'] },
}

export const LORE = {
  lore_glade: {
    title: 'Shrine Plaque',
    text: 'Midori Ward Shrine. Est. long before the trains.\n\nSomeone has scratched underneath: \"The last Keeper left the Echo here. It wakes in whichever hand is brave enough.\"\n\nYour palm tingles.',
  },
  lore_gate: {
    title: 'Warehouse Notice',
    text: 'NOTICE: LOADING SHUTTER OPENS ON WEIGHT PLATE.\n\nIn marker underneath: \"The shutter remembers weight. Set something heavy on the plate and it will stay open.\"\n\nThe sticker shows a crate resting on a square plate.',
  },
  lore_torches: {
    title: 'Lantern Court Sign',
    text: '\"Light the lanterns from the smallest to the greatest, as the festival-keepers did.\"\n\nEach lantern stands on a different number of stone rings.',
  },
  lore_mirrors: {
    title: 'Crossing Graffiti',
    text: '\"Light obeys the patient hand. Bend it thrice and the dawn will open the way.\"\n\nSprayed beneath in fresh paint: \"Thorns swallowed the sunlamp. Burn them first.\"',
  },
  lore_arena: {
    title: "The Warden's Door",
    text: 'Three seals hold this door: Weight, Flame and Light.\n\n"Beyond sleeps the Root Guardian, the shrine\'s old protector, now swallowed by the Hush. Burn its anchors. Break its bark. Free it."',
  },
  lore_falls: {
    title: 'Song of the Heart',
    text: 'Before the shattering, the Heart beat at the centre of the world and every region sang in time: the Ward, the Peaks, the Veil and the Void.\n\nThen the Hush came, a corruption that does not destroy but forgets, and the guardians forgot what they guarded.',
  },
}

export const FRAGMENTS = {
  frag_falls: { name: 'Fragment of Rain', text: 'A shard humming with the sound of falling water.' },
  frag_ledge: { name: 'Fragment of Stone', text: 'Heavy for its size, as if it remembers being a mountain.' },
  frag_river: { name: 'Fragment of Roots', text: 'Warm. Thin roots still curl from its edges.' },
  frag_torch: { name: 'Fragment of Embers', text: 'It glows faintly when you hold your breath.' },
  frag_mirror: { name: 'Fragment of Dawn', text: 'Light bends around it, just slightly.' },
}

export const CHESTS = {
  chest_glade: { label: 'Hidden Chest', loot: [{ potion: 2 }, { xp: 40 }] },
  chest_ledge: { label: 'Ledge Chest', loot: [{ heartbloom: 1 }, { xp: 60 }] },
  chest_cave: { label: 'Bramble Chest', loot: [{ heartbloom: 1 }, { potion: 1 }, { xp: 60 }] },
  chest_torch: { label: 'Ember Reliquary', loot: [{ fragment: 'frag_torch' }, { xp: 80 }] },
  chest_mirror: { label: 'Dawn Reliquary', loot: [{ fragment: 'frag_mirror' }, { xp: 80 }] },
}

export const ENEMY_DEFS = {
  thornling: {
    name: 'Grudgeling',
    hp: 40,
    radius: 0.55,
    speed: 4.4,
    detect: 11,
    xp: 18,
    dmg: 10,
    weak: { melee: 1, fire: 2, tk: 1.5, echo: 1 },
    note: 'A small spirit born from a stray grudge. Fast and fragile; burns easily.',
  },
  spitter: {
    name: 'Maw Bloom',
    hp: 60,
    radius: 0.75,
    speed: 0,
    detect: 15,
    xp: 30,
    dmg: 12,
    weak: { melee: 0.4, fire: 1, tk: 2.5, echo: 1.2 },
    note: 'Rooted in cracked asphalt, spitting spores. Its hide turns blades: hurl something heavy at it.',
  },
}

export const xpForLevel = (lvl) => 70 + (lvl - 1) * 45
