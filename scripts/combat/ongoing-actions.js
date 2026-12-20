import { getActionSpendError, requireActionSpend, updateActionEconomy } from "./action-economy.js";

export const ongoingActionKinds = Object.freeze({ long: "CostLong", extended: "CostExtended" });

function fail(key) {
  throw new Error(game.i18n.localize(`DOOMBC.CombatActions.${key}`));
}

export function getOngoingAction(combatant) {
  const action = combatant.getFlag("doombc", "actionEconomy")?.ongoingAction;
  return action ? structuredClone(action) : null;
}

function isInProgress(action) {
  return action?.status === "working" || action?.status === "testDue";
}

export function canStartOngoingAction(combatant) {
  return !isInProgress(getOngoingAction(combatant)) && !getActionSpendError(combatant, "full");
}

export function canAdvanceOngoingAction(combatant, action) {
  return (action.status === "working" || action.status === "interrupted") &&
    action.lastPaidRound < combatant.parent.round && !getActionSpendError(combatant, "full", action.types);
}

// DoomBC Core, p. 32. Each turn of work costs a Full Action.
async function payForTurn(combatant, save, action) {
  const changes = requireActionSpend(combatant, "full", action.types);
  const skippedTreatmentTurn = action.treatment && action.completedTurns > 0 && action.lastPaidRound + 1 < combatant.parent.round;
  const completedTurns = skippedTreatmentTurn ? 1 : action.completedTurns + 1;
  const finalTurn = completedTurns === action.turns;
  const needsTest = action.testEvery > 0 && (finalTurn || completedTurns % action.testEvery === 0);
  const next = {
    ...action,
    types: [...action.types],
    completedTurns,
    lastPaidRound: combatant.parent.round,
    status: needsTest ? "testDue" : finalTurn ? "complete" : "working"
  };
  await save({ ...changes, ongoingAction: next });
  return next;
}

export function startOngoingAction(combatant, { kind, name = "", turns, requiresTest = false, testEvery, types = [], treatment }) {
  return updateActionEconomy(combatant, save => {
    if (kind !== "long" && kind !== "extended") fail("UnknownAction");
    if (typeof name !== "string") fail("OngoingNameInvalid");
    if (!Number.isSafeInteger(turns) || turns < 2) fail("OngoingTurnsInvalid");
    if (kind === "extended" && (!Number.isSafeInteger(testEvery) || testEvery < 1 || testEvery > turns)) {
      fail("OngoingIntervalInvalid");
    }
    if (isInProgress(getOngoingAction(combatant))) fail("OngoingAlreadyActive");
    return payForTurn(combatant, save, {
      id: foundry.utils.randomID(), kind, name: name.trim(), types, turns,
      testEvery: kind === "extended" ? testEvery : requiresTest ? turns : 0,
      completedTurns: 0, checkpoint: 0, ...(treatment && { treatment })
    });
  });
}

function requireCurrentAction(combatant, id) {
  if (!combatant.isOwner) fail("Permission");
  if (!combatant.parent?.started) fail("CombatInactive");
  const action = getOngoingAction(combatant);
  if (!action || (id && id !== action.id)) fail("OngoingUnavailable");
  return action;
}

export function advanceOngoingAction(combatant, id) {
  return updateActionEconomy(combatant, save => {
    const action = requireCurrentAction(combatant, id);
    if (action.status === "testDue") fail("OngoingTestRequired");
    if (action.status !== "working" && action.status !== "interrupted") fail("OngoingUnavailable");
    if (action.lastPaidRound >= combatant.parent.round) fail("OngoingAlreadyPaid");
    return payForTurn(combatant, save, action);
  });
}

export function recordOngoingActionTest(combatant, id, { resolveTreatment } = {}) {
  return updateActionEconomy(combatant, async save => {
    const action = requireCurrentAction(combatant, id);
    if (action.status !== "testDue") fail("OngoingNoTest");
    if (action.treatment) {
      if (combatant.parent.combatant?.id !== combatant.id || action.lastPaidRound !== combatant.parent.round) fail("OngoingUnavailable");
      if (typeof resolveTreatment !== "function") fail("OngoingTestRequired");
      await resolveTreatment(action.treatment);
    }
    const next = {
      ...action,
      checkpoint: action.completedTurns,
      status: action.completedTurns === action.turns ? "complete" : "working"
    };
    await save({ ongoingAction: next });
    return next;
  });
}

export function interruptOngoingAction(combatant, id) {
  return updateActionEconomy(combatant, async save => {
    const action = requireCurrentAction(combatant, id);
    if (!isInProgress(action)) fail("OngoingUnavailable");
    const next = {
      ...action,
      completedTurns: action.kind === "extended" ? action.checkpoint : 0,
      status: "interrupted"
    };
    await save({ ongoingAction: next });
    return next;
  });
}
