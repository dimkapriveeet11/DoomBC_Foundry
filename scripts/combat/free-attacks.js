import {
  getActionEconomy, getActionSpendError, getCurrentMovementAction, getStandResult, getVaultResults,
  isDisengaging, isRunning, updateActionEconomy
} from "./action-economy.js";
import { areBasesInContact, getBaseContactOnSegment, tokenAtPosition } from "./base-contact.js";
import { getDeepContactLink } from "./deep-contact-state.js";
import { getEffectiveMeleeProfile, getMeleeAttack, getMeleeWeapons, areMeleeEnemies, isMeleeArmed, threatensInMelee } from "./melee.js";
import { getShootingWeapons, getShootingDetails, isReadyPistol } from "./shooting.js";
import { getIncomingHits } from "./evasion.js";
import { getBasicTestDetails, rollPreparedBasicTest } from "../rules/basic-test.js";
import { getStanceFreeAttackEntries } from "./stance-reactions.js";
import { getStance } from "./stance-state.js";

const scope = "doombc";
export const freeAttackTypes = ["attack", "physical", "melee", "reaction"];

function fail(key) {
  throw new Error(game.i18n.localize(`DOOMBC.FreeAttack.${key}`));
}

function currentWindow(combat, window) {
  return combat?.started && window?.round === combat.round && window.activeId === combat.combatant?.id;
}

function availableCombatant(combatant) {
  return combatant?.actor && !combatant.isDefeated && !combatant.actor.statuses?.has("dead") &&
    !combatant.actor.statuses?.has("unconscious");
}

function canReact(combatant) {
  const { round, reactions } = getActionEconomy(combatant);
  return availableCombatant(combatant) && reactions > 0 && round <= combatant.parent?.round &&
    !isRunning(combatant) && combatant.getFlag(scope, "actionEconomy")?.freeAttackRound !== round;
}

function positionData({ x, y, elevation, level, width, height, shape, depth }) {
  return { x, y, elevation, level, width, height, shape, depth };
}

// DoomBC Core, pp. 31–32 and 37. Measure the path that Foundry committed, including a pass that begins and ends apart.
export function getFreeAttackDepartures(combatant, movement) {
  const token = combatant.token;
  const points = [movement.origin, ...movement.passed.waypoints];
  const departures = [];
  for (const opponent of combatant.parent.combatants.values()) {
    const link = getDeepContactLink(opponent.token);
    if (!canReact(opponent) || !areMeleeEnemies(opponent.token, token) || link?.controllerId && link.controllerId === token.id) continue;
    for (let index = 1; index < points.length; index++) {
      const start = points[index - 1];
      const end = points[index];
      if (end.action === "displace" || globalThis.CONFIG?.Token?.movement?.actions[end.action]?.teleport) continue;
      const threatens = point => threatensInMelee(opponent, { token: tokenAtPosition(token, positionData(point)) });
      if (threatens(end)) continue;
      const position = threatens(start) ? start : getBaseContactOnSegment(token, opponent.token, start, end);
      if (!position || !threatens(position)) continue;
      departures.push({ attackerId: opponent.id, position: positionData(position) });
      break;
    }
  }
  return departures;
}

export function recordFreeAttackMovement(token, movement, operation, user) {
  const target = token.combatant;
  const combat = target?.parent;
  if (!combat?.started || !combat.combatant || !availableCombatant(target) || isDisengaging(target) ||
      operation.isUndo || operation.doombcDeepContact) return;
  if (game.users.activeGM ? !game.user.isActiveGM : game.user !== user) return;
  const entries = getFreeAttackDepartures(target, movement);
  if (!entries.length) return;
  const round = combat.round;
  const activeId = combat.combatant.id;
  const action = getCurrentMovementAction(target);
  return updateActionEconomy(target, async save => {
    if (!currentWindow(combat, { round, activeId })) return;
    const previous = target.getFlag(scope, "actionEconomy")?.freeAttackWindow;
    const saved = currentWindow(combat, previous) ? previous.entries : [];
    const vaultResults = action?.kind === "vault" ? getVaultResults(target) : [];
    const vault = vaultResults.find(result => result.actionId === action?.id);
    let saveVault = false;
    if (vault && !vault.test) {
      const details = getBasicTestDetails(target.actor, {
        skill: "acrobatics", context: "movement", combatant: target, disadvantage: Boolean(vault.disadvantage)
      });
      vault.test = await rollPreparedBasicTest(details);
      if (!currentWindow(combat, { round, activeId })) return;
      saveVault = true;
    }
    const next = entries.map(entry => ({
      ...entry, id: `${movement.id}:${entry.attackerId}`, movementId: movement.id, ...(vault && {
        vault: { test: vault.test, opponent: vault.opponents.find(opponent => opponent.id === entry.attackerId) ?? null }
      })
    })).filter(entry => !saved.some(existing => existing.id === entry.id));
    if (next.length) await save({ freeAttackWindow: { round, activeId, entries: [...saved, ...next] },
      ...(saveVault && { vaultResults }) });
  });
}

function getDecision(combatant, id) {
  const decisions = combatant.getFlag(scope, "actionEconomy")?.freeAttackDecisions;
  return currentWindow(combatant.parent, decisions) ? decisions.entries.find(entry => entry.id === id) : undefined;
}

function entriesForTarget(target) {
  const combat = target.parent;
  const movement = target.getFlag(scope, "actionEconomy")?.freeAttackWindow;
  const stand = getStandResult(target);
  const entries = [...(currentWindow(combat, movement) ? movement.entries : []), ...getStanceFreeAttackEntries(target)];
  if (stand?.phase !== "awaitingAttacks" || !currentWindow(combat, stand)) return entries;
  return [...entries, ...(stand.opponentIds ?? []).map(attackerId => ({
    id: stand.id, attackerId, stand: true
  }))];
}

export function getPendingStandAttackIds(target, standId) {
  return entriesForTarget(target).filter(entry => entry.stand && entry.id === standId).filter(entry => {
    const opponent = target.parent.combatants.get(entry.attackerId);
    return canReact(opponent) && !getDecision(opponent, entry.id) && threatensInMelee(opponent, target);
  }).map(entry => entry.attackerId);
}

export function hasUnresolvedStandAttacks(target, standId) {
  return getPendingStandAttackIds(target, standId).length > 0 ||
    getIncomingHits(target).some(hit => hit.freeAttackId === standId &&
      (!hit.response || (hit.maneuver === "grapple" && hit.response.remaining && !hit.response.contest)));
}

export function getFreeAttackOpportunities(combatant) {
  if (!combatant?.isOwner || !canReact(combatant) || !isMeleeArmed(combatant) ||
      getActionSpendError(combatant, "reaction", freeAttackTypes)) return [];
  return [...combatant.parent.combatants.values()].flatMap(target => {
    if (!availableCombatant(target) || !areMeleeEnemies(combatant.token, target.token) || target.visible === false ||
        (!game.user.isGM && (target.token?.hidden || target.token?.isSecret))) return [];
    return entriesForTarget(target).filter(entry => entry.attackerId === combatant.id && !getDecision(combatant, entry.id) &&
      (!entry.stand || threatensInMelee(combatant, target))).map(entry => ({ ...entry, targetId: target.id, targetName: target.name || target.actor.name }));
  });
}

export function requireFreeAttack(combatant, id, targetId) {
  const opportunity = getFreeAttackOpportunities(combatant).find(entry => entry.id === id && entry.targetId === targetId);
  if (!opportunity) fail("Unavailable");
  return opportunity;
}

export function getFreeAttackTarget(combatant, opportunity) {
  const target = combatant.parent.combatants.get(opportunity.targetId);
  return opportunity.position ? { documentName: target.documentName, actor: target.actor, id: target.id, parent: target.parent,
    getFlag: target.getFlag.bind(target), token: tokenAtPosition(target.token, opportunity.position) } : target;
}

export function getFreeAttackWeapons(combatant, opportunity, { checkAmmo = true } = {}) {
  const target = getFreeAttackTarget(combatant, opportunity);
  const melee = getMeleeWeapons(combatant.actor).filter(weapon => {
    if (!weapon.isOwner || !getEffectiveMeleeProfile(combatant, weapon).ready) return false;
    if (["palisade", "brace"].includes(opportunity.stance) && weapon.id !== getStance(combatant).weaponId) return false;
    return ["ordinary", "lunge"].some(maneuver => {
      try { getMeleeAttack(combatant, target, { weaponId: weapon.id, maneuver }); return true; }
      catch { return false; }
    });
  });
  const pistols = !["palisade", "brace"].includes(opportunity.stance) && !opportunity.vault?.test && areBasesInContact(combatant.token, target.token) ?
    getShootingWeapons(combatant.actor).filter(weapon => {
      if (!weapon.isOwner || !isReadyPistol(weapon)) return false;
      const profile = getShootingDetails(weapon);
      return profile.singleFire && (!checkAmmo || !profile.usesAmmo || profile.loadedRounds > 0);
    }) : [];
  return { melee, pistols };
}

export function freeAttackDecision(combatant, id, { used = false, hitId } = {}) {
  const combat = combatant.parent;
  const previous = combatant.getFlag(scope, "actionEconomy")?.freeAttackDecisions;
  const entries = currentWindow(combat, previous) ? previous.entries : [];
  return {
    ...(used && { freeAttackRound: getActionEconomy(combatant).round }),
    freeAttackDecisions: { round: combat.round, activeId: combat.combatant.id, entries: [...entries, { id, ...(hitId && { hitId }) }] }
  };
}

export function declineFreeAttack(combatant, id, targetId) {
  return updateActionEconomy(combatant, async save => {
    requireFreeAttack(combatant, id, targetId);
    await save(freeAttackDecision(combatant, id));
  });
}
