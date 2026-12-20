import { findTalent } from "../character/talent-prerequisites.js";

export const meleeVariants = Object.freeze({
  sword: ["rapier", "sabre"], claws: ["forearmClaws", "handClaws"], fist: ["armoredFist"]
});
const trainedTypes = ["glaive", "flail", "whip", "spear", "sword", "hammer", "knife", "staff", "axe", "bayonet"];

export function hasMeleeTraining(actor, type) {
  if (!trainedTypes.includes(type)) return true;
  if (!actor?.items) return false;
  const specialization = type[0].toUpperCase() + type.slice(1);
  return Boolean(findTalent(actor, "meleeTraining", specialization) ||
    findTalent(actor, "legionWeaponTraining") || findTalent(actor, "armsMaster"));
}

export const unarmedProfiles = Object.freeze({
  fist: { type: "fist", grip: "oneHand", length: 0, balance: -1, damage: "1d5-3", trained: "1d10" },
  kick: { grip: "leg", length: 2, balance: -2, damage: "1d5-1", trained: "1d10+2", imprecise: true },
  headbutt: { grip: "head", length: 0, balance: -2, damage: "1d5-4", trained: "1d10-1", imprecise: true, cheapShot: true }
});

export function getUnarmedProfile(actor, id) {
  if (!Object.hasOwn(unarmedProfiles, id)) return null;
  const { type, grip, length, balance, damage, trained, imprecise, cheapShot } = unarmedProfiles[id];
  return { type, grip, minRange: length, maxRange: length, balance, ready: true, unarmed: true,
    damage: { formula: findTalent(actor, "unarmedWarrior") ? trained : damage, pen: 0, damageType: "I(Cr)", primitive: true,
      ...(imprecise && { imprecise }), ...(cheapShot && { cheapShot }) } };
}

// DoomBC Core, pp. 34 and 40. These modifiers supplement the maneuver and selected attack base.
export function getWeaponTypeModifiers({ type, variant }, maneuver, location, rapierPrecision) {
  const thrust = maneuver === "lunge";
  const swing = maneuver === "sweep";
  const modifier = (type === "mace" && !location ? 10 : type === "hook" ? (location ? -15 : -10) : 0) +
    (variant === "rapier" ? (thrust ? 10 : swing ? -10 : 0) : variant === "sabre" ? (swing ? 10 : thrust ? -10 : 0) : 0);
  const precision = rapierPrecision && variant === "rapier" && thrust && Boolean(location);
  return { modifier, precision };
}

export function getWeaponHitEffects({ type, variant }, { calledLocation, location, successes, vulnerable, maneuver }) {
  const limb = /^(left|right)(Arm|Leg)$/.test(location ?? "");
  const axeOrHammer = vulnerable && (type === "axe" || type === "hammer");
  return {
    ...(axeOrHammer && { extraDice: "1d10", ...(type === "hammer" ? { concussive: -1, concussiveIncrease: 1 } : { felling: 2, fellingIncrease: 1 }) }),
    ...(variant === "handClaws" && maneuver !== "grapple" && successes >= 3 && { flatAdjustment: Math.floor((successes - 1) / 2) }),
    ...(type === "claws" && maneuver === "grapple" && { weaponDamageOnGrapple: true }),
    ...(type === "whip" && limb && { optionalSnare: -2 }),
    ...((type === "staff" && calledLocation && limb && location.endsWith("Leg") || type === "hook" && successes >= 3) && { tripAfterHit: true }),
    ...(type === "hook" && { canLodge: true })
  };
}
