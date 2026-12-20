import { coreGear, marineWeapons } from "./core-starting-equipment.js";

// DoomBC Core, pp. 171–205, 207–225, 228–239, 244–251, 254–258, 263–280, 393–423 and 479–480.
const weapon = (name, rarity, magazine, extra = {}) => ({ type: "weapon", name, rarity, magazine, ...extra });
const meleeWeapon = (name, rarity, extra = {}) => weapon(name, rarity, 0, { melee: true, ...extra });
const armor = (name, rarity, extra = {}) => ({ type: "armor", name, rarity, ...extra });
const armorSuit = (name, rarity) => armor(name, rarity, { fullCoverage: true });
const gear = (name, rarity, extra = {}) => ({ type: "gear", name, rarity, ...extra });
const mod = (name, rarity, modificationFor) => gear(name, rarity, { category: "modification", modificationFor });
const primitive = (name, rarity, magazine = 0) => weapon(name, rarity, magazine, { standardPrimitive: true });
const mount = (name, rarity) => gear(name, rarity, { category: "mount" });
const mountArmor = (name, baseRarity) => armor(name, baseRarity + 1, { category: "mountArmor", baseRarity });
const legionOrdnance = (name, rarity, category) => weapon(name, rarity, 0, { legion: true, category, usesAmmo: false });
const boltAmmo = (name, rarity) => gear(name, rarity, { category: "ammunition", ammoFamily: "bolt" });
const cybernetic = (name, rarity, cyberneticType) => gear(name, rarity, { category: "cybernetic", cyberneticType });
const mechadendrite = (name, rarity) => cybernetic(name, rarity, "mechadendrite");
const mystic = (name, rarity) => gear(name, rarity, { category: "mystic" });
const tool = (name, rarity) => gear(name, rarity, { category: "tool" });
const ritualRecord = (name, rarity) => gear(`Запись: ${name}`, rarity, { category: "ritualRecord" });

export const coreArchetypeItems = {
  voxLegiShotgun: weapon("Vox-Legi Shotgun", 2, 14),
  lasgun: weapon("Lasgun", -2, 60),
  boltgun: weapon("Bolter", 1, 24),
  plasmaGun: weapon("Plasmagun", 2, 20),
  legionPlasmaGun: weapon("Legion Plasmagun", 3, 24, { legion: true }),
  legionMeltagun: weapon("Legion Meltagun", 3, 6, { legion: true }),
  legionFlamer: weapon("Legion Flamer", 1, 6, { legion: true }),
  legionHeavyBolter: weapon("Legion Heavy Bolter", 3, 60, { legion: true }),
  legionPlasmaCannon: weapon("Legion Plasma Cannon", 4, 16, { legion: true }),
  legionMultimelta: weapon("Legion Multimelta", 3, 12, { legion: true }),
  legionAutocannon: weapon("Legion Autocannon", 2, 20, { legion: true }),
  legionShotgun: weapon("Legion Shotgun", 2, 10, { legion: true }),
  legionCombiBolter: weapon("Legion Combi-Bolter", 3, 24, { legion: true }),
  legionStormBolter: weapon("Legion Storm Bolter", 4, 24, { legion: true }),
  legionStalkerBolter: weapon("Legion Stalker Bolter", 3, 24, { legion: true }),
  atroxBoltRifle: weapon("Atrox Bolt Rifle", 3, 8),
  legionCombiFlamer: weapon("Legion Combi-Flamer", 1, 1, { legion: true }),
  legionCombiMelta: weapon("Legion Combi-Melta", 3, 1, { legion: true }),
  legionCombiPlasma: weapon("Legion Combi-Plasma", 3, 2, { legion: true }),
  legionAuxiliaryGrenadeLauncher: weapon("Legion Auxiliary Grenade Launcher", 1, 4, { legion: true }),
  sonicBlaster: weapon("Sonic Blaster", 3, 0, { legion: true, usesAmmo: false, weaponClass: "sonic" }),
  plagueKnife: meleeWeapon("Plague Knife", 4, { legion: true, weaponClass: "plague" }),
  blightGrenade: legionOrdnance("Blight Grenade", 0, "grenade"),
  accursedCrozius: meleeWeapon("Accursed Crozius", 4, { legion: true, weaponClass: "power" }),
  omnissiahAxe: meleeWeapon("Omnissiah Axe", 3, { weaponClass: "power" }),
  hellStalkerShell: gear("Hell Stalker (оболочка)", null, { category: "daemonEngineShell" }),
  terminatorArmour: armor("Terminator Armour", null, { legion: true, fullCoverage: true, terminatorArmour: true }),
  divinePlate: armor("Divine Plate", null, {
    divinePlate: true, naturalArmour: true, fused: true, equipped: true, fullCoverage: true, exchangeable: false,
    armorPoints: { head: 8, body: 10, arms: 8, legs: 8 }
  }),
  moritatPowerPack: gear("Moritat Power Pack", null, { category: "armorSystem", moritatPowerPack: true }),
  legionFragGrenade: legionOrdnance("Legion Frag Grenade", 0, "grenade"),
  legionSmokeGrenade: legionOrdnance("Legion Smoke Grenade", 0, "grenade"),
  legionKrakGrenade: legionOrdnance("Legion Krak Grenade", 1, "grenade"),
  legionAcidGrenade: legionOrdnance("Legion Acid Grenade", 2, "grenade"),
  legionShroudBomb: legionOrdnance("Legion Shroud Bomb", 2, "bomb"),
  legionMeltaBomb: legionOrdnance("Legion Melta Bomb", 2, "bomb"),
  tracerBolts: boltAmmo("Tracer Bolts", 1),
  dragonfireBolts: boltAmmo("Dragonfire Bolts", 2),
  hellfireBolts: boltAmmo("Hellfire Bolts", 2),
  krakenBolts: boltAmmo("Kraken Bolts", 2),
  asphyxBolts: boltAmmo("Asphyx Bolts", 3),
  banestrikeBolts: boltAmmo("Banestrike Bolts", 3),
  tempestBolts: boltAmmo("Tempest Bolts", 3),
  heavyFlamer: weapon("Heavy Flamer", 0, 10),
  combiFlamer: weapon("Combi-Flamer", -1, 1),
  auxiliaryGrenadeLauncher: weapon("Auxiliary Grenade Launcher", -1, 4),
  longLas: weapon("Long-Las", -1, 60),
  laspistol: weapon("Laspistol", -2, 30),
  autopistol: weapon("Autopistol", -1, 18),
  blastPistol: weapon("Blast Pistol", 1, 30),
  stubRevolver: weapon("Stub Revolver", -3, 6),
  boltPistol: weapon("Bolt Pistol", 1, 8),
  legionBoltPistol: { type: "weapon", ...marineWeapons.boltPistol },
  boltRevolver: weapon("Bolt Revolver", 1, 6),
  plasmaPistol: weapon("Plasma Pistol", 2, 10),
  snareGun: weapon("Snare Gun", 0, 1),
  webber: weapon("Webber", 1, 1),
  hotshotPistol: weapon("Hotshot Pistol", 1, 30),
  orthlakDuelRevolver: weapon("Orthlak Duel Revolver", 2, 9),
  needlerPistol: weapon("Needler Pistol", 3, 60),
  digitalLaser: weapon("Digital Laser", 2, 1),
  digitalPlasma: weapon("Digital Plasma", 3, 1),
  digitalNeedler: weapon("Digital Needler", 3, 4),
  radiumCarbine: weapon("Radium Carbine", 0, 36),
  galvanicRifle: weapon("Galvanic Rifle", 0, 24),
  arcRifle: weapon("Arc Rifle", 2, 30),
  radiumPistol: weapon("Radium Pistol", 0, 12),
  flechetteBlaster: weapon("Flechette Blaster", 1, 100),
  phosphorPistol: weapon("Phosphor Pistol", 1, 6),
  phosphorBlastPistol: weapon("Phosphor Blast Pistol", 2, 6),
  chainsword: meleeWeapon("Chainsword", 0, { weaponClass: "chain" }),
  chainaxe: meleeWeapon("Chainaxe", 0, { weaponClass: "chain" }),
  longChainsword: meleeWeapon("Long Chainsword", 1, { weaponClass: "chain" }),
  legionChainsword: meleeWeapon("Legion Chainsword", 1, { weaponClass: "chain", legion: true }),
  legionChainaxe: meleeWeapon("Legion Chainaxe", 1, { weaponClass: "chain", legion: true }),
  powerSword: meleeWeapon("Power Sword", 2, { weaponClass: "power" }),
  powerAxe: meleeWeapon("Power Axe", 2, { weaponClass: "power" }),
  legionPowerSword: meleeWeapon("Legion Power Sword", 3, { weaponClass: "power", legion: true }),
  legionPowerAxe: meleeWeapon("Legion Power Axe", 3, { weaponClass: "power", legion: true }),
  legionBoardingShield: meleeWeapon("Legion Boarding Shield", 2, { weaponClass: "shield", legion: true }),
  forceStaff: meleeWeapon("Force Staff", 3, { weaponClass: "force" }),
  legionForceStaff: meleeWeapon("Legion Force Staff", 3, { weaponClass: "force", legion: true }),
  legionForceSword: meleeWeapon("Legion Force Sword", 4, { weaponClass: "force", legion: true }),
  legionForceAxe: meleeWeapon("Legion Force Axe", 4, { weaponClass: "force", legion: true }),
  shockBaton: meleeWeapon("Shock Baton", -1, { weaponClass: "shock" }),
  shockMaul: meleeWeapon("Shock Maul", 0, { weaponClass: "shock" }),
  neuralWhip: meleeWeapon("Neural Whip", 1, { weaponClass: "shock" }),
  taserGoad: meleeWeapon("Taser Goad", 1, { weaponClass: "shock" }),
  transonicBlade: meleeWeapon("Transonic Blade", 1),
  arcMaul: meleeWeapon("Arc Maul", 2, { weaponClass: "shock" }),
  knife: meleeWeapon("Knife", -3, { standardPrimitive: true }),
  sacrificialAthame: meleeWeapon("Sacrificial Athame", 5),
  sword: meleeWeapon("Sword", -2, { standardPrimitive: true }),
  spear: meleeWeapon("Spear", -3, { standardPrimitive: true }),
  poleaxe: meleeWeapon("Poleaxe", -2, { standardPrimitive: true }),
  bow: primitive("Bow", -3, 1),
  longbow: primitive("Longbow", -2, 1),
  throwingKnife: primitive("Throwing Knife", -3),
  throwingAxe: primitive("Throwing Axe", -3),
  tempestusCarapace: armorSuit("Tempestus Carapace", 2),
  lightPowerArmour: armorSuit("Light Power Armour", 2),
  dragonScale: armorSuit("Dragon Scale", 2),
  skitariiWarPlate: armor("Skitarii War Plate", 1, { exchangeable: false }),
  enforcerCarapace: armorSuit("Enforcer Carapace", 1),
  voidCarapace: armorSuit("Void Carapace", 1),
  arbitesCarapace: armorSuit("Arbites Carapace", 2),
  vulcanizedCloak: armor("Vulcanized Cloak", 2),
  flakUniform: armor("Flak Uniform", -1),
  windSuit: armorSuit("Wind Suit", 0),
  fullFlakArmour: armorSuit("Full Flak Armour", 0),
  reinforcedFlak: armorSuit("Reinforced Flak", 1),
  fullPlate: armorSuit("Full Plate", 1),
  meshArmour: armorSuit("Mesh Armour", 1),
  heavyMeshArmour: armorSuit("Heavy Mesh Armour", 2),
  lightCarapace: armor("Light Carapace", 1),
  flakVest: armor("Flak Vest", -1),
  xenoMesh: armorSuit("Xeno Mesh", 2),
  // Core lists the helmet as part of the suit without a separate rarity.
  voidSuitHelmet: armor("Void Suit Helmet", null),
  xenoHides: armor("Xeno Hides", 1),
  jackChains: armor("Jack Chains", -2),
  carapaceHelm: armor("Carapace Helm", 1),
  horse: mount("Horse", 0),
  warhorse: mount("Warhorse", 1),
  groxMount: mount("Grox", -1),
  raptorMount: mount("Raptor", 1),
  drakeMount: mount("Drake", 1),
  mukaali: mount("Mukaali", 1),
  pounderMount: mount("Pounder", 1),
  flakBarding: mountArmor("Flak Cloak (Mount)", -1),
  meshBarding: mountArmor("Mesh Armour (Mount)", 1),
  chameleolineCloak: gear("Chameleoline Cloak", 1),
  rebreather: gear("Rebreather", 0),
  magBoots: gear("Mag-Boots", 0),
  gravchute: gear("Gravchute", 1),
  raptorJumpPack: gear("Jump Pack (Raptor Pattern)", 2, { pattern: "raptor", jumpPack: true }),
  photoVisor: gear("Photo-Visor", 0),
  chemInjector: gear("Chem Injector", 1),
  stummer: gear("Stummer", -1),
  recoilGlove: gear("Recoil Glove", -1),
  voxCaster: gear("Vox Caster", 0),
  narthecium: gear("Narthecium", 3),
  psyFocus: mystic("Psy Focus", 1),
  silverTongue: mystic("Silver Tongue", 2),
  fallenBanner: mystic("Fallen Banner", 2),
  skullTotem: mystic("Skull Totem", 2),
  goldenEye: mystic("Golden Eye", 2),
  amethystOfRefraction: mystic("Amethyst of Refraction", 2),
  amuletOfFangs: mystic("Amulet of Fangs", 2),
  cilicesOfTransposition: mystic("Cilices of Transposition", 2),
  leadCage: mystic("Lead Cage", 2),
  thornHeart: mystic("Thorn Heart", 3),
  undeadHeart: mystic("Undead Heart", 3),
  bloodskullHeart: mystic("Bloodskull Heart", 3),
  coldfireHeart: mystic("Coldfire Heart", 3),
  amethystOfReflection: mystic("Amethyst of Reflection", 3),
  beguilingGem: mystic("Beguling Gem", 3),
  collarOfKhorne: mystic("Collar of Khorne", 3),
  crystalPalm: mystic("Crystal Palm", 3),
  falconsGrip: mystic("Falcon’s Grip", 3),
  frostfathersBelt: mystic("Frostfather’s Belt", 3),
  geltThread: mystic("Gelt Thread of N'Shosi", 3),
  gleanEye: mystic("Glean Eye", 3),
  mimicMask: mystic("Mimic Mask", 3),
  namtharThorn: mystic("Namthar Thorn", 3),
  opalBracelets: mystic("Opal Bracelets", 3),
  sparkOfHatred: mystic("Spark of Hatred", 3),
  vortexPendant: mystic("Vortex Pendant", 3),
  warpFlask: mystic("Warp Flask", 3),
  cogitator: gear("Cogitator", 1),
  loudHailer: gear("Loud Hailer", 1),
  hololith: gear("Hololith", 2),
  investigatorKit: tool("Investigator Kit", 0),
  multiKey: tool("Multi-Key", 0),
  purgeryKit: tool("Purgery Kit", 1),
  tortureTools: tool("Torture Tools", 1),
  demolitionKit: tool("Demolition Kit", 2),
  forgeryKit: tool("Forgery Kit", 2),
  renderingKit: tool("Rendering Kit", 3),
  unholyTomes: tool("Unholy Tomes", 3),
  // Ritual records of fixed rarity through R3 (Core, pp. 393–423).
  recordBeacon: ritualRecord("Проклятье Маяка", 0),
  recordPossession: ritualRecord("Ритуал Одержимости", 1),
  recordHellInABottle: ritualRecord("Ад в Бутылке", 1),
  recordExtraction: ritualRecord("Ритуал Экстракции", 1),
  recordDoll: ritualRecord("Проклятье Куклы", 1),
  recordSuffocatingDarkness: ritualRecord("Проклятье Удушающей Тьмы", 1),
  recordCrookedHand: ritualRecord("Проклятье Кривой Руки", 1),
  recordOverflow: ritualRecord("Ритуал Переполнения", 1),
  recordGrudge: ritualRecord("Ритуал Злопамятности", 1),
  recordKinsmansGaze: ritualRecord("Ритуал Взора Сородича", 1),
  recordWhisperer: ritualRecord("Ритуал Шептуна", 1),
  recordObsidianDoor: ritualRecord("Ритуал Обсидиановой Двери", 1),
  recordExaltedFlesh: ritualRecord("Ритуал Единения Возвышенной Плоти", 1),
  recordEphemera: ritualRecord("Ритуал Однодневки", 1),
  recordFogOfMadness: ritualRecord("Ритуал Тумана Безумия", 1),
  recordIndwelling: ritualRecord("Ритуал Вселения", 1),
  recordHaruspicy: ritualRecord("Ритуал Гаруспики", 1),
  recordCaretaker: ritualRecord("Ритуал Смотрителя", 2),
  recordChains: ritualRecord("Ритуал Цепей", 2),
  recordBrokenGate: ritualRecord("Круг Сломанных Врат", 2),
  recordWordOfEradication: ritualRecord("Слово Искоренения", 2),
  recordVanity: ritualRecord("Проклятье Суеты", 2),
  recordDarkScript: ritualRecord("Ритуал Темного Письма", 2),
  recordInvulnerability: ritualRecord("Ритуал Неуязвимости", 2),
  recordCauldron: ritualRecord("Ритуал Котла Богов", 2),
  recordSeparatedTwins: ritualRecord("Ритуал Разделенных Близнецов", 2),
  recordInfernalChangeling: ritualRecord("Ритуал Инфернального Подменыша", 2),
  recordGhostRider: ritualRecord("Ритуал Призрачного Наездника", 2),
  recordWitchWall: ritualRecord("Ритуал Ведьмовской Стены", 2),
  recordTransfusion: ritualRecord("Ритуал Переливания", 2),
  recordMedium: ritualRecord("Ритуал Медиума", 2),
  recordRoyalGuard: ritualRecord("Ритуал Королевского Стража", 2),
  recordDaemonLord: ritualRecord("Призыв Демонического Владыки", 3),
  recordThousandEyes: ritualRecord("Ритуал Тысячи Глаз", 3),
  recordFleshPrison: ritualRecord("Темница Плоти", 3),
  recordOpenGate: ritualRecord("Ритуал Открытия Врат", 3),
  recordThiefsCircle: ritualRecord("Круг Грабителя", 3),
  recordLiarsCircle: ritualRecord("Круг Лжеца", 3),
  recordSealOfContempt: ritualRecord("Печать Презрения", 3),
  recordEternalTerror: ritualRecord("Проклятье Вечного Ужаса", 3),
  recordBlackMirror: ritualRecord("Проклятье Черного Зеркала", 3),
  recordLeprosy: ritualRecord("Проклятье Проказы", 3),
  recordEthericWhip: ritualRecord("Проклятье Эфирной Плети", 3),
  recordOutcast: ritualRecord("Проклятье Изгоя", 3),
  ...Object.fromEntries([
    ["Banishment", "Изгнание"], ["Bloodletting", "Кровопускание"], ["Pestilence", "Мор"], ["Doom", "Погибель"],
    ["Flame", "Пламя"], ["Breach", "Прореха"], ["Distraction", "Рассеянность"], ["Lethargy", "Летаргия"],
    ["Target", "Мишень"], ["Stumble", "Запинка"], ["Weakness", "Слабость"], ["Exhaustion", "Истощение"],
    ["Stupor", "Оцепенение"], ["Misfire", "Осечка"], ["Binding", "Связывание"], ["Defenselessness", "Беззащитность"]
  ].map(([key, name]) => [`recordWordOfPower${key}`, ritualRecord(`Проклятье Слова Силы (${name})`, 3)])),
  recordTemptation: ritualRecord("Проклятье Искушения", 3),
  recordIllFate: ritualRecord("Проклятье Злого Рока", 3),
  recordFeebleness: ritualRecord("Проклятье Слабины", 3),
  recordCourtOfChaos: ritualRecord("Ритуал Двора Хаоса", 3),
  recordBloodHeir: ritualRecord("Ритуал Кровного Наследника", 3),
  recordRefinedFlesh: ritualRecord("Ритуал Рафинированной Плоти", 3),
  recordDivineGrove: ritualRecord("Ритуал Божественной Рощи", 3),
  recordBloodOnWater: ritualRecord("Ритуал Крови На Воде", 3),
  recordSecretPath: ritualRecord("Ритуал Тайного Пути", 3),
  recordSoulBinding: ritualRecord("Ритуал Связывания Душ", 3),
  recordSteelBlood: ritualRecord("Ритуал Стальной Крови", 3),
  recordBleedingPunisher: ritualRecord("Кровоточащий Каратель Ксорфаса", 3),
  recordMirrorTooth: ritualRecord("Зеркальный Зуб З'Сатропа", 3),
  recordLastWord: ritualRecord("Ритуал Последнего Слова", 3),
  recordProofOfStrength: ritualRecord("Ритуал Доказательства Силы", 3),
  retinalDisplay: gear("Retinal Display", 1),
  replicantSerum: gear("Сыворотка Репликанта", 0, { category: "chem" }),
  stimm: gear("Stimm", -1, { category: "chem" }),
  recaf: gear("Recaf", -2, { category: "chem" }),
  bionicArm: cybernetic("Bionic Arm", 0, "standard"),
  bionicEye: cybernetic("Bionic Eye", 1, "standard"),
  bionicHearing: cybernetic("Bionic Hearing", 1, "standard"),
  bionicScent: cybernetic("Bionic Scent", 1, "standard"),
  bionicLeg: cybernetic("Bionic Leg", 0, "standard"),
  bionicHeart: cybernetic("Bionic Heart", 1, "standard"),
  corticalImplant: cybernetic("Cortical Implant", 2, "standard"),
  autosanguine: cybernetic("Autosanguine", 2, "standard"),
  infoslaveSkull: cybernetic("Infoslave Skull", 1, "skitarii"),
  radFurnace: cybernetic("Rad Furnace", 1, "skitarii"),
  rangerVisors: cybernetic("Ranger Visors", 1, "skitarii"),
  aggressionModule: cybernetic("Aggression Module", 2, "skitarii"),
  targetFocusModule: cybernetic("Target Focus Module", 2, "skitarii"),
  protectorServomatrix: cybernetic("Protector Servomatrix", 2, "skitarii"),
  efmCircuits: cybernetic("EFM Circuits", 1, "mechanicum"),
  noosphericEmitters: cybernetic("Noospheric Emitters", 1, "mechanicum"),
  logisEngine: cybernetic("Logis Engine", 2, "mechanicum"),
  maglevCoils: cybernetic("Maglev Coils", 2, "mechanicum"),
  ferricLureImplants: cybernetic("Ferric Lure Implants", 2, "mechanicum"),
  luminenCapacitors: cybernetic("Luminen Capacitors", 2, "mechanicum"),
  hastaNumerica: cybernetic("Hasta Numerica", 1, "mechanicum"),
  mechatendril: mechadendrite("Mechatendril", 1),
  ballisticMechadendrite: mechadendrite("Ballistic Mechadendrite", 2),
  manipulatorMechadendrite: mechadendrite("Manipulator Mechadendrite", 2),
  medicaeMechadendrite: mechadendrite("Medicae Mechadendrite", 2),
  opticalMechadendrite: mechadendrite("Optical Mechadendrite", 2),
  technicalMechadendrite: mechadendrite("Technical Mechadendrite", 2),
  fycelineTorch: mechadendrite("Fyceline Torch", 3),
  plasmaCutter: mechadendrite("Plasma Cutter", 3),
  servoArm: mechadendrite("Servo-Arm", 3),
  redDot: mod("Red-Dot", 0, "weapon"),
  ammoSelector: mod("Ammo Selector", 1, "weapon"),
  pistolGrip: mod("Pistol Grip", -1, "weapon"),
  silencer: mod("Silencer", -3, "weapon"),
  compact: mod("Compact", -1, "weapon"),
  customGrip: mod("Custom Grip", 0, "weapon"),
  reinforced: mod("Reinforced", 1, "weapon"),
  extendedMagazine: mod("Extended Magazine", 0, "weapon"),
  backpackFeed: mod("Backpack Feed", 1, "weapon"),
  phantasmField: mod("Phantasm Field", 3, "weapon"),
  suspensors: mod("Suspensors", 3, "weapon"),
  spikes: mod("Spikes", -1, "armor"),
  voidArmor: mod("Void", 0, "armor"),
  mono: mod("Mono", 0, "weapon"),
  thermal: mod("Thermal", 0, "armor"),
  insulated: mod("Insulated", 0, "armor"),
  foamSealant: mod("Foam Sealant", 1, "armor"),
  armorThrusters: mod("Thrusters", 0, "armor"),
  cooler: mod("Cooler", 2, "armor"),
  transteel: mod("Transteel", 1, "armor"),
  reflective: mod("Reflective", 0, "armor"),
  bioMonitor: gear("Bio-Monitor", 2, { category: "armorSystem" }),
  phaetonTargeter: gear("Phaeton Targeter", 3, { category: "armorSystem" }),
  servoOrderly: gear("Servo-Orderly", 2, { category: "armorSystem" }),
  heavyPowerCable: gear("Heavy Power Cable", 3, { category: "armorSystem" })
};

const coreUuid = key => `core:${key}`;
const grant = (key, quality = "common", { includedModifications, quantity } = {}) => ({
  uuid: coreUuid(key), quality,
  ...(includedModifications && { includedModifications }),
  ...(quantity !== undefined && { quantity })
});
const named = (label, options) => ({ label, options });
const category = (label, count, ...variants) => ({ label, count, variants });
const chain = { type: "weapon", weaponClass: "chain", maxRarity: 1 };
const legionChain = { ...chain, legion: true };
const mods = (modificationFor, maxRarity = 2) => ({ type: "gear", category: "modification", modificationFor, maxRarity });
const legionPower = { type: "weapon", weaponClass: "power", legion: true, maxRarity: 3 };
const cyberneticVariant = cyberneticType => ({ type: "gear", category: "cybernetic", cyberneticType });
const mechadendriteVariant = cyberneticVariant("mechadendrite");
const humanMelee = category("Цепное либо силовое оружие", 1,
  { ...chain, legion: false, quality: "good" },
  { type: "weapon", weaponClass: "power", legion: false, maxRarity: 2 });
const weaponMods = category("Модификации оружия до R2", 6, mods("weapon"));
const numenEquipment = (label, count, filter) => ({
  ...category(`${label} R0 (Best), R1 (Good) или R2`, count, ...["best", "good", "common"].map(
    (quality, rarity) => ({ ...filter, rarity, quality })
  )),
  showRarity: true
});
const boltMagazines = (count, maxRarity) => ({
  ...category(`Магазины болтов до R${maxRarity}`, count, {
    type: "gear", category: "ammunition", ammoFamily: "bolt", maxRarity
  }),
  magazineFor: "primary"
});
const seekerPrimary = key => [grant(key, "common", { includedModifications: [coreUuid("ammoSelector")] })];
const legionOrdnanceVariant = { type: "weapon", legion: true, maxRarity: 2 };
const monoKnife = grant("knife", "common", { includedModifications: [coreUuid("mono")] });
const equipment = {
  apothecary: {
    fixed: [grant("narthecium", "good")],
    choices: {
      melee: category("Цепное оружие Легиона до R1", 1, legionChain),
      chems: category("Дозы химии до R1", 20, { type: "gear", category: "chem", maxRarity: 1 })
    }
  },
  renegade: {
    fixed: [],
    choices: {
      primary: named("Основное оружие", {
        lasgun: [grant("lasgun", "best")], bolter: [grant("boltgun", "good")],
        plasmaGun: [grant("plasmaGun")], heavyFlamer: [grant("heavyFlamer")]
      }),
      secondary: named("Дополнительное оружие", {
        combiFlamer: [grant("combiFlamer")], auxiliaryGrenadeLauncher: [grant("auxiliaryGrenadeLauncher")],
        longLas: [grant("longLas")]
      }),
      sidearm: named("Пистолет", {
        laspistol: [grant("laspistol", "best")], boltPistol: [grant("boltPistol", "good")]
      }),
      melee: humanMelee,
      weaponMods,
      armor: named("Броня", {
        tempestusCarapace: [grant("tempestusCarapace", "good")], xenoMesh: [grant("xenoMesh"), grant("chameleolineCloak")]
      }),
      armorMods: category("Модификации брони до R2", 4, mods("armor")),
      utility: named("Вспомогательное снаряжение", {
        rebreather: [grant("rebreather", "best")], magnoculars: [grant("magnoculars", "best")], stummer: [grant("stummer")]
      }),
      support: named("Дополнительное снаряжение", {
        medkit: [grant("medkit", "best")], recoilGlove: [grant("recoilGlove", "good")], voxCaster: [grant("voxCaster")]
      })
    }
  },
  chosen: {
    fixed: [],
    choices: {
      primary: category("Цепное оружие Легиона до R1 или огнемёт Легиона", 1,
        legionChain, { uuid: coreUuid("legionFlamer") }),
      secondary: named("Специальное оружие Легиона", {
        meltagun: [grant("legionMeltagun")], plasmagun: [grant("legionPlasmaGun")]
      })
    }
  },
  pirate: {
    fixed: [grant("xenoMesh", "common", { includedModifications: [coreUuid("voidArmor")] }), grant("voidSuitHelmet")],
    choices: {
      primary: named("Основное оружие", {
        voxLegiShotgun: [grant("voxLegiShotgun", "common", { includedModifications: [coreUuid("pistolGrip")] })],
        boltRevolver: [grant("boltRevolver")], plasmaPistol: [grant("plasmaPistol")]
      }),
      melee: humanMelee,
      restraint: category("Шоковое оружие, сеткомёт или паутинник", 1,
        { type: "weapon", weaponClass: "shock", legion: false },
        { uuid: coreUuid("snareGun"), quality: "good" }, { uuid: coreUuid("webber") }),
      weaponMods,
      armorMods: category("Модификации брони до R2", 3, mods("armor")),
      utility: named("Вспомогательное снаряжение", {
        recoilGlove: [grant("recoilGlove", "best")], magBoots: [grant("magBoots", "good")], gravchute: [grant("gravchute")]
      }),
      support: named("Дополнительное снаряжение", {
        rebreather: [grant("rebreather", "best")], photoVisor: [grant("photoVisor", "best")],
        chemInjector: [grant("chemInjector", "good")]
      })
    }
  },
  champion: {
    fixed: [],
    choices: {
      melee: category("Силовое оружие Легиона до R3, Good", 1,
        { ...legionPower, quality: "good" })
    }
  },
  savage: {
    fixed: [grant("xenoHides"), grant("jackChains", "best"), grant("carapaceHelm")],
    choices: {
      primitiveWeapons: category("Стандартное примитивное оружие, Best", 3,
        { type: "weapon", standardPrimitive: true, legion: false, quality: "best" }),
      throwingWeapons: named("Метательное оружие с Mono", {
        knives: [grant("throwingKnife", "common", { quantity: 6, includedModifications: [coreUuid("mono")] })],
        axes: [grant("throwingAxe", "common", { quantity: 6, includedModifications: [coreUuid("mono")] })]
      }),
      melee: humanMelee,
      weaponMods: category("Модификации оружия до R2", 9, mods("weapon")),
      mount: category("Скакун до R1", 1, { type: "gear", category: "mount", maxRarity: 1 }),
      mountArmor: category("Доспех скакуна с базовой редкостью до R1", 1,
        { type: "armor", category: "mountArmor", maxBaseRarity: 1 })
    }
  },
  executioner: {
    fixed: [],
    choices: {
      melee: category("Цепное либо силовое оружие Легиона", 1,
        { ...legionChain, quality: "best" }, legionPower),
      weaponMods: category("Модификации оружия до R3", 3, mods("weapon", 3))
    }
  },
  noble: {
    fixed: [],
    choices: {
      melee: category("Рукопашное оружие R1 (Best), R2 (Good) или R3", 2,
        { type: "weapon", melee: true, rarity: 1, quality: "best" },
        { type: "weapon", melee: true, rarity: 2, quality: "good" },
        { type: "weapon", melee: true, rarity: 3 }),
      sidearm: named("Пистолет", {
        hotshotPistol: [grant("hotshotPistol", "best")], orthlakDuelRevolver: [grant("orthlakDuelRevolver", "good")],
        needlerPistol: [grant("needlerPistol")]
      }),
      digital: named("Пальцевое оружие", {
        digitalLaser: [grant("digitalLaser", "good")], digitalPlasma: [grant("digitalPlasma")],
        digitalNeedler: [grant("digitalNeedler")]
      }),
      weaponMods: category("Модификации оружия до R3", 9, mods("weapon", 3)),
      armor: named("Броня", {
        tempestusCarapace: [grant("tempestusCarapace", "best")], lightPowerArmour: [grant("lightPowerArmour", "good")]
      }),
      armorMods: category("Модификации или системы брони до R3", 5,
        mods("armor", 3), { type: "gear", category: "armorSystem", maxRarity: 3 })
    }
  },
  havoc: {
    fixed: [],
    choices: {
      heavyWeapon: named("Тяжёлое оружие Легиона", {
        heavyBolter: [grant("legionHeavyBolter")], plasmaCannon: [grant("legionPlasmaCannon")],
        multimelta: [grant("legionMultimelta")], autocannon: [grant("legionAutocannon")]
      }),
      supply: named("Питание тяжёлого оружия", {
        backpackFeed: [grant("backpackFeed")], heavyPowerCable: [grant("heavyPowerCable")]
      })
    }
  },
  raptor: {
    fixed: [grant("raptorJumpPack"), grant("legionFragGrenade", "common", { quantity: 6 })],
    choices: {
      melee: category("Цепное оружие Легиона до R1", 2, legionChain)
    }
  },
  seeker: {
    fixed: [],
    choices: {
      primary: named("Болт-оружие с Ammo Selector", {
        combiBolter: seekerPrimary("legionCombiBolter"), stormBolter: seekerPrimary("legionStormBolter"),
        stalkerBolter: seekerPrimary("legionStalkerBolter"), atroxBoltRifle: seekerPrimary("atroxBoltRifle")
      }),
      boltMagazinesR2: boltMagazines(4, 2),
      boltMagazinesR3: boltMagazines(2, 3),
      secondary: named("Подствольное оружие Легиона", {
        combiFlamer: [grant("legionCombiFlamer", "best")], combiMelta: [grant("legionCombiMelta", "good")],
        combiPlasma: [grant("legionCombiPlasma")],
        auxiliaryGrenadeLauncher: [grant("legionAuxiliaryGrenadeLauncher", "best")]
      })
    }
  },
  outcast: {
    fixed: [],
    choices: {
      primary: category("Цепное оружие Легиона до R1 или дробовик Легиона", 1,
        legionChain, { uuid: coreUuid("legionShotgun") }),
      ordnance: category("Гранаты и бомбы Легиона до R2", 8,
        { ...legionOrdnanceVariant, category: "grenade" }, { ...legionOrdnanceVariant, category: "bomb" }),
      protection: named("Защита качества Good", {
        chameleolineCloak: [grant("chameleolineCloak", "good")],
        boardingShield: [grant("legionBoardingShield", "good")]
      })
    }
  },
  techmarine: {
    fixed: [grant("combiTool", "good")],
    choices: {
      melee: category("Силовое оружие Легиона до R3, Good", 1, { ...legionPower, quality: "good" }),
      mechadendrite: category("Мехадендрит R3 или R2 качества Good", 1,
        { ...mechadendriteVariant, rarity: 3 }, { ...mechadendriteVariant, rarity: 2, quality: "good" })
    }
  },
  sorcerer: {
    fixed: [grant("legionBoltPistol")],
    choices: {
      melee: category("Психосиловое оружие Легиона до R4", 1,
        { type: "weapon", weaponClass: "force", legion: true, maxRarity: 4 })
    }
  },
  witch: {
    fixed: [monoKnife, grant("flakUniform"), grant("flakVest"), grant("psyFocus")],
    choices: {
      sidearm: named("Пистолет", {
        laspistol: [grant("laspistol")], stubRevolver: [grant("stubRevolver")]
      }),
      melee: named("Рукопашное оружие", {
        sword: [grant("sword", "good")], neuralWhip: [grant("neuralWhip")]
      })
    }
  },
  fugitivePsyker: {
    fixed: [grant("forceStaff"), monoKnife, grant("flakUniform")],
    choices: {}
  },
  numen: {
    fixed: [],
    choices: {
      melee: numenEquipment("Рукопашное оружие", 2, { type: "weapon", melee: true }),
      ranged: numenEquipment("Стрелковое оружие", 1, { type: "weapon", ranged: true }),
      weaponMods,
      armor: numenEquipment("Полный комплект брони", 1, { type: "armor", fullCoverage: true }),
      armorMods: category("Модификации брони до R2", 3, mods("armor"))
    }
  },
  apostate: {
    fixed: [],
    choices: {
      sidearm: named("Пистолет", {
        autopistol: [grant("autopistol", "best")], laspistol: [grant("laspistol", "good")], blastPistol: [grant("blastPistol")]
      }),
      melee: humanMelee,
      armor: named("Броня", {
        fullFlakArmour: [grant("fullFlakArmour")], meshArmour: [grant("meshArmour")]
      }),
      device: named("Устройство", {
        cogitator: [grant("cogitator", "best")], loudHailer: [grant("loudHailer", "best")], hololith: [grant("hololith", "good")]
      }),
      tools: named("Инструменты", {
        disguiseKit: [grant("disguiseKit", "best")], tortureTools: [grant("tortureTools", "best")],
        unholyTomes: [grant("unholyTomes")]
      })
    }
  },
  heresiarch: {
    fixed: [],
    choices: {
      sidearm: named("Пистолет", { autopistol: [grant("autopistol", "good")], laspistol: [grant("laspistol")] }),
      melee: category("Примитивное руническое оружие качества Best или жертвенный атам", 1,
        { type: "weapon", standardPrimitive: true, legion: false, quality: "best", form: "runic" },
        { uuid: coreUuid("sacrificialAthame") }),
      armor: named("Броня", {
        fullFlakArmour: [grant("fullFlakArmour", "good")], lightCarapace: [grant("lightCarapace")]
      }),
      mysticTool: category("Мистическое снаряжение или инструмент до R3", 1,
        { type: "gear", category: "mystic", maxRarity: 3 }, { type: "gear", category: "tool", maxRarity: 3 }),
      tomes: {
        ...category("Нечестивые тома на разные темы", 2, { uuid: coreUuid("unholyTomes") }), distinctTopics: true
      },
      ritualRecords: {
        label: "Записи ритуалов до R3", totalRarity: 11,
        variants: [{ type: "gear", category: "ritualRecord", minRarity: 0, maxRarity: 3 }]
      }
    }
  },
  skitarii: {
    fixed: [grant("skitariiWarPlate", "common", {
      includedModifications: ["insulated", "thermal", "foamSealant", "armorThrusters", "cooler", "transteel"].map(coreUuid)
    })],
    freeQualityUpgrades: 3,
    choices: {
      primary: named("Основное оружие", {
        radiumCarbine: [grant("radiumCarbine", "best")], galvanicRifle: [grant("galvanicRifle", "best")],
        arcRifle: [grant("arcRifle")]
      }),
      sidearm: named("Пистолет", {
        radiumPistol: [grant("radiumPistol", "best")], flechetteBlaster: [grant("flechetteBlaster", "good")],
        phosphorPistol: [grant("phosphorPistol")]
      }),
      melee: category("Тазерное стрекало, трансзвуковой клинок или силовое оружие", 1,
        { uuid: coreUuid("taserGoad"), quality: "good" }, { uuid: coreUuid("transonicBlade"), quality: "good" },
        { type: "weapon", weaponClass: "power", legion: false, maxRarity: 2 }),
      weaponMods: category("Модификации оружия до R2", 7, mods("weapon")),
      modules: category("Модули Скитарии R1 качества Good или R2", 2,
        { ...cyberneticVariant("skitarii"), rarity: 1, quality: "good" },
        { ...cyberneticVariant("skitarii"), rarity: 2 })
    }
  },
  heretek: {
    fixed: [
      grant("enforcerCarapace"), grant("vulcanizedCloak"), grant("cogitator", "best"),
      grant("retinalDisplay"), grant("combiTool", "good")
    ],
    choices: {
      sidearm: named("Пистолет", {
        hotshotPistol: [grant("hotshotPistol", "good")], boltPistol: [grant("boltPistol")],
        phosphorBlastPistol: [grant("phosphorBlastPistol")]
      }),
      melee: named("Рукопашное оружие", {
        poleaxe: [grant("poleaxe", "best", { includedModifications: [coreUuid("mono")] })],
        powerAxe: [grant("powerAxe")], arcMaul: [grant("arcMaul")]
      }),
      cybernetics: category("Бионика или кибернетика до R2 качества Good либо до R1 качества Best", 4,
        { ...cyberneticVariant("standard"), maxRarity: 1, quality: "best" },
        { ...cyberneticVariant("standard"), maxRarity: 2, quality: "good" }),
      mechanicumCybernetics: category("Кибернетика Механикум до R2", 3, {
        ...cyberneticVariant("mechanicum"), maxRarity: 2
      }),
      mechadendrites: category("Мехадендриты R3, R2 качества Good или R1 качества Best", 2,
        { ...mechadendriteVariant, rarity: 1, quality: "best" },
        { ...mechadendriteVariant, rarity: 2, quality: "good" },
        { ...mechadendriteVariant, rarity: 3 })
    }
  }
};

export function getCoreArchetypeEquipment(key, { allowLegionWeapons = false } = {}) {
  if (!Object.hasOwn(equipment, key)) return null;
  const kit = structuredClone(equipment[key]);
  const gearItems = Object.entries(coreGear).map(([itemKey, item]) => [itemKey, { type: "gear", ...item }]);
  const coreItems = [...Object.entries(coreArchetypeItems), ...gearItems];
  for (const choice of Object.values(kit.choices)) {
    if (!choice.variants) continue;
    if (allowLegionWeapons) {
      for (const variant of choice.variants) {
        if (variant.type === "weapon" && variant.legion === false) delete variant.legion;
      }
    }
    choice.suggestions = coreItems.flatMap(([itemKey, item]) => {
      const uuid = coreUuid(itemKey);
      const variant = choice.variants.find(candidate => matchesEquipmentVariant(uuid, item.type, item, candidate));
      if (!variant) return [];
      return [{ uuid, name: item.name,
        ...((choice.showRarity || choice.totalRarity !== undefined) && { rarity: item.rarity }),
        ...(choice.showRarity && { quality: variant.quality ?? "common" })
      }];
    });
  }
  return kit;
}

export function matchesEquipmentVariant(uuid, type, equipmentData, variant) {
  if (variant.uuid !== undefined) return uuid === variant.uuid;
  const { rarity, baseRarity, category, modificationFor, weaponClass, standardPrimitive, melee, magazine, fullCoverage,
    ammoFamily, cyberneticType, legion = false } = equipmentData;
  return type === variant.type && (variant.maxRarity === undefined || (rarity !== null && rarity <= variant.maxRarity)) &&
    (variant.minRarity === undefined || (rarity !== null && rarity >= variant.minRarity)) &&
    (variant.rarity === undefined || rarity === variant.rarity) &&
    (variant.maxBaseRarity === undefined ||
      (Number.isInteger(baseRarity) && baseRarity >= -5 && baseRarity <= variant.maxBaseRarity && rarity === baseRarity + 1)) &&
    (variant.legion === undefined || legion === variant.legion) &&
    (variant.weaponClass === undefined || weaponClass === variant.weaponClass) &&
    (variant.melee === undefined || melee === variant.melee) &&
    (!variant.ranged || (melee !== true && (melee === false || magazine > 0) && !["grenade", "bomb"].includes(category))) &&
    (!variant.fullCoverage || fullCoverage === true) &&
    (variant.standardPrimitive === undefined || standardPrimitive === variant.standardPrimitive) &&
    (variant.category === undefined || category === variant.category) &&
    (variant.ammoFamily === undefined || ammoFamily === variant.ammoFamily) &&
    (variant.cyberneticType === undefined || cyberneticType === variant.cyberneticType) &&
    (variant.modificationFor === undefined || modificationFor === variant.modificationFor);
}
