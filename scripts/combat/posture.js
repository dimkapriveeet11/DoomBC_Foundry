import { getBasicTestDetails, rollPreparedBasicTest } from "../rules/basic-test.js";
import {
  getCurrentMovementAction, getStandResult, isProne, requireActionSpend, updateActionEconomy
} from "./action-economy.js";
import { requireMovementAction } from "./movement.js";
import { changePosture } from "./posture-state.js";
import { getMeleeOpponents } from "./melee.js";
import { hasUnresolvedStandAttacks } from "./free-attacks.js";

const postureTypes = ["movement", "physical"];

function fail(key) {
  throw new Error(game.i18n.localize(`DOOMBC.CombatActions.${key}`));
}

function requirePosture(combatant, expected) {
  if (!combatant.isOwner || !combatant.actor?.isOwner) fail("Permission");
  if (getCurrentMovementAction(combatant)?.phase === "moving") fail("MovementPending");
  if (isProne(combatant.actor) !== expected) fail(expected ? "StandAlreadyUp" : "StandAlreadyProne");
}

export function dropProne(combatant) {
  return updateActionEconomy(combatant, async save => {
    requirePosture(combatant, false);
    const changes = requireActionSpend(combatant, "free", postureTypes);
    await changePosture(combatant, save, true, changes);
  });
}

export function standUp(combatant, { followUpId } = {}) {
  return updateActionEconomy(combatant, async save => {
    requirePosture(combatant, true);
    if (followUpId) requireMovementAction(combatant, followUpId, "followUp");
    const changes = requireActionSpend(combatant, followUpId ? "free" : "half", postureTypes);
    await changePosture(combatant, save, false, { ...changes, ...(followUpId && { movementAction: null }) });
  });
}

// DoomBC Core, p. 32. On failure, resolve the Free Attacks before the character stands.
export function jumpStand(combatant) {
  const combat = combatant.parent;
  const round = combat?.round;
  return updateActionEconomy(combatant, async save => {
    requirePosture(combatant, true);
    requireActionSpend(combatant, "half", postureTypes);
    const test = await rollPreparedBasicTest(getBasicTestDetails(combatant.actor, { skill: "acrobatics", context: "movement", combatant }));
    if (combat.round !== round) fail("TurnChanged");
    requirePosture(combatant, true);
    const changes = requireActionSpend(combatant, test.success ? "free" : "half", postureTypes);
    const result = { id: foundry.utils.randomID(), phase: test.success ? "complete" : "awaitingAttacks", test,
      ...(!test.success && { round, activeId: combat.combatant.id, opponentIds: getMeleeOpponents(combatant).map(({ id }) => id) }) };
    if (test.success) await changePosture(combatant, save, false, { ...changes, standResult: result });
    else await save({ ...changes, standResult: result });
    return result;
  });
}

export function finishJumpStand(combatant, id) {
  return updateActionEconomy(combatant, async save => {
    if (!combatant.isOwner || !combatant.actor?.isOwner) fail("Permission");
    const result = getStandResult(combatant);
    if (result?.phase !== "awaitingAttacks" || result.id !== id) fail("StandUnavailable");
    if (hasUnresolvedStandAttacks(combatant, id)) fail("StandAttacksPending");
    await changePosture(combatant, save, false, { standResult: { ...result, phase: "complete" } }, { duringTurn: false });
  });
}
