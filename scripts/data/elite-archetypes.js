import { cultEliteBenefits } from "./cult-elite-benefits.js";
import { legionEliteBenefits } from "./legion-elite-benefits.js";
import { warpEliteBenefits } from "./warp-elite-benefits.js";
import { psykanaEliteBenefits } from "./psykana-elite-benefits.js";
import { mechanicumEliteBenefits } from "./mechanicum-elite-benefits.js";

const characteristic = (key, value) => ({ type: "characteristic", key, value });
const skill = (key, value = 0, specialization = "") => ({ type: "skill", key, value, specialization });
const talent = (key, specialization = "") => ({ type: "talent", key, specialization });
const traitGrant = (key, name, value = 0) => ({ type: "trait", key, name, value });
const resource = (key, value) => ({ type: "resource", key, value });
const rating = value => ({ type: "psyRating", key: "psyRating", value });
const power = specialization => ({ type: "psychicPower", key: "known", specialization });
const psyker = { type: "trait", key: "psyker", label: "Psyker", names: ["psyker", "псайкер"] };
const implants = {
  type: "trait", key: "mechanicumImplants", label: "Mechanicum Implants", names: ["mechanicum implants", "импланты механикум"]
};
const threeHatreds = { type: "distinctTalents", key: "hatred", value: 3, label: "Hatred — три разные специализации" };
const profile = (name, page, race, xp, requirements, restrictions = {}) => ({ name, page, race, xp, requirements, ...restrictions });

// DoomBC Core, p. 150.
const hierophantBenefits = {
  characteristics: { intelligence: 5, fellowship: 5 },
  corruptionRoll: "1d5",
  grants: [traitGrant("grandAgitator", "Grand Agitator"), traitGrant("masterOfMasses", "Master of Masses")]
};

// DoomBC Core, pp. 114–156. These profiles contain the data for acquisition.
const profiles = {
  noiseMarine: profile("Шумовой Десантник", 115, "spaceMarine", 2500, [
    characteristic("ballisticSkill", 45), characteristic("perception", 50)
  ], { patronage: "slaanesh" }),
  plagueMarine: profile("Чумной Десантник", 116, "spaceMarine", 2500, [
    characteristic("toughness", 50), { type: "wounds", key: "wounds", value: 21 }
  ], { patronage: "nurgle" }),
  khorneBerserker: profile("Берсерк Кхорна", 117, "spaceMarine", 2000, [
    characteristic("weaponSkill", 50), characteristic("strength", 45), talent("frenzy"), talent("fireInBlood"), threeHatreds
  ], { patronage: "khorne" }),
  rubricSorcerer: profile("Колдун Рубрики", 118, "spaceMarine", 3000, [
    characteristic("willpower", 50), characteristic("intelligence", 45), psyker, rating(5), skill("command")
  ], { patronage: "tzeentch" }),
  darkApostle: profile("Тёмный Апостол", 119, "spaceMarine", 2500, [
    characteristic("fellowship", 50), characteristic("intelligence", 45), skill("charm", 10), talent("demagogue"),
    skill("forbiddenLore", 0, "Heresy"), skill("forbiddenLore", 0, "Daemons")
  ]),
  masterOfExecutions: profile("Мастер Казней", 120, "spaceMarine", 3000, [
    characteristic("weaponSkill", 50), characteristic("perception", 50), skill("awareness", 20), skill("forbiddenLore", 10, "Warp")
  ]),
  warpsmith: profile("Варп-Кузнец", 121, "spaceMarine", 2000, [
    characteristic("intelligence", 45), skill("techUse", 10), skill("forbiddenLore", 0, "Daemons"),
    skill("trade", 0, "Armourer"), skill("trade", 0, "Weaponsmith")
  ]),
  lordDiscordant: profile("Лорд-Дискордант", 122, "spaceMarine", 2500, [skill("forbiddenLore", 10, "Daemons"), implants]),
  terminatorChampion: profile("Чемпион-Терминатор", 123, "spaceMarine", 2500, [
    characteristic("weaponSkill", 50), characteristic("ballisticSkill", 50), resource("infamy", 40)
  ]),
  veteranOfTheLongWar: profile("Ветеран Долгой Войны", 124, "spaceMarine", 2000, [
    threeHatreds, { type: "spentExperience", key: "spent", value: 20000 }
  ], { gmChecks: ["Три специализации Hatred относятся к разным Имперским фракциям."] }),
  moritat: profile("Моритат", 125, "spaceMarine", 2500, [
    characteristic("ballisticSkill", 50), characteristic("agility", 50), skill("operateAeronautica", 10), skill("stealth", 10),
    skill("techUse", 10), skill("trade", 10, "Weaponsmith"), talent("twoWeaponWielder", "Ranged"), talent("gunslinger")
  ]),
  herald: profile("Герольд", 126, "spaceMarine", 2500, [
    characteristic("weaponSkill", 40), characteristic("fellowship", 40), skill("charm", 10), skill("command", 10),
    skill("logic", 10), skill("scholasticLore", 0, "Heraldry"), talent("airOfAuthority"), talent("ironDiscipline")
  ]),
  warpTalon: profile("Коготь Варпа", 127, "spaceMarine", 2500, [
    characteristic("weaponSkill", 50), resource("corruption", 50), skill("operateAeronautica", 20), talent("twoWeaponWielder", "Melee")
  ]),
  obliterator: profile("Облитератор", 128, "any", { spaceMarine: 4500, human: 5500 }, [
    characteristic("intelligence", 50), skill("techUse", 10)
  ]),
  possessed: profile("Одержимый", 129, "any", 1500, []),
  fleshSculptor: profile("Скульптор Плоти", 133, "human", 2500, [
    characteristic("intelligence", 50), characteristic("perception", 45), skill("medicae", 10), skill("scholasticLore", 10, "Occult")
  ], { patronage: "slaanesh" }),
  wormKing: profile("Король Червей", 134, "human", 2500, [
    characteristic("intelligence", 50), characteristic("perception", 45), psyker, rating(4), skill("survival", 10)
  ], { patronage: "nurgle" }),
  bloodsmith: profile("Кузнец Крови", 135, "human", 2500, [
    characteristic("weaponSkill", 50), characteristic("willpower", 45), skill("forbiddenLore", 10, "Daemons"),
    skill("trade", 10, "Weaponsmith")
  ], { patronage: "khorne" }),
  archmage: profile("Архимаг", 136, "human", 2500, [
    characteristic("willpower", 50), characteristic("intelligence", 45), psyker, rating(6), talent("meditation"),
    ...["Warp", "Daemons", "Psykers"].map(name => skill("forbiddenLore", 10, name)),
    skill("scholasticLore", 10, "Occult"), skill("deceive", 10), skill("scrutiny", 10)
  ], { patronage: "tzeentch" }),
  warlock: profile("Чернокнижник", 137, "any", 1500, [
    resource("corruption", 20), skill("forbiddenLore", 20, "Psykers"), skill("scholasticLore", 20, "Occult")
  ]),
  monarch: profile("Монарх", 138, "any", 3000, [
    characteristic("intelligence", 50), characteristic("willpower", 50), skill("techUse", 20),
    skill("forbiddenLore", 20, "Psykers"), skill("medicae", 20)
  ]),
  wildPsyker: profile("Дикий Псайкер", 139, "human", 3000, [psyker]),
  exorcist: profile("Инзорцист", 140, "any", 3500, [
    characteristic("intelligence", 50), characteristic("willpower", 50), psyker, rating(6), talent("totalRecall"),
    skill("scholasticLore", 10, "Occult"), skill("forbiddenLore", 30, "Daemons"), skill("linguistics", 0, "True Tongue")
  ]),
  kenetai: profile("Кенетаи", 141, "any", 2500, [
    characteristic("weaponSkill", 50), characteristic("willpower", 50), psyker, rating(4),
    skill("scholasticLore", 10, "Occult"), power("Mind Link"), power("Precognitive Strike")
  ]),
  pitati: profile("Питати", 142, "any", 2500, [
    characteristic("ballisticSkill", 45), characteristic("willpower", 45), psyker, rating(4),
    skill("scholasticLore", 10, "Occult"), skill("trade", 0, "Scrimshawer")
  ]),
  electroPriest: profile("Электрожрец", 143, "human", 2500, [
    characteristic("willpower", 40), characteristic("agility", 40), skill("forbiddenLore", 10, "Mechanicum"), implants
  ], { gmChecks: ["Изучены техночудеса Voltagheist Shield, Luminen Shock и Electroepiphany."] }),
  lacrimallus: profile("Лакрималлус", 144, "human", 2000, [
    characteristic("intelligence", 45), characteristic("perception", 40), implants, skill("medicae"), skill("techUse", 10)
  ]),
  techAssassin: profile("Тех-Ассасин", 145, "human", 4000, [
    characteristic("weaponSkill", 45), characteristic("agility", 45), implants
  ], { exclusiveGroup: "mechanicumRank" }),
  secutor: profile("Секутор", 146, "human", 4000, [
    characteristic("weaponSkill", 45), characteristic("ballisticSkill", 50), implants, talent("ambidextrous"),
    threeHatreds, talent("twoWeaponWielder", "Ranged")
  ], { exclusiveGroup: "mechanicumRank" }),
  archmagos: profile("Архимагос", 147, "human", 4000, [
    characteristic("intelligence", 55), resource("infamy", 55), implants, skill("forbiddenLore", 0, "Mechanicum"),
    skill("forbiddenLore", 0, "Archeotech"), talent("cyberneticRebirth"), talent("binaryDominion")
  ], { exclusiveGroup: "mechanicumRank" }),
  malagra: profile("Малагра", 148, "human", 4000, [
    characteristic("intelligence", 55), characteristic("perception", 55), implants, skill("stealth", 10), talent("totalRecall")
  ], { exclusiveGroup: "mechanicumRank" }),
  cognitaePuppeteer: profile("Кукловоды Когнитэ", 149, "any", 2500, [
    characteristic("intelligence", 65), characteristic("willpower", 55), characteristic("fellowship", 55),
    ...["charm", "deceive", "inquiry", "interrogate", "scrutiny"].map(key => skill(key, 10)),
    ...["security", "stealth", "techUse"].map(key => skill(key)),
    ...["Bureaucracy", "Cryptology", "Occult"].map(name => skill("scholasticLore", 0, name)),
    ...["Heresy", "Inquisition", "Warp"].map(name => skill("forbiddenLore", 0, name)),
    ...["Chymist", "Instructor"].map(name => skill("trade", 0, name)),
    ...["High Gothic", "Chaos Glyphs", "True Tongue"].map(name => skill("linguistics", 0, name))
  ]),
  hierophant: profile("Иерофант", 150, "human", 2500, [
    characteristic("willpower", 50), characteristic("fellowship", 60), skill("charm", 20), skill("deceive", 20), skill("scrutiny", 20),
    skill("scholasticLore", 20, "Imperial Creed"), skill("forbiddenLore", 20, "Heresy"),
    talent("airOfAuthority"), talent("inspireWrath")
  ], { benefits: hierophantBenefits }),
  noteWarrior: profile("Воин Ноты", 151, "human", 3500, [
    characteristic("weaponSkill", 40), characteristic("agility", 50), skill("acrobatics", 10), skill("awareness", 10),
    skill("dodge", 10), skill("trade", 0, "Musician"), skill("trade", 0, "Dancer"),
    ...["flip", "hardTarget", "stepAside", "sureStrike", "preciseBlow"].map(key => talent(key))
  ], { patronage: "slaanesh" }),
  plagueMonk: profile("Чумной Монах", 152, "human", 3500, [
    characteristic("toughness", 50), characteristic("willpower", 35), skill("survival", 10),
    skill("forbiddenLore", 10, "Heresy"), skill("trade", 0, "Chymist"), talent("resistance", "Disease"),
    talent("resistance", "Poison"), ...["tireless", "trueGrit", "unarmedMaster", "meditation"].map(key => talent(key))
  ], { patronage: "nurgle" }),
  vitkis: profile("Виткис", 153, "human", 3500, [
    characteristic("weaponSkill", 50), characteristic("intelligence", 35), skill("athletics", 10), skill("command"),
    skill("commonLore", 10, "War"), talent("resistance", "Fear"), talent("frenzy"), talent("unshakeableWill")
  ], { patronage: "khorne" }),
  raven: profile("Ворон", 154, "human", 3500, [
    characteristic("weaponSkill", 40), characteristic("intelligence", 40), skill("deceive", 10), skill("medicae"),
    skill("forbiddenLore", 10, "Warp"), talent("blindFighting"), talent("disarm"), talent("doubleTeam")
  ], { patronage: "tzeentch" }),
  gladiator: profile("Гладиатор", 155, "any", 2500, [
    characteristic("weaponSkill", 50), characteristic("strength", 40), characteristic("toughness", 40),
    characteristic("agility", 40), characteristic("fellowship", 35),
    ...["athletics", "acrobatics", "dodge", "parry"].map(key => skill(key, 10)),
    ...["dieHard", "everythingAWeapon", "ironJaw", "sureStrike", "preciseBlow"].map(key => talent(key))
  ], { benefits: {
    characteristics: { weaponSkill: 3, strength: 3, agility: 3, fellowship: 3 },
    grants: [
      traitGrant("momentum", "Momentum"), traitGrant("redSands", "Red Sands"),
      traitGrant("bloodyPerformance", "Bloody Performance"), traitGrant("morituri", "Morituri")
    ]
  }}),
  armourBearer: profile("Броненосец", 156, "human", 3500, [
    resource("infamy", 30), resource("corruption", 30), { type: "noMechanicumAugments", key: "mechanicumAugments" }
  ], { benefits: {
    corruptionRoll: "1d10",
    grants: [traitGrant("size", "Size", 1), traitGrant("unnaturalStrength", "Unnatural Strength", 4),
      traitGrant("unnaturalToughness", "Unnatural Toughness", 4), traitGrant("divinePlate", "Divine Plate")],
    equipment: [{ key: "divinePlate", quantity: 1 }]
  }})
};

export function getEliteArchetypeDefinition(key) {
  if (!Object.hasOwn(profiles, key)) return null;
  const locksPatronage = Object.hasOwn(cultEliteBenefits, key);
  const benefits = locksPatronage ? cultEliteBenefits[key] :
    profiles[key].benefits ?? legionEliteBenefits[key] ?? warpEliteBenefits[key] ?? psykanaEliteBenefits[key] ?? mechanicumEliteBenefits[key];
  return { key, ...structuredClone({ ...profiles[key], ...(benefits && { benefits, locksPatronage }) }) };
}

export function listEliteArchetypes(race) {
  return Object.keys(profiles).filter(key => race === undefined || profiles[key].race === "any" || profiles[key].race === race)
    .map(getEliteArchetypeDefinition);
}
