import { getBloodLoss } from "./bleeding-state.js";
import { getDeathState, isDeathPending } from "./death-state.js";

export const combatStatuses = Object.freeze({
  prone: "falling", stun: "daze", stupor: "daze", unconscious: "unconscious", helpless: "paralysis",
  blind: "blind", deaf: "deaf", suffocation: "unconscious", poison: "poison", bleeding: "blood",
  burning: "fire", gangrene: "biohazard", dead: "skull", dying: "skull",
  divineProtection: "aura", suspended: "unconscious"
});

const incapacitating = ["stun", "stunned", "stupor", "unconscious", "sleep", "dead", "dying", "suspended"];

export function isHelpless(actor) {
  return ["helpless", "paralysis", "unconscious", "sleep"].some(id => actor?.statuses?.has(id));
}

export function getStatusActionError(actor, types) {
  if (isDeathPending(actor) || ["dead", "suspended"].includes(getDeathState(actor)?.phase) ||
      incapacitating.some(id => actor?.statuses?.has(id))) return "StatusIncapacitated";
  if (types.includes("physical") && isHelpless(actor)) return "StatusHelpless";
  return null;
}

export function getFatigue(actor) {
  const saved = actor?.getFlag?.("doombc", "fatigue");
  const value = Number.isSafeInteger(saved?.value) && saved.value >= 0 ? saved.value : 0;
  return { value, ...(Number.isFinite(saved?.wakeAt) && { wakeAt: saved.wakeAt }) };
}

// DoomBC Core, p. 43. Senses used by situational tests come from the test options.
export function getStatusTestEffects(actor, characteristic, { requiresSight, requiresHearing, spoken, alternateSenses, mental } = {}) {
  const modifiers = [];
  const gangrene = actor.statuses?.has("gangrene");
  const fatigueApplies = !["toughness", "infamy", "corruption"].includes(characteristic);
  if (fatigueApplies && (getFatigue(actor).value > 0 || gangrene)) modifiers.push(-10);
  const bloodLoss = characteristic === "toughness" ? getBloodLoss(actor).value : 0;
  if (bloodLoss) modifiers.push(-5 * bloodLoss);
  if (gangrene && mental) modifiers.push(-20);
  const blind = actor.statuses?.has("blind") && !alternateSenses;
  const deaf = actor.statuses?.has("deaf");
  if (blind && (characteristic === "weaponSkill" || requiresSight) && characteristic !== "ballisticSkill") modifiers.push(-30);
  if (deaf && spoken) modifiers.push(-30);
  return { modifiers, automaticFailure: Boolean((blind && characteristic === "ballisticSkill") || (deaf && requiresHearing)),
    ...(fatigueApplies && actor.statuses?.has("poison") && { criticalFailure: 86 }) };
}

export function getTargetStatusEffects(actor, { type, inMelee, distance } = {}) {
  if (isHelpless(actor)) {
    const automatic = type === "melee" || inMelee === true || (Number.isFinite(distance) && distance <= 3.000001);
    return { attackModifier: !automatic && type === "ranged" ? 30 : 0, automatic, ...(automatic && { damageMultiplier: 2 }) };
  }
  const stunned = ["stun", "stunned", "stupor"].some(id => actor?.statuses?.has(id));
  return { attackModifier: stunned ? 20 : 0, automatic: false };
}
