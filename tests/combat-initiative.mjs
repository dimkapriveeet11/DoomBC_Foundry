import assert from "node:assert/strict";
import { getInitiativeDetails, registerCombatInitiative } from "../scripts/combat/initiative.js";

const makeActor = (base, modifier = 0, items = []) => ({ system: { characteristics: { agility: { base, modifier } } }, items });
const trait = (traitRating, extra = {}) => ({ type: "trait", flags: { doombc: { traitKey: "unnaturalAgility", traitRating, ...extra } } });
assert.deepEqual(getInitiativeDetails(makeActor(56, 3, [trait(4)])), { agility: 59, agilityBonus: 9, unnaturalAgility: 4, formula: "1d10 + 9" });
assert.deepEqual(getInitiativeDetails(makeActor(97, 8, [trait(2), trait(2, { traitSpecialization: "noteWarrior", traitAdditive: true })])),
  { agility: 100, agilityBonus: 14, unnaturalAgility: 4, formula: "1d10 + 14" });
assert.equal(getInitiativeDetails(makeActor(0, -10)).formula, "1d10 + 0");
assert.equal(getInitiativeDetails({ system: {}, items: [] }).formula, "1d10 + 0");
assert.equal(getInitiativeDetails(null).agilityBonus, 0);

function setProperty(object, path, value) {
  const keys = path.split(".");
  const key = keys.pop();
  const target = keys.reduce((parent, segment) => parent[segment] ??= {}, object);
  target[key] = value;
}

class Combatant {
  constructor({ id, initiative, actor, flags = {} }) { Object.assign(this, { id, initiative, actor, flags }); }
  async _preCreate(data, { deny } = {}) { return deny ? false : undefined; }
  async _preUpdate(changes, { deny } = {}) { return deny ? false : undefined; }
  updateSource(changes) { for (const [path, value] of Object.entries(changes)) setProperty(this, path, value); }
}

class Combat {
  round = 0;
  started = 0;
  batches = [];

  async rollAll(options) { this.batches.push(options); await this.rolls; }
  async startCombat() { this.round = 1; this.started++; return this; }
  _sortCombatants(first, second) {
    return ((second.initiative ?? -Infinity) - (first.initiative ?? -Infinity)) || first.id.localeCompare(second.id);
  }
}

const previousConfig = globalThis.CONFIG;
const previousFoundry = globalThis.foundry;
globalThis.CONFIG = { Combatant: { documentClass: Combatant }, Combat: { documentClass: Combat, initiative: {} }, time: {} };
globalThis.foundry = { utils: { setProperty } };
try {
  registerCombatInitiative();
  assert.deepEqual(CONFIG.time, { roundTime: 5, turnTime: 0 });
  assert.deepEqual(CONFIG.Combat.initiative, { formula: "1d10", decimals: 0 });
  const ActorInCombat = CONFIG.Combatant.documentClass;
  const attacker = new ActorInCombat({ id: "second", initiative: 12, actor: makeActor(63) });
  const defender = new ActorInCombat({ id: "first", initiative: 12, actor: makeActor(39) });
  assert.equal(attacker._getInitiativeFormula(), "1d10 + 6");
  await attacker._preCreate({ initiative: 12 });
  assert.equal(attacker.flags.doombc.initiativeAgility, 63);
  const changes = { initiative: 12, flags: { other: { existing: true } } };
  await defender._preUpdate(changes);
  assert.deepEqual(changes.flags, { other: { existing: true }, doombc: { initiativeAgility: 39 } });
  defender.flags = changes.flags;
  defender.actor.system.characteristics.agility.base = 80;

  const combat = new CONFIG.Combat.documentClass();
  assert.deepEqual([defender, attacker].sort(combat._sortCombatants).map(({ id }) => id), ["second", "first"]);
  defender.flags = {};
  assert.deepEqual([defender, attacker].sort(combat._sortCombatants).map(({ id }) => id), ["first", "second"]);
  defender.actor.system.characteristics.agility.base = 63;
  assert.deepEqual([attacker, defender].sort(combat._sortCombatants).map(({ id }) => id), ["first", "second"]);
  attacker.initiative = 11;
  attacker.flags.doombc.initiativeAgility = 100;
  assert.deepEqual([attacker, defender].sort(combat._sortCombatants).map(({ id }) => id), ["first", "second"]);
  const cleared = { initiative: null };
  await defender._preUpdate(cleared);
  assert.equal(cleared.flags.doombc.initiativeAgility, null);
  const denied = { initiative: 20 };
  assert.equal(await defender._preUpdate(denied, { deny: true }), false);
  assert.equal(denied.flags, undefined);

  let release;
  combat.rolls = new Promise(done => { release = done; });
  const first = combat.startCombat();
  const second = combat.startCombat();
  assert.equal(combat.round, 0);
  assert.deepEqual(combat.batches, [{ updateTurn: false }]);
  release();
  assert.deepEqual(await Promise.all([first, second]), [combat, combat]);
  assert.equal(combat.round, 1);
  assert.equal(combat.started, 1);
  await combat.startCombat();
  assert.equal(combat.started, 1);

  const failed = new CONFIG.Combat.documentClass();
  failed.rolls = Promise.reject(new Error("Cannot roll initiative"));
  await assert.rejects(failed.startCombat(), /Cannot roll initiative/);
  assert.equal(failed.round, 0);
  failed.rolls = Promise.resolve();
  await failed.startCombat();
  assert.equal(failed.round, 1);
} finally {
  if (previousConfig === undefined) delete globalThis.CONFIG;
  else globalThis.CONFIG = previousConfig;
  if (previousFoundry === undefined) delete globalThis.foundry;
  else globalThis.foundry = previousFoundry;
}
console.log("DoomBC initiative formula, tie snapshots, round configuration and encounter startup passed.");
