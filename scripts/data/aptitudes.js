import { CORE_TALENT_APTITUDES } from "./core-talent-aptitudes.js";
import { getBeyondHumanCharacteristic } from "./general-talents.js";
import { getMinionVariant } from "./minion-variants.js";
import { SKILLS } from "./skill-catalog.js";

export const ADVANCEMENT_MODES = {
  patronage: "Покровительство",
  aptitudes: "Склонности",
  combined: "Покровительство и Склонности"
};

const aptitudes = {
  WS: "Рукопашная", BS: "Стрельба", S: "Сила", T: "Стойкость", A: "Ловкость", I: "Интеллект",
  P: "Восприятие", W: "Сила Воли", F: "Товарищество", Off: "Нападение", Fin: "Изящество",
  Def: "Защита", Psy: "Псайкана", Tec: "Технология", Knw: "Знания", Soc: "Социальная",
  FC: "Полевая работа", Gen: "Общая"
};
export const SELECTABLE_APTITUDES = Object.keys(aptitudes).filter(key => key !== "Gen");

export function listAptitudes() {
  return Object.entries(aptitudes).map(([key, name]) => ({ key, name, automatic: key === "Gen" }));
}

export function validateAptitudes(choices) {
  if (!Array.isArray(choices) || choices.length !== 8 || new Set(choices).size !== 8 ||
      Array.from(choices).some(key => !SELECTABLE_APTITUDES.includes(key))) {
    throw new Error("DoomBC | Выберите восемь разных Склонностей. Общая предоставляется автоматически.");
  }
  return [...choices];
}

// Core, pp. 24, 57–61. Common Lore and Trade are always allied.
const characteristicPairs = {
  weaponSkill: ["WS", "Off"], ballisticSkill: ["BS", "Fin"], strength: ["S", "Off"],
  toughness: ["T", "Def"], agility: ["A", "Fin"], intelligence: ["I", "Knw"],
  perception: ["P", "FC"], willpower: ["W", "Psy"], fellowship: ["F", "Soc"]
};
const skillPairs = {
  acrobatics: ["A", "Gen"], athletics: ["S", "Gen"], awareness: ["P", "FC"], charm: ["F", "Soc"],
  command: ["F", "Soc"], commerce: ["I", "Soc"], deceive: ["F", "Soc"], dodge: ["A", "Def"],
  forbiddenLore: ["I", "Knw"], hypnoProgramming: ["W", "Soc"], inquiry: ["F", "Soc"], interrogate: ["W", "Soc"], intimidate: ["W", "Soc"],
  linguistics: ["I", "Gen"], logic: ["I", "Knw"], medicae: ["I", "FC"], navigation: ["I", "FC"],
  operateSurface: ["A", "FC"], operateAeronautica: ["A", "FC"], operateVoidship: ["I", "FC"],
  parry: ["WS", "Def"], psyniscience: ["P", "Psy"], scholasticLore: ["I", "Knw"], scrutiny: ["P", "Gen"],
  security: ["I", "Tec"], sleightOfHand: ["A", "Fin"], stealth: ["A", "FC"], survival: ["P", "FC"],
  techUse: ["I", "Tec"]
};
const talentsWithoutAptitudes = new Set(["slaangorFiendblood", "pestigorMourner", "khorngorButcher", "tzaangorEnlightened"]);

export function getSkillByDisplayName(displayName) {
  const normalize = value => String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  const name = normalize(displayName);
  for (const { key, name: skillName, group } of Object.values(SKILLS)) {
    const base = normalize(skillName);
    if (!group && name === base) return { key, specialization: "" };
    if (group && name.startsWith(`${base} (`) && name.endsWith(")")) {
      const specialization = name.slice(base.length + 2, -1).trim();
      if (specialization && specialization !== "*") return { key, specialization };
    }
  }
  return null;
}

export function getAptitudePair(type, key, specialization = "") {
  if (type === "characteristic" && Object.hasOwn(characteristicPairs, key)) return [...characteristicPairs[key]];
  if (type === "skill") {
    if (key === "commonLore" || key === "trade") return null;
    if (Object.hasOwn(skillPairs, key)) return [...skillPairs[key]];
  }
  if (type === "talent") {
    if (key === "beyondHuman") return getAptitudePair("characteristic", getBeyondHumanCharacteristic(specialization));
    if (key === "mastery") return getAptitudePair("skill", getSkillByDisplayName(specialization)?.key);
    if (key === "minionOfChaos") {
      const variant = getMinionVariant(specialization);
      if (variant) return [characteristicPairs[variant.characteristic][0], "Soc"];
    }
    if (Object.hasOwn(CORE_TALENT_APTITUDES, key)) return [...CORE_TALENT_APTITUDES[key]];
    if (talentsWithoutAptitudes.has(key) || key === "soundConstitution" || key === "enemy") return null;
  }
  throw new Error(`DoomBC | Для продвижения «${key ?? specialization}» не указаны Склонности.`);
}

const relations = ["hostile", "neutral", "allied"];

export function getAptitudeRelation(choices, type, key, specialization) {
  if (type === "skill" && (key === "commonLore" || key === "trade")) return "allied";
  const pair = getAptitudePair(type, key, specialization);
  if (pair === null) return "neutral";
  return relations[pair.filter(aptitude => aptitude === "Gen" || choices.includes(aptitude)).length];
}

export function combineAdvancementRelations(patronageRelation, aptitudeRelation) {
  const score = relations.indexOf(patronageRelation) + relations.indexOf(aptitudeRelation);
  return relations[Math.sign(score - 2) + 1];
}
