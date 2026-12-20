import { getDelayedAction, getSimultaneousAction, simultaneousActionFlag } from "./action-economy.js";
import { getInitiativeDetails } from "./initiative.js";

const pendingUpdates = new WeakMap();

// DoomBC Core, p. 33. Use current Agility, then the rolled Initiative.
export function getSimultaneousActionOrder(acting, responding) {
  const agilityDifference = getInitiativeDetails(acting.actor).agility - getInitiativeDetails(responding.actor).agility;
  if (agilityDifference) return { firstId: agilityDifference > 0 ? acting.id : responding.id, criterion: "agility" };

  if (Number.isFinite(acting.initiative) && Number.isFinite(responding.initiative)) {
    const initiativeDifference = acting.initiative - responding.initiative;
    if (initiativeDifference) return { firstId: initiativeDifference > 0 ? acting.id : responding.id, criterion: "initiative" };
  }
  return { firstId: null, criterion: "gm" };
}

function fail(key) {
  throw new Error(game.i18n.localize(`DOOMBC.CombatActions.${key}`));
}

function updateSimultaneousAction(combat, operation) {
  const previous = pendingUpdates.get(combat) ?? Promise.resolve();
  const update = previous.catch(() => {}).then(async () => {
    if (!game.user.isGM) fail("SimultaneousPermission");
    if (!combat.started || !combat.combatant) fail("CombatInactive");
    const next = operation(getSimultaneousAction(combat));
    await combat.setFlag("doombc", simultaneousActionFlag, next);
    return next;
  });
  pendingUpdates.set(combat, update);
  return update.finally(() => {
    if (pendingUpdates.get(combat) === update) pendingUpdates.delete(combat);
  });
}

export function isSimultaneousActionPending(action) {
  return Boolean(action && action.phase !== "complete" && action.phase !== "interrupted");
}

export function startSimultaneousAction(combat, respondingId, { source = "other", tieFirstId } = {}) {
  const round = combat.round;
  const actingId = combat.combatant?.id;
  return updateSimultaneousAction(combat, current => {
    if (combat.round !== round || combat.combatant.id !== actingId) fail("TurnChanged");
    if (isSimultaneousActionPending(current)) fail("SimultaneousPending");
    const acting = combat.combatant;
    const responding = combat.combatants.get(respondingId);
    if (!responding || responding.id === acting.id) fail("SimultaneousResponder");
    if (source !== "delay" && source !== "other") fail("UnknownAction");
    if (source === "delay" && getDelayedAction(responding)?.status !== "available") fail("DelayUnavailable");

    const order = getSimultaneousActionOrder(acting, responding);
    const firstId = order.firstId ?? tieFirstId;
    if (firstId !== actingId && firstId !== respondingId) fail("SimultaneousTie");
    return {
      id: foundry.utils.randomID(), round, actingId, respondingId, source, firstId,
      criterion: order.criterion, phase: firstId === actingId ? "acting" : "responding"
    };
  });
}

export function canFinishSimultaneousResponse(combat, action) {
  if (action.source !== "delay") return true;
  const responding = combat.combatants.get(action.respondingId);
  return Boolean(responding && !getDelayedAction(responding));
}

export function advanceSimultaneousAction(combat, id, phase, decision = "done") {
  return updateSimultaneousAction(combat, action => {
    if (!isSimultaneousActionPending(action) || action.id !== id || action.phase !== phase) fail("SimultaneousStale");
    if (decision === "cancel") return null;
    let next;
    if (phase === "decision") {
      if (decision === "interrupt") next = "interrupted";
      else if (decision === "continue") next = "acting";
      else fail("SimultaneousDecision");
    } else {
      if (decision !== "done") fail("SimultaneousDecision");
      const actingFirst = action.firstId === action.actingId;
      if (phase === "acting") next = actingFirst ? "followUp" : "complete";
      else if (phase === "followUp") next = "responding";
      else {
        if (!canFinishSimultaneousResponse(combat, action)) fail("SimultaneousSpendDelay");
        next = actingFirst ? "complete" : "decision";
      }
    }
    return { ...action, phase: next };
  });
}
