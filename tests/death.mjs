import assert from "node:assert/strict";
import { getActionSpendError } from "../scripts/combat/action-economy.js";
import { finishBleedingTurn, setBloodLoss } from "../scripts/combat/bleeding.js";
import { getBloodLoss } from "../scripts/combat/bleeding-state.js";
import { finishScheduledDeath, getCriticalEffect, getCriticalOutcomes, resolveCriticalEffect } from "../scripts/combat/critical-effects.js";
import { getDeathChoices, reconcileWorldDeaths, recordDeath, releaseDeathStatus, resolveDeath } from "../scripts/combat/death.js";
import { getDeathState, getDivineProtection } from "../scripts/combat/death-state.js";
import { getWounds, getWoundTargets, applyDamageWounds, setWounds } from "../scripts/combat/wounds.js";

const gm = { id: "gm", isGM: true, isActiveGM: true };
const combat = { id: "fight", started: true, active: true, round: 1, combatants: new Map() };
const messages = new Map();
const actors = [];
let session = 1;
let nextId = 0;
const dice = [];
const cards = [];
globalThis.game = { user: gm, messages, actors, combats: new Map([[combat.id, combat]]), users: [gm],
  time: { worldTime: 50 }, settings: { get: () => session }, i18n: { localize: key => key, format: key => key } };
globalThis.foundry = { utils: { randomID: () => `id-${++nextId}` },
  applications: { handlebars: { renderTemplate: async () => "<section></section>" } } };
globalThis.CONFIG = { ChatMessage: { documentClass: {
  getSpeaker: () => ({}), async create(message) { cards.push(message); return message; }
} } };
globalThis.Roll = class {
  constructor(formula) { this.formula = formula; }
  async evaluate() {
    const [formula, total] = dice.shift() ?? [];
    assert.equal(this.formula, formula);
    return { total };
  }
};

function fighter(id, { infamy = 50, corruption = 5, patronage = "undivided", value = 2, items = [] } = {}) {
  const actor = {
    id, name: id, uuid: `Actor.${id}`, documentName: "Actor", isOwner: true, type: "character", items,
    system: { infamy: { value: infamy, points: 2 }, corruption, patronage, wounds: { value, max: 10 },
      characteristics: { toughness: { base: 50 }, willpower: { base: 50 } } }, flags: {}, effects: [],
    get statuses() { return new Set(this.effects.flatMap(effect => [...effect.statuses])); },
    getFlag(scope, key) { return this.flags[scope]?.[key]; },
    testUserPermission: user => user.isGM,
    async update(changes) {
      for (const [path, value] of Object.entries(changes)) {
        const parts = path.split(".");
        const key = parts.pop();
        const target = parts.reduce((object, part) => object[part] ??= {}, this);
        target[key] = structuredClone(value);
      }
    },
    async createEmbeddedDocuments(_type, entries) {
      this.effects.push(...entries.map(entry => ({ id: String(++nextId), statuses: new Set(entry.statuses),
        getFlag: (scope, key) => entry.flags?.[scope]?.[key] })));
    },
    async deleteEmbeddedDocuments(_type, ids) { this.effects = this.effects.filter(effect => !ids.includes(effect.id)); },
    async updateEmbeddedDocuments(_type, entries) {
      for (const { _id, statuses } of entries) this.effects.find(effect => effect.id === _id).statuses = new Set(statuses);
    }
  };
  const combatant = { id, actor, parent: combat, isOwner: true, documentName: "Combatant",
    getFlag: () => ({ round: combat.round, actionPoints: 2, reactions: 1 }) };
  actors.push(actor);
  combat.combatants.set(id, combatant);
  return combatant;
}

function damage(id, target, type, location, amount, extremeRoll, effects = {}) {
  const sourceId = `source-${id}`;
  const message = (key, value) => ({ isContentVisible: true, author: gm, getFlag: (_scope, name) => name === key ? value : null });
  messages.set(sourceId, message("attackHit", { id, combatId: combat.id, attackerId: source.id, targetId: target.id }));
  return message("damageResult", { attackId: id, combatId: combat.id, attackerId: source.id, sourceMessageId: sourceId,
    damageType: type, hits: [amount].flat().map((woundDamage, index) => ({
      id: `${id}:${index}`, targetId: target.id, targetActorUuid: target.actor.uuid,
      impact: { location }, woundDamage, extremeRoll, ...effects
    })) });
}

async function wound(message, target) {
  await applyDamageWounds(message, target.id);
  return getCriticalOutcomes((await getWoundTargets(message))[0])[0];
}

assert.equal(getCriticalEffect({ level: 7, location: "torso", damageType: "I" }).fatal, undefined);
assert.equal(getCriticalEffect({ level: 6, location: "head", damageType: "X" }).fatal, "immediate");
assert.equal(getCriticalEffect({ level: 9, location: "head", damageType: "C" }).fatal, "endTurn");
assert.equal(getCriticalEffect({ level: 9, location: "leftLeg", damageType: "C" }).fatal, "toughness");

const source = fighter("attacker");
const survivor = fighter("survivor");
await setWounds(survivor.actor, { pools: [{ id: "shield", name: "Shield", value: 1 }] });
const attack = damage("lethal", survivor, "I(Cr)", "head", 11, 3, { concussive: -1 });
dice.push(["1d100", 80]);
const lethal = await wound(attack, survivor);
const [, extreme] = getCriticalOutcomes((await getWoundTargets(attack))[0]);
await assert.rejects(resolveCriticalEffect(attack, survivor.id, extreme.key), /FatalFirst/);
const fatal = await resolveCriticalEffect(attack, survivor.id, lethal.key);
assert.equal(fatal.mode, "fatal");
assert.equal(getWounds(survivor.actor).value, -8);
assert.ok(survivor.actor.statuses.has("dying"));
assert.ok(survivor.actor.statuses.has("stun"));
assert.ok(survivor.actor.statuses.has("prone"));
assert.deepEqual(await resolveCriticalEffect(attack, survivor.id, lethal.key), fatal);
dice.push(["1d10", 4], ["1d10", 3]);
const miracle = await resolveDeath(survivor.actor, fatal.deathId, "miracle");
assert.deepEqual([miracle.phase, survivor.actor.system.infamy.value, survivor.actor.system.corruption], ["saved", 36, 8]);
assert.equal(getWounds(survivor.actor).value, 2);
assert.equal(getWounds(survivor.actor).ablative, 1);
assert.deepEqual([...survivor.actor.statuses], []);
assert.deepEqual(getCriticalOutcomes((await getWoundTargets(attack))[0]), []);
assert.deepEqual(await resolveCriticalEffect(attack, survivor.id, lethal.key), fatal);
assert.equal((await applyDamageWounds(attack, survivor.id)).canceledHits.length, 1);
await resolveDeath(survivor.actor, fatal.deathId, "miracle");
assert.equal(survivor.actor.system.infamy.value, 36);

const burstTarget = fighter("burst-target");
const burst = damage("burst", burstTarget, "I", "head", [10, 3]);
const firstHit = await wound(burst, burstTarget);
const firstDeath = await resolveCriticalEffect(burst, burstTarget.id, firstHit.key);
dice.push(["1d10", 2], ["1d10", 2]);
await resolveDeath(burstTarget.actor, firstDeath.deathId, "miracle");
assert.equal(getWounds(burstTarget.actor).value, -1);
const [remainingHit] = getCriticalOutcomes((await getWoundTargets(burst))[0]);
assert.equal(remainingHit.hitId, "burst:1");
assert.equal(remainingHit.level, 1);
assert.equal(remainingHit.fatal, undefined);

const chosen = fighter("chosen", { patronage: "nurgle", value: -7 });
combat.combatant = chosen;
await chosen.actor.createEmbeddedDocuments("ActiveEffect", [{ statuses: ["bleeding", "prone"] }]);
await setBloodLoss(chosen.actor, 2);
dice.push(["1d10", 1]);
assert.equal((await finishBleedingTurn(chosen, { round: 1 })).loss.died, true);
const pending = getDeathState(chosen.actor);
assert.equal(cards.at(-1).flags.doombc.deathDecision.id, pending.id);
assert.equal(pending.required, true);
assert.equal(getDeathChoices(chosen.actor).includes("die"), false);
dice.push(["1d5", 2], ["1d5", 4]);
const saved = await resolveDeath(chosen.actor, pending.id, "protection");
assert.equal(saved.phase, "saved");
assert.equal(chosen.actor.system.infamy.value, 43);
assert.equal(chosen.actor.system.corruption, 9);
assert.equal(getWounds(chosen.actor).value, 0);
assert.deepEqual(getBloodLoss(chosen.actor), { value: 0, unconscious: false });
assert.deepEqual([...chosen.actor.statuses], ["prone", "divineProtection", "unconscious"]);
const deflected = damage("deflected", chosen, "E", "torso", 10, 4, { stunTurns: 3 });
assert.equal((await applyDamageWounds(deflected, chosen.id)).protected, true);
assert.equal(getWounds(chosen.actor).value, 0);
await reconcileWorldDeaths(combat);
assert.equal(chosen.actor.statuses.has("unconscious"), false);
assert.equal(getActionSpendError(chosen, "half", ["movement", "physical"]), null);
assert.equal(getActionSpendError(chosen, "half", ["attack", "melee"]), "DivineMovementOnly");
assert.equal(getActionSpendError(chosen, "full", ["movement"]), "DivineMovementOnly");
session++;
await reconcileWorldDeaths();
assert.equal(getDivineProtection(chosen.actor), null);
assert.equal(chosen.actor.statuses.has("divineProtection"), false);
assert.equal((await applyDamageWounds(deflected, chosen.id)).protected, true);
const newSession = await recordDeath(chosen.actor);
assert.equal(newSession.required, true);
dice.push(["1d100", 20]);
await resolveDeath(chosen.actor, newSession.id, "appeal", { allyCanRevive: true });
assert.equal(getDeathChoices(chosen.actor).includes("die"), true);
await resolveDeath(chosen.actor, newSession.id, "die");
assert.ok(chosen.actor.statuses.has("dead"));

const marine = fighter("marine", { infamy: 10, value: -12, items: [
  { type: "race", system: { isSpaceMarine: true } }, { type: "talent", system: { key: "herosSleep" } }
] });
const opportunity = await recordDeath(marine.actor, { kind: "critical" });
dice.push(["1d10", 5], ["1d10", 2]);
assert.equal((await resolveDeath(marine.actor, opportunity.id, "miracle")).quote.infamy, 0);
await resolveDeath(marine.actor, opportunity.id, "cancelCost");
assert.deepEqual(getDeathChoices(marine.actor), ["membrane"]);
dice.push(["1d100", 95], ["1d100", 25]);
assert.equal((await resolveDeath(marine.actor, opportunity.id, "membrane")).phase, "suspended");
assert.equal(marine.actor.system.infamy.value, 10);
assert.equal(marine.actor.system.corruption, 5);
assert.ok(marine.actor.statuses.has("unconscious"));
await releaseDeathStatus(marine.actor);
assert.equal(marine.actor.statuses.has("unconscious"), false);

const discarded = fighter("discarded", { infamy: 7 });
const doomed = await recordDeath(discarded.actor);
dice.push(["1d5", 2], ["1d5", 1]);
assert.equal((await resolveDeath(discarded.actor, doomed.id, "protection")).phase, "dead");
assert.equal(discarded.actor.system.infamy.value, 0);

const conditional = fighter("conditional", { infamy: 0 });
const torso = damage("torso", conditional, "R", "torso", 10);
const shock = await wound(torso, conditional);
dice.push(["1d100", 75]);
assert.equal((await resolveCriticalEffect(torso, conditional.id, shock.key)).fatalTest.success, false);
assert.ok(conditional.actor.statuses.has("dead"));

const scheduled = fighter("scheduled", { infamy: 0 });
const poison = damage("poison", scheduled, "C", "head", 11);
const late = await wound(poison, scheduled);
assert.equal((await resolveCriticalEffect(poison, scheduled.id, late.key)).mode, "scheduled");
assert.equal(getDeathState(scheduled.actor), null);
await finishScheduledDeath(scheduled, { skipped: true });
assert.equal(getDeathState(scheduled.actor), null);
await finishScheduledDeath(scheduled);
assert.ok(scheduled.actor.statuses.has("dead"));
assert.deepEqual(dice, []);
console.log("Death, reversible lethal hits, protection, session obligation, Sus-an, fatal checks and scheduled outcomes passed");
