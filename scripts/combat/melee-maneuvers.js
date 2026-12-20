import { getActorSize } from "../character/traits.js";

export const meleeWeaponTypes = Object.freeze([
  "axe", "bayonet", "bite", "claws", "fist", "flail", "glaive", "hammer",
  "hook", "knife", "mace", "shield", "spear", "staff", "sword", "whip"
]);

// DoomBC Core, p. 38. Modifiers belong to the maneuver and combine with its attack base.
export const meleeManeuvers = Object.freeze({
  ordinary: {},
  sweep: { weapons: ["mace", "glaive", "flail", "whip", "claws", "sword", "hammer", "knife", "staff", "axe"],
    dodgePenalty: -10, parryPenalty: 10 },
  lunge: { weapons: ["glaive", "claws", "spear", "sword", "knife", "staff", "bayonet"],
    dodgePenalty: 10, parryPenalty: -10, reachBonus: 1 },
  saw: { bases: ["standard", "charge"], weapons: ["glaive", "claws", "spear", "sword", "knife", "axe", "bayonet"],
    powered: true, modifier: -10, fixedReach: 0, damage: { halfStrengthBonus: true, ignoresFieldDomes: true } },
  stun: { bases: ["standard", "charge", "full"], weapons: ["mace", "flail", "fist", "hammer", "staff", "shield"],
    modifier: -20, location: "head", damage: { ignoresPrimitive: true, stunInsteadOfDamage: true } },
  trip: { bases: ["charge", "full"], weapons: ["claws", "hook", "fist", "staff", "axe", "shield"], opposed: true },
  grapple: { weapons: ["claws", "fist", "hook", "bite"], parryPenalty: -30 }
});

export function getMeleeManeuverError(id, base, profile, { actor, target, location } = {}) {
  if (typeof id !== "string" || !Object.hasOwn(meleeManeuvers, id)) return "Unknown";
  const rule = meleeManeuvers[id];
  if (rule.bases && !rule.bases.includes(base)) return "Base";
  if (rule.weapons && !rule.weapons.includes(profile.type)) return "Weapon";
  if (rule.powered && !profile.tearing && !profile.powerField) return "Powered";
  if (id === "sweep" && location) return "Selective";
  if ((id === "trip" || id === "grapple") && actor && target && getActorSize(target) - getActorSize(actor) >= 2) return "Size";
  return null;
}

export function getMeleeManeuver(id, base, profile, context) {
  const error = getMeleeManeuverError(id, base, profile, context);
  if (error) throw new Error(game.i18n.localize(`DOOMBC.Maneuver.Error.${error}`));
  return meleeManeuvers[id];
}
