import assert from "node:assert/strict";
import { getActionEconomy, getTraversalResult, getTurnActionUsage, refreshTurnResources } from "../scripts/combat/action-economy.js";
import { checkMovementPath, finishJumpRunUp, finishMovementAction, getMovementAction, startMovementAction } from "../scripts/combat/movement.js";
import { getTraversalPlan, rollTraversal } from "../scripts/combat/traversal.js";

let lastId = 0;
globalThis.foundry = { utils: { randomID: () => String(++lastId) } };
globalThis.game = { i18n: { lang: "en", localize: key => key, format: key => key } };
const warnings = [];
globalThis.ui = { notifications: { warn: message => warnings.push(message) } };
let dice = [];
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d100"); }
  async evaluate() { assert.ok(dice.length); return { total: dice.shift() }; }
};
const actor = {
  documentName: "Actor", statuses: new Set(), system: { characteristics: { agility: { base: 43 }, strength: { base: 44 } } },
  items: [
    { type: "trait", flags: { doombc: { traitKey: "unnaturalStrength", traitRating: 2 } } },
    ...["acrobatics", "athletics"].map(key => ({ type: "skill", system: { key, advance: 0, specialization: "" } }))
  ]
};
const roll = async (kind, variant, values, runUp) => {
  dice = values;
  const result = await rollTraversal(actor, getTraversalPlan(kind, { variant, ...(runUp && { runUp }) }), { speed: 4, runUp });
  assert.equal(dice.length, 0);
  return result;
};
assert.equal((await roll("climb", "simple", [30])).limit, 5);
const sheer = await roll("climb", "sheer", [26]);
assert.equal(sheer.limit, 4);
assert.deepEqual(sheer.tests[0].components.map(part => part.target), [34, 43]);
assert.equal((await roll("climb", "sheer", [99])).outcome, "fall");
assert.equal((await roll("climb", "rope", [30])).limit, 22);
assert.equal((await roll("climb", "rope", [55])).limit, 5);
assert.equal((await roll("climb", "rope", [75, 20])).outcome, "held");
assert.equal((await roll("climb", "rope", [75, 80])).outcome, "fall");
assert.equal((await roll("jump", "standingHorizontal", [25])).limit, 7);
assert.equal((await roll("jump", "standingVertical", [25])).limit, 1.5);
assert.equal((await roll("jump", "standingVertical", [95])).limit, 0);
assert.equal((await roll("jump", "runningHorizontal", [34], 8)).limit, 8);
assert.equal((await roll("jump", "runningVertical", [25], 12)).limit, 5);
assert.equal((await roll("jump", "runningHorizontal", [35], 16)).tests[0].target, 73);
assert.throws(() => getTraversalPlan("jump", { variant: "runningHorizontal", runUp: 3 }), /JumpRunUpRequired/);

const combat = { started: true, round: 1 };
const combatant = {
  documentName: "Combatant", id: "character", actor, parent: combat, isOwner: true,
  getFlag() { return this.saved; },
  async setFlag(_scope, _key, changes) { this.saved = { ...this.saved, ...structuredClone(changes) }; }
};
const token = { combatant, parent: { grid: { units: "m" } }, elevation: 0, movementHistory: [],
  measureMovementPath(waypoints) { return { distance: waypoints.at(-1) }; }
};
combatant.token = token;
combat.combatant = combatant;
const refresh = () => refreshTurnResources(combatant, { round: combat.round });
const path = (origin, destination, distance = 0) => ({
  origin, destination, history: { distance: 0 }, passed: { distance, waypoints: [destination] }, pending: { distance: 0, waypoints: [] }
});
const point = (x, elevation) => ({ x, y: 0, elevation });
await refresh();
const runUp = await startMovementAction(combatant, "jump", { traversal: { variant: "runningHorizontal", runUp: 8 } });
assert.equal(runUp.traversal.stage, "runUp");
assert.equal(runUp.limit, 8);
assert.equal(getActionEconomy(combatant).actionPoints, 0);
assert.equal(checkMovementPath(token, path(point(0, 0), point(3, 1), 3), {}), false);
assert.match(warnings.at(-1), /JumpLevelPath/);
await assert.rejects(finishJumpRunUp(combatant, runUp.id), /JumpRunUpRequired/);
token.movementHistory = [0, 8];
dice = [34];
assert.equal((await finishJumpRunUp(combatant, runUp.id)).limit, 8);
assert.equal(getMovementAction(combatant).distance, 0);
assert.equal(getTraversalResult(combatant).runUp, 8);
assert.deepEqual(getTraversalResult({ ...combatant, saved: structuredClone(combatant.saved) }), getTraversalResult(combatant));
assert.equal(getTurnActionUsage(combatant).attack, false);
token.movementHistory = [0, 8, 14];
await finishMovementAction(combatant, runUp.id, { charge: true });
assert.equal(getTurnActionUsage(combatant).attack, true);
assert.equal(getTraversalResult(combatant).charge, true);
assert.equal(getActionEconomy(combatant).actionPoints, 0);

combat.round++;
await refresh();
token.movementHistory = [];
dice = [25];
const vertical = await startMovementAction(combatant, "jump", { traversal: { variant: "standingVertical" } });
assert.equal(vertical.limit, 1.5);
assert.equal(checkMovementPath(token, path(point(0, 0), point(0, 1.5)), {}), undefined);
assert.equal(checkMovementPath(token, path(point(0, 0), point(0, 1.6)), {}), false);
assert.match(warnings.at(-1), /MovementTooFar/);
assert.equal(checkMovementPath(token, path(point(0, 0), point(1, 0.5)), {}), false);
assert.match(warnings.at(-1), /JumpVerticalPath/);
token.elevation = 1.5;
assert.equal(getMovementAction(combatant).distance, 1.5);
await finishMovementAction(combatant, vertical.id);

combat.round++;
await refresh();
dice = [55];
await startMovementAction(combatant, "climb", { traversal: { variant: "rope" } });
assert.equal(getMovementAction(combatant).limit, 5);
assert.equal(checkMovementPath(token, path(point(0, 5), point(0, 1), 4), {}), undefined);
assert.equal(checkMovementPath(token, path(point(0, 5), point(0, 6), 1), {}), false);
assert.match(warnings.at(-1), /ClimbRopeDown/);

combat.round++;
await refresh();
dice = [100];
const fall = await startMovementAction(combatant, "climb");
assert.equal(fall.phase, "resolved");
assert.equal(getMovementAction(combatant), null);
assert.equal(getTraversalResult(combatant).outcome, "fall");
assert.equal(getActionEconomy(combatant).actionPoints, 0);

console.log("Climb outcomes, all jump formulas, run-up, vertical limits, and Charge passed");
