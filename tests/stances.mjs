import assert from "node:assert/strict";
import { getActionEconomy, refreshTurnResources, settleAggressiveStance, spendAction } from "../scripts/combat/action-economy.js";
import { getBasicAttackError, resumeStanceAttack, rollFreeAttack, rollMeleeAttack } from "../scripts/combat/attack.js";
import { acceptHit, rollDodge } from "../scripts/combat/evasion.js";
import { declineFreeAttack, getFreeAttackOpportunities } from "../scripts/combat/free-attacks.js";
import { getDodgeLeapDistance, getMovementDetails, startMovementAction } from "../scripts/combat/movement.js";
import { getDefensiveReaction, getStance } from "../scripts/combat/stance-state.js";
import { getStanceAttackWindow, prepareStanceAttack, stanceAttackIsWaiting } from "../scripts/combat/stance-reactions.js";
import { bearingTo, clearMovedWeaponBrace, getWeaponBrace, setWeaponBrace } from "../scripts/combat/weapon-brace.js";
import { getShieldCover } from "../scripts/combat/shields.js";
import { setMeleeProfile } from "../scripts/combat/melee.js";
import { changeStance, inspectStances } from "../scripts/combat/stances.js";
import { getBasicTestDetails } from "../scripts/rules/basic-test.js";

globalThis.CONST = { TOKEN_DISPOSITIONS: { FRIENDLY: 1, HOSTILE: -1 } };
const gm = { id: "gm", isGM: true };
const messages = [];
const dice = [];
let serial = 0;
globalThis.game = {
  user: gm, messages, settings: { get: () => "public" },
  i18n: { lang: "en", localize: key => key, format: key => key }
};
globalThis.foundry = {
  utils: { randomID: () => String(++serial) },
  applications: { handlebars: { renderTemplate: async () => "<section></section>" } }
};
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d100"); }
  async evaluate() {
    assert.ok(dice.length);
    return { total: dice.shift() };
  }
};
globalThis.CONFIG = { ChatMessage: {
  modes: { public: {}, self: {} },
  documentClass: {
    getSpeaker: ({ actor }) => ({ actor: actor.id }),
    async create(data) {
      const message = { ...data, author: gm, isContentVisible: true, getFlag(scope, key) { return this.flags[scope]?.[key]; } };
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
    async setFlag(_scope, key, value) { this.flags[key] = value === null ? null : { ...this.flags[key], ...structuredClone(value) }; }
  };
}
const scene = { grid: { size: 100, distance: 1, units: "m" }, getFlag() {} };
const combat = { id: "encounter", started: true, round: 1, combatants: new Map() };
function fighter(id, x, y, disposition) {
  const actor = {
    id, name: id, documentName: "Actor", statuses: new Set(), isOwner: true,
    items: ["awareness", "dodge", "parry"].map(key => ({ type: "skill", system: { key, advance: 10, specialization: "" } })),
    system: { characteristics: { weaponSkill: { base: 50 }, strength: { base: 60 }, agility: { base: 45 } } }
  };
  const weapon = (id, type, range = 0, balance = 0) => document({ id, name: id, actor, type: "weapon" }, {
    equipment: { melee: true }, meleeProfile: { type, minRange: range, maxRange: range, balance, ready: true }
  });
  actor.items.push(weapon("sword", "sword"), weapon("shield", "shield", 0, -2), weapon("spear", "spear", 5));
  actor.items.push(...["Sword", "Spear"].map(specialization => ({ type: "talent", system: { key: "meleeTraining", specialization } })));
  const token = {
    id, actor, parent: scene, x, y, elevation: 0, disposition,
    getFlag() {}, getCenterPoint() { return { x: this.x, y: this.y }; }
  };
  const combatant = document({ id, name: id, actor, token, parent: combat, documentName: "Combatant", visible: true });
  combat.combatants.set(id, combatant);
  return combatant;
}
const scout = fighter("Scout", 0, 0, 1);
const sentry = fighter("Sentry", 200, 0, -1);
const guard = fighter("Guard", 100, 173, -1);
const turn = async (round, active = scout) => {
  combat.round = round;
  for (const fighter of combat.combatants.values()) {
    combat.combatant = fighter;
    await refreshTurnResources(fighter, { round });
  }
  combat.combatant = active;
};
const strike = (attacker, defender, options = {}) => rollMeleeAttack(attacker, {
  base: "standard", targetId: defender.id, weaponId: "sword", ...options
});

await turn(1);
await changeStance(scout, "aggressive");
assert.equal(getActionEconomy(scout).actionPoints, 2);
assert.equal(getBasicTestDetails(scout.actor, { characteristic: "weaponSkill", combatant: scout }).target, 60);
assert.equal(getBasicTestDetails(scout.actor, { characteristic: "weaponSkill", combatant: scout, context: "feintDefense" }).target, 50);
dice.push(25);
const aggressive = await strike(scout, sentry);
assert.equal(aggressive.target, 70);
assert.equal(aggressive.attack.evasionPenalty, -10);
await assert.rejects(changeStance(scout, "standard"), /StanceAfterMelee/);
await settleAggressiveStance(scout, { round: combat.round });
await settleAggressiveStance(scout, { round: combat.round });
assert.equal(getActionEconomy(scout).reactions, 0);
assert.equal(getBasicTestDetails(sentry.actor, { characteristic: "weaponSkill", attack: { type: "melee", target: scout } }).target, 50);

await turn(2);
await spendAction(scout, "reaction");
await settleAggressiveStance(scout, { round: combat.round });
assert.equal(getBasicTestDetails(sentry.actor, { characteristic: "weaponSkill", attack: { type: "melee", target: scout } }).target, 70);
await turn(3);
assert.equal(getBasicTestDetails(sentry.actor, { characteristic: "weaponSkill", attack: { type: "melee", target: scout } }).target, 50);
await assert.rejects(changeStance(scout, "spring", { weaponId: "shield" }), /StanceWeapon/);
await changeStance(scout, "spring", { weaponId: "sword" });
assert.equal(getMovementDetails(scout.actor, { combatant: scout }).modes.ground.speed, 2);
assert.equal(getDodgeLeapDistance(scout), 6);
assert.equal(getBasicTestDetails(scout.actor, { skill: "dodge", combatant: scout }).target, 65);
assert.equal(getBasicTestDetails(scout.actor, { skill: "parry", combatant: scout }).target, 50);
assert.equal(getBasicTestDetails(scout.actor, { characteristic: "strength", combatant: scout }).target, 50);
const read = await inspectStances(scout);
assert.equal(read.target, 80);
assert.equal(read.roll, null);
assert.deepEqual(read.stanceInspection.map(entry => entry.id), ["Sentry", "Guard"]);
await assert.rejects(inspectStances(scout), /StanceInspectionUsed/);

await turn(4, sentry);
await changeStance(sentry, "defensive");
assert.equal(getDefensiveReaction(sentry), true);
assert.equal(getBasicAttackError(sentry), null);
await assert.rejects(strike(sentry, scout, { weaponId: "shield" }), /StanceDefensiveAttack/);
await assert.rejects(startMovementAction(sentry, "charge"), /StanceDefensiveAttack/);
dice.push(25);
const shielded = await strike(sentry, scout);
assert.equal(shielded.target, 60);
assert.equal(getActionEconomy(sentry).actionPoints, 0);
combat.combatant = scout;
dice.push(15, 25);
const blocked = await strike(scout, sentry);
assert.equal(blocked.target, 40);
await rollDodge(sentry, blocked.attack.hit.id);
assert.equal(getDefensiveReaction(sentry), false);
assert.equal(getActionEconomy(sentry).reactions, 1);

await turn(5, sentry);
await changeStance(sentry, "standard");
combat.combatant = guard;
guard.actor.system.characteristics.agility.base = 60;
await changeStance(guard, "covering");
assert.equal(getBasicTestDetails(scout.actor, { characteristic: "weaponSkill", attack: { type: "melee", target: guard } }).target, 70);
assert.equal(getBasicTestDetails(scout.actor, { characteristic: "weaponSkill", attack: { type: "melee", target: sentry } }).target, 30);
combat.combatant = scout;
assert.deepEqual(await strike(scout, sentry), { pendingStance: true });
assert.equal(getActionEconomy(scout).actionPoints, 2);
const response = getFreeAttackOpportunities(guard)[0];
assert.equal(response.stance, "covering");
dice.push(25, 16);
const first = await rollFreeAttack(guard, { opportunityId: response.id, targetId: scout.id });
assert.equal(first.attack.hits, 1);
assert.equal(getActionEconomy(guard).reactions, 0);
assert.equal(stanceAttackIsWaiting(scout, getStanceAttackWindow(scout)), true);
await acceptHit(scout, first.attack.hit.id);
assert.equal(stanceAttackIsWaiting(scout, getStanceAttackWindow(scout)), false);
assert.equal((await resumeStanceAttack(scout)).target, 40);
assert.equal(getStanceAttackWindow(scout), null);

await turn(6);
guard.actor.system.characteristics.agility.base = 35;
dice.push(21);
assert.equal((await strike(scout, sentry)).attack.hits, 1);
const late = getFreeAttackOpportunities(guard)[0];
assert.equal(late.phase, "after");
await declineFreeAttack(guard, late.id, scout.id);
assert.equal(getActionEconomy(guard).reactions, 1);

await turn(7, guard);
await assert.rejects(changeStance(guard, "palisade", { weaponId: "sword" }), /StanceWeapon/);
await changeStance(guard, "palisade", { weaponId: "spear" });
await assert.rejects(startMovementAction(guard, "run"), /StancePalisadeMovement/);
await assert.rejects(startMovementAction(guard, "charge"), /StancePalisadeMovement/);
combat.combatant = scout;
assert.deepEqual(await strike(scout, sentry), { pendingStance: true });
const palisade = getFreeAttackOpportunities(guard)[0];
assert.equal(palisade.phase, "before");
assert.equal(palisade.stance, "palisade");
await assert.rejects(rollFreeAttack(guard, { opportunityId: palisade.id, targetId: scout.id, weaponId: "sword" }), /StanceWeapon/);
dice.push(90, 10);
assert.equal((await rollFreeAttack(guard, { opportunityId: palisade.id, targetId: scout.id, weaponId: "spear" })).attack.hits, 0);
assert.equal((await resumeStanceAttack(scout)).attack.hits, 1);
assert.equal(getStance(guard).id, "palisade");
assert.deepEqual(dice, []);
console.log("Stance changes, reactions, inspection, movement, Covering initiative and Palisade passed");

await turn(8, guard);
const facing = bearingTo(guard.token, scout.token);
await setWeaponBrace(guard, facing);
assert.equal(getWeaponBrace(guard).bearing, facing);
assert.equal(getActionEconomy(guard).actionPoints, 1);
combat.combatant = scout;
assert.equal(prepareStanceAttack(scout, guard, { type: "melee", length: 0, options: {} }), null);
const brace = prepareStanceAttack(scout, guard, { type: "melee", length: 8, options: { chargeId: "charge" } });
assert.equal(brace.waiting, true);
assert.equal(brace.window.responders[0].stance, "brace");
guard.token.y++;
assert.equal(getWeaponBrace(guard), null);
const waypoint = { x: guard.token.x, y: guard.token.y, elevation: guard.token.elevation };
guard.token.y--;
guard.token.combatant = guard;
await clearMovedWeaponBrace(guard.token, { passed: { waypoints: [waypoint] } }, {}, gm);
assert.equal(getWeaponBrace(guard), null);

const shield = sentry.actor.items.find(item => item.id === "shield");
await setMeleeProfile(shield, { type: "shield", minRange: 0, maxRange: 0, ready: true,
  shield: { armor: 4, side: "right", protection: ["torso"], defensive: ["head"], primitive: true } });
sentry.token.rotation = 90;
assert.deepEqual(getShieldCover(sentry, scout.token, "torso"), { armor: 4, shields: [{ name: "shield", armor: 4, primitive: true }] });
assert.equal(getShieldCover(sentry, scout.token, "head"), null);
sentry.token.rotation = 270;
assert.equal(getShieldCover(sentry, scout.token, "torso"), null);
console.log("Braced spear timing, arc and shield facing passed");
