import { getBasicTestDetails, rollPreparedBasicTest } from "../rules/basic-test.js";
import { resolveOpposedTest } from "../rules/opposed-test.js";
import { isRunning } from "./action-economy.js";

export function getVaultOpponents(combatant) {
  return [...combatant.parent.combatants.values()].filter(opponent => opponent.id !== combatant.id &&
    opponent.actor && !opponent.isDefeated && !isRunning(opponent) && (game.user?.isGM || opponent.visible));
}

// DoomBC Core, pp. 25 and 32. Compare the same Acrobatics roll against each opponent's WS.
export async function rollVaultTests(combatant, opponentIds, { disadvantage = false } = {}) {
  if (!Array.isArray(opponentIds) || new Set(opponentIds).size !== opponentIds.length) {
    throw new Error(game.i18n.localize("DOOMBC.CombatActions.VaultOpponentsInvalid"));
  }
  if (!opponentIds.length) return { test: null, opponents: [] };

  const eligible = new Map(getVaultOpponents(combatant).map(opponent => [opponent.id, opponent.actor]));
  if (opponentIds.some(id => !eligible.has(id))) {
    throw new Error(game.i18n.localize("DOOMBC.CombatActions.VaultOpponentsInvalid"));
  }

  const details = getBasicTestDetails(combatant.actor, { skill: "acrobatics", combatant, context: "movement", disadvantage });
  const wsTests = opponentIds.map(id => getBasicTestDetails(eligible.get(id), { characteristic: "weaponSkill", context: "attack" }));
  const test = await rollPreparedBasicTest(details);
  const opponents = [];
  for (const [index, id] of opponentIds.entries()) {
    const ws = await rollPreparedBasicTest(wsTests[index]);
    const opposed = resolveOpposedTest(test, ws);
    opponents.push({ id, test: ws, hit: opposed.winner === "defender" });
  }
  return { test, opponents };
}
