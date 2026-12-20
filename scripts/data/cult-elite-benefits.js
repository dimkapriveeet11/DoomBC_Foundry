const talent = (key, specialization) => ({ type: "talent", key, specialization });
const trait = (key, name, value = 0, specialization = "") => ({ type: "trait", key, name, value, specialization });
const bonus = (key, name, value, source) => ({ ...trait(key, name, value, source), additive: true });
export const corruptionRegenerationFormula = "½Cor.b↑";

// DoomBC Core, pp. 115–118, 133–136, 151–154.
export const cultEliteBenefits = {
  noiseMarine: {
    characteristics: { ballisticSkill: 5, perception: 5 },
    corruption: 6,
    grants: [
      talent("exoticWeaponTraining", "Sonic"), talent("heightenedSenses", "All"),
      talent("resistance", "Interrogate"), talent("resistance", "Stun"),
      trait("intoxicatingUproar", "Intoxicating Uproar"), trait("dreadWail", "Dread Wail")
    ],
    equipment: [{ key: "sonicBlaster", quantity: 1 }]
  },
  plagueMarine: {
    characteristics: { toughness: 10, willpower: 5, agility: -10 },
    corruption: 7,
    grants: [
      talent("exoticWeaponTraining", "Plague"), trait("nurglesRot", "Nurgle’s Rot"),
      trait("abominablePhysiology", "Abominable Physiology"), trait("infectiousMiasma", "Infectious Miasma")
    ],
    equipment: [{ key: "plagueKnife", quantity: 1 }, { key: "blightGrenade", quantity: 7 }]
  },
  khorneBerserker: {
    characteristics: { weaponSkill: 5, strength: 5, intelligence: -8 },
    grants: [
      trait("avatarOfSlaughter", "Avatar of Slaughter"), trait("butchersNails", "Butcher’s Nails"),
      trait("unstoppableWrath", "Unstoppable Wrath")
    ]
  },
  rubricSorcerer: {
    characteristics: { willpower: 5, fellowship: 5 },
    corruption: 9,
    rubricGolemSouls: 8,
    grants: [
      talent("peer", "Thousand Sons"), trait("rubricOfAhriman", "Rubric of Ahriman"),
      trait("unnaturalWillpower", "Unnatural Willpower", 2), trait("golemMaster", "Golem Master"),
      trait("shieldOfRubric", "Shield of Rubric (1–50)")
    ]
  },
  fleshSculptor: {
    characteristics: { intelligence: 10, perception: 5, willpower: -5 },
    corruption: 6,
    grants: [trait("riteOfFleshmolding", "Rite of Fleshmolding"), trait("insanelyMalleable", "Insanely Malleable")]
  },
  wormKing: {
    characteristics: { toughness: 5, intelligence: 5, willpower: 5, fellowship: -5 },
    corruption: 7,
    grants: [
      trait("regeneration", `Regeneration (${corruptionRegenerationFormula})`, 0, corruptionRegenerationFormula),
      trait("verminousConduit", "Verminous Conduit"), trait("handOfPlenty", "Hand of Plenty"), trait("wormMaster", "Worm Master")
    ]
  },
  bloodsmith: {
    characteristics: { weaponSkill: 5, strength: 5, willpower: 5, fellowship: -5 },
    corruption: 8,
    grants: [trait("valourousAccord", "Valourous Accord"), trait("ringOfBlood", "Ring of Blood")]
  },
  archmage: {
    characteristics: { intelligence: 5, willpower: 5, fellowship: 5, strength: -5 },
    corruption: 9,
    equipment: [{ key: "forceStaff", quantity: 1 }],
    grants: [trait("masteryOfForm", "Mastery of Form"), trait("magusSupreme", "Magus Supreme"), trait("wizardStaff", "Wizard Staff")]
  },
  noteWarrior: {
    characteristics: { weaponSkill: 2, agility: 5, perception: 5 },
    corruptionRoll: "1d5",
    grants: [
      trait("nimble", "Nimble", 10), bonus("unnaturalAgility", "Unnatural Agility", 2, "noteWarrior"),
      bonus("unnaturalPerception", "Unnatural Perception", 2, "noteWarrior"), trait("sonarSense", "Sonar Sense"),
      trait("musicOfBattle", "Music of Battle"), trait("danceOfPain", "Dance of Pain"), trait("adoringCrowds", "Adoring Crowds")
    ]
  },
  plagueMonk: {
    characteristics: { weaponSkill: 2, toughness: 5, willpower: 3, perception: -5 },
    corruptionRoll: "1d5",
    wounds: 7,
    grants: [
      bonus("unnaturalToughness", "Unnatural Toughness", 2, "plagueMonk"), bonus("regeneration", "Regeneration", 1, "plagueMonk"),
      trait("sturdy", "Sturdy"), trait("carrionEater", "Carrion Eater"), trait("corpsePoison", "Corpse Poison"),
      trait("feveredSpeed", "Fevered Speed"), trait("putrescenceWithin", "Putrescence Within"),
      trait("forsakeTheFlame", "Forsake the Flame")
    ]
  },
  vitkis: {
    characteristics: { weaponSkill: 5, intelligence: 5, willpower: 2 },
    corruptionRoll: "1d5",
    grants: [
      bonus("unnaturalWeaponSkill", "Unnatural Weapon Skill", 2, "vitkis"),
      bonus("unnaturalIntelligence", "Unnatural Intelligence", 2, "vitkis"),
      trait("allKnowing", "All-Knowing"), trait("warSeer", "War Seer"), trait("bloodFather", "Blood Father")
    ]
  },
  raven: {
    characteristics: { weaponSkill: 9, intelligence: 3 },
    corruptionRoll: "1d5",
    grants: [
      bonus("unnaturalWeaponSkill", "Unnatural Weapon Skill", 4, "raven"), trait("falseBlade", "False Blade"),
      trait("stancesOfDeceit", "Stances of Deceit"), trait("bladesOfFate", "Blades of Fate")
    ]
  }
};
