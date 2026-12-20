const trait = (key, name, value = 0, specialization = "") => ({ type: "trait", key, name, value, specialization });
const best = (key, quantity = 1) => ({ key, quantity, quality: "best" });

export const electroPriestCharacteristics = { strength: 5, toughness: 5, agility: 5 };
export const agilityHovererFormula = "A.b";

// DoomBC Core, pp. 142–149.
export const mechanicumEliteBenefits = {
  pitati: {
    characteristics: { ballisticSkill: 3, perception: 3, willpower: 3 },
    corruptionRoll: "1d5",
    grants: [trait("runicBullet", "Runic Bullet"), trait("runicShot", "Runic Shot")]
  },
  electroPriest: {
    characteristics: electroPriestCharacteristics,
    conditionalCharacteristics: true,
    grants: [
      trait("blind", "Blind"), trait("nimble", "Nimble", 10),
      trait("electropriestCoils", "Electropriest Coils"), trait("powerFromFlesh", "Power From Flesh"),
      trait("motiveStimulation", "Motive Stimulation")
    ],
    equipment: [
      { key: "luminenCapacitors", quantity: 1, quality: "common" },
      { key: "ferricLureImplants", quantity: 1, quality: "best" }
    ]
  },
  lacrimallus: {
    characteristics: { intelligence: 5, perception: 5 },
    grants: [trait("cyberembrace", "Cyberembrace"), trait("toilseer", "Toilseer")]
  },
  techAssassin: {
    characteristics: { weaponSkill: 5, agility: 5 },
    corruption: 2,
    mechanicumFrame: "assassin",
    grants: [
      trait("deadlyNaturalWeapons", "Deadly Natural Weapons (когти)", 4, "когти"),
      trait("hoverer", `Hoverer (${agilityHovererFormula})`, 0, agilityHovererFormula),
      trait("machine", "Machine", 4), trait("multipleArms", "Multiple Arms", 2, "+2"), trait("nimble", "Nimble", 10),
      trait("undying", "Undying"), trait("unnaturalStrength", "Unnatural Strength", 4),
      trait("unnaturalAgility", "Unnatural Agility", 4), trait("assassinFrame", "Assassin Frame"),
      trait("paradoxVeil", "Paradox Veil")
    ],
    equipment: [
      { key: "bionicEye", quantity: 2, quality: "best" },
      { key: "bionicHearing", quantity: 1, quality: "best" },
      { key: "bionicArm", quantity: 4, quality: "best" },
      { key: "bionicLeg", quantity: 2, quality: "best" }
    ]
  },
  secutor: {
    characteristics: { weaponSkill: 5, ballisticSkill: 5, strength: 5, toughness: 10, intelligence: -5, fellowship: -10 },
    wounds: 10,
    mechanicumFrame: "paladin",
    grants: [
      { type: "talent", key: "hatred", specialization: "Все!" },
      trait("autoStabilized", "Auto-Stabilized"), trait("machine", "Machine", 6),
      trait("multipleArms", "Multiple Arms", 2, "+2"), trait("size", "Size", 1), trait("regeneration", "Regeneration", 1),
      trait("unnaturalStrength", "Unnatural Strength", 4), trait("unnaturalToughness", "Unnatural Toughness", 4),
      trait("paladinFrame", "Paladin Frame"), trait("structuralAnalysis", "Structural Analysis"),
      trait("lumberingGiant", "Lumbering Giant")
    ],
    equipment: [best("bionicEye", 2), best("bionicHearing"), best("bionicScent"), best("bionicArm", 4), best("bionicLeg", 2),
      { key: "magBoots", quantity: 1 }]
  },
  archmagos: {
    characteristics: { intelligence: 10 },
    corruption: 2,
    mechanicumFrame: "masterpiece",
    masterpieceCybernetics: 8,
    grants: [
      trait("sturdy", "Sturdy"), trait("undying", "Undying"), trait("unnaturalToughness", "Unnatural Toughness", 4),
      trait("unnaturalIntelligence", "Unnatural Intelligence", 4), trait("masterpieceFrame", "Masterpiece Frame"),
      trait("voiceOfOmnissiah", "Voice of Omnissiah"), trait("doctrinaImperative", "Doctrina Imperative")
    ]
  },
  malagra: {
    characteristics: { intelligence: 5, perception: 5 },
    corruption: 2,
    grants: [
      trait("unnaturalIntelligence", "Unnatural Intelligence", 4), trait("unnaturalPerception", "Unnatural Perception", 4),
      trait("astralConverter", "Astral Converter"), trait("digitalGhost", "Digital Ghost"),
      trait("paragonCoil", "Paragon Coil"), trait("malagraCortex", "Malagra Cortex")
    ],
    equipment: [best("luminenCapacitors"), best("maglevCoils"), best("ferricLureImplants"), best("hastaNumerica")]
  },
  cognitaePuppeteer: {
    characteristics: { intelligence: 5, fellowship: 5 },
    corruptionRoll: "1d5",
    grants: [
      trait("riteOfEightSpecks", "Rite of Eight Specks"), trait("veilOfLies", "Veil of Lies"),
      trait("hypnoProgramming", "Hypno-Programming"), { type: "skill", key: "hypnoProgramming", value: 0 }
    ]
  }
};
