import { agilityFlyerFormula } from "../core/config.js";

const trait = (key, name, value = 0, specialization = "") => ({ type: "trait", key, name, value, specialization });

// DoomBC Core, pp. 127–129, 137.
export const warpEliteBenefits = {
  warpTalon: {
    characteristics: { weaponSkill: 10, agility: 10, perception: 5, intelligence: -10, fellowship: -10 },
    warpTalonSuit: true,
    grants: [
      trait("daemonic", "Daemonic", 2),
      trait("flyer", `Flyer (${agilityFlyerFormula})`, 0, agilityFlyerFormula),
      trait("stuffOfNightmares", "Stuff of Nightmares"),
      trait("warpTalonSuit", "Warp Talon Suit"),
      trait("vorpalClaws", "Vorpal Claws"),
      trait("veilRender", "Veil Render")
    ]
  },
  obliterator: {
    characteristics: { ballisticSkill: 10, strength: 30, toughness: 10, agility: -25, fellowship: -15 },
    corruption: 5,
    wounds: 10,
    grants: [
      trait("autoStabilized", "Auto-Stabilized"), trait("daemonic", "Daemonic", 2), trait("fear", "Fear", 2),
      trait("fromBeyond", "From Beyond"), trait("machine", "Machine", 14), trait("regeneration", "Regeneration", 1),
      trait("size", "Size", 2), trait("sturdy", "Sturdy"),
      trait("unnaturalStrength", "Unnatural Strength", 6), trait("unnaturalToughness", "Unnatural Toughness", 6),
      trait("fleshmetalBody", "Fleshmetal Body"), trait("livingArsenal", "Living Arsenal")
    ]
  },
  possessed: {
    characteristics: {},
    corruptionRoll: "3d5",
    maximumCorruption: 90,
    possession: true,
    grants: [
      trait("twinSpirit", "Twin Spirit"), trait("deadEnd", "Dead End"),
      trait("invocation", "Invocation"), trait("symbiosis", "Symbiosis")
    ]
  },
  warlock: {
    characteristics: {},
    corruptionRoll: "1d5",
    grants: [
      { type: "talent", key: "blasphemousIncantation" },
      trait("darkArts", "Dark Arts"), trait("transcription", "Transcription")
    ]
  }
};

const possessedDemons = {
  cathart: "Катарт",
  daemonette: "Демонетка",
  plaguebearer: "Чумонос",
  bloodletter: "Кровопускатель",
  pinkHorror: "Розовый Ужас"
};

export function listPossessedDemons() {
  return Object.entries(possessedDemons).map(([key, name]) => ({ key, name }));
}

export function requirePossessedDemon(key) {
  if (!Object.hasOwn(possessedDemons, key)) throw new Error("DoomBC | Выберите допустимого демона Одержимого.");
  return key;
}
