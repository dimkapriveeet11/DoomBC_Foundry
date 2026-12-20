import assert from "node:assert/strict";
import { getActionEconomy, getActionSpendError, getMeleeGuard, refreshTurnResources } from "../scripts/combat/action-economy.js";
import { rollBasicAttack, rollFreeAttack, rollMeleeAttack, rollShot } from "../scripts/combat/attack.js";
import { getMeleeOpponents, setMeleeArmed, setMeleeProfile } from "../scripts/combat/melee.js";
import { acceptHit, rollDodge } from "../scripts/combat/evasion.js";
import { declineFreeAttack, getFreeAttackDepartures, getFreeAttackOpportunities, recordFreeAttackMovement } from "../scripts/combat/free-attacks.js";
import { finishJumpStand, jumpStand } from "../scripts/combat/posture.js";
import { startMovementAction } from "../scripts/combat/movement.js";

globalThis.CONST = { TOKEN_DISPOSITIONS: { FRIENDLY: 1, HOSTILE: -1 } };
const gm = { id: "gm", isGM: true, isActiveGM: true };
const messages = [];
const cards = [];
const dice = [];
let serial = 0;
globalThis.game = {
  user: gm, users: { activeGM: gm }, messages, settings: { get: () => "public" },
  i18n: { lang: "en", localize: key => key, format: key => key }
};
globalThis.foundry = {
  utils: { randomID: () => String(++serial) },
  applications: { handlebars: { renderTemplate: async (_path, card) => { cards.push(card); return "<section></section>"; } } }
};
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d100"); }
  async evaluate() {
    assert.ok(dice.length);
    return { total: dice.shift() };
  }
};
globalThis.CONFIG = { ChatMessage: {
  modes: { public: {} },
  documentClass: {
    getSpeaker: ({ actor }) => ({ actor: actor.id }),
    async create(data) {
      const message = {
        ...data, author: gm, isContentVisible: true,
        getFlag(scope, key) { return this.flags[scope]?.[key]; }
      };
      messages.push(message);
      return message;
    }
  }
} };

function document(properties, flags = {}) {
  return {
    ...properties, isOwner: true, flags,
    testUserPermission: () => true,
    getFlag(_scope, key) { return this.flags[key]; },
    async setFlag(_scope, key, value) {
      this.flags[key] = typeof value === "object" ? { ...this.flags[key], ...structuredClone(value) } : value;
    }
  };
}
const scene = { grid: { size: 100, distance: 1, units: "m" }, getFlag() {} };
const combat = { id: "encounter", started: true, round: 1, combatants: new Map() };
function fighter(id, x, disposition) {
  const weapon = document({ id: "blade", name: "Blade", type: "weapon" }, { equipment: { melee: true } });
  const actor = {
    id, name: id, documentName: "Actor", statuses: new Set(), isOwner: true,
    items: [weapon, { type: "skill", system: { key: "dodge", advance: 0, specialization: "" } }],
    system: { characteristics: { weaponSkill: { base: 50 }, ballisticSkill: { base: 55 }, agility: { base: 50 } } },
    async toggleStatusEffect(status, { active }) { if (active) this.statuses.add(status); else this.statuses.delete(status); }
  };
  const token = {
    actor, parent: scene, x, y: 0, elevation: 0, disposition,
    getFlag() {}, getCenterPoint(position = this) { return { x: position.x, y: position.y }; }
  };
  const combatant = document({ id, name: id, actor, token, parent: combat, documentName: "Combatant", visible: true });
  token.combatant = combatant;
  combat.combatants.set(id, combatant);
  return combatant;
}
const scout = fighter("Scout", 0, 1);
Object.defineProperty(scout, "documentName", { enumerable: false });
const sentry = fighter("Sentry", 300, -1);
const other = fighter("Other", 1000, 1);
const blade = scout.actor.items[0];
await setMeleeProfile(blade, { minRange: 6, maxRange: 8, ready: true });
const attack = (base, options = {}) => rollMeleeAttack(scout, { base, targetId: sentry.id, weaponId: blade.id, ...options });
const begin = async (round, combatant = scout) => {
  combat.round = round;
  combat.combatant = combatant;
  await refreshTurnResources(combatant, { round });
};

await begin(1);
assert.deepEqual(getMeleeOpponents(sentry), [scout], "Rng 8 threatens through one metre");
assert.deepEqual(getMeleeOpponents(scout), [], "an ordinary weapon cannot threaten at that gap");
await assert.rejects(attack("standard", { length: 7 }), /OutOfReach/);
assert.equal(getActionEconomy(scout).actionPoints, 2);
dice.push(52);
const standard = await attack("standard");
assert.equal(standard.target, 65);
assert.equal(standard.attack.melee.length, 8);
assert.equal(getActionEconomy(scout).actionPoints, 1);

await begin(2);
sentry.token.x = 200;
assert.deepEqual(getMeleeOpponents(scout), [sentry]);
dice.push(24);
const full = await attack("full");
assert.equal(full.target, 80, "Full Attack +30, longer weapon +5, minimum Rng 6 in contact −5");
assert.equal(getActionEconomy(scout).actionPoints, 0);
assert.equal(getMeleeGuard(scout), "full");
assert.equal(getActionSpendError(scout, "reaction", ["physical", "evasion"]), "MeleeFullNoEvasion");
assert.equal(getActionSpendError(scout, "reaction", ["physical"]), null);

await begin(3);
assert.equal(getMeleeGuard(scout), null);
dice.push(20);
assert.equal((await attack("cautious")).target, 40);
assert.equal(getMeleeGuard(scout), "cautious");
await begin(3, sentry);
dice.push(24, 58);
const counter = await rollBasicAttack(sentry, { targetId: scout.id, type: "melee" });
assert.equal((await rollDodge(scout, counter.attack.hit.id)).target, 60);

await begin(4);
await assert.rejects(rollBasicAttack(scout, { targetId: other.id, type: "ranged" }), /BoundShot/);
other.token.x = 400;
dice.push(20);
await assert.rejects(rollShot(scout, {
  targetId: sentry.id, mode: "long", rate: 3, allocations: { [other.id]: 1 }
}), /BurstTargetUnavailable/);
other.token.x = 1000;
assert.equal(getActionEconomy(scout).actionPoints, 2);
dice.push(20);
const inside = await rollBasicAttack(scout, { targetId: sentry.id, type: "ranged", range: 10 });
assert.equal(inside.attack.inMelee, true);
assert.equal(inside.shootingRange.modifier, 0);

await begin(4, other);
dice.push(45);
const outside = await rollBasicAttack(other, { targetId: sentry.id, type: "ranged" });
assert.equal(outside.target, 35);
assert.equal(outside.attack.strayHits, 1);
assert.match(cards.at(-1).note, /StrayHits/);
await setMeleeArmed(sentry, false);
assert.deepEqual(getMeleeOpponents(scout), []);
assert.deepEqual(getMeleeOpponents(sentry), [scout]);
console.log("Melee reach, action bases, Evasion effects, engagement, and shooting into melee passed");

const point = (x, y = 0, action) => ({ x, y, elevation: 0, action });
const move = (id, origin, ...waypoints) => ({ id, origin, passed: { waypoints } });
const go = movement => recordFreeAttackMovement(scout.token, movement, {}, gm);
const sentryAttacks = () => getFreeAttackOpportunities(sentry);
await setMeleeArmed(sentry, true);
await begin(5, sentry);
await begin(5);
scout.token.x = -100;
const leave = move("leave", point(0), point(-100));
assert.deepEqual(getFreeAttackDepartures(scout, move("pass", point(-100, 200), point(500, 200))).map(entry => entry.attackerId), [sentry.id]);
assert.deepEqual(getFreeAttackDepartures(scout, move("far", point(-100, 250), point(500, 250))), []);
assert.deepEqual(getFreeAttackDepartures(scout, move("forced", point(0), point(-100, 0, "displace"))), []);
await go(leave);
await go(leave);
assert.equal(sentryAttacks().length, 1, "The same committed movement is recorded once");
const strike = sentryAttacks()[0];
dice.push(21);
const free = await rollFreeAttack(sentry, { opportunityId: strike.id, targetId: scout.id });
assert.equal(free.target, 50, "The attack uses the old contact position and the +0 base");
assert.equal(free.attack.hits, 1);
assert.equal(free.attack.freeAttack, true);
assert.equal(getActionEconomy(sentry).actionPoints, 2);
assert.equal(getActionEconomy(sentry).reactions, 0);
await sentry.setFlag("doombc", "actionEconomy", { reactions: 1 });
assert.equal(sentryAttacks().length, 0, "The round limit survives an extra Reaction");

await begin(6, sentry);
await begin(6);
await startMovementAction(scout, "disengage");
await go(move("disengage", point(0), point(-100)));
assert.equal(sentryAttacks().length, 0);

await begin(7, sentry);
await begin(7);
scout.token.x = 0;
scout.actor.items.push({ type: "skill", system: { key: "acrobatics", advance: 0, specialization: "" } });
scout.actor.statuses.add("prone");
dice.push(80);
const stand = await jumpStand(scout);
await assert.rejects(finishJumpStand(scout, stand.id), /StandAttacksPending/);
dice.push(21);
const counterattack = await rollFreeAttack(sentry, { opportunityId: stand.id, targetId: scout.id });
assert.equal(counterattack.target, 70);
await assert.rejects(finishJumpStand(scout, stand.id), /StandAttacksPending/);
await acceptHit(scout, counterattack.attack.hit.id);
await finishJumpStand(scout, stand.id);
assert.equal(scout.actor.statuses.has("prone"), false);

await begin(8, sentry);
await begin(8);
const pistol = document({ id: "pistol", name: "Pistol", type: "weapon" },
  { equipment: { melee: false, pistol: true, magazine: 1 } });
sentry.actor.items.push(pistol);
await go(move("pass-attack", point(0), point(-100)));
await declineFreeAttack(sentry, sentryAttacks()[0].id, scout.id);
assert.equal(getActionEconomy(sentry).reactions, 1);
await go(move("pistol-attack", point(0), point(-100)));
dice.push(28);
const shot = await rollFreeAttack(sentry, { opportunityId: sentryAttacks()[0].id, targetId: scout.id, weaponId: pistol.id, pistol: true });
assert.equal(shot.target, 55, "A pistol Free Attack uses BS+0");
assert.equal(shot.attack.shot.roundsLeft, 0);
assert.equal(shot.attack.inMelee, true);

await begin(9, sentry);
await begin(9);
dice.push(35, 18);
await startMovementAction(scout, "vault", { opponentIds: [sentry.id] });
await go(move("vault", point(0), point(-100)));
const vault = await rollFreeAttack(sentry, { opportunityId: sentryAttacks()[0].id, targetId: scout.id });
assert.equal(vault.roll, 18, "Vault reuses the WS result");
assert.equal(vault.attack.hits, 1);
assert.equal(vault.attack.vault, true);
assert.deepEqual(dice, []);
console.log("Free attacks on departure, passage, failed standing and Vault passed, including a pistol, costs and decline");
