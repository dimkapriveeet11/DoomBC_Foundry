import { getFlightState } from "./flight.js";
import { areBasesInContact } from "./base-contact.js";
import { getEffectiveMeleeProfile, getMeleeProfile, getMeleeWeapons } from "./melee.js";
import { hasMeleeTraining } from "./weapon-types.js";

export const meleeStances = Object.freeze(["standard", "aggressive", "defensive", "covering", "spring", "palisade"]);
const polearms = ["glaive", "spear", "bayonet"];
const saved = combatant => combatant?.getFlag?.("doombc", "actionEconomy");

export function canUseFootStance(combatant) {
  const statuses = combatant?.actor?.statuses;
  return getFlightState(combatant).band === "ground" && !statuses?.has("prone") && !statuses?.has("mounted");
}

export function getStanceWeapons(combatant, stance, grips = {}) {
  if (stance !== "spring" && stance !== "palisade" && stance !== "defensive") return [];
  return getMeleeWeapons(combatant.actor).filter(weapon => {
    const profile = getEffectiveMeleeProfile(combatant, weapon, { grip: grips[weapon.id] });
    if (!profile.ready) return false;
    if (stance === "spring") return Number.isInteger(profile.balance) && profile.balance >= 0 && hasMeleeTraining(combatant.actor, profile.type);
    return stance === "palisade" ? polearms.includes(profile.type) && hasMeleeTraining(combatant.actor, profile.type) : profile.type === "shield";
  });
}

export function getStance(combatant) {
  if (!combatant?.parent?.started || !canUseFootStance(combatant)) return { id: "standard" };
  const stance = saved(combatant)?.stance;
  if (!stance || !meleeStances.includes(stance.id)) return { id: "standard" };
  if ((stance.id === "spring" || stance.id === "palisade") &&
      !getStanceWeapons(combatant, stance.id).some(weapon => weapon.id === stance.weaponId)) return { id: "standard" };
  return { ...stance };
}

export function getDefensiveReaction(combatant) {
  const resources = saved(combatant);
  return getStance(combatant).id === "defensive" && resources?.round > 0 &&
    resources.round <= combatant.parent.round && resources.defensiveReactionRound !== resources.round;
}

export function canAttackWithShield(combatant, weapon) {
  return Boolean(weapon && weapon.isOwner && weapon.type === "weapon" && weapon.actor === combatant.actor &&
    weapon.getFlag("doombc", "equipment")?.equipped !== false && getStanceWeapons(combatant, "defensive").some(shield =>
      (getMeleeProfile(shield).sourceWeaponId ?? shield.id) !== (getMeleeProfile(weapon).sourceWeaponId ?? weapon.id)));
}

export function getStanceTestModifier(combatant, characteristic, skill, context) {
  const stance = getStance(combatant).id;
  if (stance === "aggressive" && characteristic === "weaponSkill" && context !== "feintDefense") return 10;
  if (stance === "spring") {
    if (skill === "dodge") return 10;
    if (skill === "parry" || characteristic === "strength") return -10;
  }
  return 0;
}

export function tokensAreAllies(first, second) {
  const { FRIENDLY, HOSTILE } = globalThis.CONST?.TOKEN_DISPOSITIONS ?? {};
  const disposition = first?.disposition;
  return disposition !== undefined && disposition === second?.disposition && (disposition === FRIENDLY || disposition === HOSTILE);
}

function isCoveringAlly(ally, target) {
  return ally.id !== target.id && !ally.isDefeated && getStance(ally).id === "covering" &&
    tokensAreAllies(ally.token, target.token) && areBasesInContact(ally.token, target.token);
}

export function getMeleeStanceDefenseModifiers(target) {
  const stance = getStance(target).id;
  const resources = saved(target);
  const exposed = resources?.round > 0 && resources.aggressiveExposedRound === resources.round;
  const allies = target?.parent?.combatants?.values();
  const covered = allies && Array.from(allies).some(ally => isCoveringAlly(ally, target));
  return [stance === "defensive" ? -20 : stance === "covering" ? 20 : 0, exposed ? 20 : 0, covered ? -20 : 0].filter(Boolean);
}
