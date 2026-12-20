import assert from "node:assert/strict";
import { getActionEconomy, refreshTurnResources } from "../scripts/combat/action-economy.js";
import { getRecoveryDetails, getRecoveryState, recoverWoundsAt, setRecoveryMode } from "../scripts/combat/healing.js";
import {
  applyHealingTreatment, finishCombatFirstAid, getTreatmentApplication, startCombatFirstAid, treatWounds
} from "../scripts/combat/healing-treatment.js";
import { advanceOngoingAction, getOngoingAction, recordOngoingActionTest } from "../scripts/combat/ongoing-actions.js";
import { getFirstAidState, getWounds, setWounds } from "../scripts/combat/wounds.js";

const gm = { id: "gm", isGM: true, isActiveGM: true };
const medicUser = { id: "medic" };
const actors = [];
const combats = new Map();
const messages = [];
globalThis.game = { actors, combats, messages, users: [gm, medicUser], time: { worldTime: 0 }, user: gm,
  i18n: { localize: key => key, format: key => key } };
const rolls = [];
let nextId = 0;
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d100"); }
  async evaluate() {
    assert.ok(rolls.length, "Unexpected test");
    return { total: rolls.shift() };
  }
};
globalThis.foundry = { utils: { randomID: () => `id-${++nextId}` },
  applications: { handlebars: { renderTemplate: async () => "<section></section>" } } };
globalThis.CONFIG = { ChatMessage: { documentClass: {
  getSpeaker: () => ({}),
  async create(data) {
    const message = { author: game.user, isContentVisible: true, whisper: data.whisper,
      getFlag: (scope, key) => data.flags?.[scope]?.[key] };
    messages.push(message);
    return message;
  }
} } };
globalThis.fromUuidSync = uuid => actors.find(actor => actor.uuid === uuid);

function makeActor(name, value, max = 14) {
  const actor = {
    id: name, name, uuid: `Actor.${name}`, documentName: "Actor", type: "character", isOwner: true,
    system: { wounds: { value, max }, characteristics: { toughness: { base: 50 }, intelligence: { base: 45 } } },
    items: [{ type: "skill", system: { key: "medicae", advance: 0 } }], flags: {}, statuses: new Set(),
    getFlag(scope, key) { return this.flags[scope]?.[key]; },
    testUserPermission(user) { return user.isGM || this.owner === user.id; },
    async update(changes) {
      for (const [path, value] of Object.entries(changes)) {
        const nodes = path.split(".");
        const key = nodes.pop();
        const parent = nodes.reduce((object, part) => object[part] ??= {}, this);
        parent[key] = structuredClone(value);
      }
    }
  };
  actors.push(actor);
  return actor;
}

const healer = makeActor("medic", 14);
healer.owner = medicUser.id;
const patient = makeActor("patient", 11);
assert.equal(getRecoveryDetails(patient).injury, "light");
rolls.push(76);
assert.equal((await treatWounds(healer, patient, { chat: false })).target, 55);
assert.equal(getFirstAidState(patient).damage, 0);
assert.throws(() => treatWounds(healer, patient, { chat: false }), /TreatmentUnavailable/);
await setWounds(patient, { value: 10 });
rolls.push(10);
assert.equal((await treatWounds(healer, patient, { chat: false })).restored, 1);
assert.equal(getWounds(patient).value, 11);

const heavy = makeActor("heavy", 3);
const critical = makeActor("critical", -2);
assert.equal(getRecoveryDetails(heavy).injury, "heavy");
assert.equal(getRecoveryDetails(critical).injury, "critical");
assert.equal(getRecoveryDetails(makeActor("boundary", 4)).injury, "light");
rolls.push(15, 15);
assert.deepEqual((await treatWounds(healer, heavy, { chat: false })).restored, 2);
assert.deepEqual((await treatWounds(healer, critical, { chat: false })).restored, 1);

const other = makeActor("other-player", 12);
game.user = medicUser;
other.isOwner = false;
assert.deepEqual(await treatWounds(healer, other), { pending: true });
assert.deepEqual(await treatWounds(healer, other), { pending: true });
const [request, competing] = messages;
assert.equal(getTreatmentApplication(request), null);
game.user = gm;
other.isOwner = true;
assert.equal(getTreatmentApplication(request).available, true);
rolls.push(95);
const failed = await applyHealingTreatment(request);
assert.equal(failed.success, false);
assert.deepEqual(await applyHealingTreatment(request), failed);
await assert.rejects(applyHealingTreatment(competing), /TreatmentUnavailable/);

const marine = makeActor("marine", 10);
marine.items.push({ type: "race", system: { isSpaceMarine: true } });
assert.equal(getRecoveryDetails(marine).rate, 2);
await setRecoveryMode(marine, "rest");
assert.equal(getRecoveryDetails(marine).mode, "bed");
assert.equal(getRecoveryDetails(marine).rate, 5);
await setRecoveryMode(critical, "rest");
rolls.push(10, 10);
await treatWounds(healer, critical, { kind: "care", chat: false });
await treatWounds(healer, patient, { kind: "care", chat: false });
assert.equal(getRecoveryDetails(critical).interval, 86400);
assert.equal(getRecoveryDetails(critical).rate, 1);
assert.equal(getRecoveryDetails(patient).interval, 28800);
async function advanceTime(time) {
  game.time.worldTime = time;
  await recoverWoundsAt(time);
}
await advanceTime(0);
await advanceTime(28799);
assert.equal(getWounds(patient).value, 11);
await advanceTime(28800);
assert.equal(getWounds(patient).value, 12);
await advanceTime(100);
await advanceTime(28800);
assert.equal(getWounds(patient).value, 12);
await advanceTime(28800);
assert.equal(getWounds(patient).value, 12);
assert.equal(getWounds(critical).value, -1);
await advanceTime(86400);
assert.equal(getWounds(patient).value, 14);
assert.equal(getWounds(critical).value, 0);
assert.equal(getWounds(marine).value, 14);
assert.equal(getRecoveryState(patient).care, false);

const combat = { id: "combat", active: true, started: true, round: 1, combatants: new Map() };
combats.set(combat.id, combat);
function asCombatant(actor) {
  const entry = { id: actor.id, actor, parent: combat, isOwner: true, flags: {},
    getFlag(_scope, key) { return this.flags[key]; },
    async setFlag(_scope, key, value) { this.flags[key] = { ...this.flags[key], ...structuredClone(value) }; } };
  combat.combatants.set(entry.id, entry);
  return entry;
}
const medic = asCombatant(healer);
const casualty = asCombatant(makeActor("casualty", 10));
combat.combatant = medic;
await refreshTurnResources(medic, { round: combat.round });
assert.throws(() => treatWounds(healer, casualty.actor), /TreatmentUnavailable/);
const aid = await startCombatFirstAid(medic, casualty.id);
assert.equal(getActionEconomy(medic).actionPoints, 0);
assert.equal(aid.completedTurns, 1);
for (const round of [3, 4, 5, 6, 7]) {
  combat.round = round;
  await refreshTurnResources(medic, { round });
  const progress = await advanceOngoingAction(medic, aid.id);
  assert.equal(progress.completedTurns, round - 2);
  assert.equal(getActionEconomy(medic).actionPoints, 0);
}
assert.equal(getOngoingAction(medic).status, "testDue");
await assert.rejects(recordOngoingActionTest(medic, aid.id), /OngoingTestRequired/);
rolls.push(10);
await finishCombatFirstAid(medic, aid.id);
assert.equal(getOngoingAction(medic).status, "complete");
assert.equal(getWounds(casualty.actor).value, 14);
assert.deepEqual(rolls, []);
console.log("Healing severity, first-aid limits, chat permissions, medical care, Astartes recovery and five consecutive combat turns passed");
