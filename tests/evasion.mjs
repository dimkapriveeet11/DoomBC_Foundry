import assert from "node:assert/strict";
import { getActionEconomy, getAimBonus, refreshTurnResources } from "../scripts/combat/action-economy.js";
import { halfAim } from "../scripts/combat/aim.js";
import { rollBasicAttack, rollShot } from "../scripts/combat/attack.js";
import { acceptHit, getDodgeError, getIncomingHits, getParryError, rollDodge, rollParry } from "../scripts/combat/evasion.js";
import { postTestResult } from "../scripts/chat/test-chat.js";

const gm = { id: "gm", isGM: true };
const player = { id: "player", isGM: false };
const messages = [];
const cards = [];
const dice = [];
let mode = "public";
let rolls = 0;
let nextId = 0;
globalThis.game = {
  user: gm, messages, settings: { get: () => mode },
  i18n: { localize: key => key, format: (key, values) => `${key} ${JSON.stringify(values)}` }
};
globalThis.foundry = {
  utils: { randomID: () => String(++nextId) },
  applications: { handlebars: { renderTemplate: async (_path, card) => { cards.push(card); return "<section></section>"; } } }
};
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d100"); }
  async evaluate() {
    rolls++;
    const value = dice.shift();
    assert.ok(value);
    return { total: typeof value === "function" ? value() : value };
  }
};
globalThis.CONFIG = { ChatMessage: {
  modes: { public: {}, gm: {} },
  documentClass: {
    getSpeaker: ({ actor }) => ({ actor: actor.id }),
    async create(data, options) {
      const message = {
        ...data, id: String(messages.length + 1), whisper: data.whisper ?? (options.messageMode === "gm" ? ["gm"] : []),
        blind: data.blind ?? false, author: game.user,
        get isContentVisible() {
          if (game.user === this.author) return !this.blind || game.user.isGM;
          return !this.whisper.length || this.whisper.includes(game.user.id);
        },
        getFlag(scope, key) { return this.flags[scope]?.[key]; }
      };
      messages.push(message);
      return message;
    }
  }
} };

const combat = { id: "encounter", started: true, round: 1, combatants: new Map() };
function addCombatant(id, owner) {
  const actor = {
    id, name: id, documentName: "Actor", statuses: new Set(),
    items: [{ type: "skill", system: { key: "dodge", advance: 10, specialization: "" } }],
    system: { characteristics: { weaponSkill: { base: 50 }, ballisticSkill: { base: 50 }, agility: { base: 55 } } }
  };
  const combatant = {
    id, name: id, actor, documentName: "Combatant", parent: combat, visible: true,
    get isOwner() { return this.testUserPermission(game.user, "OWNER"); },
    testUserPermission(user, permission) { return permission === "OWNER" && (user.isGM || owner === user); },
    getFlag() { return this.saved; },
    async setFlag(_scope, _key, changes) { this.saved = { ...this.saved, ...structuredClone(changes) }; }
  };
  combat.combatants.set(id, combatant);
  return combatant;
}
const attacker = addCombatant("attacker", gm);
const defender = addCombatant("defender", player);
const other = addCombatant("other", player);
async function begin(round) {
  game.user = gm;
  combat.round = round;
  combat.combatant = defender;
  await refreshTurnResources(defender, { round });
  combat.combatant = attacker;
  await refreshTurnResources(attacker, { round });
}
async function attack(value, type = "ranged", options = {}) {
  game.user = gm;
  dice.push(value);
  const result = await rollBasicAttack(attacker, { targetId: defender.id, type, ...options });
  game.user = player;
  return result;
}

await begin(1);
game.user = player;
combat.combatant = defender;
await halfAim(defender);
combat.combatant = attacker;
defender.actor.statuses.add("prone");
const critical = await attack(4);
const [pending] = getIncomingHits(defender);
assert.equal(pending.id, critical.attack.hit.id);
assert.equal(pending.evasionPenalty, -30);
await assert.rejects(rollDodge(other, pending.id), /HitUnavailable/);
const before = rolls;
dice.push(12);
const attempts = await Promise.allSettled([rollDodge(defender, pending.id), rollDodge(defender, pending.id)]);
assert.deepEqual(attempts.map(result => result.status), ["fulfilled", "rejected"]);
const dodge = attempts[0].value;
assert.equal(dodge.target, 15, "Dodge uses Agility, training, prone and critical modifiers");
assert.deepEqual(dodge.evasion, { id: pending.id, outcome: "dodged", avoided: 1, remaining: 0, remainingImpacts: [], type: "ranged" });
assert.equal(rolls, before + 1);
assert.equal(getActionEconomy(defender).reactions, 0);
assert.equal(getActionEconomy(defender).actionPoints, 1);
assert.equal(getAimBonus(defender), 0);
assert.equal(cards.at(-1).kind, "dodge");
assert.match(cards.at(-1).note, /DodgeRangedFollowThrough/);
assert.equal(getIncomingHits(defender)[0].response.remaining, 0);

await begin(2);
defender.actor.statuses.delete("prone");
const ordinary = await attack(35, "melee");
dice.push(94);
const failed = await rollDodge(defender, ordinary.attack.hit.id);
assert.equal(failed.target, 65);
assert.equal(failed.evasion.outcome, "failed");
assert.equal(failed.evasion.remaining, 1);
assert.equal(cards.at(-1).note, null);
assert.equal(getActionEconomy(defender).reactions, 0);

await begin(3);
const refused = await attack(35);
defender.saved.running = true;
assert.equal(getDodgeError(defender), "RunningReaction");
await assert.rejects(rollDodge(defender, refused.attack.hit.id), /RunningReaction/);
assert.equal((await acceptHit(defender, refused.attack.hit.id)).remaining, 1);
assert.equal(getActionEconomy(defender).reactions, 1);
await assert.rejects(rollDodge(defender, refused.attack.hit.id), /HitUnavailable/);

await begin(4);
mode = "gm";
const secret = await attack(40);
assert.equal(getIncomingHits(defender).length, 0);
await assert.rejects(rollDodge(defender, secret.attack.hit.id), /HitUnavailable/);
game.user = gm;
assert.equal(getIncomingHits(defender).length, 1);
await postTestResult(attacker.actor, secret);
assert.equal(getIncomingHits(defender).length, 1, "republishing a result preserves one response opportunity");
mode = "public";
dice.push(45);
const privateDodge = await rollDodge(defender, secret.attack.hit.id);
assert.equal(privateDodge.evasion.outcome, "dodged");
assert.deepEqual(messages.at(-1).whisper, ["gm"]);
game.user = player;
assert.equal(messages.at(-1).isContentVisible, false);
assert.equal(getIncomingHits(defender).length, 0);

await begin(5);
const stale = await attack(40);
combat.combatant = other;
assert.equal(getIncomingHits(defender).length, 0);
await assert.rejects(rollDodge(defender, stale.attack.hit.id), /HitUnavailable/);
assert.equal(getActionEconomy(defender).reactions, 1);

await begin(6);
assert.equal((await attack(75)).attack.hits, 0);
assert.equal(getIncomingHits(defender).length, 0);

await begin(7);
combat.combatant = defender;
attacker.saved.delayedAction = "reserved";
defender.saved.movementAction = { kind: "coverDash", phase: "moving", originCover: { id: "cover", armor: 2 } };
dice.push(40, 90, 40);
const delayed = await rollBasicAttack(attacker, { targetId: defender.id, type: "ranged", delayed: true });
game.user = player;
const rerolled = await rollDodge(defender, delayed.attack.hit.id, { reroll: "failure" });
assert.equal(rerolled.rerolledFrom.roll, 90);
assert.equal(rerolled.evasion.outcome, "dodged");
assert.equal(getActionEconomy(defender).reactions, 0);

await begin(8);
defender.actor.items.push({ type: "skill", system: { key: "operateAeronautica", advance: 0, specialization: "" } });
defender.saved.flight = { band: "low", mode: "flyer" };
const aerial = await attack(30);
dice.push(50);
const aerialDodge = await rollDodge(defender, aerial.attack.hit.id);
assert.equal(aerialDodge.target, 55);
assert.equal(aerialDodge.evasion.remaining, 0);
assert.equal(cards.at(-1).title, "DOOMBC.Evasion.Title");
assert.deepEqual(cards.at(-1).components.map(component => component.target), [65, 55]);

await begin(9);
delete defender.saved.flight;
const parrySkill = { type: "skill", system: { key: "parry", advance: 20, specialization: "" } };
const size = { type: "trait", flags: { doombc: { traitKey: "size", traitRating: 2 } } };
defender.actor.items.push(parrySkill);
attacker.actor.items.push(size);
const parryCritical = await attack(4, "melee");
const parryId = parryCritical.attack.hit.id;
assert.equal(getParryError(defender, getIncomingHits(defender)[0]), null);
const parryRolls = rolls;
dice.push(52);
const contested = await Promise.allSettled([rollParry(defender, parryId, { balance: 2 }), rollDodge(defender, parryId)]);
assert.deepEqual(contested.map(result => result.status), ["fulfilled", "rejected"]);
assert.equal(rolls, parryRolls + 1);
const parried = contested[0].value;
assert.equal(parried.target, 55, "WS 50 + training 20 + Balance 15 − critical 30");
assert.deepEqual(parried.evasion, { id: parryId, outcome: "parried", avoided: 1, remaining: 0, remainingImpacts: [], method: "parry", balance: 2, type: "melee" });
assert.equal(getActionEconomy(defender).reactions, 0);
assert.equal(cards.at(-1).kind, "parry");

await begin(10);
const ranged = await attack(35);
await assert.rejects(rollParry(defender, ranged.attack.hit.id), /ParryMeleeOnly/);
assert.equal(getActionEconomy(defender).reactions, 1);

await begin(11);
const closeShot = await attack(35, "ranged", { inMelee: true });
assert.equal(cards.at(-1).title, "DOOMBC.Attack.RangedInMelee");
const closeId = closeShot.attack.hit.id;
assert.equal(getIncomingHits(defender)[0].inMelee, true);
await assert.rejects(rollParry(defender, closeId, { balance: -2 }), /ParryBalanceBlocked/);
await assert.rejects(rollParry(defender, closeId, { balance: 2.5 }), /ParryBalanceInvalid/);
assert.equal(getActionEconomy(defender).reactions, 1);
dice.push(80);
const failedParry = await rollParry(defender, closeId, { balance: -1 });
assert.equal(failedParry.target, 60);
assert.equal(failedParry.evasion.outcome, "failed");
assert.equal(failedParry.evasion.remaining, 1);
assert.equal(getActionEconomy(defender).reactions, 0);
assert.equal(cards.at(-1).note, null);

await begin(12);
size.flags.doombc.traitRating = 3;
const larger = await attack(35, "ranged", { inMelee: true });
const restriction = getParryError(defender, getIncomingHits(defender)[0]);
assert.deepEqual(restriction, { key: "ParryRankRequired", values: { rank: 30 } });
await assert.rejects(rollParry(defender, larger.attack.hit.id), /ParryRankRequired/);
assert.equal(getActionEconomy(defender).reactions, 1);
parrySkill.system.advance = 30;
dice.push(82);
const deflected = await rollParry(defender, larger.attack.hit.id, { balance: 1 });
assert.equal(deflected.target, 90);
assert.equal(deflected.evasion.outcome, "parried");
assert.match(cards.at(-1).note, /ParryDeflectedShot/);

await begin(13);
size.flags.doombc.traitRating = 4;
const giant = await attack(35, "melee");
await assert.rejects(rollParry(defender, giant.attack.hit.id, { balance: 2 }), /ParrySizeBlocked/);
assert.equal(getActionEconomy(defender).reactions, 1);

await begin(14);
size.flags.doombc.traitRating = 1;
parrySkill.system.advance = 0;
const bulky = await attack(35, "melee");
await assert.rejects(rollParry(defender, bulky.attack.hit.id), /ParryRankRequired/);
parrySkill.system.advance = 10;
dice.push(60);
assert.equal((await rollParry(defender, bulky.attack.hit.id, { chat: false })).target, 60);
await begin(15);
dice.push(12);
const wide = await rollShot(attacker, { targetId: defender.id, mode: "wideLong", rate: 5, inMelee: true });
assert.equal(wide.attack.hits, 3);
game.user = player;
dice.push(40);
assert.deepEqual(wide.attack.impacts.map(impact => impact.location), ["leftArm", "leftArm", "torso"]);
const dodgedBurst = await rollDodge(defender, wide.attack.hit.id, { avoidImpacts: [2] });
assert.equal(dodgedBurst.target, 45);
assert.equal(dodgedBurst.evasion.avoided, 1);
assert.equal(dodgedBurst.evasion.remaining, 2);
assert.deepEqual(dodgedBurst.evasion.remainingImpacts, [{ location: "leftArm" }, { location: "leftArm" }]);
assert.deepEqual(getIncomingHits(defender)[0].response.remainingImpacts, dodgedBurst.evasion.remainingImpacts);

await begin(16);
dice.push(15);
const secondBurst = await rollShot(attacker, { targetId: defender.id, mode: "wideLong", rate: 5, inMelee: true });
game.user = player;
dice.push(58);
const parriedBurst = await rollParry(defender, secondBurst.attack.hit.id);
assert.equal(parriedBurst.target, 60, "the wide-burst penalty applies only to Dodge");
assert.equal(parriedBurst.evasion.avoided, 1);
console.log("Dodge and Parry reactions, wide bursts, weapon Balance, Size, expiry and private results passed");
