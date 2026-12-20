import assert from "node:assert/strict";
import {
  getCombatStatuses, getFatigueLimits, recoverFatigueAt, registerCombatStatuses, restFatigue,
  setCombatStatus, setFatigue, tickCombatStatuses
} from "../scripts/combat/status-effects.js";
import { getFatigue, getStatusActionError } from "../scripts/combat/status-rules.js";
import { getBasicTestDetails, resolveD100Test, rollPreparedBasicTest } from "../scripts/rules/basic-test.js";

globalThis.CONFIG = { statusEffects: [{ id: "prone", img: "existing-icon" }] };
globalThis.game = { i18n: { localize: key => key }, user: { isActiveGM: true }, time: { worldTime: 50 } };
registerCombatStatuses();
registerCombatStatuses();
assert.equal(CONFIG.statusEffects.filter(effect => effect.id === "prone").length, 1);
assert.equal(CONFIG.statusEffects.find(effect => effect.id === "prone").img, "existing-icon");
assert.equal(CONFIG.statusEffects.find(effect => effect.id === "stun").img, "icons/svg/daze.svg");

function makeActor() {
  return {
    documentName: "Actor", type: "character", isOwner: true, items: [], effects: [], flags: {},
    system: { characteristics: { ballisticSkill: { base: 64 }, weaponSkill: { base: 54 },
      toughness: { base: 30 }, willpower: { base: 20 }, perception: { base: 45 } }, infamy: { value: 40 }, corruption: 25 },
    get statuses() { return new Set(this.effects.filter(effect => !effect.disabled).flatMap(effect => [...effect.statuses])); },
    getFlag(_scope, key) { return this.flags[key]; },
    async setFlag(_scope, key, value) { this.flags[key] = structuredClone(value); },
    async createEmbeddedDocuments(_type, entries) {
      for (const data of entries) this.effects.push({
        id: String(this.effects.length), statuses: new Set(data.statuses), flags: structuredClone(data.flags.doombc),
        getFlag(_scope, key) { return this.flags[key]; },
        async update(changes) {
          if (Object.hasOwn(changes, "disabled")) this.disabled = changes.disabled;
          this.flags.statusTiming = structuredClone(changes["flags.doombc.statusTiming"]);
        }
      });
    },
    async deleteEmbeddedDocuments(_type, ids) { this.effects = this.effects.filter(effect => !ids.includes(effect.id)); },
    async updateEmbeddedDocuments(_type, entries) {
      for (const { _id, ...changes } of entries) await this.effects.find(effect => effect.id === _id).update(changes);
    }
  };
}

const combat = { id: "encounter", round: 1, turn: 1, started: true, combatants: new Map() };
const attacker = { id: "attacker", documentName: "Combatant", actor: makeActor(), parent: combat, getFlag() {} };
const defender = { id: "defender", documentName: "Combatant", actor: makeActor(), parent: combat, getFlag() {} };
combat.combatants.set(attacker.id, attacker);
combat.combatants.set(defender.id, defender);
combat.combatant = defender;
const { actor } = defender;
game.actors = [attacker.actor, actor];

const shot = distance => getBasicTestDetails(attacker.actor, { characteristic: "ballisticSkill", combatant: attacker,
  attack: { target: defender, type: "ranged", distance } });
await setCombatStatus(defender, "stun", { unit: "turn", duration: 2 });
await setCombatStatus(defender, "blind", { unit: "round", duration: 1 });
assert.equal(shot(10).target, 84);
assert.equal(getStatusActionError(actor, ["mental"]), "StatusIncapacitated");
assert.equal(getBasicTestDetails(actor, { characteristic: "ballisticSkill" }).target, 0);
assert.equal(getBasicTestDetails(actor, { characteristic: "ballisticSkill", alternateSenses: true }).target, 64);
assert.equal(getBasicTestDetails(actor, { characteristic: "weaponSkill" }).target, 24);
assert.equal(getBasicTestDetails(actor, { characteristic: "perception", requiresSight: true }).target, 15);

await tickCombatStatuses(combat, defender, { round: 1, turn: 1, skipped: true });
assert.equal(getCombatStatuses(actor).find(({ id }) => id === "stun").timing.remaining, 2);
await tickCombatStatuses(combat, defender, { round: 1, turn: 1 });
await tickCombatStatuses(combat, defender, { round: 1, turn: 1 });
assert.equal(getCombatStatuses(actor).find(({ id }) => id === "stun").timing.remaining, 1);
await tickCombatStatuses(combat, attacker, { round: 2, turn: 0 });
assert.deepEqual(getCombatStatuses(actor).map(({ id }) => id), ["blind"]);
await tickCombatStatuses(combat, defender, { round: 2, turn: 1 });
assert.deepEqual(getCombatStatuses(actor), []);

await setCombatStatus(defender, "helpless");
assert.equal(getStatusActionError(actor, ["mental"]), null);
assert.equal(getStatusActionError(actor, ["physical"]), "StatusHelpless");
assert.equal(shot(10).target, 94);
const close = await rollPreparedBasicTest(shot(3));
assert.deepEqual([close.automatic, close.roll, close.success, close.damageMultiplier], [true, null, true, 2]);
await setCombatStatus(attacker, "blind");
assert.equal((await rollPreparedBasicTest(shot(3))).success, false);
await setCombatStatus(attacker, "blind", { active: false });
await setCombatStatus(defender, "helpless", { active: false });

await setCombatStatus(defender, "deaf");
assert.equal(getBasicTestDetails(actor, { characteristic: "perception", requiresHearing: true }).target, 0);
assert.equal(getBasicTestDetails(actor, { characteristic: "willpower", spoken: true }).target, -10);
assert.deepEqual(getFatigueLimits(actor), { threshold: 5, unconsciousSeconds: 420, sleepHours: 8 });
await setFatigue(actor, 4);
await setCombatStatus(defender, "poison");
const poisoned = getBasicTestDetails(actor, { characteristic: "ballisticSkill" });
assert.equal(poisoned.target, 54);
assert.equal(resolveD100Test(poisoned.target, 85, poisoned).critical, null);
assert.equal(resolveD100Test(poisoned.target, 86, poisoned).critical, "failure");
for (const [characteristic, target] of [["toughness", 30], ["infamy", 40], ["corruption", 25]]) {
  const test = getBasicTestDetails(actor, { characteristic });
  assert.equal(test.target, target);
  assert.equal(test.criticalFailure, undefined);
}

await setCombatStatus(defender, "unconscious");
await setFatigue(actor, 5);
assert.equal(actor.effects.filter(effect => effect.statuses.has("unconscious")).length, 2);
assert.deepEqual(getFatigue(actor), { value: 5, wakeAt: 470 });
await recoverFatigueAt(469);
assert.equal(getFatigue(actor).value, 5);
await recoverFatigueAt(470);
assert.deepEqual(getFatigue(actor), { value: 4 });
assert.equal(actor.effects.filter(effect => effect.statuses.has("unconscious")).length, 1);
await restFatigue(actor, 2.5);
assert.equal(getFatigue(actor).value, 2);
await restFatigue(actor, 8, { sleep: true });
assert.equal(getFatigue(actor).value, 0);
await setCombatStatus(defender, "gangrene");
assert.equal(getBasicTestDetails(actor, { characteristic: "perception", mental: true }).target, 15);
assert.equal(getBasicTestDetails(actor, { characteristic: "perception" }).target, 35);
await assert.rejects(setCombatStatus(defender, "stun", { unit: "round", duration: 0 }), /InvalidDuration/);
actor.isOwner = false;
assert.throws(() => setFatigue(actor, 1), /Permission/);
console.log("Statuses enforce action limits, expire once per turn, alter tests and attacks, and retain separate fatigue collapse effects");
