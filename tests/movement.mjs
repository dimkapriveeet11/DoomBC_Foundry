import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  getActionEconomy, getRunAttackModifier, getTurnActionUsage, isDisengaging, isRunning, refreshTurnResources, spendAction
} from "../scripts/combat/action-economy.js";
import {
  checkMovementPath, finishMovementAction, getMovementAction, getMovementDetails, skipFullMoveFollowUp,
  spendFullMoveFollowUp, startMovementAction
} from "../scripts/combat/movement.js";
import { getBasicTestDetails, rollBasicTest } from "../scripts/rules/basic-test.js";

const trait = (traitKey, traitRating) => ({ type: "trait", flags: { doombc: { traitKey, traitRating } } });
const actor = {
  documentName: "Actor", items: [], system: { characteristics: { agility: { base: 43 } } }
};
assert.deepEqual(getMovementDetails(actor), { agilityBonus: 4, size: 0, modes: { ground: { speed: 4, half: 4, full: 8, run: 24 } } });
actor.items.push(trait("unnaturalAgility", 1), trait("size", -1), trait("flyer", 8), trait("hoverer", 5), trait("burrower", 2));
assert.deepEqual(getMovementDetails(actor), { agilityBonus: 5, size: -1, modes: {
  ground: { speed: 4, half: 4, full: 8, run: 24 }, burrower: { speed: 2, half: 2, full: 4, run: 12 },
  hoverer: { speed: 5, half: 5, full: 10, run: 30 }, flyer: { speed: 8, half: 8, full: 16, run: 48 }
} });
assert.equal(getMovementDetails({ ...actor, items: [{ type: "trait", name: "Size (−2)" }] }).size, -2);
assert.equal(getMovementDetails({ items: [trait("size", -2)] }).modes.ground.speed, 0.5);
assert.equal(getMovementDetails({ items: [trait("size", -2)] }).modes.ground.run, 3);
assert.equal(getMovementDetails({ ...actor, items: [trait("size", 2)] }).modes.ground.speed, 6);

let lastId = 0;
globalThis.foundry = { utils: { randomID: () => String(++lastId) } };
globalThis.game = { i18n: { lang: "en", localize: key => key, format: (key, values) => `${key} ${JSON.stringify(values)}` } };
const warnings = [];
globalThis.ui = { notifications: { warn: message => warnings.push(message) } };
const combat = { started: true, round: 1 };
const combatant = {
  documentName: "Combatant", id: "character", actor, parent: combat, isOwner: true,
  getFlag() { return this.saved; },
  async setFlag(_scope, _key, changes) { this.saved = { ...this.saved, ...structuredClone(changes) }; }
};
const token = {
  combatant, parent: { grid: { units: "m" } }, movementHistory: [0, 3],
  measureMovementPath(waypoints) { return { distance: waypoints.at(-1) }; }
};
Object.assign(combatant, { token });
combat.combatant = combatant;
await refreshTurnResources(combatant, { round: combat.round });
const path = (history, passed, pending = 0) => ({ history: { distance: history }, passed: { distance: passed }, pending: { distance: pending } });

const half = await startMovementAction(combatant, "half");
assert.equal(half.limit, 4);
assert.equal(getActionEconomy(combatant).actionPoints, 1);
assert.equal(checkMovementPath(token, path(3, 2, 2), {}), undefined);
assert.equal(checkMovementPath(token, path(3, 2, 3), {}), false);
token.movementHistory.push(5);
assert.equal(getMovementAction(combatant).distance, 2);
assert.equal(checkMovementPath(token, path(5, 3), {}), false);
assert.match(warnings.at(-1), /remaining.*2/);
assert.equal(checkMovementPath(token, path(5, 3), { isUndo: true }), undefined);
await assert.rejects(startMovementAction(combatant, "half"), /MovementPending/);
await finishMovementAction(combatant, half.id);
assert.equal(getMovementAction(combatant), null);
await assert.rejects(startMovementAction(combatant, "full"), /NoActionPoints/);

combat.round++;
await refreshTurnResources(combatant, { round: combat.round });
token.parent.grid.units = "ft";
token.movementHistory = [];
const full = await startMovementAction(combatant, "full");
assert.equal(full.limit, 8);
assert.equal(getActionEconomy(combatant).actionPoints, 0);
assert.equal(checkMovementPath(token, path(0, 25), {}), undefined);
assert.equal(checkMovementPath(token, path(0, 27), {}), false);
await finishMovementAction(combatant, full.id);
await assert.rejects(spendFullMoveFollowUp(combatant, full.id, { types: ["attack"] }), /MovementFollowUpAttack/);
await assert.rejects(spendFullMoveFollowUp(combatant, full.id, { test: { characteristic: "missing" } }), /Характеристику/);
assert.equal(getMovementAction(combatant).phase, "followUp");
const rolls = [21, 88, 52, 33, 54];
globalThis.Roll = class {
  async evaluate() { return { total: rolls.shift() }; }
};
const test = await spendFullMoveFollowUp(combatant, full.id, { types: ["concentration"], test: { characteristic: "agility", chat: false } });
assert.deepEqual(test.rolls, [21, 88]);
assert.equal(test.roll, 88);
assert.equal(test.rollBias, "disadvantage");
assert.deepEqual(getTurnActionUsage(combatant), { concentration: true, attack: false });
assert.equal(getActionEconomy(combatant).actionPoints, 0);
await assert.rejects(spendFullMoveFollowUp(combatant, full.id), /MovementUnavailable/);
assert.equal((await rollBasicTest(actor, { characteristic: "agility", advantage: true, disadvantage: true })).roll, 52);
assert.equal((await rollBasicTest(actor, { characteristic: "agility", advantage: true })).roll, 33);

token.parent.grid.units = "m";
combat.round++;
await refreshTurnResources(combatant, { round: combat.round });
const special = await startMovementAction(combatant, "full", { mode: "flyer" });
assert.equal(special.limit, 16);
await finishMovementAction(combatant, special.id);
const bonusMove = await startMovementAction(combatant, "half", { followUpId: special.id });
assert.equal(bonusMove.limit, 4);
assert.equal(getActionEconomy(combatant).actionPoints, 0);
await assert.rejects(skipFullMoveFollowUp(combatant, special.id), /MovementUnavailable/);
await finishMovementAction(combatant, bonusMove.id);
assert.equal(getMovementAction(combatant), null);

combat.round++;
await refreshTurnResources(combatant, { round: combat.round });
const stale = await startMovementAction(combatant, "half");
combat.round++;
assert.equal(getMovementAction(combatant), null);
await assert.rejects(finishMovementAction(combatant, stale.id), /MovementUnavailable/);
await refreshTurnResources(combatant, { round: combat.round });
assert.equal(getActionEconomy(combatant).actionPoints, 2);

await spendAction(combatant, "half");
await assert.rejects(startMovementAction(combatant, "run"), /NoActionPoints/);
assert.equal(isRunning(combatant), false);

combat.round++;
await refreshTurnResources(combatant, { round: combat.round });
const run = await startMovementAction(combatant, "run");
assert.equal(run.limit, 24);
assert.equal(getActionEconomy(combatant).actionPoints, 0);
assert.equal(checkMovementPath(token, path(0, 20, 4), {}), undefined);
assert.equal(checkMovementPath(token, path(0, 20, 4.5), {}), false);
assert.equal(await finishMovementAction(combatant, run.id), null);
assert.equal(getMovementAction(combatant), null);
assert.equal(isRunning(combatant), true);
await assert.rejects(spendAction(combatant, "reaction"), /RunningReaction/);
await assert.rejects(spendAction(combatant, "reaction", { types: ["reaction", "evasion"] }), /RunningReaction/);

combat.combatant = { id: "another" };
combat.round++;
const restored = { ...combatant, saved: structuredClone(combatant.saved) };
assert.equal(isRunning(restored), true);
await assert.rejects(spendAction(restored, "reaction"), /RunningReaction/);
assert.equal(getRunAttackModifier(restored, "ranged"), -20);
assert.equal(getRunAttackModifier(restored, "melee"), 20);
const shot = { characteristic: "agility", attack: { target: restored, type: "ranged" } };
assert.equal(getBasicTestDetails(actor, { ...shot, modifiers: [10] }).target, 33);
assert.equal(getBasicTestDetails(actor, { ...shot, attack: { ...shot.attack, type: "melee" } }).target, 63);
assert.equal(getBasicTestDetails(actor, { characteristic: "agility", context: "attack" }).target, 43);
assert.throws(() => getBasicTestDetails(actor, { ...shot, attack: { target: actor, type: "ranged" } }), /AttackTargetInvalid/);

combat.combatant = restored;
assert.equal(isRunning(restored), false);
assert.equal(getBasicTestDetails(actor, shot).target, 43);
await refreshTurnResources(restored, { round: combat.round });
await spendAction(restored, "reaction");
assert.equal(getActionEconomy(restored).reactions, 0);

const freeAttack = { characteristic: "agility", attack: { target: restored, type: "melee", trigger: "leavingMelee" } };
assert.equal(getBasicTestDetails(actor, freeAttack).target, 43);
await spendAction(restored, "half");
await assert.rejects(startMovementAction(restored, "disengage"), /NoActionPoints/);
assert.equal(isDisengaging(restored), false);

combat.round++;
await refreshTurnResources(restored, { round: combat.round });
const disengage = await startMovementAction(restored, "disengage");
assert.equal(disengage.limit, 4);
assert.equal(getActionEconomy(restored).actionPoints, 0);
assert.equal(isRunning(restored), false);
assert.equal(getActionEconomy(restored).reactions, 1);
assert.equal(isDisengaging(restored), true);
token.combatant = restored;
assert.equal(checkMovementPath(token, path(0, 3, 1), {}), undefined);
assert.equal(checkMovementPath(token, path(0, 3, 2), {}), false);
await assert.rejects(rollBasicTest(actor, freeAttack), /DisengageProtects/);
assert.throws(() => getBasicTestDetails(actor, { ...freeAttack, attack: { ...freeAttack.attack, type: "ranged" } }), /AttackTriggerInvalid/);
assert.equal(getBasicTestDetails(actor, { ...freeAttack, attack: { target: restored, type: "melee" } }).target, 43);
await spendAction(restored, "reaction");

assert.equal(await finishMovementAction(restored, disengage.id), null);
assert.equal(isDisengaging(restored), false);
assert.equal(getBasicTestDetails(actor, freeAttack).target, 43);
await assert.rejects(spendFullMoveFollowUp(restored, disengage.id), /MovementUnavailable/);

combat.round++;
await refreshTurnResources(restored, { round: combat.round });
const airborne = await startMovementAction(restored, "disengage", { mode: "flyer" });
assert.equal(airborne.limit, 8);
combat.combatant = { id: "another" };
assert.equal(isDisengaging(restored), false);
assert.equal(getBasicTestDetails(actor, freeAttack).target, 43);

// Foundry expands dotted keys into objects before loading a translation file.
for (const language of ["en", "ru"]) {
  const strings = JSON.parse(readFileSync(new URL(`../lang/${language}.json`, import.meta.url), "utf8"));
  for (const key of Object.keys(strings)) {
    const path = key.split(".");
    while (path.pop() && path.length) assert.ok(!Object.hasOwn(strings, path.join(".")), `Conflicting ${language} key: ${key}`);
  }
}

console.log("SPD, movement budgets, Full Move, Disadvantage, Run, and Disengage passed");
