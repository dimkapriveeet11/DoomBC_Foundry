import assert from "node:assert/strict";
import {
  canSpendDelayedAction, getActionEconomy, getSimultaneousAction, refreshTurnResources, spendAction, spendDelayedAction
} from "../scripts/combat/action-economy.js";
import {
  advanceSimultaneousAction, getSimultaneousActionOrder, startSimultaneousAction
} from "../scripts/combat/simultaneous-actions.js";

let lastId = 0;
globalThis.foundry = { utils: { randomID: () => String(++lastId) } };
globalThis.game = { i18n: { localize: key => key }, user: { isGM: true } };

const combat = {
  started: true, round: 2, combatants: new Map(),
  getFlag() { return this.saved; },
  async setFlag(_scope, _key, value) { this.saved = structuredClone(value); }
};

function makeCombatant(id, agility, initiative) {
  const combatant = {
    id, initiative, parent: combat, isOwner: true,
    actor: { system: { characteristics: { agility: { base: agility } } }, items: [] },
    flags: { doombc: { initiativeAgility: 99 } },
    getFlag() { return this.saved; },
    async setFlag(_scope, _key, value) { this.saved = { ...this.saved, ...structuredClone(value) }; }
  };
  combat.combatants.set(id, combatant);
  return combatant;
}

const acting = makeCombatant("acting", 60, 11);
const responding = makeCombatant("responding", 40, 15);
combat.combatant = acting;
await refreshTurnResources(acting, { round: combat.round });
responding.saved = { round: 1, actionPoints: 0, reactions: 1, delayedAction: "reserved" };

// Current Agility has priority over the rolled Initiative and saved initiative tie-breaker.
assert.deepEqual(getSimultaneousActionOrder(acting, responding), { firstId: acting.id, criterion: "agility" });
await assert.rejects(startSimultaneousAction(combat, acting.id), /SimultaneousResponder/);
game.user.isGM = false;
await assert.rejects(startSimultaneousAction(combat, responding.id), /SimultaneousPermission/);
game.user.isGM = true;

let action = await startSimultaneousAction(combat, responding.id, { source: "delay" });
assert.equal(action.phase, "acting");
await assert.rejects(startSimultaneousAction(combat, responding.id), /SimultaneousPending/);
assert.equal(canSpendDelayedAction(responding), false);
await assert.rejects(spendDelayedAction(responding, "half"), /SimultaneousWait/);
await spendAction(acting, "half");

action = await advanceSimultaneousAction(combat, action.id, "acting");
assert.equal(action.phase, "followUp");
await assert.rejects(advanceSimultaneousAction(combat, action.id, "acting"), /SimultaneousStale/);
await assert.rejects(spendAction(acting, "half"), /SimultaneousFollowUpCost/);
await spendAction(acting, "free");
await spendAction(acting, "reaction");
await assert.rejects(spendDelayedAction(responding, "free"), /SimultaneousWait/);

action = await advanceSimultaneousAction(combat, action.id, "followUp");
assert.equal(action.phase, "responding");
assert.equal(canSpendDelayedAction(responding), true);
const restored = { ...combat, saved: structuredClone(combat.saved) };
assert.deepEqual(getSimultaneousAction(restored), action);
await assert.rejects(advanceSimultaneousAction(combat, action.id, "responding"), /SimultaneousSpendDelay/);
await spendDelayedAction(responding, "half");
action = await advanceSimultaneousAction(combat, action.id, "responding");
assert.equal(action.phase, "complete");
assert.equal(getActionEconomy(responding).reactions, 1);
await spendAction(acting, "half");
await assert.rejects(startSimultaneousAction(combat, responding.id, { source: "delay" }), /DelayUnavailable/);

responding.actor.system.characteristics.agility.base = 60;
assert.deepEqual(getSimultaneousActionOrder(acting, responding), { firstId: responding.id, criterion: "initiative" });
action = await startSimultaneousAction(combat, responding.id);
assert.equal(action.phase, "responding");
await assert.rejects(spendAction(acting, "free"), /SimultaneousWait/);
await spendAction(responding, "reaction");
action = await advanceSimultaneousAction(combat, action.id, "responding");
assert.equal(action.phase, "decision");
await assert.rejects(advanceSimultaneousAction(combat, action.id, "decision"), /SimultaneousDecision/);
assert.equal((await advanceSimultaneousAction(combat, action.id, "decision", "interrupt")).phase, "interrupted");
await spendAction(acting, "free");

responding.initiative = acting.initiative;
assert.deepEqual(getSimultaneousActionOrder(acting, responding), { firstId: null, criterion: "gm" });
await assert.rejects(startSimultaneousAction(combat, responding.id), /SimultaneousTie/);
action = await startSimultaneousAction(combat, responding.id, { tieFirstId: responding.id });
await advanceSimultaneousAction(combat, action.id, "responding");
assert.equal((await advanceSimultaneousAction(combat, action.id, "decision", "continue")).phase, "acting");
assert.equal((await advanceSimultaneousAction(combat, action.id, "acting")).phase, "complete");

action = await startSimultaneousAction(combat, responding.id, { tieFirstId: acting.id });
await advanceSimultaneousAction(combat, action.id, "acting", "cancel");
assert.equal(getSimultaneousAction(combat), null);
action = await startSimultaneousAction(combat, responding.id, { tieFirstId: acting.id });
combat.round++;
assert.equal(getSimultaneousAction(combat), null);
await assert.rejects(advanceSimultaneousAction(combat, action.id, "acting"), /SimultaneousStale/);

console.log("Simultaneous priority, action order, Delay, interruptions and stale turns passed");
