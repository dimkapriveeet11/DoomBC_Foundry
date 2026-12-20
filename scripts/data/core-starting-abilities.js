import { getCoreRaceKey } from "./core-character-profiles.js";
import { agilityFlyerFormula } from "../core/config.js";
import { getTalentDefinition } from "./talent-catalog.js";
import { spliceUnnaturalTraits } from "./splice-adaptations.js";

const skill = (key, specialization = "", value = 0) => ({ type: "skill", key, specialization, ...(value && { value }) });
const talent = (key, specialization = "") => ({ type: "talent", key, specialization });
const trait = (key, name, value = 0, specialization = "") => ({
  type: "trait", key, name, value, ...(specialization && { specialization })
});
export { agilityFlyerFormula };

// DoomBC Core, pp. 5, 7–9 and 11–14. Equipment is selected in the following builder step.
const human = {
  grants: [
    skill("linguistics", "Low Gothic"),
    trait("theQuickAndTheDead", "The Quick and The Dead"),
    trait("fastLearner", "Fast Learner", 25)
  ],
  choices: [
    { key: "commonLore", label: "Common Lore", count: 4 },
    { key: "trade", label: "Trade", count: 1 }
  ]
};

const spaceMarine = {
  grants: [
    skill("athletics"), skill("awareness"), skill("commonLore", "War"), skill("dodge"),
    skill("forbiddenLore", "Astartes"), skill("forbiddenLore", "Horus Heresy and Long War"),
    skill("linguistics", "Low Gothic"), skill("navigation", "Surface"), skill("operateSurface"), skill("parry"),
    talent("ambidextrous"), talent("bulgingBiceps"), talent("legionWeaponTraining"),
    talent("heightenedSenses", "Hearing"), talent("heightenedSenses", "Sight"),
    talent("jaded"), talent("nervesOfSteel"), talent("quickDraw"),
    talent("resistance", "Cold"), talent("resistance", "Heat"), talent("resistance", "Poison"),
    talent("unarmedWarrior"),
    trait("amphibious", "Amphibious"), trait("nimble", "Nimble", 10), trait("size", "Size", 1),
    trait("unnaturalStrength", "Unnatural Strength", 4), trait("unnaturalToughness", "Unnatural Toughness", 4),
    trait("geneSeed", "Gene-Seed")
  ],
  choices: [
    { key: "commonLore", label: "Common Lore", count: 1, excluded: ["War"] },
    { key: "linguistics", label: "Linguistics", count: 1, options: ["Battle Cant", "High Gothic"] }
  ]
};

const ogryn = {
  grants: [
    skill("athletics"), skill("linguistics", "Low Gothic"),
    talent("bulgingBiceps"), talent("hardy"), talent("ironJaw"), talent("resistance", "Cold"),
    talent("resistance", "Heat"), talent("unarmedWarrior"), trait("fanatic", "Fanatic"), trait("size", "Size", 1),
    trait("unnaturalStrength", "Unnatural Strength", 6), trait("unnaturalToughness", "Unnatural Toughness", 6),
    trait("brutePhysiology", "Brute Physiology"), trait("boneHead", "BONE-Head")
  ],
  choices: []
};

const ratling = {
  grants: [
    skill("linguistics", "Low Gothic"), skill("sleightOfHand", "", 10), skill("stealth", "", 10), skill("trade", "Cook"),
    talent("combatSense"), talent("heightenedSenses", "Sight"), talent("heightenedSenses", "Smell"),
    talent("heightenedSenses", "Taste"), trait("size", "Size", -1), trait("unnaturalBallisticSkill", "Unnatural Ballistic Skill", 2),
    trait("unnaturalPerception", "Unnatural Perception", 2), trait("theQuickAndTheDead", "The Quick and The Dead"),
    trait("fastLearner", "Fast Learner", 15), trait("barefoot", "Barefoot"), trait("runt", "Runt")
  ],
  choices: [
    { key: "commonLore", label: "Common Lore", count: 2 },
    { key: "trade", label: "Trade", count: 1, excluded: ["Cook"] }
  ]
};

const squat = {
  grants: [
    skill("linguistics", "Low Gothic"), skill("techUse"), talent("hunkerDown"), talent("tireless"), talent("workaholic"),
    trait("blunted", "Blunted", 1), trait("sturdy", "Sturdy"), trait("unnaturalStrength", "Unnatural Strength", 2),
    trait("unnaturalToughness", "Unnatural Toughness", 4), trait("fastLearner", "Fast Learner", 10),
    trait("cleverHands", "Clever Hands"), trait("hardAsStone", "Hard as Stone"), trait("sureTread", "Sure Tread"),
    trait("voidInVeins", "Void in Veins")
  ],
  choices: [
    { key: "commonLore", label: "Common Lore", count: 4 },
    { key: "trade", label: "Trade +10", count: 2, value: 10 }
  ]
};

const beastman = {
  grants: [
    skill("linguistics", "Low Gothic"), skill("survival"), talent("heightenedSenses", "Hearing"),
    talent("heightenedSenses", "Smell"), talent("unarmedWarrior"), trait("bite", "Bite", 2),
    trait("digitigrade", "Digitigrade", 1),
    ...["Рога", "Укус", "Когти", "Копыта"].map(kind => trait("naturalWeapons", `Natural Weapons (${kind})`, 1, kind)),
    trait("unnaturalStrength", "Unnatural Strength", 2), trait("unnaturalToughness", "Unnatural Toughness", 2),
    trait("theQuickAndTheDead", "The Quick and The Dead"), trait("fastLearner", "Fast Learner", 20),
    trait("aversionToOrder", "Aversion to Order"), trait("clovenOne", "Cloven One"),
    trait("stepchildrenOfTheGods", "Stepchildren of the Gods")
  ],
  choices: [{ key: "commonLore", label: "Common Lore", count: 2 }]
};

const harpy = {
  grants: [
    skill("linguistics", "Low Gothic"), skill("operateAeronautica", "", 10),
    talent("flyingKick"), talent("pirouette"), talent("raptor"),
    trait("deadlyNaturalWeapons", "Deadly Natural Weapons (Когти на руках)", 2, "Когти на руках"),
    trait("deadlyNaturalWeapons", "Deadly Natural Weapons (Когти на ногах)", 2, "Когти на ногах"),
    trait("flyer", `Flyer (${agilityFlyerFormula})`, 0, agilityFlyerFormula),
    trait("unnaturalAgility", "Unnatural Agility", 2), trait("theQuickAndTheDead", "The Quick and The Dead"),
    trait("fastLearner", "Fast Learner", 15), trait("hollowBones", "Hollow Bones"),
    trait("razorTalons", "Razor Talons", 0, "Когти на ногах"), trait("limitedLift", "Limited Lift")
  ],
  choices: [
    { key: "commonLore", label: "Common Lore", count: 2 },
    { key: "trade", label: "Trade", count: 1 }
  ]
};

const naga = {
  grants: [
    skill("linguistics", "Low Gothic"), talent("ambidextrous"), talent("hatred", "Наги"), talent("preternaturalSpeed"),
    talent("sprint"), trait("bite", "Bite", 3), trait("crawler", "Crawler"), trait("darkSight", "Dark Sight"),
    trait("multipleArms", "Multiple Arms", 4), trait("naturalArmour", "Natural Armour", 3), trait("nimble", "Nimble", 10),
    trait("size", "Size", 1), trait("sturdy", "Sturdy"), trait("toxic", "Toxic", 3),
    trait("theQuickAndTheDead", "The Quick and The Dead"), trait("abominablePhysiology", "Abominable Physiology"),
    trait("adaptiveVenom", "Adaptive Venom"), trait("constrictor", "Constrictor"),
    trait("darkPrincesChild", "Dark Prince’s Child"), trait("vanityUnbound", "Vanity Unbound")
  ],
  choices: [{ key: "commonLore", label: "Common Lore", count: 3 }]
};

const splice = {
  grants: [
    skill("linguistics", "Low Gothic"), trait("bite", "Bite", 1), trait("digitigrade", "Digitigrade", 2),
    trait("quadruped", "Quadruped", 1), trait("theQuickAndTheDead", "The Quick and The Dead"), trait("geneSplice", "Gene-Splice")
  ],
  choices: [
    { key: "commonLore", label: "Common Lore", count: 4 }, { key: "trade", label: "Trade", count: 1 },
    { key: "heightenedSenses", label: "Heightened Senses", count: 2, type: "talent", options: getTalentDefinition("heightenedSenses").specializations },
    { key: "resistance", label: "Resistance", count: 2, type: "talent", options: getTalentDefinition("resistance").specializations },
    {
      key: "catfallOrDieHard", label: "Catfall или Die Hard", count: 1,
      options: ["catfall", "dieHard"], grantsByOption: { catfall: talent("catfall"), dieHard: talent("dieHard") }
    },
    {
      key: "unnaturalCharacteristic", label: "Unnatural Characteristic (2)", count: 1,
      options: Object.keys(spliceUnnaturalTraits), grantsByOption: spliceUnnaturalTraits
    }
  ]
};

const replicant = {
  grants: [
    skill("linguistics", "Low Gothic"), talent("bulgingBiceps"), talent("frenzy"), talent("hardy"), talent("ironJaw"),
    trait("size", "Size", 1), trait("unnaturalStrength", "Unnatural Strength", 4), trait("unnaturalToughness", "Unnatural Toughness", 4),
    trait("theQuickAndTheDead", "The Quick and The Dead"), trait("fastLearner", "Fast Learner", 10),
    trait("alchemMonster", "Alchem Monster"), trait("enduring", "Enduring"), trait("hulking", "Hulking"),
    trait("hypnoScars", "Hypno-Scars"), trait("serumHook", "Serum Hook"), trait("expirationDate", "Expiration Date"),
    trait("geneticDecay", "Genetic Decay")
  ],
  choices: [
    { key: "commonLore", label: "Common Lore", count: 2 }, { key: "trade", label: "Trade +10", count: 1, value: 10 },
    { key: "resistance", label: "Resistance", count: 2, type: "talent", options: getTalentDefinition("resistance").specializations }
  ]
};

const yigori = {
  grants: [
    skill("linguistics", "Low Gothic"), talent("ambidextrous"), talent("doubleTeam"), talent("frenzy"),
    talent("heightenedSenses", "Sight"), talent("heightenedSenses", "Smell"), talent("jumper"), talent("leapUp"),
    talent("resistance", "Cold"), talent("resistance", "Heat"), talent("resistance", "Poison"),
    talent("sprint"), talent("totalRecall"), talent("unarmedWarrior"), trait("unnaturalStrength", "Unnatural Strength", 2),
    trait("unnaturalToughness", "Unnatural Toughness", 2), trait("unnaturalAgility", "Unnatural Agility", 2),
    trait("theQuickAndTheDead", "The Quick and The Dead"), trait("newMen", "New Men"), trait("angelHunters", "Angel Hunters"),
    trait("packConsciousness", "Pack Consciousness"), trait("pheromoneGlands", "Pheromone Glands")
  ],
  choices: [
    { key: "commonLore", label: "Common Lore", count: 4 }, { key: "trade", label: "Trade", count: 1 }
  ]
};

export function getCoreStartingAbilities(race) {
  if (race.system.useCoreStartingAbilities !== false) {
    const key = getCoreRaceKey(race);
    if (key === "spaceMarine") return spaceMarine;
    if (key === "human") return human;
    if (key === "ogryn") return ogryn;
    if (key === "ratling") return ratling;
    if (key === "squat") return squat;
    if (key === "beastman") return beastman;
    if (key === "harpy") return harpy;
    if (key === "naga") return naga;
    if (key === "splice") return splice;
    if (key === "replicant") return replicant;
    if (key === "yigori") return yigori;
  }
  return { grants: [], choices: [] };
}
