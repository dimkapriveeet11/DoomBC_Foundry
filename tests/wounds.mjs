import assert from "node:assert/strict";
import { applyDamageWounds, getFirstAidState, getWounds, getWoundTargets, setWounds } from "../scripts/combat/wounds.js";

const gm = { id: "gm", isGM: true };
const owner = { id: "owner", isGM: false };
const foreign = { id: "foreign", isGM: false };
const combatants = new Map();
const combat = { combatants };
const messages = new Map();
globalThis.game = { messages, combats: new Map([["combat", combat]]), i18n: { localize: key => key, format: key => key } };
messages.find = criterion => [...messages.values()].find(criterion);
let counter = 0;
globalThis.foundry = { utils: { randomID: () => `pool-${++counter}` } };

function actor(id, system) {
  return {
    id, name: id, uuid: `Actor.${id}`, system, flags: {}, documentName: "Actor", type: system.wounds ? "character" : "npc",
    isOwner: true, updates: 0,
    getFlag(scope, key) { return this.flags[scope]?.[key]; },
    async update(changes) {
      this.updates++;
      for (const [path, value] of Object.entries(changes)) {
        const parts = path.split(".");
        const key = parts.pop();
        const target = parts.reduce((object, part) => object[part] ??= {}, this);
        target[key] = structuredClone(value);
      }
    }
  };
}

function fighter(actor) {
  combatants.set(actor.id, { id: actor.id, actor, testUserPermission: user => user.id === owner.id });
  return actor;
}

function createMessage(id, flags, author = owner) {
  const message = { id, author, isContentVisible: true, getFlag: (_scope, key) => flags[key] };
  messages.set(id, message);
  return message;
}

function damageFor(id, target, amounts, metadata = {}) {
  createMessage(`attack-${id}`, { attackHit: { id, combatId: "combat", attackerId: sourceActor.id, targetId: target.id } });
  const damage = { attackId: id, damageType: "I(Cr)", hits: amounts.map((woundDamage, index) => ({
    id: `${id}:${index}`, targetId: target.id, woundDamage, impact: { location: index % 2 ? "head" : "torso" },
    ...(metadata.actorUuid && { targetActorUuid: target.uuid })
  })) };
  if (!metadata.legacy) Object.assign(damage, { combatId: "combat", attackerId: sourceActor.id, sourceMessageId: `attack-${id}` });
  return createMessage(`damage-${id}`, { damageResult: damage }, metadata.author);
}

const sourceActor = fighter(actor("scout", { wounds: { value: 10, max: 10 } }));
const defender = fighter(actor("guard", { wounds: { value: 3, max: 12 } }));
assert.deepEqual(getWounds(defender), { value: 3, max: 12, initialized: true, pools: [], ablative: 0, negative: 0 });
await setWounds(defender, { pools: [{ name: "Barrier", value: 2 }, { name: "Coating", value: 3 }] });
const before = getWounds(defender);
const group = damageFor("burst", defender, [4, 4, 5, 1, 0], { actorUuid: true });
const [applied, repeat] = await Promise.all([applyDamageWounds(group, defender.id), applyDamageWounds(group, defender.id)]);
assert.deepEqual(repeat, applied);
assert.equal(defender.updates, 2);
assert.deepEqual(getFirstAidState(defender), { damage: 18, version: 0 });
assert.deepEqual(applied.hits.map(hit => [hit.before, hit.after, hit.critical?.level ?? null]), [[3, 3, null], [3, 0, null], [0, -5, 5], [-5, -6, 6]]);
assert.deepEqual(applied.hits[0].ablative.map(({ name, spent }) => [name, spent]), [["Barrier", 2], ["Coating", 2]]);
assert.deepEqual(applied.hits[2].critical, { level: 5, location: "torso", damageType: "I(Cr)" });
assert.deepEqual(defender.system.wounds, { value: -6, max: 12 });
assert.equal(getWounds(defender).ablative, 0);
assert.equal(getWounds(defender).negative, 6);
await assert.rejects(setWounds(defender, { value: 3, expected: before }), /Changed/);
const duplicate = createMessage("repost", { damageResult: group.getFlag("doombc", "damageResult") }, gm);
assert.deepEqual(await applyDamageWounds(duplicate, defender.id), applied);
assert.equal(defender.updates, 2);

const npc = fighter(actor("npc", {}));
const legacy = damageFor("legacy", npc, [2], { legacy: true });
await assert.rejects(applyDamageWounds(legacy, npc.id), /Uninitialized/);
await setWounds(npc, { value: 2, max: 3 });
assert.equal((await applyDamageWounds(legacy, npc.id)).after, 0);
assert.deepEqual(npc.getFlag("doombc", "wounds"), { value: 0, max: 3 });
assert.equal(npc.system.wounds, undefined);
const forged = damageFor("forged", defender, [3], { author: foreign });
assert.deepEqual(await getWoundTargets(forged), []);
const afterCombat = damageFor("after", defender, [2], { actorUuid: true });
globalThis.fromUuid = async uuid => uuid === defender.uuid ? defender : null;
game.combats.clear();
assert.equal((await applyDamageWounds(afterCombat, defender.id)).after, -8);
defender.isOwner = false;
await assert.rejects(applyDamageWounds(afterCombat, defender.id), /DamageUnavailable/);
console.log("Ablative source order, signed Wounds, per-hit critical levels, duplicate protection, and legacy and NPC records passed");
