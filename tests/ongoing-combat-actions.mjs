import assert from "node:assert/strict";
import { getActionEconomy, getTurnActionUsage, refreshTurnResources, spendAction } from "../scripts/combat/action-economy.js";
import {
  advanceOngoingAction, canAdvanceOngoingAction, canStartOngoingAction, getOngoingAction,
  interruptOngoingAction, recordOngoingActionTest, startOngoingAction
} from "../scripts/combat/ongoing-actions.js";

class Combatant {
  constructor(id, parent, resources) {
    Object.assign(this, { id, parent, resources, isOwner: true, rejectWrite: false });
  }

  getFlag(scope, key) {
    assert.equal(scope, "doombc");
    assert.equal(key, "actionEconomy");
    return this.resources;
  }

  async setFlag(scope, key, values) {
    if (this.rejectWrite) throw new Error("Write failed");
    const saved = this.getFlag(scope, key);
    this.resources = { ...saved, ...structuredClone(values) };
    if (values.usedTypes) this.resources.usedTypes = { ...saved?.usedTypes, ...values.usedTypes };
  }
}

let id = 0;
globalThis.foundry = { utils: { randomID: () => String(++id) } };
globalThis.game = { i18n: { localize: key => key } };

const combat = { started: true, round: 1, combatant: null };
let actor = new Combatant("first", combat);
const other = new Combatant("second", combat);
const startTurn = async (round, combatant = actor) => {
  Object.assign(combat, { round, combatant });
  await refreshTurnResources(combatant, { round });
};
const points = () => getActionEconomy(actor).actionPoints;
const state = (status, completedTurns, checkpoint = 0) => {
  const action = getOngoingAction(actor);
  assert.deepEqual({ status: action.status, completedTurns: action.completedTurns, checkpoint: action.checkpoint },
    { status, completedTurns, checkpoint });
  return action;
};

assert.equal(getOngoingAction(actor), null);
await startTurn(1);
await assert.rejects(startOngoingAction(actor, { kind: "long", turns: 1 }), /OngoingTurnsInvalid/);
await assert.rejects(startOngoingAction(actor, { kind: "extended", turns: 2, testEvery: 3 }), /OngoingIntervalInvalid/);
assert.equal(points(), 2);
assert.ok(canStartOngoingAction(actor));
actor.rejectWrite = true;
await assert.rejects(startOngoingAction(actor, { kind: "long", turns: 2 }), /Write failed/);
assert.equal(points(), 2);
assert.equal(getOngoingAction(actor), null);
actor.rejectWrite = false;

const long = await startOngoingAction(actor, { kind: "long", name: " Study the lock ", turns: 2, requiresTest: true,
  types: ["concentration", "mental"] });
assert.equal(long.name, "Study the lock");
assert.equal(points(), 0);
assert.equal(getTurnActionUsage(actor).concentration, true);
assert.equal(canAdvanceOngoingAction(actor, long), false);
await assert.rejects(advanceOngoingAction(actor, long.id), /OngoingAlreadyPaid/);
await assert.rejects(startOngoingAction(actor, { kind: "long", turns: 2 }), /OngoingAlreadyActive/);
await assert.rejects(recordOngoingActionTest(actor, long.id), /OngoingNoTest/);

await startTurn(1, other);
await interruptOngoingAction(actor, long.id);
state("interrupted", 0);
assert.equal(points(), 0);
await startTurn(2);
await advanceOngoingAction(actor, long.id);
state("working", 1);
assert.equal(points(), 0);
await startTurn(3);
await advanceOngoingAction(actor, long.id);
state("testDue", 2);
await assert.rejects(advanceOngoingAction(actor, long.id), /OngoingTestRequired/);
await recordOngoingActionTest(actor, long.id);
state("complete", 2, 2);
await assert.rejects(interruptOngoingAction(actor, long.id), /OngoingUnavailable/);

await startTurn(4);
const ext = await startOngoingAction(actor, { kind: "extended", turns: 5, testEvery: 2, types: ["physical"] });
await assert.rejects(interruptOngoingAction(actor, long.id), /OngoingUnavailable/);
await startTurn(5);
actor = new Combatant("first", combat, structuredClone(actor.resources));
combat.combatant = actor;
state("working", 1);
assert.ok(canAdvanceOngoingAction(actor, getOngoingAction(actor)));
const results = await Promise.allSettled([advanceOngoingAction(actor, ext.id), advanceOngoingAction(actor, ext.id)]);
assert.deepEqual(results.map(result => result.status), ["fulfilled", "rejected"]);
state("testDue", 2);
actor.isOwner = false;
await assert.rejects(recordOngoingActionTest(actor, ext.id), /Permission/);
actor.isOwner = true;
await recordOngoingActionTest(actor, ext.id);
state("working", 2, 2);
await startTurn(6);
await advanceOngoingAction(actor, ext.id);
state("working", 3, 2);
await interruptOngoingAction(actor, ext.id);
state("interrupted", 2, 2);
await assert.rejects(advanceOngoingAction(actor, ext.id), /OngoingAlreadyPaid/);
assert.equal(points(), 0);
assert.equal(getOngoingAction(other), null);

await startTurn(7);
await spendAction(actor, "half");
await assert.rejects(advanceOngoingAction(actor, ext.id), /NoActionPoints/);
state("interrupted", 2, 2);
assert.equal(points(), 1);
await startTurn(8);
await advanceOngoingAction(actor, ext.id);
state("working", 3, 2);
await startTurn(9);
await advanceOngoingAction(actor, ext.id);
state("testDue", 4, 2);
await recordOngoingActionTest(actor, ext.id);
await startTurn(10);
await advanceOngoingAction(actor, ext.id);
state("testDue", 5, 4);
await recordOngoingActionTest(actor, ext.id);
state("complete", 5, 5);
console.log("Multi-turn actions passed");
