import assert from "node:assert/strict";
import { getActionEconomy, getDashCover, refreshTurnResources } from "../scripts/combat/action-economy.js";
import { getCoverAt } from "../scripts/combat/cover.js";
import { checkMovementPath, finishMovementAction, getMovementAction, startMovementAction } from "../scripts/combat/movement.js";
import { getBasicTestDetails, rollBasicTest } from "../scripts/rules/basic-test.js";

let lastId = 0;
let confirmReroll = false;
globalThis.foundry = { utils: { randomID: () => String(++lastId) }, applications: { api: { DialogV2: {
  confirm: async () => confirmReroll
} } } };
globalThis.game = { i18n: { lang: "en", localize: key => key, format: key => key } };
const warnings = [];
globalThis.ui = { notifications: { warn: message => warnings.push(message) } };
const actor = {
  documentName: "Actor", items: [{ type: "skill", system: { key: "dodge", advance: 0, specialization: "" } }],
  system: { characteristics: { agility: { base: 43 }, willpower: { base: 55 }, ballisticSkill: { base: 55 } } }
};
const combat = { started: true, round: 1 };
const combatant = {
  documentName: "Combatant", id: "mover", actor, parent: combat, isOwner: true,
  getFlag() { return this.saved; },
  async setFlag(_scope, _key, changes) { this.saved = { ...this.saved, ...structuredClone(changes) }; }
};
const cover = (id, armor, from, to) => ({ id, name: id, getFlag: () => armor, from, to });
const token = {
  combatant, parent: { grid: { units: "m" }, regions: [cover("uncategorized", null, 2, 7),
    cover("light", 3, 0, 1), cover("origin", 7, 0, 1), cover("destination", 2, 7, 10)] },
  x: 4, movementHistory: [],
  testInsideRegion(region, { x = this.x } = {}) { return x >= region.from && x <= region.to; }
};
combatant.token = token;
combat.combatant = combatant;
await refreshTurnResources(combatant, { round: combat.round });
await assert.rejects(startMovementAction(combatant, "coverDash"), /CoverDashStart/);
assert.equal(getActionEconomy(combatant).actionPoints, 2);

token.x = 0;
const source = { id: "origin", name: "origin", armor: 7 };
assert.deepEqual(getCoverAt(token), source);
const dash = await startMovementAction(combatant, "coverDash");
assert.equal(dash.limit, 8);
assert.equal(getActionEconomy(combatant).actionPoints, 0);
assert.deepEqual(getDashCover(combatant), source);
assert.deepEqual(getDashCover({ ...combatant, saved: structuredClone(combatant.saved) }), source);
const path = (x, distance, pending = { distance: 0, waypoints: [] }) => ({
  history: { distance: 0 }, passed: { distance }, destination: { x }, pending
});
assert.equal(checkMovementPath(token, path(6, 6), {}), false);
assert.match(warnings.at(-1), /CoverDashEnd/);
assert.equal(checkMovementPath(token, path(9, 9), {}), false);
assert.match(warnings.at(-1), /MovementTooFar/);
assert.equal(checkMovementPath(token, path(4, 4, { distance: 4, waypoints: [{ x: 8 }] }), {}), undefined);
token.x = 4;
await assert.rejects(finishMovementAction(combatant, dash.id), /CoverDashEnd/);
assert.equal(getMovementAction(combatant).id, dash.id);
token.x = 8;
const shot = getBasicTestDetails(actor, { characteristic: "ballisticSkill", attack: { target: combatant, type: "ranged" } });
assert.equal(shot.target, 55);
assert.deepEqual(shot.targetCover, source);
assert.equal(getBasicTestDetails(actor, { characteristic: "agility", attack: { target: combatant, type: "melee" } }).targetCover, undefined);

let dice = [85, 23, 54, 90, 12, 32, 90, 12, 87, 30, 94, 15, 20];
globalThis.Roll = class {
  async evaluate() { assert.ok(dice.length); return { total: dice.shift() }; }
};
const dodge = { skill: "dodge", context: "evasion", combatant };
const suppression = { characteristic: "willpower", context: "suppression", combatant };
const rerolled = await rollBasicTest(actor, { ...dodge, reroll: "failure" });
assert.equal(rerolled.roll, 23);
assert.deepEqual(rerolled.rerolledFrom, { roll: 85 });
const worse = await rollBasicTest(actor, { ...suppression, reroll: "always" });
assert.equal(worse.roll, 90);
assert.equal(worse.success, false);
assert.deepEqual(worse.rerolledFrom, { roll: 54 });
const biased = await rollBasicTest(actor, { ...dodge, disadvantage: true, reroll: "always" });
assert.deepEqual(biased.rerolledFrom, { roll: 32, rolls: [12, 32] });
assert.deepEqual(biased.rolls, [90, 12]);
assert.equal(biased.roll, 90);
assert.equal((await rollBasicTest(actor, { ...dodge, reroll: "ask" })).roll, 87);
confirmReroll = true;
assert.equal((await rollBasicTest(actor, { ...dodge, reroll: "ask" })).roll, 94);
assert.equal((await rollBasicTest(actor, { characteristic: "agility", combatant, reroll: "always" })).roll, 15);

assert.equal(await finishMovementAction(combatant, dash.id), null);
assert.equal(getDashCover(combatant), null);
const outside = await rollBasicTest(actor, { ...dodge, reroll: "always" });
assert.equal(outside.roll, 20);
assert.equal(outside.rerolledFrom, undefined);
assert.equal(dice.length, 0);

console.log("Cover Dash endpoints, distance, starting armor, Evasion and Suppression rerolls passed");
