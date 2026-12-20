import { getCharacteristicValue } from "./talent-prerequisites.js";
import { getUnnaturalCharacteristicRating, hasTrait } from "./traits.js";

// DoomBC Core, p. 150. The GM supplies the result of the combined test and the horde's current Magnitude.
export function getHierophantHordeDetails(actor, { successes = 0, currentMagnitude = 0 } = {}) {
  if (!hasTrait(actor, "grandAgitator", ["grand agitator", "великий агитатор"])) return null;
  if (!Number.isSafeInteger(successes) || successes < 0 || !Number.isSafeInteger(successes * 10) ||
      !Number.isSafeInteger(currentMagnitude) || currentMagnitude < 0) {
    throw new Error("DoomBC | Укажите неотрицательные целые Успехи и текущую Магнитуду.");
  }
  const fellowship = getCharacteristicValue(actor, "fellowship");
  const presenceMagnitudeBonus = Number.isFinite(fellowship) ? Math.min(currentMagnitude, Math.max(0, Math.ceil(fellowship / 2))) : null;
  return { initialMagnitude: 10 * successes, presenceMagnitudeBonus };
}

const musicMultipliers = { live: 3, vox: 2, recording: 1 };

// DoomBC Core, p. 151.
export function getNoteWarriorMusicDetails(actor, { source, successes = 0, armour = "none" } = {}) {
  if (!hasTrait(actor, "musicOfBattle", ["music of battle", "музыка битвы"])) return null;
  if (!Object.hasOwn(musicMultipliers, source) || !Number.isSafeInteger(successes) || successes < 0 ||
      !["none", "power", "autosenses"].includes(armour)) {
    throw new Error("DoomBC | Укажите источник музыки, число Успехов и режим брони.");
  }
  const effectiveSuccesses = armour === "none" ? successes : Math.ceil(successes / 2);
  const testBonus = effectiveSuccesses * musicMultipliers[armour === "autosenses" ? "recording" : source];
  if (!Number.isSafeInteger(testBonus)) throw new Error("DoomBC | Бонус Музыки Битвы выходит за допустимые пределы.");
  return { effectiveSuccesses, testBonus, dodgeReactions: 1 };
}

function characteristicBonus(actor, key, unnaturalTrait) {
  const value = getCharacteristicValue(actor, key);
  return Number.isFinite(value) ? Math.max(0, Math.floor(value / 10) + getUnnaturalCharacteristicRating(actor, unnaturalTrait)) : null;
}

// DoomBC Core, p. 154.
export function getRavenCombatDetails(actor) {
  const hasStances = hasTrait(actor, "stancesOfDeceit", ["stances of deceit", "стойки обмана"]);
  const hasBlades = hasTrait(actor, "bladesOfFate", ["blades of fate", "клинки судьбы"]);
  if (!hasStances && !hasBlades) return null;
  const weaponSkillBonus = hasStances ? characteristicBonus(actor, "weaponSkill", "unnaturalWeaponSkill") : null;
  return {
    doubleStanceCount: weaponSkillBonus === null ? null : Math.floor((weaponSkillBonus + 1) / 3),
    maxBonusInfamyPoints: hasBlades ? characteristicBonus(actor, "intelligence", "unnaturalIntelligence") : null
  };
}

// DoomBC Core, p. 155. The GM tracks the current pool and supplies it to the calculator.
export function getGladiatorMomentumDetails(actor, { points = 0 } = {}) {
  if (!hasTrait(actor, "momentum", ["momentum", "момент"])) return null;
  if (!Number.isSafeInteger(points) || points < 0) {
    throw new Error("DoomBC | Укажите неотрицательное целое число очков Момента.");
  }
  const agility = getCharacteristicValue(actor, "agility");
  if (!Number.isFinite(agility)) return null;
  const maxPoints = Math.max(0, Math.floor(agility / 10));
  const effectivePoints = Math.min(points, maxPoints);
  return { maxPoints, points: effectivePoints, testBonus: effectivePoints * 5 };
}
