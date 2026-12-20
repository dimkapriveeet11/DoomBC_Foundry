import { getActionSpendError, getMeleeGuard, requireActionSpend, updateActionEconomy } from "./action-economy.js";
import { getBasicTestDetails, rollPreparedBasicTest } from "../rules/basic-test.js";
import { tryPostTestResult } from "../chat/test-chat.js";
import { getActorSize } from "../character/traits.js";
import { findSkill } from "../character/talent-prerequisites.js";
import { resolveOpposedTest } from "../rules/opposed-test.js";
import { changePosture } from "./posture-state.js";
import { getEffectiveMeleeProfile, getMeleeWeapons } from "./melee.js";
import { getUnarmedProfile } from "./weapon-types.js";
import { getDeepContact } from "./deep-contact-state.js";
import { getGrapple, getGrappleFreeHands, getGrapplePressure, grappleChanges, grappleControllerDisabled } from "./grapple-state.js";
import { readHitImpacts } from "./hit-locations.js";

const evasionTypes = ["physical", "reaction", "evasion"];
const dodgeTypes = [...evasionTypes, "movement"];
const parryTypes = [...evasionTypes, "melee"];
const flag = "attackHit";
export const parryBalanceModifiers = Object.freeze({ [-2]: null, [-1]: -10, 0: 0, 1: 10, 2: 15 });

function isCurrentTurn(combat, record) {
  return record && combat?.started && combat.round === record.round && combat.combatant?.id === record.activeId;
}

function getResponses(combatant) {
  const responses = combatant.getFlag("doombc", "actionEconomy")?.hitResponses;
  return isCurrentTurn(combatant.parent, responses) ? responses.entries ?? [] : [];
}

export function getAttackHitResponse(combatant, hitId) {
  return getResponses(combatant).find(response => response.id === hitId) ?? null;
}

export function getCurrentAttackHits(combat) {
  const hits = new Map();
  if (!combat?.started) return hits;
  for (const message of game.messages ?? []) {
    if (!message.isContentVisible) continue;
    const primary = message.getFlag("doombc", flag);
    if (!primary || primary.combatId !== combat.id || !isCurrentTurn(combat, primary)) continue;
    const attacker = combat.combatants.get(primary.attackerId);
    if (!attacker || !message.author || !attacker.testUserPermission(message.author, "OWNER")) continue;
    const secondary = message.getFlag("doombc", "secondaryAttackHits");
    for (const hit of [primary, ...(Array.isArray(secondary) ? secondary : [])]) {
      if (!hit?.id || hit.attackerId !== primary.attackerId || hit.combatId !== combat.id || !isCurrentTurn(combat, hit) ||
          !Number.isSafeInteger(hit.hits) || (hit.maneuver === "trip" ? hit.hits !== 0 : hit.hits < 1) ||
          (hit.type !== "melee" && hit.type !== "ranged") ||
          ![hit.evasionPenalty, hit.dodgePenalty ?? 0, hit.parryPenalty ?? 0].every(Number.isSafeInteger)) continue;
      if (!hits.has(hit.id)) hits.set(hit.id, { ...hit, message });
    }
  }
  return hits;
}

export function getIncomingHits(combatant, hits = getCurrentAttackHits(combatant.parent)) {
  if (!combatant.isOwner) return [];
  const responses = getResponses(combatant);
  return Array.from(hits.values())
    .filter(hit => hit.targetId === combatant.id)
    .map(({ message, ...hit }) => {
      const response = responses.find(entry => entry.id === hit.id);
      return { ...hit, impacts: readHitImpacts(hit), response: response ? { ...response } : null };
    });
}

function requireCurrentHit(combatant, id) {
  if (!combatant.isOwner) fail("Permission");
  const hit = getCurrentAttackHits(combatant.parent).get(id);
  if (hit?.targetId !== combatant.id) fail("HitUnavailable");
  return hit;
}

function requireHit(combatant, id) {
  const hit = requireCurrentHit(combatant, id);
  if (hit.maneuver === "trip" || getResponses(combatant).some(response => response.id === id)) fail("HitUnavailable");
  return hit;
}

function fail(key, values) {
  const label = `DOOMBC.CombatActions.${key}`;
  throw new Error(values ? game.i18n.format(label, values) : game.i18n.localize(label));
}

function evasionOptions(hit) {
  return { meleeEvasion: hit?.type === "melee" || hit?.inMelee === true };
}

export function getDodgeError(combatant, hit) {
  return getActionSpendError(combatant, "reaction", dodgeTypes, { ...evasionOptions(hit), dodge: true });
}

// DoomBC Core, p. 33. Relative Size sets a minimum training rank, not a test penalty.
function getParryRestriction(combatant, hit) {
  if (hit.type !== "melee" && !(hit.type === "ranged" && hit.inMelee === true)) return { key: "ParryMeleeOnly" };
  const attacker = combatant.parent.combatants.get(hit.attackerId)?.actor;
  if (!attacker || !combatant.actor) return { key: "HitUnavailable" };
  const difference = getActorSize(attacker) - getActorSize(combatant.actor);
  if (difference >= 4) return { key: "ParrySizeBlocked" };
  const rank = difference * 10;
  if (rank > 0 && (findSkill(combatant.actor, "parry")?.system.advance ?? 0) < rank) {
    return { key: "ParryRankRequired", values: { rank } };
  }
  return null;
}

export function getParryError(combatant, hit) {
  const restriction = getParryRestriction(combatant, hit);
  if (restriction) return restriction;
  if (getGrapple(combatant) && !getGrappleFreeHands(combatant)) return { key: "GrapplePhysicalAction" };
  const key = getActionSpendError(combatant, "reaction", parryTypes, { ...evasionOptions(hit), grappleAllowed: true });
  return key ? { key } : null;
}

function requireParry(combatant, hit, balance) {
  const restriction = getParryRestriction(combatant, hit);
  if (restriction) fail(restriction.key, restriction.values);
  if (!Number.isInteger(balance) || !Object.hasOwn(parryBalanceModifiers, balance)) fail("ParryBalanceInvalid");
  if (parryBalanceModifiers[balance] === null) fail("ParryBalanceBlocked");
}

function getParryWeapon(combatant, id) {
  if (!id) return null;
  if (id === "unarmed:fist") return getUnarmedProfile(combatant.actor, "fist");
  const weapon = getMeleeWeapons(combatant.actor).find(item => item.id === id);
  if (!weapon?.isOwner) fail("ParryWeaponUnavailable");
  const profile = getEffectiveMeleeProfile(combatant, weapon);
  if (!profile.ready) fail("ParryWeaponUnavailable");
  return profile;
}

function recordResponse(combatant, hit, response) {
  const previous = getResponses(combatant).filter(entry => entry.id !== response.id);
  return { hitResponses: { round: hit.round, activeId: hit.activeId, entries: [...previous, response] } };
}

export function acceptHit(combatant, id) {
  return updateActionEconomy(combatant, async save => {
    const hit = requireHit(combatant, id);
    const impacts = readHitImpacts(hit);
    const response = { id, outcome: "accepted", avoided: 0, remaining: hit.hits,
      ...(impacts.length > 0 && { remainingImpacts: impacts }) };
    await save(recordResponse(combatant, hit, response));
    return response;
  });
}

async function getRemainingImpacts(impacts, count, selection) {
  if (!impacts.length || !count) return impacts;
  if (count === impacts.length) return [];
  const selected = typeof selection === "function" ? await selection({ impacts: structuredClone(impacts), count }) : selection;
  if (selected == null) return impacts.slice(count);
  if (!Array.isArray(selected) || selected.length !== count || new Set(selected).size !== count ||
      selected.some(index => !Number.isInteger(index) || index < 0 || index >= impacts.length)) fail("HitLocationEvasionChoice");
  return impacts.filter((_, index) => !selected.includes(index));
}

// DoomBC Core, pp. 33–34. Evasion spends one Reaction and avoids one hit per Success.
async function rollEvasion(combatant, id, skill, { balance, weaponId, modifiers = [], reroll = "ask", chat = true, avoidImpacts } = {}) {
  const actor = combatant.actor;
  const parry = skill === "parry";
  const types = parry ? parryTypes : dodgeTypes;
  const { result, sourceMessage } = await updateActionEconomy(combatant, async save => {
    const hit = requireHit(combatant, id);
    const weapon = parry ? getParryWeapon(combatant, weaponId) : null;
    const actualBalance = weapon?.balance ?? balance;
    if (parry && getGrapple(combatant) && getGrappleFreeHands(combatant) < (weapon?.grip === "twoHands" ? 2 : 1)) fail("GrapplePhysicalAction");
    if (parry) requireParry(combatant, hit, actualBalance);
    const grappleOptions = { dodge: !parry, grappleAllowed: parry };
    requireActionSpend(combatant, "reaction", types, { ...evasionOptions(hit), ...grappleOptions });
    const unarmedHit = hit.unarmed || hit.weaponType === "fist";
    const armoredFist = weapon?.variant === "armoredFist" &&
      (hit.damage?.damageType === "R" || (weapon.powerField && hit.damage?.damageType === "E"));
    const match = parry && weapon && hit.type === "melee" ?
      (weapon.type !== "fist" && unarmedHit ? 20 : weapon.type === "fist" && !armoredFist && hit.weaponType && !unarmedHit ? -20 : 0) : 0;
    const adjustments = [hit.evasionPenalty, parry ? parryBalanceModifiers[actualBalance] : 0, weapon?.ws ?? 0, match,
      (parry ? hit.parryPenalty : hit.dodgePenalty) ?? 0,
      getMeleeGuard(combatant) === "cautious" ? 10 : 0, getGrapplePressure(combatant)]
      .filter(value => value !== 0);
    const amounts = Array.isArray(modifiers) ? [...modifiers, ...adjustments] : modifiers;
    const details = getBasicTestDetails(actor, { skill, combatant, context: "evasion", modifiers: amounts, reroll });
    const test = await rollPreparedBasicTest(details);
    const avoided = Math.min(hit.hits, test.successes);
    const impacts = readHitImpacts(hit);
    const remainingImpacts = await getRemainingImpacts(impacts, avoided, avoidImpacts);
    const current = requireHit(combatant, id);
    if (combatant.actor !== actor || current.message !== hit.message || current.hits !== hit.hits ||
        current.evasionPenalty !== hit.evasionPenalty || current.type !== hit.type ||
        current.inMelee !== hit.inMelee || current.dodgePenalty !== hit.dodgePenalty || current.parryPenalty !== hit.parryPenalty ||
        current.maneuver !== hit.maneuver || JSON.stringify(readHitImpacts(current)) !== JSON.stringify(impacts)) fail("HitUnavailable");
    if (parry) {
      if (JSON.stringify(getParryWeapon(combatant, weaponId)) !== JSON.stringify(weapon)) fail("ParryWeaponUnavailable");
      requireParry(combatant, current, actualBalance);
    }
    const changes = requireActionSpend(combatant, "reaction", types, { ...evasionOptions(current), ...grappleOptions });
    const remaining = hit.hits - avoided;
    const outcome = avoided === 0 ? "failed" : remaining ? "partial" : parry ? "parried" : "dodged";
    const response = { id, outcome, avoided, remaining, ...(impacts.length > 0 && { remainingImpacts }),
      ...(parry && { method: "parry", balance: actualBalance }),
      ...(weapon?.grip && { grip: weapon.grip }), ...(match === 20 && test.successes > avoided + 1 && { unarmedRiposte: true }) };
    await save({ ...changes, ...recordResponse(combatant, hit, response) });
    return { result: { ...test, evasion: { ...response, type: hit.type } }, sourceMessage: hit.message };
  });
  if (chat) await tryPostTestResult(actor, result, { sourceMessage });
  return result;
}

export function getWeaponTrips(combatant, hits = getCurrentAttackHits(combatant.parent)) {
  if (!combatant.isOwner || getActionSpendError(combatant, "reaction", ["physical", "melee", "reaction"])) return [];
  const consumed = combatant.getFlag("doombc", "actionEconomy")?.weaponTrips;
  return [...hits.values()].filter(hit => {
    if (hit.attackerId !== combatant.id || !hit.damage?.tripAfterHit ||
        (isCurrentTurn(combatant.parent, consumed) && consumed.ids.includes(hit.id))) return false;
    const target = combatant.parent.combatants.get(hit.targetId);
    return target?.actor && !target.isDefeated && getActorSize(target.actor) - getActorSize(combatant.actor) < 2 &&
      Boolean(getResponses(target).find(response => response.id === hit.id)?.remaining);
  });
}

export async function rollWeaponTrip(combatant, hitId) {
  const { result, message } = await updateActionEconomy(combatant, async save => {
    const hit = getWeaponTrips(combatant).find(entry => entry.id === hitId);
    if (!hit) fail("ManeuverContestUnavailable");
    const target = combatant.parent.combatants.get(hit.targetId);
    const changes = requireActionSpend(combatant, "reaction", ["physical", "melee", "reaction"]);
    const { round, activeId, combatId } = hit;
    const previous = combatant.getFlag("doombc", "actionEconomy")?.weaponTrips;
    const ids = isCurrentTurn(combatant.parent, previous) ? previous.ids : [];
    await save({ ...changes, weaponTrips: { round, activeId, ids: [...ids, hitId] } });
    const attack = {
      type: "melee", maneuver: "trip", hits: 0, evasionPenalty: 0, contestModifiers: [],
      targetName: target.name || target.actor.name, targetId: target.id,
      hit: { id: foundry.utils.randomID(), attackerId: combatant.id, round, activeId, combatId }
    };
    return { result: { attack }, message: hit.message };
  });
  await tryPostTestResult(combatant.actor, result, { sourceMessage: message });
  return result;
}

export function rollDodge(combatant, id, options) {
  return rollEvasion(combatant, id, "dodge", options);
}

export function rollParry(combatant, id, options = {}) {
  return rollEvasion(combatant, id, "parry", { balance: 0, ...options });
}

function requireMeleeContest(combatant, id, skill) {
  const hit = requireCurrentHit(combatant, id);
  const response = getResponses(combatant).find(entry => entry.id === id);
  const trip = hit.maneuver === "trip";
  if (!combatant.actor?.isOwner || hit.type !== "melee" ||
      (trip ? response : hit.maneuver !== "grapple" || !response?.remaining || response.contest)) fail("ManeuverContestUnavailable");
  if (skill !== "athletics" && !(trip && skill === "acrobatics")) fail("ManeuverContestSkill");
  const attacker = combatant.parent.combatants.get(hit.attackerId);
  if (!attacker?.actor || attacker.isDefeated || combatant.isDefeated) fail("HitUnavailable");
  if (!trip && (getGrapple(combatant) || getGrapple(attacker) || grappleControllerDisabled(attacker) ||
      getDeepContact(combatant.token) || getDeepContact(attacker.token))) fail("GrappleUnavailable");
  const difference = getActorSize(combatant.actor) - getActorSize(attacker.actor);
  if (difference >= 2) throw new Error(game.i18n.localize("DOOMBC.Maneuver.Error.Size"));
  return { hit, response, trip, attacker, difference };
}

// DoomBC Core, p. 38. The target chooses Trip's defense. Grapple contests an unavoided hit.
export async function rollMeleeContest(combatant, id, { skill = "athletics", chat = true } = {}) {
  const defender = combatant.actor;
  const { result, attacker, sourceMessage } = await updateActionEconomy(combatant, async save => {
    const { hit, response, trip, attacker, difference } = requireMeleeContest(combatant, id, skill);
    const modifiers = trip ? [...(hit.contestModifiers ?? []), -Math.max(0, difference) * 10].filter(Boolean) : [];
    const offense = await rollPreparedBasicTest(getBasicTestDetails(attacker.actor, {
      skill: "athletics", combatant: attacker, modifiers, context: "attack"
    }));
    const defense = await rollPreparedBasicTest(getBasicTestDetails(defender, {
      skill, combatant, modifiers: trip && difference < 0 ? [difference * 10] : [], context: "attack"
    }));
    const current = requireMeleeContest(combatant, id, skill);
    if (current.hit.message !== hit.message || current.attacker !== attacker || current.difference !== difference ||
        defender !== combatant.actor) fail("ManeuverContestUnavailable");
    const result = resolveOpposedTest(offense, defense);
    const won = result.winner === "attacker";
    const contest = { maneuver: hit.maneuver, won, ...(trip && won && result.successes >= 5 && { impact: true }) };
    const record = { ...(response ?? { id, outcome: "contest", avoided: 0, remaining: 0 }), contest };
    const changes = { ...recordResponse(combatant, hit, record), ...(!trip && won && grappleChanges(combatant, {
      id: hit.id, controllerId: attacker.id, subjectId: combatant.id, revision: 0, hands: 1
    })) };
    if (trip && won) await changePosture(combatant, save, true, changes, { duringTurn: false });
    else await save(changes);
    return { result: { ...result, maneuverResult: contest }, attacker, sourceMessage: hit.message };
  });
  if (chat) await tryPostTestResult(attacker.actor, result, { opponent: defender, sourceMessage });
  return result;
}

export function refreshAttackHitTracker(message) {
  const combat = ui.combat?.viewed;
  const hit = message.getFlag("doombc", flag);
  if (hit?.combatId === combat?.id && isCurrentTurn(combat, hit)) ui.combat.render();
}
