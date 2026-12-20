import assert from "node:assert/strict";
import { getBloodLoss, getBloodLossLimit } from "../scripts/combat/bleeding-state.js";
import { finishBleedingTurn, recoverBloodLossAt, resolveBleedingRoll, setBloodLoss, writeUnabsorbedDamage } from "../scripts/combat/bleeding.js";
import { applyBleedingTreatment, getBleedingTreatmentModifier, treatBleeding } from "../scripts/combat/bleeding-treatment.js";
import { getBleedingEffectIds, removeBleedingEffects, setCombatStatus } from "../scripts/combat/status-effects.js";
import { getBasicTestDetails } from "../scripts/rules/basic-test.js";

const gm = { id: "gm", isGM: true, isActiveGM: true };
const combat = { id: "combat", started: true, active: true, round: 1, turn: 0, combatants: new Map() };
globalThis.game = { user: gm, users: [gm], actors: [], combats: new Map([[combat.id, combat]]), time: { worldTime: 100 },
  i18n: { localize: key => key, format: (key, values) => ({ key, values }) } };
const chat = [];
globalThis.CONFIG = { ChatMessage: { documentClass: {
  getSpeaker: () => ({}), async create(data) {
    const message = { author: gm, isContentVisible: true, getFlag: (scope, key) => data.flags[scope][key] };
    chat.push(message);
    return message;
  }
} } };
globalThis.foundry = { applications: { handlebars: { renderTemplate: async () => "" } } };
const rolls = [];
globalThis.Roll = class {
  constructor(formula) { this.formula = formula; }
  async evaluate() {
    const [formula, total] = rolls.shift() ?? [];
    assert.equal(this.formula, formula);
    return { total };
  }
};

let effectId = 0;
function makeFighter(name, items = []) {
  const actor = {
    name, items, flags: {}, effects: [], documentName: "Actor", uuid: `Actor.${name}`, isOwner: true, type: "character",
    system: { wounds: { value: 10, max: 10 }, characteristics: {
      toughness: { base: 50 }, willpower: { base: 50 }, intelligence: { base: 60 }
    } },
    get statuses() { return new Set(this.effects.filter(effect => !effect.disabled).flatMap(effect => [...effect.statuses])); },
    getFlag(scope, key) { return this.flags[scope]?.[key]; },
    testUserPermission(user) { return user.isGM; },
    async update(changes) {
      for (const [path, value] of Object.entries(changes)) {
        const parts = path.split(".");
        const key = parts.pop();
        const target = parts.reduce((object, part) => object[part] ??= {}, this);
        target[key] = structuredClone(value);
      }
    },
    async createEmbeddedDocuments(_type, entries) {
      for (const entry of entries) this.effects.push({
        id: String(++effectId), statuses: new Set(entry.statuses), flags: structuredClone(entry.flags?.doombc ?? {}),
        getFlag(_scope, key) { return this.flags[key]; },
        async update(changes) { Object.assign(this, changes); }
      });
    },
    async deleteEmbeddedDocuments(_type, ids) { this.effects = this.effects.filter(effect => !ids.includes(effect.id)); },
    async updateEmbeddedDocuments(_type, entries) {
      for (const { _id, statuses } of entries) this.effects.find(effect => effect.id === _id).statuses = new Set(statuses);
    }
  };
  const fighter = { id: name, name, actor, parent: combat, isOwner: true, documentName: "Combatant", flags: {
    actionEconomy: { round: combat.round, actionPoints: 2, reactions: 1 }
  }, getFlag(_scope, key) { return this.flags[key]; },
  async setFlag(_scope, key, value) { this.flags[key] = { ...this.flags[key], ...structuredClone(value) }; } };
  combat.combatants.set(fighter.id, fighter);
  game.actors.push(actor);
  return fighter;
}

assert.deepEqual(resolveBleedingRoll(2, 7), { roll: 7, adjusted: 5, died: false, value: 3 });
assert.deepEqual(resolveBleedingRoll(2, 2), { roll: 2, adjusted: 0, died: true, value: 2 });
assert.equal(getBleedingTreatmentModifier(), -10);
assert.equal(getBleedingTreatmentModifier({ activePatient: true }), -30);
assert.equal(getBleedingTreatmentModifier({ self: true, tourniquet: true }), 10);
assert.equal(getBleedingTreatmentModifier({ tourniquet: true }), 30);

const patient = makeFighter("patient");
const { actor } = patient;
combat.combatant = patient;
assert.equal(getBloodLossLimit(actor), 5);
await setBloodLoss(actor, 5);
await setCombatStatus(patient, "bleeding");
assert.equal(await finishBleedingTurn(patient, { round: 1, skipped: true }), undefined);
rolls.push(["1d10", 10], ["1d100", 100]);
const result = await finishBleedingTurn(patient, { round: 1 });
assert.equal(result.loss.adjusted, 5);
assert.equal(getBloodLoss(actor).value, 6);
assert.equal(await finishBleedingTurn(patient, { round: 1 }), undefined);
assert.equal(getBasicTestDetails(actor, { characteristic: "toughness" }).target, 20);
assert.equal(actor.statuses.has("unconscious"), true);
await setCombatStatus(patient, "unconscious");
await writeUnabsorbedDamage(actor, wake => actor.update({ ...wake, "system.wounds.value": 9 }), true);
assert.equal(getBloodLoss(actor).unconscious, false);
assert.equal(actor.statuses.has("unconscious"), true);
assert.equal(actor.effects.some(effect => effect.getFlag("doombc", "bloodLossCollapse")), false);
await removeBleedingEffects(actor, getBleedingEffectIds(actor));
for (let round = 2; round <= 12; round++) assert.equal((await finishBleedingTurn(patient, { round })).check, null);
rolls.push(["1d100", 100]);
assert.equal((await finishBleedingTurn(patient, { round: 13 })).check.success, false);
assert.equal(getBloodLoss(actor).unconscious, true);
await recoverBloodLossAt(3699);
assert.equal(getBloodLoss(actor).value, 6);
game.time.worldTime = 3700;
await recoverBloodLossAt(3700);
assert.deepEqual(getBloodLoss(actor), { value: 5, unconscious: false });
assert.equal(actor.statuses.has("unconscious"), true);

const marine = makeFighter("marine", [{ type: "race", system: { isSpaceMarine: true } }]);
assert.equal(getBloodLossLimit(marine.actor), 10);
await setBloodLoss(marine.actor, 10);
rolls.push(["1d100", 1]);
await setBloodLoss(marine.actor, 11);
combat.active = false;
rolls.push(["1d100", 100]);
await recoverBloodLossAt(3760);
assert.deepEqual(getBloodLoss(marine.actor), { value: 11, unconscious: true });
combat.active = true;

const doctor = makeFighter("doctor");
const other = makeFighter("other");
combat.combatant = doctor;
other.flags.actionEconomy.actionPoints = 1;
await setBloodLoss(other.actor, 2);
await setCombatStatus(other, "bleeding");
other.actor.isOwner = false;
rolls.push(["1d100", 1]);
const treatment = await treatBleeding(doctor, other.id, { tourniquet: true });
assert.equal(treatment.target, 50);
assert.equal(treatment.pending, true);
assert.equal(doctor.flags.actionEconomy.actionPoints, 0);
assert.equal(other.actor.statuses.has("bleeding"), true);
const card = chat.at(-1);
other.actor.isOwner = true;
await other.actor.createEmbeddedDocuments("ActiveEffect", [{ statuses: ["bleeding", "prone"] }]);
assert.equal(await applyBleedingTreatment(card), 1);
assert.equal(await applyBleedingTreatment(card), 0);
assert.equal(other.actor.statuses.has("bleeding"), true);
assert.equal(getBloodLoss(other.actor).value, 2);
await removeBleedingEffects(other.actor, getBleedingEffectIds(other.actor));
assert.deepEqual([...other.actor.statuses], ["prone"]);
await setCombatStatus(other, "bleeding");
rolls.push(["1d10", 1]);
assert.equal((await finishBleedingTurn(other, { round: 2 })).loss.died, true);
assert.equal(other.actor.statuses.has("dead"), true);
assert.equal(other.actor.system.wounds.value, 10);
assert.equal(await finishBleedingTurn(other, { round: 3 }), undefined);
assert.deepEqual(rolls, []);
console.log("Bleeding thresholds, turn receipts, 12-turn checks, separate unconsciousness, recovery, treatment and death passed");
