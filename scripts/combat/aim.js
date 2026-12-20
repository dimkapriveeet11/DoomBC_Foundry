import {
  getActionSpendError, getCurrentMovementAction, getDelayedActionSpendError,
  requireActionSpend, requireDelayedActionSpend, updateActionEconomy
} from "./action-economy.js";

const aimTypes = ["mental"];
export const aimBonuses = Object.freeze({ half: 10, full: 20 });

function getAimSequenceError(combatant, { delayed, followUpId }) {
  if (delayed && followUpId) return "UnknownAction";
  const movement = getCurrentMovementAction(combatant);
  if (movement?.phase === "moving") return "AimFinishMovement";
  if (followUpId && (movement?.phase !== "followUp" || movement.id !== followUpId)) return "MovementUnavailable";
  return null;
}

function getAimError(combatant, kind, { delayed, followUpId } = {}) {
  return getAimSequenceError(combatant, { delayed, followUpId }) ?? (delayed ?
    getDelayedActionSpendError(combatant, kind, aimTypes) :
    getActionSpendError(combatant, followUpId ? "free" : kind, aimTypes));
}

export function getHalfAimError(combatant, options) {
  return getAimError(combatant, "half", options);
}

export function getFullAimError(combatant) {
  return getAimError(combatant, "full");
}

// DoomBC Core, p. 33. Half and Full Aim are Mental Actions with bonuses of +10 and +20.
function aim(combatant, kind, { delayed, followUpId } = {}) {
  const combat = combatant.parent;
  const round = combat?.round;
  const activeId = combat?.combatant?.id;
  return updateActionEconomy(combatant, async save => {
    const sameTurn = combat?.round === round && combat?.combatant?.id === activeId;
    const error = sameTurn ? getAimSequenceError(combatant, { delayed, followUpId }) : "TurnChanged";
    if (error) throw new Error(game.i18n.localize(`DOOMBC.CombatActions.${error}`));
    const changes = delayed ? requireDelayedActionSpend(combatant, kind, aimTypes) :
      requireActionSpend(combatant, followUpId ? "free" : kind, aimTypes);
    const aimBonus = aimBonuses[kind];
    await save({ ...changes, ...(followUpId && { movementAction: null }), aimBonus });
    return aimBonus;
  });
}

export function halfAim(combatant, options) {
  return aim(combatant, "half", options);
}

export function fullAim(combatant) {
  return aim(combatant, "full");
}
