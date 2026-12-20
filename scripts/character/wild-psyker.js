import { willpowerHovererFormula } from "../data/psykana-elite-benefits.js";
import { agilityHovererFormula } from "../data/mechanicum-elite-benefits.js";
import { getBasePsyRating } from "./psy-rating.js";
import { getCharacteristicValue } from "./talent-prerequisites.js";
import { getUnnaturalCharacteristicRating, getUnnaturalWillpowerRating, hasTrait } from "./traits.js";

function getWillpowerBonus(actor) {
  const willpower = getCharacteristicValue(actor, "willpower");
  return Number.isFinite(willpower) ? Math.max(0, Math.floor(willpower / 10) + getUnnaturalWillpowerRating(actor)) : null;
}

export function getHovererRating(actor) {
  const ratings = [];
  for (const item of actor.items) {
    const data = item.flags?.doombc;
    if (item.type !== "trait" || data?.traitKey !== "hoverer") continue;
    let rating = data.traitRating;
    if (data.traitSpecialization === willpowerHovererFormula) rating = getWillpowerBonus(actor);
    if (data.traitSpecialization === agilityHovererFormula) {
      const agility = getCharacteristicValue(actor, "agility");
      rating = Number.isFinite(agility) ? Math.max(0, Math.floor(agility / 10) + getUnnaturalCharacteristicRating(actor, "unnaturalAgility")) : null;
    }
    if (Number.isSafeInteger(rating) && rating >= 0) ratings.push(rating);
  }
  return ratings.length ? Math.max(...ratings) : null;
}

// Core, p. 139. The current shield pool is tracked at the table.
export function getChainsShieldDetails(actor, { sustainedPowers = 0, veil = 0 } = {}) {
  if (!hasTrait(actor, "shieldOfChains", ["shield of chains", "щит цепей"])) return null;
  if (!Number.isSafeInteger(sustainedPowers) || sustainedPowers < 0 || !Number.isFinite(veil)) {
    throw new Error("DoomBC | Укажите число поддерживаемых психосил и значение истончения Завесы.");
  }
  const basePsyRating = getBasePsyRating(actor);
  const willpowerBonus = getWillpowerBonus(actor);
  if (basePsyRating === null || willpowerBonus === null) return null;
  const currentPsyRating = Math.max(0, basePsyRating - sustainedPowers);
  const recovery = veil < 0 ? 0 : veil >= 3 ? basePsyRating : currentPsyRating;
  return { maxWounds: 3 * basePsyRating, armorPoints: basePsyRating, willpowerBonus, recovery };
}
