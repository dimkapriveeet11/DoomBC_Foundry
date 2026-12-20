import { getBaseDistance } from "./base-distance.js";
import { areBasesInContact } from "./base-contact.js";
import { getFlightAttackEffect } from "./flight.js";
import { getTightPassage } from "./passages.js";
import { isReadyPistol } from "./shooting.js";
import { getMeleeManeuver, meleeWeaponTypes } from "./melee-maneuvers.js";
import { getGripEffects, meleeGrips } from "./grip-rules.js";
import { getCharacteristicValue } from "../character/talent-prerequisites.js";
import { getUnnaturalCharacteristicRating } from "../character/traits.js";
import { getUnarmedProfile, getWeaponTypeModifiers, hasMeleeTraining, meleeVariants } from "./weapon-types.js";
import { getCalledHitLocation, selectiveModifiers } from "./hit-locations.js";
import { getGrapple } from "./grapple-state.js";
import { getWeaponDamageProfile, isValidDamageProfile } from "./damage-profile.js";

const scope = "doombc";
const tolerance = 0.000001;
export const meleeBases = Object.freeze({
  basic: { label: "Melee", modifier: 0, cost: "half" },
  standard: { label: "Standard", modifier: 10, cost: "half" },
  full: { label: "Full", modifier: 30, cost: "full", guard: "full" },
  cautious: { label: "Cautious", modifier: -10, cost: "half", guard: "cautious" }
});

export function getMeleeWeapons(actor) {
  return Array.from(actor?.items ?? []).filter(item =>
    item.type === "weapon" && item.getFlag?.(scope, "equipment")?.melee === true);
}

export function getMeleeProfile(weapon) {
  const equipment = weapon.getFlag(scope, "equipment");
  const profile = weapon.getFlag(scope, "meleeProfile");
  const minRange = profile?.minRange ?? equipment?.minMeleeRange ?? 0;
  return {
    minRange, maxRange: profile?.maxRange ?? equipment?.maxMeleeRange ?? minRange,
    ready: profile?.ready ?? equipment?.equipped !== false, type: profile?.type ?? null,
    tearing: profile?.tearing ?? equipment?.tearing === true,
    powerField: profile?.powerField ?? equipment?.powerField === true,
    balance: profile?.balance === undefined ? equipment?.balance ?? null : profile.balance,
    grips: profile?.grips ?? [], mordhauProfileId: profile?.mordhauProfileId ?? null,
    variant: profile?.variant ?? null, grappleOnly: profile?.grappleOnly ?? false,
    sourceWeaponId: profile?.sourceWeaponId ?? null, shield: profile?.shield ?? null
  };
}

function validLength(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function fail(key) {
  throw new Error(game.i18n.localize(`DOOMBC.Melee.${key}`));
}

export async function setMeleeProfile(weapon, {
  minRange, maxRange, ready, type, tearing, powerField, balance, grips, mordhauProfileId, variant, grappleOnly, sourceWeaponId, shield, damage
} = {}) {
  if (!weapon?.isOwner || weapon.type !== "weapon" || weapon.getFlag(scope, "equipment")?.melee !== true) fail("WeaponUnavailable");
  if (!validLength(minRange) || !validLength(maxRange) || minRange > maxRange || typeof ready !== "boolean") fail("LengthInvalid");
  if ((type !== undefined && type !== null && !meleeWeaponTypes.includes(type)) ||
      [tearing, powerField].some(property => property !== undefined && typeof property !== "boolean") ||
      (balance != null && (!Number.isInteger(balance) || balance < -2 || balance > 2))) fail("ProfileInvalid");
  if (grips !== undefined && (!Array.isArray(grips) || new Set(grips).size !== grips.length ||
      grips.some(grip => !meleeGrips.includes(grip)))) fail("GripInvalid");
  if (mordhauProfileId != null && typeof mordhauProfileId !== "string") fail("GripInvalid");
  const previous = getMeleeProfile(weapon);
  const currentType = type === undefined ? previous.type : type;
  if (variant != null && !meleeVariants[currentType]?.includes(variant)) fail("ProfileInvalid");
  if (grappleOnly !== undefined && typeof grappleOnly !== "boolean") fail("ProfileInvalid");
  if (damage !== undefined && !isValidDamageProfile(damage)) fail("ProfileInvalid");
  if (shield != null && (!Number.isSafeInteger(shield.armor) || shield.armor < 0 ||
      !["left", "right"].includes(shield.side) || typeof shield.primitive !== "boolean" ||
      ![shield.protection, shield.defensive].every(parts => Array.isArray(parts) &&
        parts.every(part => ["head", "torso", "arm1", "arm2", "leg1", "leg2"].includes(part))))) fail("ProfileInvalid");
  if (sourceWeaponId != null) {
    const source = getMeleeWeapons(weapon.actor).find(item => item.id === sourceWeaponId && item.id !== weapon.id);
    if (!source || getMeleeProfile(source).sourceWeaponId) fail("ProfileInvalid");
  }
  await weapon.setFlag(scope, "meleeProfile", {
    minRange, maxRange, ready, ...(type !== undefined && { type }),
    ...(tearing !== undefined && { tearing }), ...(powerField !== undefined && { powerField }), ...(balance !== undefined && { balance }),
    ...(grips !== undefined && { grips }), ...(mordhauProfileId !== undefined && { mordhauProfileId }),
    ...(variant !== undefined && { variant }), ...(grappleOnly !== undefined && { grappleOnly }),
    ...(sourceWeaponId !== undefined && { sourceWeaponId }), ...(shield !== undefined && { shield }),
    ...(damage !== undefined && { damage })
  });
  return getMeleeProfile(weapon);
}

export function getWeaponGrip(combatant, weapon) {
  const { grips } = getMeleeProfile(weapon);
  const active = combatant?.getFlag?.(scope, "actionEconomy")?.weaponGrips?.find(entry => entry.weaponId === weapon.id)?.grip;
  return grips.includes(active) ? active : grips[0] ?? null;
}

export function getEffectiveMeleeProfile(combatant, weapon, options = {}) {
  const profile = getMeleeProfile(weapon);
  let baseDamage = getWeaponDamageProfile(weapon, "meleeProfile");
  if (profile.sourceWeaponId) {
    const source = getMeleeWeapons(combatant.actor).find(item => item.id === profile.sourceWeaponId && item !== weapon);
    const main = source && getMeleeProfile(source);
    profile.ready = Boolean(profile.ready && main?.ready && !main.sourceWeaponId);
  }
  const grip = options.grip ?? getWeaponGrip(combatant, weapon);
  if (!grip) return { ...profile, ...(baseDamage && { damage: baseDamage }) };
  const effects = getGripEffects(grip, profile.grips[0], options);
  if (profile.type === "spear") {
    if (grip === "oneHand" && profile.grips[0] === "twoHands") {
      effects.balance = -2;
      effects.damage.singleDieAdjustment = -1;
    }
    if (grip === "reverse") delete effects.damage.halfStrengthBonus;
  }
  let base = profile;
  let damage = effects.damage;
  if (grip === "mordhau") {
    const mace = getMeleeWeapons(combatant.actor).find(item => item !== weapon && item.id === profile.mordhauProfileId);
    if (mace) {
      base = getMeleeProfile(mace);
      baseDamage = getWeaponDamageProfile(mace, "meleeProfile");
    }
    if (profile.type !== "sword" || base.type !== "mace" || base.grips[0] !== "oneHand") return { ...profile, grip, ready: false };
    damage = { ...damage, profileWeaponId: mace.id };
  }
  const minRange = effects.fixedReach ?? effects.minimumReach ?? Math.max(0, base.minRange + (effects.reach ?? 0));
  const maxRange = effects.fixedReach ?? Math.max(0, base.maxRange + (effects.reach ?? 0));
  const balance = effects.fixedBalance ?? (base.balance === null ? null : Math.max(-2, Math.min(2, base.balance + (effects.balance ?? 0))));
  const ready = profile.ready && (grip !== "fist" || ["axe", "hook", "hammer"].includes(profile.type));
  return { ...base, ready, grip, minRange, maxRange, balance, type: effects.type ?? base.type,
    ws: effects.ws ?? 0, maneuverBonus: effects.maneuverBonus ?? 0, forbidsGrapple: effects.forbidsGrapple ?? false,
    damage: baseDamage ? { ...baseDamage, ...damage } : damage };
}

export function getReverseThrow(combatant, weapon) {
  if (!weapon?.isOwner || weapon.getFlag(scope, "equipment")?.throwing === true) fail("GripThrow");
  const profile = getEffectiveMeleeProfile(combatant, weapon);
  if (!profile.ready || profile.grip !== "reverse") fail("GripThrow");
  const actor = combatant.actor;
  const strength = getCharacteristicValue(actor, "strength");
  const range = Math.floor(Math.min(100, strength) / 10) + getUnnaturalCharacteristicRating(actor, "unnaturalStrength");
  if (!(range > 0)) fail("GripThrow");
  return range;
}

function longestReadyWeapon(combatant) {
  return getMeleeWeapons(combatant.actor).reduce((longest, weapon) => {
    const profile = getEffectiveMeleeProfile(combatant, weapon);
    return profile.ready && validLength(profile.maxRange) ? Math.max(longest, profile.maxRange) : longest;
  }, 0);
}

export function isMeleeArmed(combatant) {
  const choice = combatant.getFlag?.(scope, "meleeArmed");
  if (typeof choice === "boolean") return choice;
  if (getMeleeWeapons(combatant.actor).some(weapon => getEffectiveMeleeProfile(combatant, weapon).ready)) return true;
  return Array.from(combatant.actor?.items ?? []).some(isReadyPistol);
}

export async function setMeleeArmed(combatant, armed) {
  if (!combatant?.isOwner || typeof armed !== "boolean") fail("ArmedUnavailable");
  await combatant.setFlag(scope, "meleeArmed", armed);
}

export function areMeleeEnemies(first, second) {
  const { FRIENDLY, HOSTILE } = globalThis.CONST?.TOKEN_DISPOSITIONS ?? {};
  const a = first?.disposition;
  const b = second?.disposition;
  return a !== undefined && b !== undefined &&
    ((a === FRIENDLY && b === HOSTILE) || (a === HOSTILE && b === FRIENDLY));
}

function meleeGap(first, second) {
  if (!first?.parent || first.parent !== second?.parent || first.level !== second.level) return null;
  return getBaseDistance(first, second);
}

// DoomBC Core, pp. 37 and 39. Length 8 reaches across one metre, length 9 across two.
function withinReach(source, target, length) {
  if (areBasesInContact(source, target)) return true;
  if (length < 8) return false;
  const gap = meleeGap(source, target);
  return gap !== null && gap <= length - 7 + tolerance;
}

export function threatensInMelee(source, target) {
  return isMeleeArmed(source) && !getFlightAttackEffect(source, target, "melee").error &&
    withinReach(source.token, target.token, longestReadyWeapon(source));
}

export function getMeleeOpponents(combatant, { mutual = false } = {}) {
  if (!combatant?.token) return [];
  const grapple = getGrapple(combatant);
  return Array.from(combatant.parent?.combatants?.values() ?? []).filter(other =>
    other !== combatant && !other.isDefeated && (other === grapple?.opponent || areMeleeEnemies(combatant.token, other.token)) &&
    (globalThis.game?.user?.isGM || (other.visible !== false && !other.token.hidden && !other.token.isSecret)) &&
    (other === grapple?.opponent || threatensInMelee(other, combatant) || (mutual && threatensInMelee(combatant, other))));
}

export function getMeleeShooting(combatant, target, declaredInMelee) {
  const bound = getMeleeOpponents(combatant);
  const sameFight = getMeleeOpponents(combatant, { mutual: true }).includes(target);
  if (bound.length && !sameFight) fail("BoundShot");
  const inMelee = declaredInMelee === true || sameFight;
  return { inMelee, intoMelee: !inMelee && getMeleeOpponents(target, { mutual: true }).length > 0 };
}

export function getMeleeAttack(combatant, target, {
  weaponId, minRange = 0, maxRange = minRange, length, base = "basic", maneuver = "ordinary", location, rapierPrecision
} = {}, token = combatant.token) {
  const weapon = weaponId ? getMeleeWeapons(combatant.actor).find(item => item.id === weaponId) : null;
  const unarmedId = weaponId?.startsWith("unarmed:") ? weaponId.slice(8) : null;
  const unarmed = unarmedId && getUnarmedProfile(combatant.actor, unarmedId);
  const profile = unarmed || (weapon ? getEffectiveMeleeProfile(combatant, weapon, { base, maneuver }) : { type: "fist" });
  if (weaponId) {
    if ((!unarmed && !weapon?.isOwner) || !profile.ready) fail("WeaponUnavailable");
    if (profile.grappleOnly && getGrapple(combatant)?.opponent.id !== target.id) fail("WeaponGrappleOnly");
    const sourceType = weapon && getMeleeProfile(weapon).type;
    if (maneuver !== "ordinary" && !hasMeleeTraining(combatant.actor, sourceType)) fail("WeaponTraining");
    ({ minRange, maxRange } = profile);
  }
  length ??= maxRange;
  if (![minRange, maxRange, length].every(validLength) || length < minRange || length > maxRange) fail("LengthInvalid");
  if (!weapon && !unarmed && maneuver !== "ordinary" && length !== 0) fail("WeaponUnavailable");
  if (profile.forbidsGrapple && maneuver === "grapple") fail("GripGrapple");
  const rule = getMeleeManeuver(maneuver, base, profile, { actor: combatant.actor, target: target.actor, location: getCalledHitLocation(location)?.location });
  const calledLocation = rule.location ?? location;
  if (calledLocation && !Object.hasOwn(selectiveModifiers, calledLocation)) fail("WeaponLocation");
  if (calledLocation && profile.damage?.imprecise) fail("WeaponLocation");
  if (location && (rule.opposed || (rule.location && location !== rule.location))) fail("WeaponLocation");
  const typeEffects = getWeaponTypeModifiers(profile, maneuver, calledLocation, rapierPrecision);
  const bonus = typeEffects.precision ? 0 : rule.reachBonus ?? 0;
  length = rule.fixedReach ?? length + bonus;
  minRange = rule.fixedReach ?? minRange + bonus;
  const contact = areBasesInContact(token, target.token);
  if (token && target.token && !withinReach(token, target.token, length)) fail("OutOfReach");
  const threshold = contact ? getTightPassage(token)?.meleeThreshold ?? 5 : 5;
  const opposingLength = longestReadyWeapon(target);
  return {
    length, ...(weapon && { weaponName: weapon.name }),
    ...(profile.type && weapon && { weaponType: profile.type, variant: profile.variant }),
    ...(unarmed && { unarmed: unarmedId }),
    ...(typeEffects.modifier && { typeModifier: typeEffects.modifier }),
    ...(calledLocation && { calledLocation, calledModifier: rule.location ? 0 : selectiveModifiers[calledLocation] + (typeEffects.precision ? 10 : 0) }),
    ...(profile.grip && { grip: profile.grip, wsModifier: profile.ws ?? 0, maneuverBonus: profile.maneuverBonus ?? 0 }),
    ...((profile.damage || profile.tearing) && { damage: { ...profile.damage, ...(profile.tearing && { tearing: true }) } }),
    contactModifier: contact ? -5 * Math.max(0, minRange - Math.min(5, threshold)) : 0,
    lengthModifier: length > opposingLength ? 5 : 0,
    ...(base === "charge" && opposingLength - length >= 3 && { chargeEvasionBonus: 5 })
  };
}
