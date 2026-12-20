import { isProne } from "./action-economy.js";

const prefix = "DOOMBC.CombatActions.";

async function setProne(actor, active) {
  if (isProne(actor) === active) return;
  await actor.toggleStatusEffect("prone", { active });
  if (isProne(actor) !== active) throw new Error(game.i18n.localize(`${prefix}StandStatusFailed`));
}

export async function changePosture(combatant, save, active, changes, { duringTurn = true } = {}) {
  const { actor, parent: combat } = combatant;
  const previous = isProne(actor);
  const round = combat.round;
  try {
    await setProne(actor, active);
    if (duringTurn && (combat.round !== round || combat.combatant?.id !== combatant.id)) {
      throw new Error(game.i18n.localize(`${prefix}TurnChanged`));
    }
    if (Object.keys(changes).length) await save(changes);
  } catch (error) {
    try { await setProne(actor, previous); }
    catch (restoreError) {
      throw new AggregateError([error, restoreError], game.i18n.localize(`${prefix}StandRestoreFailed`));
    }
    throw error;
  }
}
