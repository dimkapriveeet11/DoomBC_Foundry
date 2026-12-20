import { getActionEconomy, isRunning, updateActionEconomy } from "./action-economy.js";
import { areBasesInContact } from "./base-contact.js";
import { getIncomingHits } from "./evasion.js";
import { getInitiativeDetails } from "./initiative.js";
import { areMeleeEnemies, getMeleeAttack, getEffectiveMeleeProfile, isMeleeArmed } from "./melee.js";
import { getStance, getStanceWeapons, tokensAreAllies } from "./stance-state.js";
import { getWeaponBrace, inWeaponBraceArc } from "./weapon-brace.js";

const flags = combatant => combatant?.getFlag?.("doombc", "actionEconomy");
const agility = combatant => getInitiativeDetails(combatant.actor).agility;

function isCurrent(combatant, window) {
  const combat = combatant.parent;
  return Boolean(window && combat?.started && window.round === combat.round && window.activeId === combat.combatant?.id);
}

function decision(combatant, id) {
  const decisions = flags(combatant)?.freeAttackDecisions;
  return isCurrent(combatant, decisions) ? decisions.entries.find(entry => entry.id === id) : null;
}

function canRespond(responder) {
  const { round, reactions } = getActionEconomy(responder);
  return responder.actor && !responder.isDefeated && !responder.actor.statuses?.has("dead") &&
    !responder.actor.statuses?.has("unconscious") && !isRunning(responder) && reactions > 0 &&
    round > 0 && round <= responder.parent.round && flags(responder)?.freeAttackRound !== round && isMeleeArmed(responder);
}

function canUsePalisade(responder, attacker, length) {
  return getStanceWeapons(responder, "palisade").some(weapon => {
    if (getStance(responder).weaponId !== weapon.id || getEffectiveMeleeProfile(responder, weapon).maxRange <= length) return false;
    try { getMeleeAttack(responder, attacker, { weaponId: weapon.id }); return true; }
    catch { return false; }
  });
}

function getResponseStance(responder, attacker, target, type, length, charge) {
  if (responder === attacker || !canRespond(responder) || !areMeleeEnemies(responder.token, attacker.token)) return null;
  const stance = getStance(responder).id;
  const behind = tokensAreAllies(responder.token, target.token) && areBasesInContact(responder.token, target.token);
  if (stance === "covering" && behind && areBasesInContact(responder.token, attacker.token)) return stance;
  const brace = stance === "palisade" && getWeaponBrace(responder);
  if (brace) return charge && responder === target && inWeaponBraceArc(responder, attacker, brace) &&
    canUsePalisade(responder, attacker, -1) ? "brace" : null;
  if (stance === "palisade" && type === "melee" && (responder === target || behind) &&
      Number.isFinite(length) && canUsePalisade(responder, attacker, length)) return stance;
  return null;
}

function responseOrder(first, second) {
  return agility(second) - agility(first) || (second.initiative ?? 0) - (first.initiative ?? 0);
}

export function getStanceAttackWindow(attacker) {
  const window = flags(attacker)?.stanceAttack;
  return isCurrent(attacker, window) ? window : null;
}

function getResponses(attacker, window, phase) {
  const target = attacker.parent.combatants.get(window.targetId);
  if (!target?.actor || target.isDefeated) return [];
  return window.responders.filter(entry => entry.phase === phase).filter(entry => {
    const responder = attacker.parent.combatants.get(entry.attackerId);
    return responder && !decision(responder, entry.id) &&
      getResponseStance(responder, attacker, target, window.type, window.length, Boolean(window.options.chargeId)) === entry.stance;
  });
}

export function stanceAttackIsWaiting(attacker, window) {
  if (getResponses(attacker, window, "before").length) return true;
  const hits = getIncomingHits(attacker);
  return window.responders.some(entry => {
    if (entry.phase !== "before") return false;
    const responder = attacker.parent.combatants.get(entry.attackerId);
    const hitId = responder && decision(responder, entry.id)?.hitId;
    if (!hitId) return false;
    const hit = hits.find(record => record.id === hitId);
    return !hit?.response || (hit.maneuver === "grapple" && hit.response.remaining > 0 && !hit.response.contest);
  });
}

export function prepareStanceAttack(attacker, target, { type, length, options }) {
  const signature = JSON.stringify(options);
  const previous = getStanceAttackWindow(attacker);
  if (previous) {
    if (previous.signature !== signature) throw new Error(game.i18n.localize("DOOMBC.CombatActions.StanceAttackPending"));
    return { window: previous, waiting: stanceAttackIsWaiting(attacker, previous) };
  }
  const combat = attacker.parent;
  const candidates = attacker.token && target.token ? Array.from(combat.combatants.values()).sort(responseOrder).flatMap(responder => {
    const stance = getResponseStance(responder, attacker, target, type, length, Boolean(options.chargeId));
    if (!stance) return [];
    const phase = stance !== "covering" || responseOrder(responder, attacker) < 0 ? "before" : "after";
    return [{ attackerId: responder.id, stance, phase }];
  }) : [];
  if (!candidates.length) return null;
  const id = foundry.utils.randomID();
  const responders = candidates.map(entry => ({ ...entry, id: `${id}:${entry.attackerId}` }));
  const window = { id, round: combat.round, activeId: combat.combatant.id, targetId: target.id, type, length,
    signature, options: JSON.parse(signature), responders };
  return { window, waiting: responders.some(entry => entry.phase === "before"), fresh: true };
}

export function finishStanceAttack(attacker, window) {
  if (!window) return {};
  const after = window.responders.filter(entry => entry.phase === "after");
  const previous = (flags(attacker)?.stanceAfterAttacks ?? []).filter(entry => isCurrent(attacker, entry));
  return { stanceAttack: null, ...(after.length && { stanceAfterAttacks: [...previous, { ...window, responders: after }] }) };
}

export function getStanceFreeAttackEntries(attacker) {
  const pending = getStanceAttackWindow(attacker);
  const before = pending && getResponses(attacker, pending, "before")[0];
  const after = (flags(attacker)?.stanceAfterAttacks ?? []).filter(window => isCurrent(attacker, window)).flatMap(window =>
    getResponses(attacker, window, "after").map(entry => ({ ...entry, opposingLength: window.length })));
  return [...(before ? [{ ...before, opposingLength: pending.length }] : []), ...after];
}

export function cancelStanceAttack(combatant) {
  return updateActionEconomy(combatant, async save => {
    if (!combatant.isOwner || !getStanceAttackWindow(combatant)) {
      throw new Error(game.i18n.localize("DOOMBC.CombatActions.StanceAttackPending"));
    }
    await save({ stanceAttack: null });
  });
}
