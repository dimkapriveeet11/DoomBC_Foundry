import { getMechanicumFrame, isElectroPriestActive } from "./mechanicum-frames.js";
import { getCharacteristicValue } from "./talent-prerequisites.js";
import { getUnnaturalWillpowerRating, hasTrait } from "./traits.js";

export function getElectroPriestDetails(actor) {
  if (actor.flags?.doombc?.eliteArchetypeBenefits?.electroPriest !== "applied") return null;
  const active = isElectroPriestActive(actor);
  const willpower = getCharacteristicValue(actor, "willpower");
  const coilChargeBonus = active && Number.isFinite(willpower) ?
    Math.max(0, Math.floor(willpower / 10) + getUnnaturalWillpowerRating(actor)) : 0;
  return { frame: getMechanicumFrame(actor), active, coilChargeBonus };
}

export function getTechThrallHordeMagnitude(actor) {
  if (!hasTrait(actor, "cyberembrace", ["cyberembrace", "киберобъятья"])) return null;
  const perception = getCharacteristicValue(actor, "perception");
  return Number.isFinite(perception) ? Math.max(0, perception - 10) : null;
}

export function getMalagraCoilDetails(actor) {
  if (!hasTrait(actor, "astralConverter", ["astral converter", "астральный конвертер"])) return null;
  const { coilChargeBonus = 0 } = getElectroPriestDetails(actor) ?? {};
  return { maxCharges: 10 + coilChargeBonus, rechargePerTurn: 1 };
}
