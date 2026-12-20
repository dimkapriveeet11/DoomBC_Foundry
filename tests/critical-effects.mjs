import assert from "node:assert/strict";
import { getCriticalEffect, getCriticalOutcomes, resolveCriticalEffect } from "../scripts/combat/critical-effects.js";
import { getFatigue, combatStatuses } from "../scripts/combat/status-rules.js";
import { getBloodLoss } from "../scripts/combat/bleeding-state.js";
import { getCombatStatuses, tickCombatStatuses } from "../scripts/combat/status-effects.js";
import { applyDamageWounds, getWounds, getWoundTargets } from "../scripts/combat/wounds.js";

for (const [family, page] of Object.entries({ I: 44, R: 45, X: 46, E: 47, C: 48 })) {
  for (const location of ["head", "torso", "leftArm", "rightArm", "leftLeg", "rightLeg"]) {
    for (let level = 1; level <= 10; level++) {
      const effect = getCriticalEffect({ level, location, damageType: family });
      assert.equal(effect.page, page);
      assert.equal(effect.tableLevel, level);
      assert.equal(Boolean(effect.en), Boolean(effect.ru));
      assert.ok(effect.en || effect.automatic.length);
      for (const entry of effect.automatic) {
        if (entry.id) assert.ok(Object.hasOwn(combatStatuses, entry.id));
        else if (entry.bloodLoss != null) assert.ok(Number.isInteger(entry.bloodLoss) && entry.bloodLoss > 0);
        else assert.ok(Number.isInteger(entry.fatigue) || /^[12]d(?:5|10)$/.test(entry.fatigue));
      }
    }
  }
}
assert.equal(getCriticalEffect({ damageType: "E(Fl)", location: "rightLeg", level: 23 }).tableLevel, 10);
assert.equal(getCriticalEffect({ damageType: "E(Fl)", location: "rightLeg", level: 23 }).family, "E");
assert.equal(getCriticalEffect({ damageType: "C(Tx)", location: "leftArm", level: 9 }).area, "arm");
assert.equal(getCriticalEffect({ damageType: "I", location: "eye", level: 0 }), null);

let effectId = 0;
const gm = { id: "gm", isGM: true };
const messages = new Map();
const combat = { id: "combat", started: true, round: 1, turn: 0, combatants: new Map() };
globalThis.game = { messages, combats: new Map([[combat.id, combat]]), user: { isActiveGM: true }, time: { worldTime: 50 },
  i18n: { localize: key => key } };

function makeFighter(name, value) {
  const actor = {
    uuid: `Actor.${name}`, name, documentName: "Actor", isOwner: true, type: value == null ? "npc" : "character",
    system: { ...(value != null && { wounds: { value, max: 10 } }),
      characteristics: { toughness: { base: 50 }, strength: { base: 30 }, willpower: { base: 50 } } }, items: [], effects: [], flags: {},
    getFlag(scope, key) { return this.flags[scope]?.[key]; },
    async setFlag(scope, key, value) { return this.update({ [`flags.${scope}.${key}`]: value }); },
    async update(changes) {
      for (const [path, value] of Object.entries(changes)) {
        if (this.failNextReceipt && (path.includes("criticalResolutions") && value.mode === "applied" ||
            path.endsWith(".stun.applied") && value === true)) {
          this.failNextReceipt = false;
          throw new Error("Receipt write interrupted");
        }
        const parts = path.split(".");
        const key = parts.pop();
        const target = parts.reduce((object, part) => object[part] ??= {}, this);
        target[key] = structuredClone(value);
      }
    },
    async createEmbeddedDocuments(_type, entries) {
      this.effects.push(...entries.map(entry => ({
        id: String(++effectId), statuses: new Set(entry.statuses), flags: structuredClone(entry.flags.doombc),
        getFlag(_scope, key) { return this.flags[key]; }
      })));
    },
    async deleteEmbeddedDocuments(_type, ids) { this.effects = this.effects.filter(effect => !ids.includes(effect.id)); },
    async updateEmbeddedDocuments(_type, entries) {
      for (const entry of entries) this.effects.find(effect => effect.id === entry._id).flags.statusTiming =
        structuredClone(entry["flags.doombc.statusTiming"]);
    }
  };
  const fighter = { id: name, actor, parent: combat, documentName: "Combatant" };
  combat.combatants.set(name, fighter);
  return fighter;
}

function makeDamage(id, target, type, impact, woundDamage, extremeRoll, effects = {}) {
  const sourceId = `source-${id}`;
  const message = (key, value) => ({ isContentVisible: true, author: gm, getFlag: (_scope, name) => name === key ? value : null });
  messages.set(sourceId, message("attackHit", { id, combatId: combat.id, attackerId: source.id, targetId: target.id }));
  return message("damageResult", { attackId: id, combatId: combat.id, attackerId: source.id, sourceMessageId: sourceId,
    damageType: type, hits: [{ id: `${id}:0`, targetId: target.id, targetActorUuid: target.actor.uuid,
      impact: { location: impact }, woundDamage, extremeRoll, ...effects }] });
}

const source = makeFighter("scout", 10);
const target = makeFighter("guard", 2);
combat.combatant = source;
const message = makeDamage("strike", target, "I(Cr)", "torso", 5, 5);
assert.deepEqual(getCriticalOutcomes((await getWoundTargets(message))[0]), []);
await applyDamageWounds(message, target.id);
const [wound, extreme] = getCriticalOutcomes((await getWoundTargets(message))[0]);
assert.deepEqual([wound.source, wound.level, extreme.source, extreme.level], ["wounds", 3, "extreme", 5]);
assert.deepEqual(wound.automatic, [{ fatigue: 2 }, { id: "stun", rounds: 1 }, { id: "prone" }]);
assert.equal(getWounds(target.actor).value, -3);

const [first, repeated] = await Promise.all([
  resolveCriticalEffect(message, target.id, wound.key), resolveCriticalEffect(message, target.id, wound.key)
]);
assert.deepEqual(repeated, first);
assert.equal(getFatigue(target.actor).value, 2);
assert.equal(target.actor.effects.length, 2);

let rolls = 0;
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d5"); }
  async evaluate() { rolls++; return { total: 3 }; }
};
target.actor.failNextReceipt = true;
await assert.rejects(resolveCriticalEffect(message, target.id, extreme.key), /Receipt write interrupted/);
assert.equal(getFatigue(target.actor).value, 5);
assert.equal(target.actor.effects.filter(effect => effect.statuses.has("stun")).length, 2);
assert.equal(getCombatStatuses({ effects: target.actor.effects, statuses: new Set(["stun"]) })[0].timing.remaining, 2);
await tickCombatStatuses(combat, target, { round: 1, turn: 1 });
assert.deepEqual(target.actor.effects.filter(effect => effect.statuses.has("stun")).map(effect => effect.flags.statusTiming.remaining), [1]);
await tickCombatStatuses(combat, target, { round: 2, turn: 1 });
combat.started = false;
assert.equal((await resolveCriticalEffect(message, target.id, extreme.key)).plan.fatigue, 3);
assert.equal(getFatigue(target.actor).value, 5);
assert.equal(getWounds(target.actor).value, -3);
assert.equal(rolls, 1);
assert.ok(target.actor.effects.every(effect => !effect.statuses.has("stun")));

const npc = makeFighter("npc");
const extremeOnly = makeDamage("extreme-only", npc, "X(Fr)", "head", 0, 2);
assert.equal((await getWoundTargets(extremeOnly))[0].hasWoundDamage, false);
await applyDamageWounds(extremeOnly, npc.id);
assert.equal(getWounds(npc.actor).initialized, false);
const [flash] = getCriticalOutcomes((await getWoundTargets(extremeOnly))[0]);
assert.deepEqual(flash.automatic, [{ id: "blind", rounds: 1 }, { id: "deaf", rounds: 1 }]);
combat.started = false;
await assert.rejects(resolveCriticalEffect(extremeOnly, npc.id, flash.key), /InactiveCombat/);
assert.equal((await resolveCriticalEffect(extremeOnly, npc.id, flash.key, { manual: true })).mode, "manual");
assert.equal(npc.actor.effects.length, 0);
npc.actor.isOwner = false;
await assert.rejects(resolveCriticalEffect(extremeOnly, npc.id, flash.key), /Unavailable/);

const chemical = makeFighter("chemical", 2);
const injury = makeDamage("caustic", chemical, "C", "torso", 8);
await applyDamageWounds(injury, chemical.id);
const [vascular] = getCriticalOutcomes((await getWoundTargets(injury))[0]);
assert.deepEqual(vascular.automatic, [{ id: "bleeding" }, { bloodLoss: 2 }]);
await resolveCriticalEffect(injury, chemical.id, vascular.key);
await resolveCriticalEffect(injury, chemical.id, vascular.key);
assert.equal(getBloodLoss(chemical.actor).value, 2);

combat.started = true;
const concussed = makeFighter("concussed");
const concussion = makeDamage("concussion", concussed, "I(Cr)", "head", 0, undefined, { stunTurns: 1, concussive: 0 });
let resistanceRolls = 0;
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d100"); }
  async evaluate() { resistanceRolls++; return { total: 80 }; }
};
concussed.actor.failNextReceipt = true;
await assert.rejects(applyDamageWounds(concussion, concussed.id), /Receipt write interrupted/);
const concussionResult = await applyDamageWounds(concussion, concussed.id);
assert.deepEqual(concussionResult.stun.outcomes[0], {
  hitId: "concussion:0", turns: 1, rounds: 4, prone: true, test: { target: 50, roll: 80, failures: 4 }
});
assert.equal(resistanceRolls, 1);
assert.equal(getWounds(concussed.actor).initialized, false);
assert.equal(concussed.actor.effects.length, 3);
await tickCombatStatuses(combat, source, { round: 1, turn: 0 });
await tickCombatStatuses(combat, concussed, { round: 1, turn: 1 });
assert.deepEqual(concussed.actor.effects.filter(effect => effect.statuses.has("stun"))
  .map(effect => effect.flags.statusTiming.remaining), [1, 3]);
await tickCombatStatuses(combat, source, { round: 2, turn: 0 });
assert.deepEqual(concussed.actor.effects.filter(effect => effect.statuses.has("stun"))
  .map(effect => effect.flags.statusTiming.remaining), [3]);

const noToughness = makeFighter("no-toughness", 10);
delete noToughness.actor.system.characteristics.toughness;
const unresolved = makeDamage("manual-concussion", noToughness, "I", "torso", 1, undefined, { concussive: 2 });
const unresolvedResult = await applyDamageWounds(unresolved, noToughness.id);
assert.equal(unresolvedResult.after, 9);
assert.equal(unresolvedResult.stun.outcomes[0].manual, true);
assert.equal(resistanceRolls, 1);
const shocked = makeFighter("shocked", 10);
const shocking = makeDamage("shock", shocked, "E(El)", "torso", 1, undefined, { shocking: true });
const shockResult = await applyDamageWounds(shocking, shocked.id);
assert.deepEqual(shockResult.stun.outcomes[0], {
  hitId: "shock:0", turns: 0, rounds: 4, prone: false, shockTest: { target: 50, roll: 80, failures: 4 }
});
assert.equal(shockResult.after, 9);
assert.equal(shocked.actor.effects.length, 1);
assert.equal(resistanceRolls, 2);
console.log("Critical tables, damage families, independent Extreme Damage, saved rolls, and idempotent application passed");
