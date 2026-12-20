import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getActionEconomy, refreshTurnResources } from "../scripts/combat/action-economy.js";
import { checkMovementPath, finishMovementAction, getMovementAction, startMovementAction } from "../scripts/combat/movement.js";

globalThis.CONST = { GRID_DIAGONALS: { EQUIDISTANT: 0, EXACT: 1, APPROXIMATE: 2 } };
globalThis.foundry = { utils: { randomID: () => "movement" } };
globalThis.game = { i18n: { lang: "en", localize: key => key, format: key => key } };
globalThis.ui = { notifications: { warn() {} } };
const { EQUIDISTANT, EXACT, APPROXIMATE } = CONST.GRID_DIAGONALS;
const system = JSON.parse(readFileSync(new URL("../system.json", import.meta.url), "utf8"));
assert.equal(system.grid.diagonals, EXACT);

const actor = { documentName: "Actor", items: [], system: { characteristics: { agility: { base: 23 } } } };
const combat = { started: true, round: 0 };
const combatant = {
  id: "mover", actor, parent: combat, isOwner: true,
  getFlag() { return this.saved; },
  async setFlag(_scope, _key, changes) { this.saved = { ...this.saved, ...structuredClone(changes) }; }
};
const grid = { isSquare: true, units: "m", distance: 1, diagonals: EXACT };
const multiplier = () => grid.diagonals === EXACT ? Math.SQRT2 : grid.diagonals === APPROXIMATE ? 1.5 : 1;
const sample = (straight, diagonals) => ({ distance: (straight + diagonals * multiplier()) * grid.distance, diagonals });
const token = {
  combatant, parent: { grid }, movementHistory: [],
  measureMovementPath(waypoints) {
    const { straight, diagonals } = waypoints.at(-1);
    return sample(straight, diagonals);
  }
};
combatant.token = token;
combat.combatant = combatant;
const segment = (straight = 0, diagonals = 0) => ({ straight, diagonals });
const path = (history, passed, pending = segment()) => ({
  history: sample(history.straight, history.diagonals), passed: sample(passed.straight, passed.diagonals),
  pending: sample(pending.straight, pending.diagonals)
});
const check = (...args) => checkMovementPath(token, path(...args), {});
const begin = async (speed = 2) => {
  actor.system.characteristics.agility.base = speed * 10 + 3;
  combat.round++;
  await refreshTurnResources(combatant, { round: combat.round });
  return startMovementAction(combatant, "half");
};
const origin = segment();

let action = await begin();
assert.equal(getActionEconomy(combatant).actionPoints, 1);
assert.equal(check(origin, segment(0, 1), segment(0, 1)), undefined);
assert.equal(check(origin, segment(0, 3)), false);
assert.equal(check(origin, segment(2.5)), false, "straight movement keeps its fraction");
token.movementHistory = [origin, segment(0, 1)];
assert.deepEqual([getMovementAction(combatant).distance, getMovementAction(combatant).rawDistance], [1, Math.SQRT2]);
assert.equal(check(segment(0, 1), segment(0, 1)), undefined);
token.movementHistory.push(segment(0, 2));
assert.deepEqual([getMovementAction(combatant).distance, getMovementAction(combatant).rawDistance], [2, Math.SQRT2 * 2]);
assert.equal(check(segment(0, 2), segment(1)), false);
await finishMovementAction(combatant, action.id);

token.movementHistory = [];
action = await begin(3);
assert.equal(check(origin, segment(0, 2), segment(0, 1)), false, "sum all steps before rounding");
await finishMovementAction(combatant, action.id);

grid.diagonals = APPROXIMATE;
action = await begin();
assert.equal(check(origin, segment(0, 1)), undefined);
assert.equal(check(origin, segment(0, 2)), false);
await finishMovementAction(combatant, action.id);

grid.diagonals = EXACT;
token.movementHistory = [origin, segment(0, 2)];
action = await begin();
assert.equal(getMovementAction(combatant).distance, 0);
assert.equal(check(segment(0, 2), segment(2.5)), false, "a prior action's diagonals do not affect a straight path");
grid.diagonals = APPROXIMATE;
assert.equal(getMovementAction(combatant).distance, 0);
assert.equal(check(segment(0, 2), segment(2)), undefined, "a reloaded grid rule remeasures the baseline");
await finishMovementAction(combatant, action.id);

grid.diagonals = EXACT;
grid.units = "ft";
grid.distance = 5;
token.movementHistory = [];
action = await begin();
assert.equal(check(origin, segment(0, 1)), undefined, "convert distance to metres before rounding");
token.movementHistory = [origin, segment(0, 1)];
assert.equal(getMovementAction(combatant).distance, 2);
assert.equal(check(segment(0, 1), segment(1)), false);
await finishMovementAction(combatant, action.id);

grid.units = "m";
grid.distance = 1;
token.movementHistory = [];
action = await begin();
grid.isSquare = false;
assert.equal(check(origin, segment(0, 2)), false, "gridless and hex paths keep their precise distance");
grid.isSquare = true;
grid.diagonals = EQUIDISTANT;
assert.equal(check(origin, segment(0.25, 2)), false, "other world choices keep native accounting");
grid.diagonals = EXACT;
delete combatant.saved.movementAction.startDiagonals;
delete combatant.saved.movementAction.startWaypointCount;
assert.equal(check(origin, segment(0, 2)), false, "an older in-progress action retains its stored accounting");
await finishMovementAction(combatant, action.id);

console.log("Native diagonal rules, cumulative rounding, split routes, feet and existing actions passed");
