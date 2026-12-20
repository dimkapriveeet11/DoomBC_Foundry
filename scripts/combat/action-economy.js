import { canAttackWithShield, canUseFootStance, getDefensiveReaction, getStance } from "./stance-state.js";
import { getGrappleActionError } from "./grapple-state.js";
import { getStatusActionError } from "./status-rules.js";
import { getDivineProtection } from "./death-state.js";

export const combatActionLimits = Object.freeze({ actionPoints: 2, reactions: 1 });
export const combatActionTypes = Object.freeze({
  attack: "Attack",
  movement: "Movement",
  reaction: "Reaction",
  evasion: "Evasion",
  ranged: "Ranged",
  melee: "Melee",
  maneuver: "Maneuver",
  grapple: "Grapple",
  physical: "Physical",
  mental: "Mental",
  concentration: "Concentration",
  unseen: "Unseen"
});
const actionCosts = Object.freeze({ free: 0, half: 1, full: 2 });
const turnLimits = Object.freeze({ attack: "AttackLimit", concentration: "ConcentrationLimit" });
const flagKey = "actionEconomy";
const pendingUpdates = new WeakMap();
const pendingDelays = new WeakMap();
export const simultaneousActionFlag = "simultaneousAction";

function getSavedResources(combatant) {
  return combatant.getFlag("doombc", flagKey);
}

export function isProne(actor) {
  return actor?.statuses?.has("prone") ?? false;
}

export function getStandResult(combatant) {
  const combat = combatant.parent;
  const saved = getSavedResources(combatant);
  return combat?.started && saved?.round <= combat.round ? structuredClone(saved.standResult ?? null) : null;
}

export function getCurrentMovementAction(combatant) {
  const combat = combatant.parent;
  if (!combat?.started || combat.combatant?.id !== combatant.id) return null;
  const saved = getSavedResources(combatant);
  return saved?.round === combat.round ? saved.movementAction ?? null : null;
}

export function getDashCover(combatant) {
  const action = getCurrentMovementAction(combatant);
  return action?.kind === "coverDash" && action.phase === "moving" && action.originCover ? { ...action.originCover } : null;
}

// DoomBC Core, pp. 32 and 37. A Disengage suppresses free attacks from broken melee contact.
export function isDisengaging(combatant) {
  const action = getCurrentMovementAction(combatant);
  return action?.kind === "disengage" && action.phase === "moving";
}

export function getVaultResults(combatant) {
  const combat = combatant.parent;
  const saved = getSavedResources(combatant);
  return combat?.started && saved?.round <= combat.round ? structuredClone(saved.vaultResults ?? []) : [];
}

export function getTraversalResult(combatant) {
  const combat = combatant.parent;
  const saved = getSavedResources(combatant);
  return combat?.started && saved?.round <= combat.round ? structuredClone(saved.traversalResult ?? null) : null;
}

export function getTerrainRisk(combatant) {
  const combat = combatant?.parent;
  if (!combat?.started) return null;
  const saved = getSavedResources(combatant);
  return saved?.round <= combat.round ? structuredClone(saved.terrainRisk ?? null) : null;
}

// DoomBC Core, p. 32. The effects of a Run last until the runner starts their next turn.
export function isRunning(combatant) {
  const combat = combatant.parent;
  if (!combat?.started) return false;
  const saved = getSavedResources(combatant);
  if (saved?.running !== true || saved.round > combat.round) return false;
  return combat.combatant?.id !== combatant.id || saved.round === combat.round;
}

export function getRunAttackModifier(combatant, type) {
  if (!isRunning(combatant)) return 0;
  return type === "ranged" ? -20 : type === "melee" ? 20 : 0;
}

export function getSimultaneousAction(combat) {
  if (!combat?.started || !combat.combatant) return null;
  const action = combat.getFlag?.("doombc", simultaneousActionFlag);
  if (!action || action.round !== combat.round || action.actingId !== combat.combatant.id ||
      !combat.combatants.has(action.respondingId)) return null;
  return { ...action };
}

export function getActionEconomy(combatant) {
  const saved = getSavedResources(combatant);
  return {
    round: saved?.round ?? 0,
    actionPoints: saved?.actionPoints ?? 0,
    reactions: saved?.reactions ?? 0
  };
}

// DoomBC Core, p. 33. Aim applies to the next action, even across a turn boundary.
export function getAimBonus(combatant) {
  const combat = combatant?.parent;
  if (!combat?.started) return 0;
  const saved = getSavedResources(combatant);
  return saved?.round <= combat.round && Number.isSafeInteger(saved.aimBonus) && saved.aimBonus > 0 ? saved.aimBonus : 0;
}

export function getMeleeGuard(combatant) {
  if (!combatant?.parent?.started) return null;
  return getSavedResources(combatant)?.meleeGuard ?? null;
}

export function getTurnActionUsage(combatant) {
  const combat = combatant.parent;
  const saved = getSavedResources(combatant);
  const current = Boolean(combat?.started && combat.combatant?.id === combatant.id && saved?.round === combat.round);
  return {
    attack: current && saved.usedTypes?.attack === true,
    concentration: current && saved.usedTypes?.concentration === true
  };
}

export function updateActionEconomy(combatant, operation) {
  const previous = pendingUpdates.get(combatant) ?? Promise.resolve();
  const update = previous.catch(() => {}).then(() => operation(changes => combatant.setFlag("doombc", flagKey, changes)));
  pendingUpdates.set(combatant, update);
  return update.finally(() => {
    if (pendingUpdates.get(combatant) === update) pendingUpdates.delete(combatant);
  });
}

// DoomBC Core, p. 32. Each participant recovers both counters at the start of their turn.
export function refreshTurnResources(combatant, { round, skipped = false }) {
  if (skipped || round < 1) return;
  return updateActionEconomy(combatant, async save => {
    if (getActionEconomy(combatant).round >= round) return;
    await save({
      round, ...combatActionLimits, usedTypes: { attack: false, concentration: false },
      delayedAction: null, movementAction: null, running: false, vaultResults: [], traversalResult: null, terrainRisk: null, meleeGuard: null,
      grappleFollowUpRound: null,
      ...(getSavedResources(combatant)?.stance && !canUseFootStance(combatant) && { stance: { id: "standard", weaponId: null } }),
      ...(getStandResult(combatant)?.phase !== "awaitingAttacks" && { standResult: null })
    });
  });
}

export function settleAggressiveStance(combatant, { round, skipped = false }) {
  if (!combatant || skipped) return;
  return updateActionEconomy(combatant, async save => {
    const resources = getSavedResources(combatant);
    if (getStance(combatant).id !== "aggressive" || resources?.round !== round || resources.aggressiveSettledRound === round) return;
    await save({
      aggressiveSettledRound: round,
      ...(resources.reactions > 0 ? { reactions: resources.reactions - 1 } : { aggressiveExposedRound: round })
    });
  });
}

function getTypeError(kind, types) {
  if (!Array.isArray(types) || types.some(type => typeof type !== "string" || !Object.hasOwn(combatActionTypes, type))) {
    return "UnknownType";
  }
  if (kind !== "reaction" && types.includes("reaction")) return "ReactionCost";
  return null;
}

function getSpendUpdate(combatant, kind, types, { attackWeapon, meleeEvasion = false, grappleAllowed, dodge } = {}) {
  if (kind !== "reaction" && (typeof kind !== "string" || !Object.hasOwn(actionCosts, kind))) return { error: "UnknownAction" };
  const typeError = getTypeError(kind, types);
  if (typeError) return { error: typeError };
  if (!combatant.isOwner) return { error: "Permission" };
  const combat = combatant.parent;
  if (!combat?.started) return { error: "CombatInactive" };
  const statusError = getStatusActionError(combatant.actor, types);
  if (statusError) return { error: statusError };
  if (getDivineProtection(combatant.actor)) {
    const movement = types.includes("movement") && types.every(type => ["movement", "physical"].includes(type));
    if (!movement || (kind !== "half" && !(kind === "free" && getCurrentMovementAction(combatant)?.kind === "half"))) {
      return { error: "DivineMovementOnly" };
    }
  }
  const grappleError = getGrappleActionError(combatant, types, { grappleAllowed, dodge });
  if (grappleError) return { error: grappleError };
  if (types.includes("attack") && !types.includes("grapple") && getStance(combatant).id === "defensive" &&
      (kind !== "full" || !canAttackWithShield(combatant, attackWeapon))) {
    return { error: "StanceDefensiveAttack" };
  }

  const ownTurn = combat.combatant?.id === combatant.id;
  const resources = getActionEconomy(combatant);
  if (ownTurn && (kind === "half" || kind === "full") && getSavedResources(combatant)?.grappleFollowUpRound === combat.round &&
      !types.includes("grapple")) return { error: "GrappleFollowUp" };
  if (ownTurn && kind !== "reaction" && getSavedResources(combatant)?.standResult?.phase === "awaitingAttacks") {
    return { error: "StandAttacksPending" };
  }
  const simultaneous = ownTurn ? getSimultaneousAction(combat) : null;
  if (kind !== "reaction" && (simultaneous?.phase === "responding" || simultaneous?.phase === "decision")) {
    return { error: "SimultaneousWait" };
  }
  if (simultaneous?.phase === "followUp" && (kind === "half" || kind === "full")) {
    return { error: "SimultaneousFollowUpCost" };
  }
  if (ownTurn && resources.round === combat.round && getSavedResources(combatant)?.delayedAction) {
    return { error: "DelayTurnEnded" };
  }
  const changes = {};
  if (kind === "reaction") {
    if (isRunning(combatant)) return { error: "RunningReaction" };
    if (types.includes("physical") && types.includes("evasion") && getMeleeGuard(combatant) === "full") {
      return { error: "MeleeFullNoEvasion" };
    }
    if (meleeEvasion && types.includes("evasion") && getDefensiveReaction(combatant)) changes.defensiveReactionRound = resources.round;
    else {
      if (resources.reactions <= 0 || resources.round > combat.round) return { error: "NoReaction" };
      changes.reactions = resources.reactions - 1;
    }
  } else {
    if (!ownTurn) return { error: "OwnTurn" };
    const cost = actionCosts[kind];
    if (cost > 0) {
      if (resources.round !== combat.round || resources.actionPoints < cost) return { error: "NoActionPoints" };
      changes.actionPoints = resources.actionPoints - cost;
    }
  }

  // Both limits apply during the combatant's own turn, including typed reactions made on that turn.
  const limitedTypes = ownTurn ? types.filter(type => Object.hasOwn(turnLimits, type)) : [];
  if (limitedTypes.length) {
    if (resources.round !== combat.round) return { error: "TurnNotReady" };
    const usedTypes = getTurnActionUsage(combatant);
    const exhausted = limitedTypes.find(type => usedTypes[type]);
    if (exhausted) return { error: turnLimits[exhausted] };
    changes.usedTypes = Object.fromEntries(limitedTypes.map(type => [type, true]));
  }
  if (getAimBonus(combatant)) changes.aimBonus = null;
  return { changes };
}

export function getActionSpendError(combatant, kind, types = [], options) {
  return getSpendUpdate(combatant, kind, types, options).error ?? null;
}

export function requireActionSpend(combatant, kind, types, options) {
  const { error, changes } = getSpendUpdate(combatant, kind, types, options);
  if (error) fail(error);
  return changes;
}

export function spendAction(combatant, kind, { types = [] } = {}) {
  return updateActionEconomy(combatant, async save => {
    const changes = requireActionSpend(combatant, kind, types);
    if (Object.keys(changes).length) await save(changes);
    return getActionEconomy(combatant);
  });
}

function fail(key) {
  throw new Error(game.i18n.localize(`DOOMBC.CombatActions.${key}`));
}

// DoomBC Core, p. 33. A reserved AP lasts until the combatant's next turn.
export function getDelayedAction(combatant) {
  const combat = combatant.parent;
  const saved = getSavedResources(combatant);
  if (!combat?.started || !combat.combatant || saved?.delayedAction !== "reserved" || combat.round < saved.round) {
    return null;
  }

  const ownTurn = combat.combatant.id === combatant.id;
  if (ownTurn && combat.round !== saved.round) return null;
  return { status: ownTurn ? "pending" : "available", attackAllowed: saved.usedTypes?.attack !== true };
}

export function canStartDelay(combatant) {
  return combatant.isOwner && (getDelayedAction(combatant)?.status === "pending" || !getActionSpendError(combatant, "half"));
}

function delayWaitsForActingCombatant(combatant) {
  const action = getSimultaneousAction(combatant.parent);
  return (action?.phase === "acting" || action?.phase === "followUp") &&
    action.respondingId === combatant.id && action.source === "delay";
}

export function canSpendDelayedAction(combatant) {
  return combatant.isOwner && getDelayedAction(combatant)?.status === "available" && !delayWaitsForActingCombatant(combatant);
}

export function startDelay(combatant) {
  const pending = pendingDelays.get(combatant);
  if (pending) return pending;
  const combat = combatant.parent;
  const round = combat?.round;
  const isOriginalTurn = () => combat?.round === round && combat?.combatant?.id === combatant.id;

  const advance = updateActionEconomy(combatant, async save => {
    if (!combatant.isOwner) fail("Permission");
    if (!combat?.started) fail("CombatInactive");
    if (!isOriginalTurn()) fail("OwnTurn");
    // Keep the reservation if advancing fails so the same turn can be ended again.
    if (getDelayedAction(combatant)?.status === "pending") return;
    const changes = requireActionSpend(combatant, "half", []);
    await save({ ...changes, actionPoints: 0, delayedAction: "reserved" });
  }).then(async () => {
    if (isOriginalTurn()) await combat.nextTurn();
    if (isOriginalTurn()) fail("DelayAdvanceFailed");
  }).finally(() => pendingDelays.delete(combatant));

  pendingDelays.set(combatant, advance);
  return advance;
}

export function getDelayedActionSpendError(combatant, kind, types, options) {
  if (kind !== "free" && kind !== "half") return "DelayInvalidCost";
  const typeError = getTypeError(kind, types);
  if (typeError) return typeError;
  if (!combatant.isOwner) return "Permission";
  if (!combatant.parent?.started) return "CombatInactive";
  const statusError = getStatusActionError(combatant.actor, types);
  if (getDivineProtection(combatant.actor)) return "DivineMovementOnly";
  if (statusError) return statusError;
  const grappleError = getGrappleActionError(combatant, types, options);
  if (grappleError) return grappleError;
  if (types.includes("attack") && getStance(combatant).id === "defensive") return "StanceDefensiveAttack";
  const delayed = getDelayedAction(combatant);
  if (delayed?.status !== "available") return "DelayUnavailable";
  if (delayWaitsForActingCombatant(combatant)) return "SimultaneousWait";
  if (!delayed.attackAllowed && types.includes("attack")) return "DelayAttackLimit";
  return null;
}

export function requireDelayedActionSpend(combatant, kind, types, options) {
  const error = getDelayedActionSpendError(combatant, kind, types, options);
  if (error) fail(error);
  return { delayedAction: "spent", ...(getAimBonus(combatant) && { aimBonus: null }) };
}

export function spendDelayedAction(combatant, kind, { types = [] } = {}) {
  return updateActionEconomy(combatant, async save => {
    await save(requireDelayedActionSpend(combatant, kind, types));
  });
}
