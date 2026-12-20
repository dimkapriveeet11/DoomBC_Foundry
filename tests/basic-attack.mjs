import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  getActionEconomy, getAimBonus, getDelayedAction, getTurnActionUsage, refreshTurnResources, spendAction, startDelay
} from "../scripts/combat/action-economy.js";
import { fullAim, getFullAimError, getHalfAimError, halfAim } from "../scripts/combat/aim.js";
import { getBasicAttackError, getBasicAttackTargets, rollBasicAttack } from "../scripts/combat/attack.js";
import { finishMovementAction, startMovementAction } from "../scripts/combat/movement.js";

const english = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
const dice = [];
const cards = [];
const messages = [];
let rolls = 0;
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d100"); }
  async evaluate() {
    rolls++;
    const value = dice.shift();
    assert.ok(value);
    return { total: typeof value === "function" ? value() : value };
  }
};
globalThis.game = {
  settings: { get: (_scope, key) => key === "messageMode" ? "gm" : undefined },
  i18n: {
    localize: key => english[key],
    format: (key, values) => english[key].replace(/\{(\w+)\}/g, (_, field) => values[field])
  }
};
globalThis.CONFIG = { ChatMessage: {
  modes: { public: {}, gm: {} },
  documentClass: {
    getSpeaker: ({ actor }) => ({ actor: actor.id }),
    async create(data, options) { messages.push({ data, options }); return { id: String(messages.length) }; }
  }
} };
let lastId = 0;
globalThis.foundry = { utils: { randomID: () => String(++lastId) }, applications: { handlebars: {
  async renderTemplate(path, data) {
    assert.equal(path, "systems/doombc/templates/chat/test-result.hbs");
    cards.push(data);
    return "<section></section>";
  }
} } };

const combat = {
  started: true, round: 1, combatants: new Map(),
  async nextTurn() { this.combatant = defender; }
};
function addCombatant(id, name) {
  const actor = {
    id, name, documentName: "Actor", items: [], statuses: new Set(),
    system: { characteristics: { weaponSkill: { base: 45 }, ballisticSkill: { base: 55 }, agility: { base: 50 } } }
  };
  const combatant = {
    id, name, actor, documentName: "Combatant", parent: combat, isOwner: true, visible: true,
    getFlag() { return this.saved; },
    async setFlag(_scope, _key, changes) {
      this.saved = { ...this.saved, ...changes };
      if (changes.usedTypes) this.saved.usedTypes = { ...this.previousTypes, ...changes.usedTypes };
      this.previousTypes = this.saved.usedTypes;
    }
  };
  combat.combatants.set(id, combatant);
  return combatant;
}
const attacker = addCombatant("attacker", "Scout");
const defender = addCombatant("defender", "Sentry [[1d100]]");
const hidden = addCombatant("hidden", "Hidden");
hidden.visible = false;
const begin = async round => {
  Object.assign(combat, { round, combatant: attacker });
  await refreshTurnResources(attacker, { round });
};
const attack = (type, options = {}) => rollBasicAttack(attacker, { targetId: defender.id, type, ...options });

await begin(1);
assert.deepEqual(getBasicAttackTargets(attacker), [defender]);
assert.equal(getBasicAttackError(attacker), null);
await assert.rejects(attack("toString"), /melee or ranged/);
await assert.rejects(attack("melee", { targetId: hidden.id }), /visible combatant/);
await assert.rejects(attack("melee", { targetId: attacker.id }), /visible combatant/);
await assert.rejects(attack("melee", { modifiers: [1.5] }), /целыми/);
attacker.saved.movementAction = { phase: "moving" };
await assert.rejects(attack("ranged"), /Finish the current movement/);
attacker.saved.movementAction = null;
attacker.isOwner = false;
await assert.rejects(attack("melee"), /cannot spend/);
attacker.isOwner = true;
assert.equal(rolls, 0);
assert.equal(getActionEconomy(attacker).actionPoints, 2);

defender.actor.statuses.add("prone");
dice.push(4);
const melee = await attack("melee", { modifiers: [-10] });
assert.equal(melee.characteristic, "weaponSkill");
assert.equal(melee.target, 55);
assert.equal(melee.attack.hits, 1);
assert.equal(melee.attack.evasionPenalty, -30);
assert.equal(getActionEconomy(attacker).actionPoints, 1);
assert.equal(getTurnActionUsage(attacker).attack, true);
assert.equal(cards.at(-1).title, "Melee Attack (WS)");
assert.ok(!cards.at(-1).name.includes("[["));
assert.deepEqual(cards.at(-1).metrics.at(-1), { label: "Hits", value: 1 });
assert.match(cards.at(-1).note, /-30 to Evasion/);
assert.equal(messages.at(-1).options.messageMode, "gm");
assert.equal(messages.at(-1).data.flags.doombc.testCard, "attack");
await assert.rejects(attack("ranged"), /already made an Attack/);
await startDelay(attacker);
assert.equal(getBasicAttackError(attacker, { delayed: true }), "DelayAttackLimit");
await assert.rejects(attack("melee", { delayed: true }), /already made an Attack/);
assert.equal(rolls, 1);

await begin(2);
dice.push(81);
const attempts = await Promise.allSettled([attack("ranged"), attack("ranged")]);
assert.deepEqual(attempts.map(result => result.status), ["fulfilled", "rejected"]);
const ranged = attempts[0].value;
assert.equal(ranged.characteristic, "ballisticSkill");
assert.equal(ranged.target, 35);
assert.equal(ranged.attack.hits, 0);
assert.equal(ranged.attack.evasionPenalty, 0);
assert.equal(getActionEconomy(attacker).actionPoints, 1);
assert.equal(cards.at(-1).note, null);
assert.equal(rolls, 2);

await begin(3);
await startDelay(attacker);
assert.equal(getDelayedAction(attacker).status, "available");
await assert.rejects(attack("melee"), /combatant’s turn/);
dice.push(30);
assert.equal((await attack("melee", { delayed: true, chat: false })).attack.hits, 1);
assert.equal(getDelayedAction(attacker), null);
assert.equal(getTurnActionUsage(defender).attack, false);
assert.equal(messages.length, 2);

await begin(4);
dice.push(() => {
  combat.combatant = defender;
  return 20;
});
await assert.rejects(attack("melee"), /turn changed/);
assert.equal(getActionEconomy(attacker).actionPoints, 2);
assert.equal(messages.length, 2);

await begin(5);
const automaticMiss = await attack("ranged", { modifiers: [-100], chat: false });
assert.equal(automaticMiss.roll, null);
assert.equal(automaticMiss.attack.hits, 0);
assert.equal(getActionEconomy(attacker).actionPoints, 1);
assert.equal(rolls, 4);

assert.equal(await halfAim(attacker), 10, "Aim is allowed after the attack for the current turn");
assert.equal(getTurnActionUsage(attacker).concentration, false);
assert.equal(getActionEconomy(attacker).actionPoints, 0);
await begin(6);
assert.equal(getAimBonus(attacker), 10, "starting the next turn preserves Aim");
await assert.rejects(attack("ranged", { targetId: "unknown" }), /visible combatant/);
assert.equal(getAimBonus(attacker), 10, "a rejected attack leaves Aim ready");
defender.actor.statuses.delete("prone");
dice.push(60);
const aimed = await attack("ranged");
assert.equal(aimed.target, 65);
assert.equal(aimed.aimBonus, 10);
assert.equal(aimed.attack.hits, 1);
assert.equal(getAimBonus(attacker), 0);
assert.deepEqual(cards.at(-1).breakdown.find(({ label }) => label === "Aim"), { label: "Aim", value: "+10" });

await begin(7);
await halfAim(attacker);
await spendAction(attacker, "free", { types: ["physical"] });
assert.equal(getAimBonus(attacker), 0, "a recorded Free Action interrupts Aim");
const move = await startMovementAction(attacker, "half");
assert.equal(getHalfAimError(attacker), "AimFinishMovement");
await assert.rejects(halfAim(attacker), /Finish the current movement/);
await finishMovementAction(attacker, move.id);

await begin(8);
await halfAim(attacker);
await halfAim(attacker);
assert.equal(getAimBonus(attacker), 10, "repeated Half Aim replaces the pending bonus");
combat.combatant = defender;
await spendAction(attacker, "reaction");
assert.equal(getAimBonus(attacker), 0, "a Reaction outside the turn interrupts Aim");

await begin(9);
await halfAim(attacker);
await startDelay(attacker);
assert.equal(getAimBonus(attacker), 0, "declaring Delay is an action");
assert.equal(await halfAim(attacker, { delayed: true }), 10);
assert.equal(getDelayedAction(attacker), null);
await begin(10);
assert.equal(getAimBonus(attacker), 10);
const full = await startMovementAction(attacker, "full");
assert.equal(getAimBonus(attacker), 0, "starting movement interrupts Aim");
assert.equal(getFullAimError(attacker), "AimFinishMovement");
await finishMovementAction(attacker, full.id);
assert.equal(getFullAimError(attacker), "NoActionPoints", "Full Aim cannot use the movement follow-up");
await assert.rejects(halfAim(attacker, { followUpId: "stale" }), /movement step is no longer available/i);
const followUpAims = await Promise.allSettled([
  halfAim(attacker, { followUpId: full.id }), halfAim(attacker, { followUpId: full.id })
]);
assert.deepEqual(followUpAims.map(result => result.status), ["fulfilled", "rejected"]);
assert.equal(getActionEconomy(attacker).actionPoints, 0);
await begin(11);
assert.equal(getAimBonus(attacker), 10);
dice.push(90);
assert.equal((await attack("melee", { chat: false })).attack.hits, 0);
assert.equal(getAimBonus(attacker), 0, "a miss also consumes Aim");
await assert.rejects(fullAim(attacker), /Not enough Action Points/);

await begin(12);
assert.equal(getFullAimError(attacker), null);
const fullAims = await Promise.allSettled([fullAim(attacker), fullAim(attacker)]);
assert.deepEqual(fullAims.map(result => result.status), ["fulfilled", "rejected"]);
assert.equal(fullAims[0].value, 20);
assert.equal(getActionEconomy(attacker).actionPoints, 0);
assert.deepEqual(getTurnActionUsage(attacker), { attack: false, concentration: false });
await assert.rejects(attack("melee"), /Not enough Action Points/);
assert.equal(getAimBonus(attacker), 20);

await begin(13);
dice.push(62);
const fullyAimed = await attack("melee");
assert.equal(fullyAimed.target, 65);
assert.equal(fullyAimed.aimBonus, 20);
assert.equal(fullyAimed.attack.hits, 1);
assert.equal(getAimBonus(attacker), 0);
assert.deepEqual(cards.at(-1).breakdown.find(({ label }) => label === "Aim"), { label: "Aim", value: "+20" });

await halfAim(attacker);
await begin(14);
await fullAim(attacker);
assert.equal(getAimBonus(attacker), 20, "Full Aim replaces the pending +10");
await begin(15);
await halfAim(attacker);
assert.equal(getAimBonus(attacker), 10, "Half Aim replaces the pending +20");
await startDelay(attacker);
await assert.rejects(fullAim(attacker), /combatant’s turn/);
assert.equal(getDelayedAction(attacker).status, "available");
assert.equal(getAimBonus(attacker), 0);
console.log("Basic Attack, Half and Full Aim, carryover, interruption and consumption passed");
