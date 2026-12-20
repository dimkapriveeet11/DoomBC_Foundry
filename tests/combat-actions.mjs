import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  canStartDelay, combatActionTypes, getActionEconomy, getDelayedAction, getTurnActionUsage,
  refreshTurnResources, spendAction, spendDelayedAction, startDelay
} from "../scripts/combat/action-economy.js";

class Combatant {
  constructor(id, parent, saved) {
    Object.assign(this, { id, parent, saved, isOwner: true, writes: 0 });
  }

  getFlag(scope, key) {
    assert.equal(scope, "doombc");
    assert.equal(key, "actionEconomy");
    return this.saved;
  }

  async setFlag(scope, key, values) {
    const saved = this.getFlag(scope, key);
    this.saved = { ...saved, ...values };
    if (values.usedTypes) this.saved.usedTypes = { ...saved?.usedTypes, ...values.usedTypes };
    this.writes++;
  }
}

globalThis.game = { i18n: { localize: key => key } };

const combat = { started: false, round: 0, combatant: null };
const first = new Combatant("first", combat);
const second = new Combatant("second", combat);
const expectResources = (combatant, round, actionPoints, reactions) => {
  assert.deepEqual(getActionEconomy(combatant), { round, actionPoints, reactions });
};

await assert.rejects(spendAction(first, "half"), /CombatInactive/);
Object.assign(combat, { started: true, round: 1, combatant: first });
await refreshTurnResources(first, { round: 1 });
await refreshTurnResources(second, { round: 1, skipped: true });
expectResources(first, 1, 2, 1);
expectResources(second, 0, 0, 0);
await assert.rejects(spendAction(second, "reaction"), /NoReaction/);
await assert.rejects(spendAction(second, "free"), /OwnTurn/);
await assert.rejects(spendAction(first, "toString"), /UnknownAction/);
first.isOwner = false;
await assert.rejects(spendAction(first, "half"), /Permission/);
first.isOwner = true;
await spendAction(first, "free");
assert.equal(first.writes, 1);
await spendAction(first, "half");
await assert.rejects(spendAction(first, "full"), /NoActionPoints/);
await refreshTurnResources(first, { round: 1 });
expectResources(first, 1, 1, 1);

combat.combatant = second;
await refreshTurnResources(second, { round: 1 });
await assert.rejects(spendAction(first, "half"), /OwnTurn/);
await spendAction(first, "reaction");
await assert.rejects(spendAction(first, "reaction"), /NoReaction/);
expectResources(first, 1, 1, 0);
expectResources(second, 1, 2, 1);

Object.assign(combat, { round: 2, combatant: first });
await refreshTurnResources(first, { round: 2 });
expectResources(first, 2, 2, 1);
expectResources(second, 1, 2, 1);
const results = await Promise.allSettled([spendAction(first, "full"), spendAction(first, "half")]);
assert.deepEqual(results.map(result => result.status), ["fulfilled", "rejected"]);
assert.match(results[1].reason.message, /NoActionPoints/);

const reloaded = new Combatant("first", combat, structuredClone(first.saved));
combat.combatant = reloaded;
await refreshTurnResources(reloaded, { round: 2 });
await refreshTurnResources(reloaded, { round: 1 });
assert.equal(reloaded.writes, 0);
expectResources(reloaded, 2, 0, 1);
await spendAction(reloaded, "reaction");
expectResources(reloaded, 2, 0, 0);

const writeFlag = reloaded.setFlag;
reloaded.setFlag = async () => { throw new Error("Write failed"); };
await assert.rejects(refreshTurnResources(reloaded, { round: 3 }), /Write failed/);
expectResources(reloaded, 2, 0, 0);
reloaded.setFlag = writeFlag;
await refreshTurnResources(reloaded, { round: 3 });
expectResources(reloaded, 3, 2, 1);

Object.assign(combat, { round: 3, combatant: reloaded });
const attack = { types: ["attack", "melee", "physical"] };
const concentration = { types: ["concentration", "mental"] };
const both = { types: ["attack", "concentration"] };
const unused = { attack: false, concentration: false };
assert.deepEqual(getTurnActionUsage(reloaded), unused);
await assert.rejects(spendAction(reloaded, "half", { types: "attack" }), /UnknownType/);
await assert.rejects(spendAction(reloaded, "half", { types: ["unknown"] }), /UnknownType/);
await assert.rejects(spendAction(reloaded, "free", { types: ["reaction"] }), /ReactionCost/);
expectResources(reloaded, 3, 2, 1);

await spendAction(reloaded, "free", attack);
await assert.rejects(spendAction(reloaded, "half", both), /AttackLimit/);
assert.deepEqual(getTurnActionUsage(reloaded), { attack: true, concentration: false });
expectResources(reloaded, 3, 2, 1);
await spendAction(reloaded, "half", concentration);
await assert.rejects(spendAction(reloaded, "half", concentration), /ConcentrationLimit/);
assert.deepEqual(getTurnActionUsage(reloaded), { attack: true, concentration: true });
expectResources(reloaded, 3, 1, 1);

const restored = new Combatant("first", combat, structuredClone(reloaded.saved));
combat.combatant = restored;
await refreshTurnResources(restored, { round: 3 });
await assert.rejects(spendAction(restored, "half", attack), /AttackLimit/);
await assert.rejects(spendAction(restored, "reaction", { types: ["reaction", "attack"] }), /AttackLimit/);
expectResources(restored, 3, 1, 1);

combat.combatant = second;
await refreshTurnResources(second, { round: 3 });
await spendAction(restored, "reaction", { types: ["reaction", "attack"] });
expectResources(restored, 3, 1, 0);
assert.deepEqual(getTurnActionUsage(second), unused);
await spendAction(second, "half", both);
assert.deepEqual(getTurnActionUsage(second), { attack: true, concentration: true });
expectResources(second, 3, 1, 1);

Object.assign(combat, { round: 4, combatant: restored });
await refreshTurnResources(restored, { round: 4 });
assert.deepEqual(getTurnActionUsage(restored), unused);
const simultaneous = await Promise.allSettled([spendAction(restored, "half", both), spendAction(restored, "half", concentration)]);
assert.deepEqual(simultaneous.map(result => result.status), ["fulfilled", "rejected"]);
assert.match(simultaneous[1].reason.message, /ConcentrationLimit/);
expectResources(restored, 4, 1, 1);

const legacy = new Combatant("legacy", combat, { round: 4, actionPoints: 1, reactions: 1 });
combat.combatant = legacy;
assert.deepEqual(getTurnActionUsage(legacy), unused);
await spendAction(legacy, "half", attack);
assert.deepEqual(getTurnActionUsage(legacy), { attack: true, concentration: false });

const delayedCombat = { started: true, round: 1 };
const lead = new Combatant("lead", delayedCombat);
const follow = new Combatant("follow", delayedCombat);
delayedCombat.combatant = lead;
let advances = 0;
delayedCombat.nextTurn = async () => {
  advances++;
  if (delayedCombat.combatant.id === follow.id) delayedCombat.round++;
  delayedCombat.combatant = delayedCombat.combatant.id === lead.id ? follow : lead;
  await refreshTurnResources(delayedCombat.combatant, { round: delayedCombat.round });
};

await assert.rejects(startDelay(follow), /OwnTurn/);
await assert.rejects(startDelay(lead), /NoActionPoints/);
await refreshTurnResources(lead, { round: 1 });
await spendAction(lead, "half", attack);
assert.equal(canStartDelay(lead), true);
await Promise.all([startDelay(lead), startDelay(lead)]);
assert.equal(advances, 1);
assert.equal(delayedCombat.combatant, follow);
expectResources(lead, 1, 0, 1);

const restoredLead = new Combatant("lead", delayedCombat, structuredClone(lead.saved));
assert.deepEqual(getDelayedAction(restoredLead), { status: "available", attackAllowed: false });
await assert.rejects(spendDelayedAction(restoredLead, "half", attack), /DelayAttackLimit/);
await assert.rejects(spendDelayedAction(restoredLead, "full"), /DelayInvalidCost/);
await assert.rejects(spendDelayedAction(restoredLead, "free", { types: ["reaction"] }), /ReactionCost/);
await assert.rejects(spendAction(restoredLead, "half"), /OwnTurn/);
await spendAction(restoredLead, "reaction");
const spends = await Promise.allSettled([spendDelayedAction(restoredLead, "free"), spendDelayedAction(restoredLead, "half")]);
assert.equal(spends[0].status, "fulfilled");
assert.match(spends[1].reason.message, /DelayUnavailable/);
assert.equal(getDelayedAction(restoredLead), null);
expectResources(restoredLead, 1, 0, 0);

await startDelay(follow);
assert.equal(delayedCombat.round, 2);
assert.deepEqual(getDelayedAction(follow), { status: "available", attackAllowed: true });
follow.isOwner = false;
await assert.rejects(spendDelayedAction(follow, "half", attack), /Permission/);
follow.isOwner = true;
await spendDelayedAction(follow, "half", attack);
assert.equal(getDelayedAction(follow), null);

const nextTurn = delayedCombat.nextTurn;
delayedCombat.nextTurn = async () => {};
await assert.rejects(startDelay(lead), /DelayAdvanceFailed/);
expectResources(lead, 2, 0, 1);
assert.deepEqual(getDelayedAction(lead), { status: "pending", attackAllowed: true });
await assert.rejects(spendAction(lead, "free"), /DelayTurnEnded/);
await assert.rejects(spendDelayedAction(lead, "free"), /DelayUnavailable/);
delayedCombat.nextTurn = nextTurn;
await startDelay(lead);
assert.equal(getDelayedAction(lead).status, "available");
await delayedCombat.nextTurn();
assert.equal(getDelayedAction(lead), null);
await assert.rejects(spendDelayedAction(lead, "free"), /DelayUnavailable/);
expectResources(lead, 3, 2, 1);

for (const language of ["en", "ru"]) {
  const locale = JSON.parse(readFileSync(new URL(`../lang/${language}.json`, import.meta.url), "utf8"));
  for (const label of Object.values(combatActionTypes)) assert.ok(locale[`DOOMBC.CombatActions.Type.${label}`]);
}
console.log("Combat actions, turn limits and Delay passed");
