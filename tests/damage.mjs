import assert from "node:assert/strict";
import { getDamageAttacks, rollAttackDamage } from "../scripts/combat/damage.js";
import { defaultDamageProfile, getWeaponDamageProfile, isValidDamageProfile, parseDamageFormula } from "../scripts/combat/damage-profile.js";
import { acceptHit } from "../scripts/combat/evasion.js";

const gm = { id: "gm", isGM: true };
const combat = { id: "fight", started: true, round: 1, combatants: new Map() };
const actor = (name, strength = 40, toughness = 50) => ({ name, type: "character", items: [],
  system: { characteristics: { strength: { base: strength }, toughness: { base: toughness } } } });
function fighter(id, actor) {
  const fighter = { id, actor, parent: combat, isOwner: true, flags: {}, testUserPermission: () => true,
    getFlag(_scope, key) { return this.flags[key]; },
    async setFlag(_scope, key, update) { this.flags[key] = { ...this.flags[key], ...structuredClone(update) }; } };
  combat.combatants.set(id, fighter);
  return fighter;
}
const attacker = fighter("attacker", actor("Scout", 60));
const first = fighter("first", actor("Sentry"));
const second = fighter("second", actor("Guard", 40, 30));
combat.combatant = attacker;
const dice = [];
const messages = [];
const cards = [];
globalThis.game = { user: gm, messages, i18n: { localize: key => key, format: key => key } };
globalThis.foundry = { applications: { handlebars: { renderTemplate: async (_path, card) => { cards.push(card); return "<section></section>"; } } } };
globalThis.CONFIG = { ChatMessage: { documentClass: {
  getSpeaker: () => ({}), async create(message) { cards.at(-1).message = message; return message; }
} } };
globalThis.Roll = class {
  constructor(formula) { this.formula = formula; }
  async evaluate() {
    const [formula, total] = dice.shift() ?? [];
    assert.equal(this.formula, formula);
    return { total };
  }
};

function attack({ id, type = "melee", area, attackSuccesses = 4, damage, secondary, maneuver, damageMultiplier, location = "torso" }) {
  const meta = { attackerId: attacker.id, activeId: attacker.id, combatId: combat.id, round: combat.round,
    evasionPenalty: 0, hits: 1, impacts: [{ location }], type, area, attackSuccesses, damage, maneuver, damageMultiplier };
  const flags = { attackHit: { ...meta, id, targetId: first.id },
    ...(secondary && { secondaryAttackHits: [{ ...meta, id: `${id}-secondary`, targetId: second.id }] }) };
  const message = { author: gm, isContentVisible: true, whisper: ["target-owner"], getFlag: (_scope, key) => flags[key] };
  messages.push(message);
}

assert.deepEqual(parseDamageFormula("2d10 + d5 − 3"), { faces: [10, 10, 5], flat: -3 });
assert.equal(parseDamageFormula("1d100"), null);
assert.equal(parseDamageFormula("101d10"), null);
assert.equal(parseDamageFormula("1d10-1d5"), null);
attack({ id: "cleave", damage: { formula: "1d10+1", tearing: true, halfStrengthBonus: true }, attackSuccesses: 10 });
assert.deepEqual(getDamageAttacks(attacker), []);
await assert.rejects(rollAttackDamage(attacker, "cleave", { chat: false }), /Unavailable/);
await acceptHit(first, "cleave");
dice.push(["1d10", 2], ["1d10", 7]);
const cleave = await rollAttackDamage(attacker, "cleave", { substitute: { hitIndex: 0, dieIndex: 1 } });
assert.equal(cleave.hits[0].raw, 14);
assert.equal(cleave.hits[0].woundDamage, 9);
assert.equal(cleave.hits[0].dice[0].discarded, true);
assert.equal(cleave.hits[0].extremeRoll, undefined);
assert.deepEqual(cards[0].message.whisper, ["target-owner", "gm"]);
assert.deepEqual(cards[0].message.flags.doombc.damageResult, cleave);
assert.deepEqual(await rollAttackDamage(attacker, "cleave", { formula: "99", chat: false }), cleave);

combat.round++;
first.actor.system.characteristics.toughness.base = 80;
first.actor.items.push({ type: "trait", flags: { doombc: { traitKey: "naturalArmour", traitRating: 4 } } });
attack({ id: "extreme", type: "ranged", damage: { formula: "1d10" } });
await acceptHit(first, "extreme");
dice.push(["1d10", 10], ["1d5", 3]);
const extreme = (await rollAttackDamage(attacker, "extreme", { chat: false })).hits[0];
assert.equal(extreme.extremeRoll, 3);
assert.equal(extreme.protection.unabsorbed, 0);
assert.equal(extreme.woundDamage, 1);

combat.round++;
attack({ id: "blast", type: "ranged", area: true, secondary: true, damage: { formula: "1d10+2" } });
await acceptHit(first, "blast");
assert.deepEqual(getDamageAttacks(attacker), []);
await acceptHit(second, "blast-secondary");
dice.push(["1d10", 6]);
const blast = await rollAttackDamage(attacker, "blast", { substitute: { hitIndex: 1, dieIndex: 0 }, chat: false });
assert.deepEqual(blast.hits.map(hit => [hit.dice[0].rolled, hit.raw, hit.woundDamage]), [[6, 8, 0], [6, 6, 3]]);

combat.round++;
attack({ id: "hold", maneuver: "grapple", attackSuccesses: 6, damage: { formula: "1d10", weaponDamageOnGrapple: true } });
const response = await acceptHit(first, "hold");
assert.deepEqual(getDamageAttacks(attacker), []);
await first.setFlag("doombc", "actionEconomy", { hitResponses: { round: combat.round, activeId: attacker.id,
  entries: [{ ...response, contest: { won: true } }] } });
dice.push(["1d10", 5]);
const claws = await rollAttackDamage(attacker, "hold", { chat: false, substitute: ({ successes }) => {
  assert.equal(successes, 1);
  return null;
} });
assert.equal(claws.hits[0].raw, 11);

combat.round++;
attack({ id: "helpless", type: "ranged", damage: { formula: "1d10+2" }, damageMultiplier: 2 });
await acceptHit(first, "helpless");
dice.push(["1d10", 6]);
const helpless = (await rollAttackDamage(attacker, "helpless", { chat: false })).hits[0];
assert.equal(helpless.raw, 16);
assert.equal(helpless.woundDamage, 4);

assert.ok(isValidDamageProfile({ ...defaultDamageProfile, concussive: -2 }));
assert.ok(isValidDamageProfile({ ...defaultDamageProfile, concussive: 0 }));
assert.equal(isValidDamageProfile({ ...defaultDamageProfile, concussive: 0.5 }), false);
assert.equal(getWeaponDamageProfile({ getFlag: (_scope, key) => key === "equipment" && { concussive: 0 } }, "shooting").concussive, 0);

combat.round++;
attack({ id: "stun", maneuver: "stun", location: "head", damage: {
  formula: "9", damageType: "I", stunInsteadOfDamage: true
} });
await acceptHit(first, "stun");
const stun = (await rollAttackDamage(attacker, "stun", { chat: false })).hits[0];
assert.deepEqual([stun.unabsorbed, stun.woundDamage, stun.stunTurns, stun.concussive], [3, 0, 2, undefined]);

combat.round++;
attack({ id: "crushing", location: "head", type: "ranged", damage: { formula: "0", damageType: "I(Cr)" } });
await acceptHit(first, "crushing");
const crushing = (await rollAttackDamage(attacker, "crushing", { chat: false })).hits[0];
assert.deepEqual([crushing.unabsorbed, crushing.woundDamage, crushing.concussive], [0, 0, -1]);

combat.round++;
attack({ id: "concussive", location: "head", type: "ranged", damage: { formula: "0", damageType: "I(Cr)", concussive: 0 } });
await acceptHit(first, "concussive");
assert.equal((await rollAttackDamage(attacker, "concussive", { chat: false })).hits[0].concussive, 0);

for (const [id, formula, expected] of [["shock-blocked", "8", undefined], ["shock-breach", "9", true]]) {
  combat.round++;
  attack({ id, type: "ranged", damage: { formula, damageType: "I", shocking: true } });
  await acceptHit(first, id);
  const shock = (await rollAttackDamage(attacker, id, { chat: false })).hits[0];
  assert.equal(shock.woundDamage, 0);
  assert.equal(shock.shocking, expected);
}
assert.deepEqual(dice, []);
console.log("Damage waits for Evasion, records dice and substitution once, handles Extreme Damage and shares area dice");
