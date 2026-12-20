import assert from "node:assert/strict";
import { getActionEconomy, getMeleeGuard, refreshTurnResources, spendAction } from "../scripts/combat/action-economy.js";
import { rollMeleeAttack, rollReverseThrow } from "../scripts/combat/attack.js";
import { acceptHit, getDodgeError, getIncomingHits, getWeaponTrips, rollDodge, rollMeleeContest, rollParry, rollWeaponTrip } from "../scripts/combat/evasion.js";
import { getEffectiveMeleeProfile, getMeleeAttack, getMeleeProfile, getWeaponGrip, setMeleeProfile } from "../scripts/combat/melee.js";
import { changeStance, changeWeaponGrips } from "../scripts/combat/stances.js";
import { getGrapple, getGrapplePressure } from "../scripts/combat/grapple-state.js";
import { rollGrappleAction } from "../scripts/combat/grapple.js";

globalThis.CONST = { TOKEN_DISPOSITIONS: { FRIENDLY: 1, HOSTILE: -1 } };
const gm = { id: "gm", isGM: true };
const messages = [];
const cards = [];
const dice = [];
let serial = 0;
globalThis.game = {
  user: gm, messages, settings: { get: () => "public" },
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
    async setFlag(_scope, key, value) { this.flags[key] = { ...this.flags[key], ...structuredClone(value) }; }
  };
}
const scene = { grid: { size: 100, distance: 1, units: "m" }, getFlag() {} };
const combat = { id: "encounter", started: true, round: 1, combatants: new Map() };
function fighter(id, x, disposition) {
  const weapon = document({ id: "weapon", name: "Weapon", type: "weapon" }, { equipment: { melee: true } });
  const actor = {
    id, name: id, documentName: "Actor", statuses: new Set(), isOwner: true,
    items: [weapon, ...["athletics", "acrobatics", "dodge", "parry"].map(key =>
      ({ type: "skill", system: { key, advance: 0, specialization: "" } }))],
    system: { characteristics: { weaponSkill: { base: 50 }, ballisticSkill: { base: 50 }, strength: { base: 60 }, agility: { base: 45 } } },
    async toggleStatusEffect(status, { active }) { if (active) this.statuses.add(status); else this.statuses.delete(status); }
  };
  const token = {
    id, actor, parent: scene, x, elevation: 0, disposition,
    getFlag() {}, getCenterPoint() { return { x: this.x, y: 0 }; }
  };
  const combatant = document({ id, name: id, actor, token, parent: combat, documentName: "Combatant", visible: true });
  combat.combatants.set(id, combatant);
  return combatant;
}

const scout = fighter("Scout", 0, 1);
const sentry = fighter("Sentry", 300, -1);
const weapon = scout.actor.items[0];
const training = specialization => ({ type: "talent", system: { key: "meleeTraining", specialization } });
const profile = (type, range = 0, properties = {}) => setMeleeProfile(weapon, {
  minRange: range, maxRange: range, ready: true, type, ...properties
});
const attack = (maneuver, options = {}) => rollMeleeAttack(scout, {
  base: "standard", targetId: sentry.id, weaponId: weapon.id, maneuver, ...options
});
const turn = async round => {
  combat.round = round;
  combat.combatant = sentry;
  await refreshTurnResources(sentry, { round });
  combat.combatant = scout;
  await refreshTurnResources(scout, { round });
};

await turn(1);
await profile("sword", 7);
await assert.rejects(attack("ordinary"), /OutOfReach/);
await assert.rejects(attack("lunge"), /WeaponTraining/);
scout.actor.items.push(...["Sword", "Hammer", "Staff", "Flail", "Whip", "Axe"].map(training));
sentry.actor.items.push(training("Sword"));
dice.push(25, 30);
const lunge = await attack("lunge");
assert.equal(lunge.target, 65);
assert.equal(lunge.attack.melee.length, 8);
assert.equal(getMeleeProfile(weapon).maxRange, 7);
assert.equal(lunge.attack.parryPenalty, -10);
assert.equal((await rollDodge(sentry, lunge.attack.hit.id)).target, 55);

await turn(2);
sentry.token.x = 200;
await assert.rejects(attack("saw"), /Maneuver.Error.Powered/);
await profile("sword", 7, { tearing: true });
await assert.rejects(attack("saw", { base: "full" }), /Maneuver.Error.Base/);
await assert.rejects(attack("sweep", { location: "head" }), /Maneuver.Error.Selective/);
assert.equal(getActionEconomy(scout).actionPoints, 2);
dice.push(20);
const saw = await attack("saw");
assert.equal(saw.target, 50);
assert.equal(saw.attack.melee.length, 0);
assert.deepEqual(getIncomingHits(sentry)[0].damage, { tearing: true, halfStrengthBonus: true, ignoresFieldDomes: true });

await turn(3);
await profile("sword", 0);
assert.equal(getMeleeProfile(weapon).tearing, true, "Older callers preserve the configured properties");
dice.push(20, 33);
const sweep = await attack("sweep");
assert.equal(sweep.attack.dodgePenalty, -10);
assert.equal((await rollParry(sentry, sweep.attack.hit.id)).target, 60);

await turn(4);
await profile("hammer");
dice.push(20);
const stun = await attack("stun", { base: "full" });
assert.equal(stun.target, 60);
assert.equal(getMeleeGuard(scout), "full");
assert.equal(stun.attack.location, "head");
assert.deepEqual(getIncomingHits(sentry)[0].damage, { tearing: true, ignoresPrimitive: true, stunInsteadOfDamage: true });

await turn(5);
await profile("staff");
await assert.rejects(attack("trip"), /Maneuver.Error.Base/);
const trip = await attack("trip", { base: "full" });
assert.equal(trip.attack.hits, 0);
assert.equal(trip.roll, undefined, "Trip does not roll weapon skill");
assert.match(cards.at(-1).outcome, /AwaitingContest/);
await assert.rejects(rollDodge(sentry, trip.attack.hit.id), /HitUnavailable/);
await assert.rejects(acceptHit(sentry, trip.attack.hit.id), /HitUnavailable/);
sentry.actor.items.push({ type: "trait", flags: { doombc: { traitKey: "size", traitRating: -1 } } });
dice.push(10, 87);
const contest = await rollMeleeContest(sentry, trip.attack.hit.id, { skill: "acrobatics" });
assert.equal(contest.attacker.target, 90);
assert.equal(contest.defender.target, 35);
assert.equal(contest.maneuverResult.impact, true);
assert.equal(sentry.actor.statuses.has("prone"), true);
assert.equal(getActionEconomy(sentry).reactions, 1);
await assert.rejects(rollMeleeContest(sentry, trip.attack.hit.id), /ManeuverContestUnavailable/);

await turn(6);
sentry.actor.statuses.clear();
sentry.actor.items.pop();
await profile("hook");
sentry.actor.items.push({ type: "trait", flags: { doombc: { traitKey: "size", traitRating: 2 } } });
await assert.rejects(attack("grapple"), /Maneuver.Error.Size/);
sentry.actor.items.pop();
dice.push(10, 96, 14, 86);
const grapple = await attack("grapple");
await assert.rejects(rollMeleeContest(sentry, grapple.attack.hit.id), /ManeuverContestUnavailable/);
assert.equal((await rollParry(sentry, grapple.attack.hit.id)).target, 20);
await assert.rejects(rollMeleeContest(sentry, grapple.attack.hit.id, { skill: "acrobatics" }), /ManeuverContestSkill/);
const hold = await rollMeleeContest(sentry, grapple.attack.hit.id);
assert.deepEqual(hold.maneuverResult, { maneuver: "grapple", won: true });
assert.equal(getIncomingHits(sentry)[0].response.contest.won, true);
assert.equal(getActionEconomy(sentry).reactions, 0);
assert.equal(getGrapple(sentry).controller, scout);
assert.equal(getGrapple(scout).opponent, sentry);
assert.equal(getDodgeError(sentry, grapple.attack), "GrappleNoDodge");
await assert.rejects(rollGrappleAction(sentry, "release"), /GrappleUnavailable/);
await rollGrappleAction(scout, "squeeze");
assert.equal(getActionEconomy(scout).actionPoints, 0);
await turn(7);
combat.combatant = sentry;
assert.equal(getGrapplePressure(sentry), -10);
await assert.rejects(spendAction(sentry, "half", { types: ["physical"] }), /GrapplePhysicalAction/);
dice.push(2, 91);
const control = await rollGrappleAction(sentry, "takeControl");
assert.equal(control.attacker.target, 30);
assert.equal(getGrapple(scout).controller, sentry);
assert.equal(getActionEconomy(sentry).actionPoints, 1);
await assert.rejects(spendAction(sentry, "half", { types: ["mental"] }), /GrappleFollowUp/);
await rollGrappleAction(sentry, "release");
assert.equal(getGrapple(scout), null);

await setMeleeProfile(sentry.actor.items[0], { minRange: 3, maxRange: 3, ready: true });
assert.equal(getMeleeAttack(scout, sentry, { base: "charge" }).chargeEvasionBonus, 5);
assert.deepEqual(dice, []);
console.log("Melee maneuver eligibility, reach, Evasion, damage data, Trip and Grapple contests passed");

await turn(7);
sentry.token.x = 300;
await profile("sword", 7, { balance: 0, grips: ["twoHands", "oneHand", "reverse", "close"] });
await assert.rejects(attack("ordinary"), /OutOfReach/);
await changeStance(scout, "aggressive", { grips: { [weapon.id]: "oneHand" } });
assert.equal(getActionEconomy(scout).actionPoints, 2);
assert.equal(getWeaponGrip(scout, weapon), "oneHand");
await assert.rejects(changeWeaponGrips(scout, { [weapon.id]: "reverse" }), /ConcentrationLimit/);
dice.push(25);
const longGrip = await attack("ordinary");
assert.equal(longGrip.target, 70);
assert.equal(longGrip.attack.melee.length, 8);
assert.equal(longGrip.attack.damage.singleDieAdjustment, -4);
await assert.rejects(changeWeaponGrips(scout, { [weapon.id]: "reverse" }), /StanceAfterMelee/);

await turn(8);
await changeStance(scout, "standard", { grips: { [weapon.id]: "reverse" } });
assert.equal(getEffectiveMeleeProfile(scout, weapon).minRange, 5);
assert.equal(getEffectiveMeleeProfile(scout, weapon, { base: "full", maneuver: "lunge" }).ws, 0);
assert.equal(getEffectiveMeleeProfile(scout, weapon, { base: "full", maneuver: "lunge" }).damage.bonusHalfStrength, true);
dice.push(30);
const thrown = await rollReverseThrow(scout, { weaponId: weapon.id, targetId: sentry.id, distance: 5 });
assert.equal(thrown.attack.thrown.range, 6);
assert.equal(thrown.attack.type, "ranged");

await turn(9);
sentry.token.x = 200;
await profile("staff", 0, { balance: 1, grips: ["oneHand", "twoHands", "close"] });
await changeWeaponGrips(scout, { [weapon.id]: "twoHands" });
dice.push(30);
const twoHands = await attack("stun");
assert.equal(twoHands.target, 50);
assert.equal(twoHands.attack.damage.flatAdjustment, 3);

await turn(10);
combat.combatant = sentry;
const defendingWeapon = sentry.actor.items[0];
await setMeleeProfile(defendingWeapon, { minRange: 0, maxRange: 0, ready: true, type: "sword", balance: 1,
  grips: ["oneHand", "reverse", "close"] });
await changeWeaponGrips(sentry, { [defendingWeapon.id]: "reverse" });
combat.combatant = scout;
dice.push(30, 21);
const ordinary = await attack("ordinary");
assert.equal((await rollParry(sentry, ordinary.attack.hit.id, { weaponId: defendingWeapon.id })).target, 50);
const close = getEffectiveMeleeProfile(sentry, defendingWeapon, { grip: "close" });
assert.equal(close.balance, -2);
assert.equal(close.damage.precise, true);
assert.equal(close.forbidsGrapple, true);
assert.deepEqual(dice, []);
console.log("Shared stance and grip change, effective reach, damage data, reverse throw and weapon Parry passed");

await turn(11);
await profile("mace", 0, { grips: [] });
dice.push(25);
const mace = await attack("ordinary");
assert.equal(mace.target, 70);
assert.equal(mace.attack.location, "torso");

await turn(12);
await profile("sword", 0, { variant: "rapier" });
dice.push(30);
const rapier = await attack("lunge", { location: "head", rapierPrecision: true });
assert.equal(rapier.target, 60);
assert.equal(rapier.attack.melee.length, 0);
assert.equal(rapier.attack.location, "head");

await turn(13);
await profile("whip", 0, { variant: null });
dice.push(99, 21);
const whip = await attack("ordinary");
assert.deepEqual(whip.attack.selfHit, { location: "rightArm", noStrengthBonus: true, snare: 0 });

await turn(14);
await profile("hammer", 0);
sentry.actor.statuses.add("prone");
dice.push(35);
const hammer = await attack("ordinary");
assert.deepEqual(hammer.attack.damage, { tearing: true, extraDice: "1d10", concussive: -1, concussiveIncrease: 1 });
sentry.actor.statuses.clear();

await turn(15);
await profile("staff", 0);
dice.push(20);
const staff = await attack("ordinary", { location: "leftLeg" });
assert.equal(getWeaponTrips(scout).length, 0);
await acceptHit(sentry, staff.attack.hit.id);
assert.equal(getWeaponTrips(scout).length, 1);
const follow = await rollWeaponTrip(scout, staff.attack.hit.id);
assert.equal(follow.attack.maneuver, "trip");
assert.equal(getActionEconomy(scout).reactions, 0);
assert.equal(getWeaponTrips(scout).length, 0);
assert.deepEqual(dice, []);
console.log("Mace, Rapier, self-hit, Hammer and Staff weapon effects passed");
