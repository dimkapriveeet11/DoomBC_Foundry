import { getSpaceMarineFlag } from "../character/space-marine.js";
import { DOOMBC } from "../core/config.js";
import { getCoreSubraceDefinition, isArchetypeAllowedForSubrace } from "./core-subraces.js";
import { MINION_VARIANTS } from "./minion-variants.js";
import { getTalentDefinition } from "./talent-catalog.js";

const characteristics = Object.keys(DOOMBC.characteristics).filter(key => key !== "infamy");
const skill = (key, value = 0, specialization = "") => ({ type: "skill", key, value, specialization });
const talent = (key, specialization = "") => ({ type: "talent", key, specialization });
const trait = (key, name, specialization = "") => ({ type: "trait", key, name, specialization });
const choice = (key, label, grantsByOption, count = 1) => ({
  key, label, count, options: Object.keys(grantsByOption), grantsByOption
});
const either = (key, label, grants) => choice(key, label, Object.fromEntries(grants.map(grant => [grant.key, grant])));
const talents = (...keys) => keys.map(key => talent(key));
const psykerLore = value => ["Warp", "Daemons", "Psykers"].map(specialization => skill("forbiddenLore", value, specialization));
const training = (key, label, count) => {
  const { customSpecialization, specializations } = getTalentDefinition(key);
  return { key, label, count, type: "talent",
    ...(customSpecialization ? { suggestions: specializations } : { options: specializations }) };
};
const characteristicTrait = (key, label, count) => choice(key, label, Object.fromEntries(characteristics.map(
  characteristic => [characteristic, trait(key, `${label} (${DOOMBC.characteristics[characteristic]})`, characteristic)]
)), count);

function raceSystem(base, bonusRolls, bonusPoints, characteristicShifts, isSpaceMarine) {
  return {
    characteristics: Object.fromEntries(characteristics.map(key => [key, base])),
    infamy: 19, corruption: 0, bonusRolls, bonusPoints, characteristicShifts,
    isSpaceMarine, isHuman: !isSpaceMarine
  };
}

// DoomBC Core, pp. 5, 7–9 and 11–14.
const races = {
  human: { name: "Человек", system: raceSystem(25, 3, 11, 2, false) },
  spaceMarine: { name: "Космодесантник", system: raceSystem(30, 2, 7, 0, true) },
  ogryn: {
    name: "Огрин", archetypes: ["renegade", "pirate", "savage"],
    system: {
      characteristics: {
        weaponSkill: 25, ballisticSkill: 25, strength: 40, toughness: 45, agility: 15,
        intelligence: 10, perception: 25, willpower: 25, fellowship: 20
      },
      infamy: 14, corruption: 0, bonusRolls: 1, bonusPoints: 4, characteristicShifts: 1,
      woundsBonus: 15, isSpaceMarine: false, isHuman: false
    }
  },
  ratling: {
    name: "Ратлинг", archetypes: ["apostate", "heresiarch", "renegade", "pirate", "savage", "witch", "numen"],
    system: {
      characteristics: {
        weaponSkill: 25, ballisticSkill: 35, strength: 15, toughness: 20, agility: 30,
        intelligence: 25, perception: 30, willpower: 25, fellowship: 25
      },
      infamy: 14, corruption: 0, bonusRolls: 1, bonusPoints: 4, characteristicShifts: 1,
      woundsBonus: -4, isSpaceMarine: false, isHuman: false
    }
  },
  squat: {
    name: "Скват", archetypes: ["apostate", "heresiarch", "renegade", "pirate", "savage", "noble", "witch"],
    system: {
      characteristics: {
        weaponSkill: 25, ballisticSkill: 25, strength: 30, toughness: 35, agility: 20,
        intelligence: 30, perception: 25, willpower: 30, fellowship: 20
      },
      infamy: 14, corruption: 0, bonusRolls: 1, bonusPoints: 4, characteristicShifts: 1,
      isSpaceMarine: false, isHuman: false
    }
  },
  beastman: {
    name: "Зверолюд", archetypes: ["apostate", "heresiarch", "renegade", "pirate", "savage", "witch"],
    system: {
      characteristics: {
        weaponSkill: 25, ballisticSkill: 25, strength: 35, toughness: 35, agility: 25,
        intelligence: 15, perception: 25, willpower: 25, fellowship: 15
      },
      infamy: 14, corruption: 5, bonusRolls: 2, bonusPoints: 7, characteristicShifts: 2,
      isSpaceMarine: false, isHuman: false
    }
  },
  harpy: {
    name: "Гарпия", archetypes: ["apostate", "heresiarch", "renegade", "pirate", "savage", "noble", "witch", "numen"],
    system: {
      characteristics: {
        weaponSkill: 25, ballisticSkill: 25, strength: 25, toughness: 20, agility: 35,
        intelligence: 25, perception: 30, willpower: 25, fellowship: 20
      },
      infamy: 19, corruption: 5, bonusRolls: 2, bonusPoints: 7, characteristicShifts: 2,
      isSpaceMarine: false, isHuman: false
    }
  },
  naga: {
    name: "Нага", patronage: "slaanesh", archetypes: ["apostate", "heresiarch", "renegade", "pirate", "savage"],
    system: {
      characteristics: {
        weaponSkill: 25, ballisticSkill: 25, strength: 30, toughness: 35, agility: 30,
        intelligence: 20, perception: 25, willpower: 25, fellowship: 20
      },
      infamy: 24, corruption: 5, bonusRolls: 2, bonusPoints: 7, characteristicShifts: 2,
      isSpaceMarine: false, isHuman: false
    }
  },
  splice: {
    name: "Сплайс", archetypes: ["apostate", "heresiarch", "renegade", "pirate", "savage", "noble", "witch", "numen"],
    system: { ...raceSystem(25, 2, 7, 2, false), isHuman: false }
  },
  replicant: {
    name: "Репликант", archetypes: ["apostate", "heresiarch", "renegade", "pirate", "savage", "skitarii"],
    system: {
      characteristics: {
        weaponSkill: 25, ballisticSkill: 25, strength: 35, toughness: 35, agility: 25,
        intelligence: 20, perception: 20, willpower: 25, fellowship: 25
      },
      infamy: 14, corruption: 0, bonusRolls: 2, bonusPoints: 7, characteristicShifts: 2,
      isSpaceMarine: false, isHuman: false
    }
  },
  yigori: {
    name: "Йигори", archetypes: ["apostate", "heresiarch", "renegade", "pirate", "savage", "noble", "witch"],
    system: {
      characteristics: {
        weaponSkill: 25, ballisticSkill: 25, strength: 30, toughness: 30, agility: 30,
        intelligence: 30, perception: 30, willpower: 25, fellowship: 30
      },
      infamy: 19, corruption: 0, bonusRolls: 3, bonusPoints: 11, characteristicShifts: 2,
      isSpaceMarine: false, isHuman: false
    }
  }
};

// DoomBC Core, pp. 15–21.
const archetypes = {
  apothecary: {
    name: "Апотекарий", race: "spaceMarine",
    system: {
      woundsFormula: "15+1d5", characteristicBonuses: {},
      startingAbilities: [
        skill("forbiddenLore", 0, "Astartes Implants"), skill("trade", 0, "Chymist"),
        skill("athletics", 10), skill("medicae", 10),
        ...talents("frontlineMedic", "restitching", "sureStrike"),
        trait("legionSurgery", "Legion Surgery")
      ]
    },
    choices: [either("surgeryTalent", "Хирургия", talents("fastStitches", "preciseBlow"))]
  },
  renegade: {
    name: "Ренегат", race: "human",
    system: {
      woundsFormula: "10+1d5", characteristicBonuses: { ballisticSkill: 5, weaponSkill: 2 },
      startingAbilities: [
        skill("athletics"), skill("awareness"), skill("dodge"), skill("parry"),
        skill("commonLore", 10, "War"), skill("scholasticLore", 0, "Tactica Imperialis"), skill("operateSurface"),
        ...talents("jaded", "quickDraw", "rapidReload")
      ]
    },
    choices: [
      either("commandOrIntimidate", "Command или Intimidate", [skill("command"), skill("intimidate")]),
      either("survivalOrStealth", "Survival или Stealth", [skill("survival"), skill("stealth")]),
      either("techUseOrMedicae", "Tech-Use или Medicae", [skill("techUse"), skill("medicae")]),
      either("defenseTraining", "Dodge +10 или Parry +10", [skill("dodge", 10), skill("parry", 10)]),
      training("weaponTraining", "Weapon Training", 6),
      either("catfallOrCombatSense", "Catfall или Combat Sense", talents("catfall", "combatSense")),
      either("firearmTalent", "Chamber In, Double Tap или Trick Shooter", talents("chamberIn", "doubleTap", "trickShooter")),
      either("precisionTalent", "Sure Strike, Deadeye Shot или Marksman", talents("sureStrike", "deadeyeShot", "marksman")),
      either("meleeTalent", "Double Team, Disarm или Takedown", talents("doubleTeam", "disarm", "takedown")),
      choice("twoWeaponOrHipShooting", "Two Weapon Wielder или Hip Shooting", {
        melee: talent("twoWeaponWielder", "Melee"), ranged: talent("twoWeaponWielder", "Ranged"),
        hipShooting: talent("hipShooting")
      }),
      either("chargeOrCover", "Bayonet Charge или Covering Fire", talents("bayonetCharge", "coveringFire")),
      either("aimTalent", "Dragoon или Tracking Aim", talents("dragoon", "trackingAim")),
      characteristicTrait("adroit", "Adroit", 1)
    ]
  },
  chosen: {
    name: "Избранный", race: "spaceMarine",
    system: {
      woundsFormula: "16+1d5", characteristicBonuses: {},
      startingAbilities: [talent("lightningReflexes"), trait("coldKiller", "Cold Killer")]
    },
    choices: [
      either("intimidateOrSecurity", "Intimidate или Security", [skill("intimidate"), skill("security")]),
      either("stealthOrWar", "Stealth или Common Lore (War) +10", [skill("stealth"), skill("commonLore", 10, "War")]),
      either("defenseTraining", "Dodge +10 или Parry +10", [skill("dodge", 10), skill("parry", 10)]),
      either("leapUpOrRapidReload", "Leap Up или Rapid Reload", talents("leapUp", "rapidReload")),
      either("disarmOrDoubleTap", "Disarm или Double Tap", talents("disarm", "doubleTap")),
      either("sureStrikeOrDeadeyeShot", "Sure Strike или Deadeye Shot", talents("sureStrike", "deadeyeShot"))
    ]
  },
  pirate: {
    name: "Пират", race: "human",
    system: {
      woundsFormula: "10+1d5", characteristicBonuses: { weaponSkill: 5, ballisticSkill: 2 },
      startingAbilities: [
        skill("acrobatics"), skill("awareness"), skill("dodge", 10), skill("parry"), skill("stealth"),
        skill("commonLore", 0, "Imperial Fleet"), skill("commonLore", 0, "Tech"), skill("operateAeronautica"),
        skill("trade", 0, "Technomat"), skill("trade", 0, "Voidfarer"),
        ...talents("ambidextrous", "jaded", "quickDraw"), talent("twoWeaponWielder", "Melee"),
        talent("twoWeaponWielder", "Ranged"), trait("takeEverything", "Take Everything")
      ]
    },
    choices: [
      either("commerceOrIntimidate", "Commerce или Intimidate", [skill("commerce"), skill("intimidate")]),
      either("interrogateOrSecurity", "Interrogate или Security", [skill("interrogate"), skill("security")]),
      either("awarenessOrParry", "Awareness +10 или Parry +10", [skill("awareness", 10), skill("parry", 10)]),
      training("meleeTraining", "Melee Training", 3),
      training("weaponTraining", "Weapon Training", 4),
      either("reactionTalent", "Lightning Reflexes или Drop and Roll", talents("lightningReflexes", "dropAndRoll")),
      either("movementTalent", "Catfall или Pirouette", talents("catfall", "pirouette")),
      either("closeFighting", "Blind Fighting, Steady Footwork или Street Fighting",
        talents("blindFighting", "steadyFootwork", "streetFighting")),
      either("meleeTalent", "Double Team, Disarm или Takedown", talents("doubleTeam", "disarm", "takedown")),
      either("boardingTalent", "Close Quarters, Plasma Expertise или Wallop", talents("closeQuarters", "plasmaExpertise", "wallop")),
      either("sidearmTalent", "Gun Guard, Sideblade или Knife Fighter", talents("gunGuard", "sideblade", "knifeFighter"))
    ]
  },
  champion: {
    name: "Чемпион", race: "spaceMarine",
    system: {
      woundsFormula: "15+1d5", characteristicBonuses: {},
      startingAbilities: [skill("command"), trait("inspiringPresence", "Inspiring Presence")]
    },
    choices: [
      { key: "scholasticLore", label: "Scholastic Lore", count: 1 },
      either("charmOrDeceive", "Charm или Deceive", [skill("charm"), skill("deceive")]),
      either("intimidateOrScrutiny", "Intimidate или Scrutiny", [skill("intimidate"), skill("scrutiny")]),
      either("leadershipTalent", "Iron Discipline или Protege", talents("ironDiscipline", "protege")),
      either("authorityTalent", "Air of Authority или Disturbing Voice", talents("airOfAuthority", "disturbingVoice")),
      either("minionOrSureStrike", "Minion (Низший, Человек) или Sure Strike", [
        talent("minionOfChaos", "Human (Lesser)"), talent("sureStrike")
      ])
    ]
  },
  savage: {
    name: "Дикарь", race: "human",
    system: {
      woundsFormula: "11+1d5", characteristicBonuses: { toughness: 5, strength: 2 },
      startingAbilities: [
        skill("acrobatics"), skill("athletics"), skill("awareness"), skill("dodge"),
        skill("navigation", 10, "Surface"), skill("parry", 10), skill("survival", 10),
        skill("scholasticLore", 0, "Beasts"), ...talents("frenzy", "quickDraw", "skilledRider", "battleRage"),
        trait("survivor", "Survivor")
      ]
    },
    choices: [
      either("commandCommerceOrIntimidate", "Command, Commerce или Intimidate",
        [skill("command"), skill("commerce"), skill("intimidate")]),
      either("interrogateOrScrutiny", "Interrogate или Scrutiny", [skill("interrogate"), skill("scrutiny")]),
      either("stealthOrSleightOfHand", "Stealth или Sleight of Hand", [skill("stealth"), skill("sleightOfHand")]),
      either("awarenessOrAthletics", "Awareness +10 или Athletics +10", [skill("awareness", 10), skill("athletics", 10)]),
      training("heightenedSenses", "Heightened Senses", 2),
      training("resistance", "Resistance", 2),
      training("meleeTraining", "Melee Training", 4),
      training("weaponTraining", "Weapon Training", 3),
      either("catfallOrIronJaw", "Catfall или Iron Jaw", talents("catfall", "ironJaw")),
      either("ridingTalent", "Defensive Rider или Trot", talents("defensiveRider", "trot")),
      either("defenseTalent", "Blind Fighting, Bodyguard или Steady Footwork",
        talents("blindFighting", "bodyguard", "steadyFootwork")),
      either("precisionTalent", "Disarm, Takedown или Sure Strike", talents("disarm", "takedown", "sureStrike")),
      either("meleeTalent", "Double Team, High Guard или Unarmed Warrior",
        talents("doubleTeam", "highGuard", "unarmedWarrior")),
      either("enduranceTalent", "Cleave, Tenacity или Wrestler", talents("cleave", "tenacity", "wrestler"))
    ]
  },
  executioner: {
    name: "Палач", race: "spaceMarine",
    system: {
      woundsFormula: "17+1d5", characteristicBonuses: {},
      startingAbilities: [trait("singleCombat", "Single Combat")]
    },
    choices: [
      either("intimidateOrScrutiny", "Intimidate или Scrutiny", [skill("intimidate"), skill("scrutiny")]),
      either("acrobaticsOrAthletics", "Acrobatics или Athletics +10", [skill("acrobatics"), skill("athletics", 10)]),
      either("defenseTraining", "Dodge +10 или Parry +10", [skill("dodge", 10), skill("parry", 10)]),
      either("bladeReaderOrDisarm", "Blade Reader или Disarm", talents("bladeReader", "disarm")),
      either("chargeOrFleshRender", "Berserk Charge или Flesh Render", talents("berserkCharge", "fleshRender")),
      either("counterOrSwift", "Counter Attack или Swift Attack", talents("counterAttack", "swiftAttack"))
    ]
  },
  noble: {
    name: "Благородный", race: "human",
    system: {
      woundsFormula: "11+1d5", characteristicBonuses: { agility: 5, fellowship: 2 },
      startingAbilities: [
        skill("linguistics", 0, "High Gothic"), skill("acrobatics"), skill("athletics"), skill("awareness"),
        skill("charm"), skill("dodge", 10), skill("parry", 10), skill("scholasticLore", 0, "Heraldry"),
        ...talents("flip", "quickDraw", "sureStrike", "deflectShot", "swiftAttack"), talent("peer", "Nobility")
      ]
    },
    choices: [
      either("commandOrIntimidate", "Command или Intimidate", [skill("command"), skill("intimidate")]),
      either("logicOrTechUse", "Logic или Tech-Use", [skill("logic"), skill("techUse")]),
      either("stealthOrSurvival", "Stealth или Survival", [skill("stealth"), skill("survival")]),
      either("acrobaticsOrAthletics", "Acrobatics +10 или Athletics +10", [skill("acrobatics", 10), skill("athletics", 10)]),
      training("meleeTraining", "Melee Training", 3),
      training("weaponTraining", "Weapon Training", 4),
      either("ambidextrousOrLeapUp", "Ambidextrous или Leap Up", talents("ambidextrous", "leapUp")),
      either("movementTalent", "Catfall или Pirouette", talents("catfall", "pirouette")),
      either("minionOrPresence", "Minion (Низший, Человек) или Radiant Presence", [
        talent("minionOfChaos", "Human (Lesser)"), talent("radiantPresence")
      ]),
      either("resolveTalent", "Blind Fighting, Decadence или Jaded", talents("blindFighting", "decadence", "jaded")),
      either("specialistTalent", "Exotic Weapon Training, Takedown или Disarm", [
        { ...talent("exoticWeaponTraining"), chooseSpecialization: true }, ...talents("takedown", "disarm")
      ]),
      either("duelingTalent", "Counter Attack, Precise Blow или Two Weapon Wielder (Melee)", [
        ...talents("counterAttack", "preciseBlow"), talent("twoWeaponWielder", "Melee")
      ]),
      characteristicTrait("nobleEugenics", "Noble Eugenics", 2)
    ]
  },
  havoc: {
    name: "Хавок", race: "spaceMarine",
    system: {
      woundsFormula: "16+1d5", characteristicBonuses: {},
      startingAbilities: [skill("techUse"), ...talents("rapidReload", "technicalKnock"), trait("firePoint", "Fire Point")]
    },
    choices: [
      either("stealthOrWeaponsmith", "Stealth или Trade (Weaponsmith) +10",
        [skill("stealth"), skill("trade", 10, "Weaponsmith")]),
      either("awarenessOrDodge", "Awareness +10 или Dodge +10", [skill("awareness", 10), skill("dodge", 10)]),
      either("heavyWeaponTalent", "Hip Shooting или Saturation Fire", talents("hipShooting", "saturationFire"))
    ]
  },
  raptor: {
    name: "Раптор", race: "spaceMarine",
    system: {
      woundsFormula: "15+1d5", characteristicBonuses: {},
      startingAbilities: [
        skill("operateAeronautica", 10), talent("twoWeaponWielder", "Melee"), talent("twoWeaponWielder", "Ranged"),
        trait("skyPredator", "Sky Predator")
      ]
    },
    choices: [
      either("acrobaticsOrStealth", "Acrobatics или Stealth", [skill("acrobatics"), skill("stealth")]),
      either("intimidateOrSurvival", "Intimidate или Survival", [skill("intimidate"), skill("survival")]),
      either("assaultTalent", "Raptor или Reaper", talents("raptor", "reaper"))
    ]
  },
  seeker: {
    name: "Искатель", race: "spaceMarine",
    system: {
      woundsFormula: "16+1d5", characteristicBonuses: {},
      startingAbilities: [...talents("deadeyeShot", "rapidReload"), trait("bolterVirtuoso", "Bolter Virtuoso")]
    },
    choices: [
      either("securityOrTechUse", "Security или Tech-Use", [skill("security"), skill("techUse")]),
      either("acrobaticsOrStealth", "Acrobatics или Stealth", [skill("acrobatics"), skill("stealth")]),
      either("awarenessOrDodge", "Awareness +10 или Dodge +10", [skill("awareness", 10), skill("dodge", 10)]),
      either("chamberOrTrick", "Chamber In или Trick Shooter", talents("chamberIn", "trickShooter")),
      either("coveringOrHipShooting", "Covering Fire или Hip Shooting", talents("coveringFire", "hipShooting"))
    ]
  },
  outcast: {
    name: "Изгой", race: "spaceMarine",
    system: {
      woundsFormula: "17+1d5", characteristicBonuses: {},
      startingAbilities: [skill("survival", 10), trait("scrounge", "Scrounge")]
    },
    choices: [
      either("acrobaticsOrStealth", "Acrobatics или Stealth", [skill("acrobatics"), skill("stealth")]),
      either("commerceOrSecurity", "Commerce или Security", [skill("commerce"), skill("security")]),
      either("blindFightingOrWallop", "Blind Fighting или Wallop", talents("blindFighting", "wallop")),
      either("catfallOrIronJaw", "Catfall или Iron Jaw", talents("catfall", "ironJaw")),
      either("combatMasterOrHunkerDown", "Combat Master или Hunker Down", talents("combatMaster", "hunkerDown")),
      either("breacherOrHipShooting", "Breacher или Hip Shooting", talents("breacher", "hipShooting"))
    ]
  },
  techmarine: {
    name: "Технодесантник", race: "spaceMarine",
    system: {
      woundsFormula: "17+1d5", characteristicBonuses: {}, startingCredits: { technoMiracles: 500 },
      startingAbilities: [
        skill("linguistics", 0, "Binary Cant"), skill("forbiddenLore", 0, "Mechanicum"),
        skill("trade", 0, "Armourer"), skill("trade", 0, "Weaponsmith"), skill("techUse", 10),
        talent("blessingOfSteel"), talent("mechadendriteUse", "Weapon"), talent("mechadendriteUse", "Utility"),
        trait("mechanicumImplants", "Mechanicum Implants"), trait("emergencyMaintenance", "Emergency Maintenance")
      ]
    },
    choices: []
  },
  sorcerer: {
    name: "Чародей", race: "spaceMarine",
    system: {
      woundsFormula: "15+1d5", characteristicBonuses: {}, startingCredits: { psychicPowers: 500 },
      corruptionBonus: 1, psykerBinding: "bound",
      startingAbilities: [
        skill("psyniscience"), skill("scholasticLore", 0, "Occult"),
        ...psykerLore(0),
        { ...talent("psyRating"), count: 2 }, trait("psyker", "Psyker"), trait("sorcerer", "Sorcerer")
      ]
    },
    choices: [
      either("deceiveOrScrutiny", "Deceive или Scrutiny", [skill("deceive"), skill("scrutiny")]),
      either("meditationOrWarpSense", "Meditation или Warp Sense", talents("meditation", "warpSense"))
    ]
  },
  witch: {
    name: "Ведьма", race: "human",
    system: {
      woundsFormula: "8+1d5", characteristicBonuses: { willpower: 5, perception: 2 },
      startingCredits: { psychicPowers: 1000 }, corruptionFormula: "1d5", psykerBinding: "unbound",
      startingAbilities: [
        skill("awareness"), skill("psyniscience"), ...psykerLore(0),
        { ...talent("psyRating"), count: 3 }, ...talents("jaded", "warpSense"),
        talent("weaponTraining", "Primary"), trait("psyker", "Psyker"), trait("chaosPsyker", "Chaos Psyker")
      ]
    },
    choices: [
      either("deceiveOrIntimidate", "Deceive или Intimidate", [skill("deceive"), skill("intimidate")]),
      either("dodgeOrParry", "Dodge или Parry", [skill("dodge"), skill("parry")]),
      { key: "weaponTraining", label: "Weapon Training", count: 1, type: "talent",
        options: ["Las", "Solid Projectile", "Shock"] },
      either("childOfTheWarpOrSacrifice", "Child of the Warp или Sacrifice", talents("childOfTheWarp", "sacrifice"))
    ]
  },
  fugitivePsyker: {
    name: "Беглый Псайкер", race: "human",
    system: {
      woundsFormula: "7+1d5", characteristicBonuses: { willpower: 10, intelligence: -3 },
      startingCredits: { psychicPowers: 1000 }, corruptionBonus: 1, psykerBinding: "bound", randomStartingDisorder: true,
      startingAbilities: [
        skill("awareness"), skill("psyniscience", 10), skill("scrutiny"),
        skill("scholasticLore", 0, "Occult"), ...psykerLore(10),
        { ...talent("psyRating"), count: 2 }, ...talents("jaded", "warpSense"),
        talent("weaponTraining", "Primary"), talent("resistance", "Psychic Powers"),
        trait("psyker", "Psyker"), trait("imperialSanctioning", "Imperial Sanctioning")
      ]
    },
    choices: [
      either("dodgeOrParry", "Dodge или Parry", [skill("dodge"), skill("parry")]),
      either("strongMindedOrWarpWhisper", "Strong Minded или Warp Whisper", talents("strongMinded", "warpWhisper"))
    ]
  },
  numen: {
    name: "Нумен", race: "human", characteristicBonusChoices: { amounts: [5, 2], options: characteristics },
    system: {
      woundsFormula: "10+1d5", characteristicBonuses: {},
      startingAbilities: [skill("awareness"), skill("dodge"), skill("parry"), talent("jaded"),
        trait("divinelyGifted", "Divinely Gifted")]
    },
    choices: [
      { key: "commonLore", label: "Common Lore", count: 2, addToRace: true },
      { key: "scholasticLore", label: "Scholastic Lore", count: 2 },
      { key: "forbiddenLore", label: "Forbidden Lore", count: 2 },
      either("acrobaticsOrAthletics", "Acrobatics или Athletics", [skill("acrobatics"), skill("athletics")]),
      either("charmOrIntimidate", "Charm или Intimidate", [skill("charm"), skill("intimidate")]),
      either("medicaeOrTechUse", "Medicae или Tech-Use", [skill("medicae"), skill("techUse")]),
      either("stealthOrSecurity", "Stealth или Security", [skill("stealth"), skill("security")]),
      { key: "tierOneTalents", label: "Таланты 1 уровня", count: 12, talentTier: 1 },
      { key: "tierTwoTalents", label: "Таланты 2 уровня", count: 2, talentTier: 2 },
      { key: "divinelyGifted", label: "Divinely Gifted", type: "trait", optional: true },
      { key: "fatedPath", label: "Fated Path", type: "trait", count: 1 }
    ]
  },
  apostate: {
    name: "Отступник", race: "human",
    system: {
      woundsFormula: "9+1d5", characteristicBonuses: { fellowship: 5, intelligence: 2 },
      startingAbilities: [
        skill("linguistics", 0, "High Gothic"), skill("linguistics", 0, "True Tongue"),
        skill("awareness"), skill("charm"), skill("command"), skill("deceive"), skill("inquiry"), skill("scrutiny"),
        ...talents("airOfAuthority", "coverUp", "totalRecall", "unshakeableWill"),
        trait("serpentsTongue", "Serpent's Tongue")
      ]
    },
    choices: [
      { key: "scholasticLore", label: "Scholastic Lore", count: 3 },
      { key: "forbiddenLore", label: "Forbidden Lore", count: 3 },
      either("dodgeOrParry", "Dodge или Parry", [skill("dodge"), skill("parry")]),
      either("interrogateOrSleightOfHand", "Interrogate или Sleight of Hand", [skill("interrogate"), skill("sleightOfHand")]),
      either("intimidateOrCommerce", "Intimidate или Commerce", [skill("intimidate"), skill("commerce")]),
      either("utilitySkill", "Security, Stealth или Logic", [skill("security"), skill("stealth"), skill("logic")]),
      either("charmOrDeceive", "Charm +10 или Deceive +10", [skill("charm", 10), skill("deceive", 10)]),
      either("commandOrInquiry", "Command +10 или Inquiry +10", [skill("command", 10), skill("inquiry", 10)]),
      training("hatred", "Hatred", 2),
      training("peer", "Peer", 2),
      { key: "coverUpCells", label: "Ячейки Cover Up", infamyBudget: 10, costs: [1, 2, 3, 4] },
      training("weaponTraining", "Weapon Training", 3),
      either("subtleTalent", "Clues from the Crowds, Light Sleeper или Unremarkable",
        talents("cluesFromTheCrowds", "lightSleeper", "unremarkable")),
      either("presenceTalent", "Disturbing Voice, Field Execution или Radiant Presence",
        talents("disturbingVoice", "fieldExecution", "radiantPresence")),
      either("socialTalent", "Decadence, Polyglot или Mimic", talents("decadence", "polyglot", "mimic")),
      choice("leadershipTalent", "Inspire Wrath, Iron Discipline или Minion (Средний)", {
        inspireWrath: talent("inspireWrath"), ironDiscipline: talent("ironDiscipline"),
        ...Object.fromEntries(MINION_VARIANTS.filter(({ name }) => name.endsWith(" (Ordinary)"))
          .map(({ name }) => [name, talent("minionOfChaos", name)]))
      })
    ]
  },
  heresiarch: {
    name: "Ересиарх", race: "human",
    system: {
      woundsFormula: "9+1d5", characteristicBonuses: { intelligence: 5, willpower: 2 },
      startingAbilities: [
        skill("linguistics", 0, "Battle Cant"), skill("linguistics", 0, "True Tongue"),
        skill("awareness"), skill("charm"), skill("command", 10), skill("deceive", 10), skill("inquiry"), skill("scrutiny"),
        skill("scholasticLore", 10, "Occult"), skill("forbiddenLore", 10, "Heresy"),
        skill("forbiddenLore", 10, "Warp"), skill("forbiddenLore", 20, "Daemons"),
        ...talents("eruditeInfernal", "jaded", "totalRecall", "scapegoat", "unholyDevotion"),
        talent("hatred", "Ecclesiarchy"), talent("peer", "Daemons"), talent("minionOfChaos", "Daemon (Greater)"),
        trait("cultLeader", "Cult Leader")
      ]
    },
    choices: [
      either("dodgeOrParry", "Dodge или Parry", [skill("dodge"), skill("parry")]),
      either("interrogateOrIntimidate", "Interrogate или Intimidate", [skill("interrogate"), skill("intimidate")]),
      either("inquiryOrScrutiny", "Inquiry +10 или Scrutiny +10", [skill("inquiry", 10), skill("scrutiny", 10)]),
      training("meleeTraining", "Melee Training", 2),
      training("weaponTraining", "Weapon Training", 3),
      either("ritualTalent", "Foresight, Rite Puzzler или Wisdom of the Ancients",
        talents("foresight", "ritePuzzler", "wisdomOfTheAncients"))
    ]
  },
  skitarii: {
    name: "Скитарий", race: "human",
    system: {
      woundsFormula: "11+1d5", characteristicBonuses: { perception: 5, toughness: 2 },
      startingAbilities: [
        skill("linguistics", 0, "Binary Cant"), skill("athletics"), skill("awareness", 10),
        skill("dodge"), skill("parry"), skill("techUse"), skill("commonLore", 0, "War"), skill("commonLore", 0, "Tech"),
        skill("operateAeronautica"), skill("operateSurface"), ...talents("combatSense", "coldHearted", "jaded", "quickDraw", "rapidReload"),
        trait("dataAcquisition", "Data Acquisition"), trait("myOwnMaster", "My Own Master")
      ]
    },
    choices: [
      either("commandOrIntimidate", "Command или Intimidate", [skill("command"), skill("intimidate")]),
      either("securityOrStealth", "Security или Stealth", [skill("security"), skill("stealth")]),
      either("defenseTraining", "Dodge +10 или Parry +10", [skill("dodge", 10), skill("parry", 10)]),
      training("meleeTraining", "Melee Training", 2),
      training("weaponTraining", "Weapon Training", 3),
      training("exoticWeaponTraining", "Exotic Weapon Training", 3),
      either("ambidextrousOrTechnicalKnock", "Ambidextrous или Technical Knock", talents("ambidextrous", "technicalKnock")),
      either("closeFighting", "Bodyguard, Disarm или Double Team", talents("bodyguard", "disarm", "doubleTeam")),
      either("resilienceTalent", "Die Hard, Iron Jaw или Orthoproxy", talents("dieHard", "ironJaw", "orthoproxy")),
      either("precisionTalent", "Sure Strike, Deadeye Shot или Marksman", talents("sureStrike", "deadeyeShot", "marksman")),
      choice("twoWeaponOrScanning", "Two Weapon Wielder или Scanning Advance", {
        melee: talent("twoWeaponWielder", "Melee"), ranged: talent("twoWeaponWielder", "Ranged"),
        scanningAdvance: talent("scanningAdvance")
      }),
      either("movementTalent", "Reposition или Hunker Down", talents("reposition", "hunkerDown"))
    ]
  },
  heretek: {
    name: "Еретех", race: "human",
    system: {
      woundsFormula: "12+1d5", characteristicBonuses: { intelligence: 5, toughness: 2 },
      startingCredits: { technoMiracles: 750 },
      startingAbilities: [
        skill("linguistics", 0, "Binary Cant"), skill("logic"), skill("techUse", 10),
        skill("commonLore", 20, "Tech"), skill("forbiddenLore", 10, "Mechanicum"),
        skill("trade", 0, "Armourer"), skill("trade", 0, "Weaponsmith"),
        ...talents("dieHard", "technicalKnock"), talent("mechadendriteUse", "Weapon"), talent("mechadendriteUse", "Utility"),
        trait("mechanicumImplants", "Mechanicum Implants"), trait("masterOfMachines", "Master of Machines")
      ]
    },
    choices: [
      either("awarenessOrMedicae", "Awareness или Medicae", [skill("awareness"), skill("medicae")]),
      either("dodgeOrParry", "Dodge или Parry", [skill("dodge"), skill("parry")]),
      either("commerceOrSecurity", "Commerce или Security", [skill("commerce"), skill("security")]),
      { key: "forbiddenLore", label: "Forbidden Lore", count: 1, options: ["Archeotech", "Xenos", "Warp"] },
      { key: "scholasticLore", label: "Scholastic Lore", count: 1, options: ["Chymistry", "Numerology"] },
      choice("additionalTrade", "Trade (Engineer или Chymist)", {
        engineer: skill("trade", 0, "Engineer"), chymist: skill("trade", 0, "Chymist")
      }),
      training("weaponTraining", "Weapon Training", 4),
      training("exoticWeaponTraining", "Exotic Weapon Training", 1),
      either("memoryTalent", "Apocrypha Coil или Virtual Memory", talents("apocryphaCoil", "virtualMemory")),
      either("meditationOrTotalRecall", "Meditation или Total Recall", talents("meditation", "totalRecall")),
      either("armourMongerOrWeaponTech", "Armour-Monger или Weapon-Tech", talents("armourMonger", "weaponTech")),
      either("minionOrColdHearted", "Minion (Низший, Машина) или Cold Hearted", [
        talent("minionOfChaos", "Machine (Lesser)"), talent("coldHearted")
      ])
    ]
  }
};

export function getCoreRaceKey(race) {
  const key = race.flags?.doombc?.coreProfile;
  if (Object.hasOwn(races, key) && races[key].archetypes) return key;
  if (getSpaceMarineFlag(race) === true) return "spaceMarine";
  const humanName = ["human", "человек"].includes(String(race.name ?? "").trim().toLowerCase());
  return (race.system.isHuman ?? humanName) ? "human" : null;
}

export function listCoreRaces() {
  return Object.entries(races).map(([key, { name }]) => ({ key, name }));
}

export function getCoreRacePatronage(race) {
  return race ? races[getCoreRaceKey(race)]?.patronage ?? null : null;
}

export function isCoreArchetypeAvailable(key, raceKey) {
  if (!Object.hasOwn(archetypes, key) || !Object.hasOwn(races, raceKey)) return false;
  const allowed = races[raceKey].archetypes;
  return allowed ? allowed.includes(key) : archetypes[key].race === raceKey;
}

export function listCoreArchetypes(raceKey, subraceKey) {
  const subrace = getCoreSubraceDefinition(subraceKey);
  if (subraceKey !== undefined && (!subrace || (raceKey !== undefined && subrace.race !== raceKey))) return [];
  const race = raceKey ?? subrace?.race;
  return Object.entries(archetypes).filter(([key, { system }]) =>
    (race === undefined || isCoreArchetypeAvailable(key, race)) && isArchetypeAllowedForSubrace(subrace, key, system))
    .map(([key, { name, race, characteristicBonusChoices }]) => ({
      key, name, race, ...(characteristicBonusChoices && { characteristicBonusChoices: structuredClone(characteristicBonusChoices) })
    }));
}

export function getCoreProfile(type, key) {
  const profiles = type === "race" ? races : archetypes;
  if (!Object.hasOwn(profiles, key)) throw new Error(`DoomBC | Профиль Core «${key}» не найден.`);
  const { name, system } = profiles[key];
  return { name, type, system: structuredClone(system), flags: { doombc: { coreProfile: key } } };
}

export function getCoreArchetype(item) {
  const key = item?.flags?.doombc?.coreProfile;
  if (!Object.hasOwn(archetypes, key)) return null;
  const { race, choices, characteristicBonusChoices } = archetypes[key];
  return { key, race, choices: structuredClone(choices),
    ...(characteristicBonusChoices && { characteristicBonusChoices: structuredClone(characteristicBonusChoices) }) };
}
