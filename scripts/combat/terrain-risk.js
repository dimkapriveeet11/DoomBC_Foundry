import { getCurrentMovementAction, getTerrainRisk, updateActionEconomy } from "./action-economy.js";
import { measureDifficultTerrain } from "./difficult-terrain.js";
import { changePosture } from "./posture-state.js";
import { getBasicTestDetails, resolveD100Test } from "../rules/basic-test.js";
import { rollBasicTestToChat } from "../chat/test-chat.js";

// DoomBC Core, p. 29. Reuse the roll when a later segment has a worse modifier.
export async function resolveTerrainRisk(combatant, action, modifier, save) {
  if (modifier === null || modifier === undefined) return true;
  const saved = getTerrainRisk(combatant);
  const previous = saved?.actionId === action.id ? saved : null;
  if (previous && modifier >= previous.modifier) return previous.test.success;
  const options = { characteristic: "agility", combatant, context: "movement", modifiers: [modifier] };
  let test;
  if (previous) {
    const details = getBasicTestDetails(combatant.actor, options);
    test = { ...details, ...resolveD100Test(details.target, previous.test.roll, { unnaturalRating: details.unnaturalRating }) };
  } else test = await rollBasicTestToChat(combatant.actor, options);

  if (getCurrentMovementAction(combatant)?.id !== action.id) return false;
  const terrainRisk = { actionId: action.id, modifier, test };
  if (test.success) await save({ terrainRisk });
  else {
    await changePosture(combatant, save, true, { terrainRisk, movementAction: null });
    ui.notifications.warn(game.i18n.localize("DOOMBC.Terrain.Fell"));
  }
  return test.success;
}

export function registerTerrainMovement(checks) {
  const Token = CONFIG.Token.documentClass;
  CONFIG.Token.documentClass = class DoomBCToken extends Token {
    async _preUpdateMovement(movement, operation) {
      if (await super._preUpdateMovement(movement, operation) === false) return false;
      if (operation.noHook) return;
      for (const check of checks) {
        if (check(this, movement, operation) === false) return false;
      }
      if (operation.isUndo || operation.doombcDeepContact) return;
      const combatant = this.combatant;
      const action = combatant ? getCurrentMovementAction(combatant) : null;
      if ((action?.kind !== "run" && action?.kind !== "charge") || action.phase !== "moving") return;
      const terrain = measureDifficultTerrain(this, [movement.origin, ...movement.passed.waypoints], action);
      if (terrain.modifier === null) return;
      return updateActionEconomy(combatant, save => {
        if (getCurrentMovementAction(combatant)?.id !== action.id) return false;
        return resolveTerrainRisk(combatant, action, terrain.modifier, save);
      });
    }
  };
}
