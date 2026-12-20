import assert from "node:assert/strict";
import { getActionEconomy, getTerrainRisk, getTraversalResult, getTurnActionUsage, isProne, refreshTurnResources, updateActionEconomy } from "../scripts/combat/action-economy.js";
import { getDifficultTerrainAt, measureDifficultTerrain } from "../scripts/combat/difficult-terrain.js";
import { checkMovementPath, finishJumpRunUp, finishMovementAction, getMovementAction, startMovementAction } from "../scripts/combat/movement.js";
import { resolveTerrainRisk } from "../scripts/combat/terrain-risk.js";

globalThis.CONST = { REGION_MOVEMENT_SEGMENTS: { MOVE: 0 } };
globalThis.CONFIG = {
  Token: { movement: { actions: { walk: {}, displace: { teleport: true } } } },
  ChatMessage: { modes: { public: {} }, documentClass: { getSpeaker: () => ({}), create: async () => ({}) } }
};
let actionId = 0;
globalThis.foundry = {
  utils: { randomID: () => String(++actionId) },
  applications: { handlebars: { renderTemplate: async () => "" } }
};
globalThis.game = {
  i18n: { lang: "en", localize: key => key, format: key => key },
  settings: { get: () => "public" }
};
globalThis.ui = { notifications: { warn() {} } };
let rolls = 0;
globalThis.Roll = class {
  async evaluate() {
    rolls++;
    return { total: 45 };
  }
};

const point = (x, action = "walk") => ({ x, y: 0, elevation: 0, level: "floor", action });
function strip(name, left, right, modifier, { hidden = false, level = "floor" } = {}) {
  return {
    id: name, name, hidden,
    getFlag: () => modifier,
    includedInLevel: current => current === level,
    testPoint: p => p.x >= left && p.x <= right,
    segmentizeMovementPath([from, to]) {
      const start = Math.max(left, Math.min(from.x, to.x));
      const end = Math.min(right, Math.max(from.x, to.x));
      if (end < start) return [];
      const forward = to.x > from.x;
      return [{ type: 0, from: point(forward ? start : end), to: point(forward ? end : start) }];
    }
  };
}
const scene = { grid: { size: 100, distance: 1, units: "m" }, regions: [
  strip("mist", 100, 300, 10), strip("rubble", 200, 400, -20),
  strip("hidden", 0, 1000, -50, { hidden: true }), strip("other level", 0, 1000, -50, { level: "upper" })
] };
const actor = {
  documentName: "Actor", items: [], statuses: new Set(), system: { characteristics: { agility: { base: 50 } } },
  async toggleStatusEffect(status, { active }) {
    if (active) this.statuses.add(status);
    else this.statuses.delete(status);
  }
};
const combat = { started: true, round: 1 };
const combatant = {
  id: "runner", documentName: "Combatant", actor, parent: combat, isOwner: true,
  getFlag() { return this.saved; },
  async setFlag(_scope, _key, changes) { this.saved = { ...this.saved, ...structuredClone(changes) }; }
};
const token = {
  combatant, actor, parent: scene, level: "floor", movementHistory: [point(0)],
  getCenterPoint: (position = point(0)) => position,
  measureMovementPath(waypoints) {
    const segments = waypoints.slice(1).map((end, index) => {
      const distance = end.action === "displace" ? 0 : Math.abs(end.x - waypoints[index].x) / 100;
      return { distance };
    });
    return { segments, distance: segments.reduce((total, segment) => total + segment.distance, 0), diagonals: 0 };
  }
};
combatant.token = token;
combat.combatant = combatant;

for (const waypoints of [[point(0), point(500)], [point(500), point(0)]]) {
  const terrain = measureDifficultTerrain(token, waypoints);
  assert.ok(Math.abs(terrain.distance - 3) < 1e-8);
  assert.equal(terrain.modifier, -20);
}
assert.deepEqual(measureDifficultTerrain(token, [point(0), point(100)]), { distance: 0, modifier: null });
assert.deepEqual(measureDifficultTerrain(token, [point(0), point(500, "displace")]), { distance: 0, modifier: null });
assert.deepEqual(measureDifficultTerrain(token, [point(0), point(500)], { mode: "flyer" }), { distance: 0, modifier: null });
assert.deepEqual(measureDifficultTerrain(token, [point(0), point(500)], { mode: "hoverer" }), { distance: 0, modifier: null });
assert.deepEqual(measureDifficultTerrain(token, [point(0), point(500)], { traversal: { stage: "travel" } }), { distance: 0, modifier: null });
assert.deepEqual(getDifficultTerrainAt(token, point(250)), { id: "rubble", name: "rubble", modifier: -20 });
assert.equal(getDifficultTerrainAt(token, point(500)), null);

function checkTo(destination, pending = []) {
  const history = token.movementHistory;
  const origin = history.at(-1);
  return checkMovementPath(token, {
    origin, destination,
    history: { ...token.measureMovementPath(history), recorded: { waypoints: history } },
    passed: { ...token.measureMovementPath([origin, destination]), waypoints: [destination] },
    pending: { ...token.measureMovementPath([destination, ...pending]), waypoints: pending }
  }, {});
}
await refreshTurnResources(combatant, { round: combat.round });
const half = await startMovementAction(combatant, "half");
assert.equal(half.limit, 5);
assert.equal(checkTo(point(300)), undefined);
assert.equal(checkTo(point(300), [point(400)]), false);
token.movementHistory.push(point(200));
assert.equal(checkTo(point(300)), undefined);
assert.equal(checkTo(point(301)), false);
token.movementHistory.push(point(300));
const progress = getMovementAction(combatant);
assert.deepEqual([progress.distance, progress.rawDistance, progress.difficultDistance], [5, 3, 2]);
await finishMovementAction(combatant, half.id);

combat.round++;
await refreshTurnResources(combatant, { round: combat.round });
const run = await startMovementAction(combatant, "run");
const tryRisk = modifier => updateActionEconomy(combatant, save => resolveTerrainRisk(combatant, run, modifier, save));
assert.equal(await tryRisk(null), true);
assert.equal(rolls, 0);
assert.equal(await tryRisk(10), true);
assert.equal(await tryRisk(10), true);
assert.equal(await tryRisk(20), true);
assert.equal(getTerrainRisk(combatant).test.roll, 45);
assert.equal(await tryRisk(-20), false);
assert.equal(getTerrainRisk(combatant).modifier, -20);
assert.equal(getTerrainRisk(combatant).test.roll, 45);
assert.equal(rolls, 1);
assert.equal(isProne(actor), true);
assert.equal(getMovementAction(combatant), null);
assert.equal(getActionEconomy(combatant).actionPoints, 0);

combat.round++;
await refreshTurnResources(combatant, { round: combat.round });
assert.equal(getTerrainRisk(combatant), null);
await actor.toggleStatusEffect("prone", { active: false });
actor.system.characteristics.strength = { base: 50 };
actor.items.push({ type: "skill", system: { key: "acrobatics", advance: 0, specialization: "" } });
token.movementHistory = [point(0)];
const jump = await startMovementAction(combatant, "jump", { traversal: { variant: "runningHorizontal", runUp: 8 } });
assert.equal(checkTo(point(300)), undefined);
token.movementHistory.push(point(300));
await assert.rejects(finishJumpRunUp(combatant, jump.id), /JumpRunUpRequired/);
assert.equal(checkTo(point(400)), undefined);
token.movementHistory.push(point(400));
const traversal = await finishJumpRunUp(combatant, jump.id);
assert.equal(traversal.runUp, 4);
assert.ok(traversal.limit > 0);
token.movementHistory.push(point(500));
await finishMovementAction(combatant, jump.id, { charge: true });
assert.equal(getTerrainRisk(combatant).modifier, -20);
assert.equal(getTerrainRisk(combatant).test.success, false);
assert.equal(getTurnActionUsage(combatant).attack, false);
assert.equal(getTraversalResult(combatant).charge, undefined);
assert.equal(isProne(actor), true);
console.log("Difficult terrain clipping, overlap, movement budget, exemptions, Run and Charge passed");
