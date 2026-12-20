import { getCharacteristicValue } from "../character/talent-prerequisites.js";
import { getUnnaturalCharacteristicRating } from "../character/traits.js";

export const damageTypes = Object.freeze(["I", "I(Cr)", "R", "E", "E(El)", "E(Fl)", "E(Ls)", "C", "C(Tx)", "X", "X(Fr)"]);

export const defaultDamageProfile = Object.freeze({ pen: 0, damageType: "I", primitive: false, razorSharp: false });

export function getStrengthBonus(actor) {
  return Math.max(0, Math.floor((getCharacteristicValue(actor, "strength") ?? 0) / 10)) +
    getUnnaturalCharacteristicRating(actor, "unnaturalStrength");
}

export function parseDamageFormula(formula) {
  if (typeof formula !== "string" || formula.length > 100) return null;
  const expression = formula.replace(/[\s]/g, "").replaceAll("−", "-").toLowerCase();
  if (!/^\+?(?:\d*d(?:10|5)|\d+)(?:\+(?:\d*d(?:10|5)|\d+)|-\d+)*$/.test(expression)) return null;
  const faces = [];
  let flat = 0;
  for (const term of expression.match(/[+-]?[^+-]+/g)) {
    const dice = /^\+?(\d*)d(5|10)$/.exec(term);
    if (!dice) flat += Number(term);
    else {
      const count = Number(dice[1] || 1);
      if (count < 1 || faces.length + count > 100) return null;
      faces.push(...Array(count).fill(Number(dice[2])));
    }
  }
  return Number.isSafeInteger(flat) && Math.abs(flat) <= 10000 ? { faces, flat } : null;
}

export function isValidDamageProfile(profile) {
  return profile && Number.isSafeInteger(profile.pen) && profile.pen >= 0 && damageTypes.includes(profile.damageType) &&
    [profile.primitive, profile.razorSharp].every(value => typeof value === "boolean") &&
    (profile.formula == null || Boolean(parseDamageFormula(profile.formula))) &&
    (profile.proven == null || Number.isInteger(profile.proven) && profile.proven >= 0 && profile.proven <= 10) &&
    (profile.felling == null || Number.isSafeInteger(profile.felling) && profile.felling >= 0) &&
    (profile.concussive == null || Number.isSafeInteger(profile.concussive) && Number.isSafeInteger(10 * profile.concussive)) &&
    [profile.contained, profile.tearing, profile.accurate, profile.shocking].every(value => value == null || typeof value === "boolean");
}

export function getWeaponDamageProfile(weapon, profileKey) {
  if (!weapon) return null;
  const equipment = weapon.getFlag("doombc", "equipment") ?? {};
  const saved = weapon.getFlag("doombc", profileKey)?.damage;
  if (isValidDamageProfile(saved)) return { ...saved };
  const pen = Number.isSafeInteger(equipment.pen) && equipment.pen >= 0 ? equipment.pen : 0;
  const damageType = damageTypes.includes(equipment.damageType) ? equipment.damageType : "I";
  const primitive = equipment.primitive ?? (equipment.standardPrimitive === true && equipment.quality !== "best");
  const razorSharp = equipment.razorSharp === true;
  const fields = {
    ...(parseDamageFormula(equipment.damageFormula) && { formula: equipment.damageFormula }),
    ...(Number.isSafeInteger(equipment.concussive) && Number.isSafeInteger(10 * equipment.concussive) &&
      { concussive: equipment.concussive }),
    ...(equipment.shocking === true && { shocking: true }),
    ...(equipment.contained === true && { contained: true }), ...(equipment.tearing === true && { tearing: true }),
    ...(equipment.accurate === true && { accurate: true })
  };
  return pen || damageType !== "I" || primitive || razorSharp || Object.keys(fields).length ?
    { pen, damageType, primitive: primitive === true, razorSharp, ...fields } : null;
}
