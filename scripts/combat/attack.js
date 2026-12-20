import {
  getActionEconomy, getActionSpendError, getAimBonus, getCurrentMovementAction, getDelayedActionSpendError, isProne,
  requireActionSpend, requireDelayedActionSpend, updateActionEconomy
} from "./action-economy.js";
import { getBasicTestDetails, rollPreparedBasicTest } from "../rules/basic-test.js";
import { tryPostTestResult } from "../chat/test-chat.js";
import { getFireMode, getShootingRange, getShootingWeapon, getShootingWeapons, requireWeaponShot, spendWeaponShot, updateShootingWeapon } from "./shooting.js";
import { getBaseDistance } from "./base-distance.js";
import { areBasesInContact } from "./base-contact.js";
import { getFlightAttackEffect } from "./flight.js";
import { getEffectiveMeleeProfile, getMeleeAttack, getMeleeOpponents, getMeleeShooting, getMeleeWeapons, getReverseThrow, meleeBases } from "./melee.js";
import {
  freeAttackDecision, freeAttackTypes, getFreeAttackTarget, getFreeAttackWeapons, requireFreeAttack
} from "./free-attacks.js";
import { resolveOpposedTest } from "../rules/opposed-test.js";
import { requireChargeAttack } from "./movement.js";
import { resolveTerrainRisk } from "./terrain-risk.js";
import { meleeManeuvers } from "./melee-maneuvers.js";
import { canAttackWithShield, getMeleeStanceDefenseModifiers, getStance } from "./stance-state.js";
import { finishStanceAttack, getStanceAttackWindow, prepareStanceAttack } from "./stance-reactions.js";
import { getWeaponHitEffects } from "./weapon-types.js";
import { getShieldCover } from "./shields.js";
import { getGrapple, getGrappleCover, getGrappleFreeHands } from "./grapple-state.js";
import { getAttackCover } from "./cover.js";
import { getAttackImpacts, getCalledHitLocation, getHitLocation, selectiveModifiers } from "./hit-locations.js";
import { getStrengthBonus, getWeaponDamageProfile } from "./damage-profile.js";
import { getStatusActionError, getTargetStatusEffects } from "./status-rules.js";

export const attackTypes = Object.freeze({ melee: "weaponSkill", ranged: "ballisticSkill" });
const attackActionTypes = ["attack", "physical"];

function isAttackTarget(combatant, target) {
  return target?.documentName === "Combatant" && target.id !== combatant.id && target.actor &&
    target.parent === combatant.parent && target.visible !== false;
}

export function getBasicAttackTargets(combatant) {
  return Array.from(combatant.parent?.combatants?.values() ?? []).filter(target => isAttackTarget(combatant, target));
}

export function getBasicAttackError(combatant, { delayed = false } = {}) {
  const defensive = getStance(combatant).id === "defensive";
  const attackWeapon = defensive ? [
    ...getMeleeWeapons(combatant.actor).filter(weapon => getEffectiveMeleeProfile(combatant, weapon).ready), ...getShootingWeapons(combatant.actor)
  ].find(weapon => canAttackWithShield(combatant, weapon)) : null;
  const options = { attackWeapon, grappleAllowed: true };
  const costError = delayed ? getDelayedActionSpendError(combatant, "half", attackActionTypes, options) :
    getActionSpendError(combatant, defensive ? "full" : "half", attackActionTypes, options);
  if (costError) return costError;
  if (getCurrentMovementAction(combatant)?.phase === "moving") return "AttackFinishMovement";
  if (!getBasicAttackTargets(combatant).length) return "AttackTargetRequired";
  return null;
}

function fail(key) {
  throw new Error(game.i18n.localize(`DOOMBC.CombatActions.${key}`));
}

function getBurstTargets(combatant, primary, range, allowDistantTargets) {
  const override = allowDistantTargets === true && game.user?.isGM;
  const melee = getMeleeOpponents(combatant).length ? new Set(getMeleeOpponents(combatant, { mutual: true })) : null;
  return getBasicAttackTargets(combatant).filter(target => {
    if (target === primary || getFlightAttackEffect(combatant, target, "ranged").error) return false;
    if (melee && !melee.has(target)) return false;
    const gap = getBaseDistance(primary.token, target.token);
    if (!override && (gap === null || gap > 2.000001)) return false;
    const distance = getBaseDistance(combatant.token, target.token);
    return getShootingRange(range, distance)?.band !== "outOfRange";
  });
}

function distributeBurst(hits, allocations, candidates) {
  if (allocations == null) return [];
  if (typeof allocations !== "object" || Array.isArray(allocations)) fail("BurstAllocationInvalid");
  const secondary = [];
  let assigned = 0;
  for (const [id, count] of Object.entries(allocations)) {
    if (!Number.isSafeInteger(count) || count < 0) fail("BurstAllocationInvalid");
    if (count === 0) continue;
    const target = candidates.find(target => target.id === id);
    if (!target) fail("BurstTargetUnavailable");
    secondary.push({ target, hits: count });
    assigned += count;
  }
  const primary = hits - assigned;
  if (secondary.length && (primary < 1 || secondary.some(entry => entry.hits > primary))) fail("BurstAllocationInvalid");
  return secondary;
}

// DoomBC Core, pp. 34–35. A Basic Attack and the direct fire modes each cost one AP.
async function rollAttack(combatant, {
  targetId, type, modifiers = [], inMelee = false, range, distance, delayed = false, chat = true,
  mode, weaponId, rate, allocations, allowDistantTargets, melee, freeAttackId, chargeId, chargeDistance, thrownWeaponId,
  location: calledLocation, area = false
}) {
  if (typeof type !== "string" || !Object.hasOwn(attackTypes, type)) fail("AttackTypeInvalid");
  if (typeof area !== "boolean" || (area && (type !== "ranged" || thrownWeaponId || calledLocation))) fail("HitLocationArea");
  const calledHit = calledLocation == null ? null : getCalledHitLocation(calledLocation);
  if (calledLocation != null && !calledHit) fail("HitLocationInvalid");
  const combat = combatant.parent;
  const round = combat?.round;
  const activeId = combat?.combatant?.id;
  const actor = combatant.actor;
  const withWeapon = mode && weaponId !== "" && weaponId != null;
  const weapon = withWeapon ? getShootingWeapon(actor, weaponId) : null;
  const meleeWeaponId = thrownWeaponId ?? melee?.weaponId;
  const attackWeapon = weapon ?? (meleeWeaponId && getMeleeWeapons(actor).find(item => item.id === meleeWeaponId));
  const meleeRule = melee ? meleeBases[melee.base] : null;
  const perform = async save => {
    const requireSpend = delayed ? requireDelayedActionSpend : requireActionSpend;
    const baseTypes = freeAttackId ? freeAttackTypes : [...attackActionTypes, type];
    const types = (melee?.maneuver === "stun" || melee?.location || calledHit) ? [...baseTypes, "mental"] : baseTypes;
    const validate = () => {
      if (combat?.round !== round || combat?.combatant?.id !== activeId || combatant.actor !== actor) fail("TurnChanged");
      if (!freeAttackId && !chargeId && getCurrentMovementAction(combatant)?.phase === "moving") fail("AttackFinishMovement");
      const status = getStatusActionError(actor, types);
      if (status) fail(status);
      if (!chargeId) {
        const cost = freeAttackId ? "reaction" : getStance(combatant).id === "defensive" && !delayed ? "full" : meleeRule?.cost ?? "half";
        return requireSpend(combatant, cost, types, { attackWeapon, grappleAllowed: true });
      }
    };
    validate();
    const throwRange = thrownWeaponId ? getReverseThrow(combatant, attackWeapon) : undefined;
    const opportunity = freeAttackId ? requireFreeAttack(combatant, freeAttackId, targetId) : null;
    if (opportunity && type === "ranged" && !getFreeAttackWeapons(combatant, opportunity).pistols.includes(weapon)) {
      fail("AttackWeaponUnavailable");
    }
    const shot = withWeapon ? requireWeaponShot(getShootingWeapon(actor, weaponId) === weapon ? weapon : null, mode) : null;
    const fire = shot?.fire ?? (mode ? getFireMode(mode, rate) : null);
    const grapple = getGrapple(combatant);
    const chosenTarget = combat.combatants.get(targetId);
    const coverTarget = () => {
      const cover = !area && getGrappleCover(combatant, chosenTarget);
      const selective = Boolean(melee?.location || melee?.maneuver === "stun" || calledHit);
      if (cover?.sizeDifference < 0 && selective) fail("GrappleTargetCovered");
      return !selective && cover?.sizeDifference <= 0 ? cover.partner : chosenTarget;
    };
    const target = coverTarget();
    if (!isAttackTarget(combatant, target)) fail("AttackTargetRequired");
    const targetActor = target.actor;
    const strikeTarget = opportunity ? getFreeAttackTarget(combatant, opportunity) : target;
    const charge = chargeId ? requireChargeAttack(combatant, chargeId, target, chargeDistance) : null;
    const meleeDetails = melee ? getMeleeAttack(combatant, strikeTarget, melee, charge?.contact ?? combatant.token) : null;
    const rangedDamage = type === "ranged" && getWeaponDamageProfile(attackWeapon, thrownWeaponId ? "meleeProfile" : "shooting");
    const aimedLocation = meleeDetails?.calledLocation ?? calledLocation;
    if (grapple) {
      const grip = meleeDetails?.grip;
      const hands = grip === "twoHands" ? 2 : ["leg", "head", "tail"].includes(grip) ? 0 : 1;
      if (getGrappleFreeHands(combatant, grapple) < hands || melee?.maneuver === "grapple") fail("GrapplePhysicalAction");
      if (grapple.holding && target === grapple.opponent && !(type === "ranged" ? shot?.pistol && mode === "single" :
          melee?.base === "standard" && meleeDetails?.length <= 1)) fail("GrappleAttackLimited");
    }
    if (["palisade", "brace"].includes(opportunity?.stance) &&
        (melee?.weaponId !== getStance(combatant).weaponId ||
         (opportunity.stance === "palisade" && meleeDetails?.length <= opportunity.opposingLength))) fail("StanceWeapon");
    const maneuver = melee?.maneuver;
    const rule = maneuver ? meleeManeuvers[maneuver] : null;
    const trip = rule?.opposed === true;
    if (charge?.action.kind === "jump" && !await resolveTerrainRisk(combatant, charge.action, charge.action.traversal.runUpTerrain, save)) {
      return null;
    }
    const shootingState = () => opportunity || grapple?.opponent === target ? { inMelee: true } :
      grapple?.holding ? { inMelee } : getMeleeShooting(combatant, target, inMelee);
    const shooting = type === "ranged" ? shootingState() : null;
    const baseModifier = charge ? 20 : meleeRule?.modifier ?? 0;
    const adjustments = [opportunity ? 0 : fire?.modifier, baseModifier, rule?.modifier, meleeDetails?.contactModifier,
      meleeDetails?.lengthModifier, meleeDetails?.wsModifier, meleeDetails?.maneuverBonus, meleeDetails?.typeModifier,
      meleeDetails?.calledModifier ?? selectiveModifiers[calledLocation],
      throwRange ? -10 : 0, shooting?.intoMelee ? -20 : 0].filter(Boolean);
    const amounts = Array.isArray(modifiers) ? [...adjustments, ...modifiers] : modifiers;
    const shotRange = throwRange ?? shot?.range ?? range;
    const accurate = rangedDamage?.accurate && mode === "single" && getAimBonus(combatant);
    const vaultTest = opportunity?.vault?.test;
    const details = trip ? null : vaultTest ? getBasicTestDetails(actor, { characteristic: "weaponSkill", context: "attack" }) : getBasicTestDetails(actor, {
      characteristic: attackTypes[type], modifiers: amounts, combatant,
      attack: { target: strikeTarget, type, useAim: true, range: shotRange, distance, inMelee: shooting?.inMelee,
        ...(calledHit && { location: calledHit.location }),
        ...(charge && { aimBonus: charge.action.aimBonus ?? 0 }), ...(accurate && { aimBonus: accurate * 2 }) }
    });
    if (trip && (!Array.isArray(modifiers) || modifiers.some(modifier => !Number.isSafeInteger(modifier)))) fail("ManeuverModifiers");
    const contestModifiers = trip ? [
      baseModifier, meleeDetails?.maneuverBonus, charge ? charge.action.aimBonus ?? 0 : getAimBonus(combatant),
      ...getMeleeStanceDefenseModifiers(strikeTarget), ...modifiers
    ].filter(Boolean) : null;
    const stance = opportunity?.stance ? null : prepareStanceAttack(combatant, target, {
      type, length: meleeDetails?.length ?? null,
      options: { targetId, type, modifiers, inMelee, range, distance, delayed, chat, mode, weaponId, rate,
        ...(typeof allocations !== "function" && { allocations }), allowDistantTargets, melee, freeAttackId, chargeId, chargeDistance, thrownWeaponId,
        ...(calledHit && { location: calledLocation }), ...(area && { area }) }
    });
    if (stance?.waiting) {
      if (stance.fresh) await save({ stanceAttack: stance.window });
      return { pendingStance: true };
    }
    let test = trip ? null : opportunity?.vault?.opponent?.test ?? await rollPreparedBasicTest(details);
    if (vaultTest) {
      const hit = opportunity.vault.opponent?.hit ?? resolveOpposedTest(vaultTest, test).winner === "defender";
      test = { ...test, success: hit, critical: null, successes: hit ? Math.max(1, test.successes) : 0,
        failures: hit ? 0 : Math.max(1, test.failures) };
    }
    const hits = test?.success ? Math.min(fire?.hitCap ?? 1, Math.ceil(test.successes / (fire?.successesPerHit ?? 1))) : 0;
    const locationRoll = hits && test.automaticHit && !aimedLocation && !area ? (await new Roll("1d100").evaluate()).total : test?.roll;
    const locationOptions = { roll: locationRoll, calledLocation: aimedLocation, torsoOnly: area };
    const location = getAttackImpacts(Math.min(1, hits), locationOptions)[0]?.location;
    const weaponEffects = hits && meleeDetails?.weaponType ? getWeaponHitEffects(
      { type: meleeDetails.weaponType, variant: meleeDetails.variant }, {
        calledLocation: meleeDetails.calledLocation, location, successes: test.successes,
        vulnerable: isProne(target.actor) || melee?.targetAgainstWall === true, maneuver
      }
    ) : {};
    if (hits && opportunity?.stance === "brace") Object.assign(weaponEffects, { extraDice: "1d10", higherTargetToughnessBonus: true });
    if (hits && accurate && test.successes >= 3) weaponEffects.accurateDice = test.successes >= 5 ? 2 : 1;
    let selfHit;
    if (test?.critical === "failure" && ["flail", "whip"].includes(meleeDetails?.weaponType)) {
      const roll = await new Roll("1d100").evaluate();
      selfHit = { location: getHitLocation(roll.total), ...(meleeDetails.weaponType === "whip" && { noStrengthBonus: true, snare: 0 }) };
    }
    const burst = Boolean(fire?.rateKey);
    const candidates = () => getBurstTargets(combatant, target, shotRange, allowDistantTargets);
    const choose = typeof allocations === "function" && burst && hits > 1 ? candidates() : [];
    const requested = typeof allocations === "function" ?
      (choose.length ? await allocations({ hits, targets: choose }) : null) : allocations;
    const assigned = burst && hits ? distributeBurst(hits, requested, requested ? candidates() : []) : [];
    const makeHit = () => ({
      id: foundry.utils.randomID(), combatId: combat.id, attackerId: combatant.id, round, activeId,
      ...(opportunity && { freeAttackId })
    });
    const hit = hits || trip ? makeHit() : null;
    const publicResponse = opportunity?.stance && chat && ["public", "ic"].includes(game.settings.get("core", "messageMode"));
    const meleeTargets = shooting?.inMelee ? new Set(getMeleeOpponents(combatant, { mutual: true })) : null;
    const origin = charge?.contact ?? combatant.token;
    const protect = (defender, impacts) => attachHitProtection(defender, origin, impacts, { ranged: type === "ranged", area });
    const primaryHits = hits - assigned.reduce((total, entry) => total + entry.hits, 0);
    const impacts = protect(strikeTarget, getAttackImpacts(primaryHits, locationOptions));
    const firstImpact = impacts[0];
    const secondaryHits = assigned.map(({ target: secondary, hits }) => {
      const secondaryInMelee = meleeTargets && (meleeTargets.has(secondary) || areBasesInContact(combatant.token, secondary.token));
      const { damageMultiplier } = getTargetStatusEffects(secondary.actor, {
        type, inMelee: Boolean(secondaryInMelee), distance: getBaseDistance(combatant.token, secondary.token)
      });
      return { targetId: secondary.id, targetName: secondary.name || secondary.actor.name, hits, location: "torso", hit: makeHit(),
        impacts: protect(secondary, getAttackImpacts(hits, { torsoOnly: true })), ...(rangedDamage && { damage: rangedDamage }),
        ...(secondaryInMelee && { inMelee: true }), ...(damageMultiplier && { damageMultiplier }) };
    });
    const commit = () => {
      const changes = validate();
      if (throwRange && getReverseThrow(combatant, getMeleeWeapons(actor).find(item => item.id === thrownWeaponId)) !== throwRange) {
        fail("AttackWeaponUnavailable");
      }
      if (combat.combatants.get(targetId) !== chosenTarget || coverTarget() !== target ||
          !isAttackTarget(combatant, target) || target.actor !== targetActor) {
        fail("AttackTargetRequired");
      }
      const currentOpportunity = opportunity ? requireFreeAttack(combatant, freeAttackId, targetId) : null;
      const currentCharge = charge ? requireChargeAttack(combatant, chargeId, target, chargeDistance) : null;
      if (currentCharge && currentCharge.travelled !== charge.travelled) fail("ChargeDistance");
      if (currentOpportunity && type === "ranged" &&
          !getFreeAttackWeapons(combatant, currentOpportunity, { checkAmmo: false }).pistols.includes(weapon)) {
        fail("AttackWeaponUnavailable");
      }
      if (weapon && getShootingWeapon(actor, weaponId) !== weapon) fail("AttackWeaponUnavailable");
      if (assigned.length) {
        const stillAvailable = candidates();
        if (assigned.some(entry => !stillAvailable.includes(entry.target))) fail("BurstTargetUnavailable");
      }
      if (melee) {
        const current = getMeleeAttack(combatant, currentOpportunity ? getFreeAttackTarget(combatant, currentOpportunity) : target,
          melee, currentCharge?.contact ?? combatant.token);
        if (JSON.stringify(current) !== JSON.stringify(meleeDetails)) {
          fail("AttackWeaponUnavailable");
        }
      }
      if (shooting && !opportunity) {
        const current = shootingState();
        if (current.inMelee !== shooting.inMelee || current.intoMelee !== shooting.intoMelee) fail("AttackTargetRequired");
      }
      return save({ ...changes, ...(meleeRule?.guard && { meleeGuard: meleeRule.guard }),
        ...(opportunity && freeAttackDecision(combatant, freeAttackId, { used: true, hitId: publicResponse ? hit?.id : null })),
        ...currentCharge?.changes,
        ...(type === "melee" && activeId === combatant.id && { meleeAttackRound: getActionEconomy(combatant).round }),
        ...finishStanceAttack(combatant, stance?.window) });
    };
    let shotResult;
    if (shot) shotResult = await spendWeaponShot(weapon, mode, shot, commit);
    else await commit();
    const strayHits = shooting?.intoMelee ? (burst ? Math.floor((fire.hitCap - hits) / 2) :
      (!hits && test.failures <= 2 ? 1 : 0)) : 0;
    const stanceEvasion = type === "melee" && getStance(combatant).id === "aggressive" ? -10 : 0;
    return {
      ...test, ...(firstImpact?.targetCover && { targetCover: firstImpact.targetCover }),
      ...(area && test?.targetCover && { targetCover: undefined }), attack: {
        type, targetId: target.id, targetName: target.name || targetActor.name,
        ...(target !== chosenTarget && { grappleRedirectedFrom: chosenTarget.name || chosenTarget.actor.name }),
        hits: primaryHits,
        evasionPenalty: (test?.critical === "success" ? -30 : 0) + stanceEvasion + (meleeDetails?.chargeEvasionBonus ?? 0), ...(hit && { hit }),
        ...(stanceEvasion && { stanceEvasion }),
        ...(maneuver && maneuver !== "ordinary" && { maneuver }),
        ...(trip && { contestModifiers }),
        ...(aimedLocation && { calledLocation: aimedLocation }),
        ...(area && { area }),
        ...(hits > 0 && { attackSuccesses: test.successes }),
        ...(test?.damageMultiplier && { damageMultiplier: test.damageMultiplier }),
        ...(hits > 0 && (type === "melee" || thrownWeaponId) && { strengthBonus: getStrengthBonus(actor) }),
        ...(location && { location }),
        ...(impacts.length > 0 && { impacts }),
        ...(firstImpact?.shieldCover && { shieldCover: firstImpact.shieldCover }),
        ...(selfHit && { selfHit }),
        ...(meleeDetails?.weaponType && { weaponType: meleeDetails.weaponType, variant: meleeDetails.variant }),
        ...(meleeDetails?.unarmed && { unarmed: meleeDetails.unarmed }),
        ...((rangedDamage || rule?.damage || meleeDetails?.damage || Object.keys(weaponEffects).length) && { damage: {
          ...rangedDamage, ...meleeDetails?.damage, ...rule?.damage, ...weaponEffects,
          ...(weaponEffects.flatAdjustment && meleeDetails?.damage?.flatAdjustment && {
            flatAdjustment: weaponEffects.flatAdjustment + meleeDetails.damage.flatAdjustment
          }), ...(weaponEffects.fellingIncrease && meleeDetails?.damage?.felling > 0 && {
            felling: meleeDetails.damage.felling + weaponEffects.fellingIncrease
          }), ...(weaponEffects.concussiveIncrease && Number.isSafeInteger(meleeDetails?.damage?.concussive) && {
            concussive: meleeDetails.damage.concussive + weaponEffects.concussiveIncrease
          })
        } }),
        ...(throwRange && { thrown: { weaponName: attackWeapon.name, grip: "reverse", range: throwRange } }),
        ...(rule?.parryPenalty && { parryPenalty: rule.parryPenalty }),
        ...(shooting?.inMelee && { inMelee: true }), ...(shooting?.intoMelee && { intoMelee: true }),
        ...(opportunity && { freeAttack: true, ...(opportunity.vault?.test && { vault: true }) }),
        ...(charge && { charge: { distance: charge.travelled, jump: charge.action.kind === "jump" } }),
        ...(strayHits && { strayHits }), ...(meleeDetails && { melee: { ...meleeDetails, base: melee.base } }),
        ...(fire && { shot: mode === "single" ? shotResult ?? {} : { ...shotResult, mode, rounds: fire.rounds } }),
        ...(fire?.wide && { dodgePenalty: -20 }), ...(rule?.dodgePenalty && { dodgePenalty: rule.dodgePenalty }),
        ...(secondaryHits.length && { secondaryHits })
      }
    };
  };
  const result = await updateActionEconomy(combatant, save =>
    weapon ? updateShootingWeapon(weapon, () => perform(save)) : perform(save));
  if (chat && result && !result.pendingStance) await tryPostTestResult(actor, result);
  return result;
}

function attachHitProtection(defender, origin, impacts, { ranged, area }) {
  if (area) return impacts;
  const protection = new Map();
  return impacts.map(impact => {
    if (!protection.has(impact.location)) {
      const shieldCover = getShieldCover(defender, origin, impact.location);
      const targetCover = ranged ? getAttackCover(defender, origin, { location: impact.location }) : null;
      protection.set(impact.location, { ...(shieldCover && { shieldCover }), ...(targetCover && { targetCover }) });
    }
    return { ...impact, ...protection.get(impact.location) };
  });
}

export async function resumeStanceAttack(combatant, { allocateBurst } = {}) {
  const window = getStanceAttackWindow(combatant);
  if (!combatant.isOwner || !window) fail("StanceAttackPending");
  const allocations = Object.hasOwn(window.options, "allocations") ? window.options.allocations : allocateBurst;
  return rollAttack(combatant, { ...window.options, allocations });
}

export function rollBasicAttack(combatant, options = {}) {
  return rollAttack(combatant, { ...options, mode: undefined, melee: undefined, freeAttackId: undefined, chargeId: undefined, thrownWeaponId: undefined });
}

export function rollShot(combatant, { mode = "single", ...options } = {}) {
  if (typeof mode !== "string" || !mode) return Promise.reject(new Error(game.i18n.localize("DOOMBC.Shooting.FireModeInvalid")));
  return rollAttack(combatant, { ...options, mode, type: "ranged", melee: undefined, freeAttackId: undefined, chargeId: undefined, thrownWeaponId: undefined });
}

export function rollSingleShot(combatant, options = {}) {
  return rollShot(combatant, { ...options, mode: "single" });
}

export async function rollMeleeAttack(combatant, {
  base = "standard", weaponId, minRange, maxRange, length, maneuver = "ordinary", location, rapierPrecision, targetAgainstWall, ...options
} = {}) {
  if (typeof base !== "string" || !Object.hasOwn(meleeBases, base)) fail("MeleeBaseInvalid");
  return rollAttack(combatant, { ...options, type: "melee", mode: undefined, freeAttackId: undefined, chargeId: undefined, thrownWeaponId: undefined,
    melee: { base, weaponId, minRange, maxRange, length, maneuver, location, rapierPrecision, targetAgainstWall } });
}

export async function rollReverseThrow(combatant, { weaponId, targetId, distance, modifiers, delayed, chat, location } = {}) {
  if (typeof weaponId !== "string" || !weaponId) fail("AttackWeaponUnavailable");
  return rollAttack(combatant, { type: "ranged", thrownWeaponId: weaponId, targetId, distance, modifiers, delayed, chat, location });
}

export async function rollChargeAttack(combatant, {
  movementId, targetId, weaponId, length, distance, modifiers, chat, maneuver = "ordinary", location, rapierPrecision, targetAgainstWall
} = {}) {
  if (typeof movementId !== "string" || !movementId) fail("ChargeUnavailable");
  return rollAttack(combatant, {
    type: "melee", targetId, chargeId: movementId, chargeDistance: distance, modifiers, chat,
    melee: { base: "charge", weaponId, minRange: length, length, maneuver, location, rapierPrecision, targetAgainstWall }
  });
}

export async function rollFreeAttack(combatant, {
  opportunityId, targetId, weaponId, pistol = false, length, modifiers, chat, maneuver = "ordinary", location, rapierPrecision, targetAgainstWall
} = {}) {
  if (typeof opportunityId !== "string" || !opportunityId) fail("AttackTargetRequired");
  if (pistol && maneuver !== "ordinary") fail("ManeuverPistol");
  return rollAttack(combatant, {
    targetId, freeAttackId: opportunityId, modifiers, chat, ...(pistol ?
      { type: "ranged", mode: "single", weaponId, location } :
      { type: "melee", melee: { base: "free", weaponId, minRange: length, length, maneuver, location, rapierPrecision, targetAgainstWall } })
  });
}
