import { getSpaceMarineFlag } from "./space-marine.js";
import { getCharacteristicValue } from "./talent-prerequisites.js";
import { countTalentAdvances } from "./talent-advances.js";

// Core, p. 67.
export function getSoundConstitutionPrice(actor) {
  return actor.system.patronage === "nurgle" ? 70 : 100;
}

export function getSoundConstitutionDetails(actor) {
  const races = actor.items.filter(item => item.type === "race");
  if (races.length !== 1) {
    throw new Error("DoomBC | Для Sound Constitution нужна ровно одна раса персонажа.");
  }
  const isSpaceMarine = getSpaceMarineFlag(races[0]);
  if (isSpaceMarine === null) {
    throw new Error("DoomBC | Укажите system.isSpaceMarine (true/false) у расы для лимита Sound Constitution.");
  }
  const characteristic = actor.system.characteristics?.toughness;
  if (!characteristic || !Number.isFinite(characteristic.base)) {
    throw new Error("DoomBC | Не определена Стойкость для Sound Constitution.");
  }
  const values = ["base", "creation", "shift", "advances", "modifier"]
    .map(key => characteristic[key] ?? 0);
  if (!values.every(value => typeof value === "number" && Number.isFinite(value))) {
    throw new Error("DoomBC | Некорректная Стойкость для Sound Constitution.");
  }
  const toughness = values.reduce((total, value) => total + value, 0);
  let limit = Math.max(0, Math.floor(toughness / 10)) + (isSpaceMarine ? 0 : 2);
  if (actor.items.some(item => item.type === "talent" && item.system.key === "steelRatio")) {
    const intelligence = getCharacteristicValue(actor, "intelligence");
    if (!Number.isFinite(intelligence)) throw new Error("DoomBC | Не определён Интеллект для Steel Ratio.");
    limit += Math.max(0, Math.floor(intelligence / 10));
  }
  const purchased = countTalentAdvances(actor, "soundConstitution");
  return {
    characterPatronage: actor.system.patronage,
    advancementPatronage: "undivided",
    relation: "special",
    relationName: "Особое",
    type: "talent",
    level: 0,
    cost: getSoundConstitutionPrice(actor),
    toughness,
    isSpaceMarine,
    limit,
    purchased,
    remaining: Math.max(0, limit - purchased)
  };
}
