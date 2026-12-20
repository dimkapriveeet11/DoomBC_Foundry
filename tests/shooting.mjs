import assert from "node:assert/strict";
import { getActionEconomy, getTurnActionUsage, refreshTurnResources } from "../scripts/combat/action-economy.js";
import { halfAim } from "../scripts/combat/aim.js";
import { rollShot, rollSingleShot } from "../scripts/combat/attack.js";
import { getFireMode, getShootingDetails, getShootingRange, getShootingWeapons, setShootingProfile } from "../scripts/combat/shooting.js";
import { getHitLocation, getCalledHitLocation, readHitImpacts } from "../scripts/combat/hit-locations.js";

const cards = [];
const messages = [];
const dice = [];
let count = 0;
let sequence = 0;
globalThis.game = {
  settings: { get: () => "public" },
  i18n: { localize: key => key, format: (key, values) => `${key} ${JSON.stringify(values)}` }
};
globalThis.foundry = {
  utils: { randomID: () => String(++sequence) },
  applications: { handlebars: { renderTemplate: async (_path, card) => { cards.push(card); return "<section></section>"; } } }
};
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d100"); }
  async evaluate() {
    count++;
    const value = dice.shift();
    assert.ok(value);
    return { total: typeof value === "function" ? value() : value };
  }
};
globalThis.CONFIG = { ChatMessage: {
  modes: { public: {} },
  documentClass: {
    getSpeaker: ({ actor }) => ({ actor: actor.id }),
    async create(data) { messages.push(data); return data; }
  }
} };

function item(id, equipment) {
  return {
    id, name: id, type: "weapon", isOwner: true, flags: { equipment },
    getFlag(_scope, key) { return this.flags[key]; },
    async setFlag(_scope, key, value) { this.flags[key] = { ...this.flags[key], ...value }; }
  };
}
const pistol = item("Pistol", { magazine: 2 });
const knife = item("Knife", { melee: true });
const grenades = item("Grenades", { category: "grenade", usesAmmo: false });
const sonic = item("Sonic weapon", { usesAmmo: false });
const combat = { id: "encounter", started: true, round: 1, combatants: new Map() };
function addCombatant(id, items = []) {
  const actor = {
    id, name: id, documentName: "Actor", items, statuses: new Set(),
    system: { characteristics: { ballisticSkill: { base: 45 } } }
  };
  const combatant = {
    id, name: id, actor, documentName: "Combatant", parent: combat, isOwner: true, visible: true,
    getFlag() { return this.saved; },
    async setFlag(_scope, _key, changes) { this.saved = { ...this.saved, ...structuredClone(changes) }; }
  };
  combat.combatants.set(id, combatant);
  return combatant;
}
const shooter = addCombatant("Scout", [pistol, knife, grenades, sonic]);
const target = addCombatant("Sentry", [item("Foreign", { magazine: 5 })]);
async function begin(round) {
  Object.assign(combat, { round, combatant: shooter });
  await refreshTurnResources(shooter, { round });
}
const shoot = (options = {}) => rollSingleShot(shooter, { targetId: target.id, weaponId: pistol.id, ...options });
const remaining = () => getShootingDetails(pistol).loadedRounds;

await begin(1);
assert.deepEqual(getShootingWeapons(shooter.actor), [pistol, sonic]);
assert.equal(remaining(), 2, "legacy magazine capacity supplies the initial count");
await halfAim(shooter);
dice.push(62);
const aimed = await shoot();
assert.equal(aimed.target, 65);
assert.equal(aimed.aimBonus, 10);
assert.equal(aimed.attack.hits, 1);
assert.equal(remaining(), 1);
assert.equal(getActionEconomy(shooter).actionPoints, 0);
assert.equal(getTurnActionUsage(shooter).attack, true);
assert.equal(cards.at(-1).title, "DOOMBC.Attack.SingleShot");
assert.deepEqual(cards.at(-1).metrics.at(-1), { label: "DOOMBC.TestCard.ShotRoundsLeft", value: "1 / 2" });
assert.equal(messages.at(-1).flags.doombc.attackHit.targetId, target.id);

await begin(2);
dice.push(90);
const miss = await shoot();
assert.equal(miss.target, 55);
assert.equal(miss.attack.hits, 0);
assert.equal(remaining(), 0);
assert.equal(getActionEconomy(shooter).actionPoints, 1);
assert.equal(messages.at(-1).flags.doombc.attackHit, undefined);

await begin(3);
await assert.rejects(shoot(), /EmptyMagazine/);
await assert.rejects(shoot({ weaponId: knife.id }), /WeaponUnavailable/);
await assert.rejects(shoot({ weaponId: "Foreign" }), /WeaponUnavailable/);
await assert.rejects(setShootingProfile(pistol, { singleFire: true, loadedRounds: 3 }), /RoundsInvalid/);
await setShootingProfile(pistol, { singleFire: false, loadedRounds: 1 });
await assert.rejects(shoot(), /SingleFireUnavailable/);
assert.equal(getActionEconomy(shooter).actionPoints, 2);
assert.equal(count, 2);
await setShootingProfile(pistol, { singleFire: true, loadedRounds: 2 });
dice.push(50);
const close = await shoot({ inMelee: true });
assert.equal(close.attack.hits, 1);
assert.equal(messages.at(-1).flags.doombc.attackHit.inMelee, true);
assert.equal(cards.at(-1).title, "DOOMBC.Attack.SingleShotInMelee");
assert.equal(remaining(), 1);

await begin(4);
const originalSave = shooter.setFlag;
shooter.setFlag = async () => { throw new Error("AP payment failed"); };
dice.push(50);
await assert.rejects(shoot(), /AP payment failed/);
assert.equal(remaining(), 1, "failed AP payment restores ammunition");
assert.equal(getActionEconomy(shooter).actionPoints, 2);
shooter.setFlag = originalSave;
const originalWrite = pistol.setFlag;
pistol.setFlag = async () => { throw new Error("Magazine update failed"); };
dice.push(49);
await assert.rejects(shoot(), /Magazine update failed/);
assert.equal(remaining(), 1);
assert.equal(getActionEconomy(shooter).actionPoints, 2);
pistol.setFlag = originalWrite;

const automaticMiss = await shoot({ modifiers: [-100], chat: false });
assert.equal(automaticMiss.roll, null);
assert.equal(automaticMiss.attack.hits, 0);
assert.equal(remaining(), 0);
assert.equal(getActionEconomy(shooter).actionPoints, 1);

await begin(5);
dice.push(22);
const ammoFree = await shoot({ weaponId: sonic.id, chat: false });
assert.deepEqual(ammoFree.attack.shot, { weaponName: sonic.name });
assert.equal(getShootingDetails(sonic).loadedRounds, null);

await begin(6);
dice.push(45);
const manual = await shoot({ weaponId: "", chat: false });
assert.equal(manual.target, 55);
assert.deepEqual(manual.attack.shot, {});
assert.equal(remaining(), 0);

await begin(7);
await setShootingProfile(pistol, { singleFire: true, loadedRounds: 2 });
dice.push(50);
const concurrent = await Promise.allSettled([shoot({ chat: false }), shoot({ chat: false })]);
assert.deepEqual(concurrent.map(result => result.status), ["fulfilled", "rejected"]);
assert.equal(remaining(), 1);
assert.equal(getActionEconomy(shooter).actionPoints, 1);

for (const [distance, band, modifier] of [
  [0, "pointBlank", 30], [0.49, "pointBlank", 30], [0.5, "pointBlank", 30], [3, "pointBlank", 30],
  [3.01, "short", 10], [5, "short", 10], [5.01, "standard", 0], [10, "standard", 0],
  [10.01, "long", -10], [20, "long", -10], [20.01, "extreme", -30], [30, "extreme", -30]
]) {
  assert.deepEqual(getShootingRange(10, distance), { band, modifier });
}
assert.deepEqual(getShootingRange(10, 30.01), { band: "outOfRange", maximum: 30 });
assert.deepEqual(getShootingRange(10, 0, { inMelee: true }), { band: "pointBlank", modifier: 0 });
assert.equal(getShootingRange(null, 5), null);
assert.throws(() => getShootingRange(0, 5), /RangeInvalid/);
assert.throws(() => getShootingRange(10, -1), /DistanceInvalid/);

await begin(8);
await setShootingProfile(pistol, { singleFire: true, loadedRounds: 2, range: 10 });
await setShootingProfile(pistol, { singleFire: true, loadedRounds: 1 });
assert.equal(getShootingDetails(pistol).range, 10, "an older profile update preserves the range");
const beforeInvalid = count;
await assert.rejects(shoot({ distance: 30.01 }), /OutOfRange/);
assert.equal(count, beforeInvalid);
assert.equal(remaining(), 1);
assert.equal(getActionEconomy(shooter).actionPoints, 2);
dice.push(43);
const long = await shoot({ distance: 20 });
assert.equal(long.target, 45, "BS 45 + Single Shot 10 − Long Range 10");
assert.equal(long.targetDistance, 20);
assert.deepEqual(long.shootingRange, { band: "long", modifier: -10 });
assert.equal(remaining(), 0);
assert.deepEqual(cards.at(-1).breakdown.find(({ label }) => label === "DOOMBC.TestCard.ShootingRange"), {
  label: "DOOMBC.TestCard.ShootingRange", value: "DOOMBC.Shooting.RangeBand.long (-10)"
});
await setShootingProfile(pistol, { singleFire: true, loadedRounds: 1, range: null });
assert.equal(getShootingDetails(pistol).range, null);

assert.deepEqual([getFireMode("short", 3).rounds, getFireMode("short", 3).successesPerHit], [3, 2]);
assert.deepEqual([getFireMode("wideLong", 5).rounds, getFireMode("wideLong", 5).hitCap], [5, 3]);
assert.throws(() => getFireMode("wideShort", 2), /WideBurstUnavailable/);
assert.throws(() => getFireMode("long", 0), /FireRateUnavailable/);

const rifle = item("Rifle", { magazine: 12 });
shooter.actor.items.push(rifle);
const neighbor = addCombatant("Neighbor");
const distant = addCombatant("Distant");
const scene = { grid: { size: 100, distance: 1, units: "m" }, getFlag() {} };
for (const [fighter, x] of [[shooter, 0], [target, 500], [neighbor, 850], [distant, 1150]]) {
  fighter.token = {
    actor: fighter.actor, parent: scene, elevation: 0,
    getFlag() {}, getCenterPoint: () => ({ x, y: 0 })
  };
}
const burst = (mode, options = {}) => rollShot(shooter, { mode, targetId: target.id, weaponId: rifle.id, distance: 8, ...options });
await begin(9);
await setShootingProfile(rifle, { singleFire: false, loadedRounds: 12, range: 10, shortRate: 3, longRate: 5 });
dice.push(4);
const short = await burst("short", { allocations: ({ hits, targets }) => {
  assert.equal(hits, 3);
  assert.deepEqual(targets.map(target => target.id), [neighbor.id]);
  return { [neighbor.id]: 1 };
} });
assert.equal(short.target, 45);
assert.equal(short.attack.hits, 2);
assert.deepEqual(short.attack.impacts, [{ location: "torso" }, { location: "torso" }]);
assert.equal(short.attack.secondaryHits[0].location, "torso");
assert.equal(short.attack.secondaryHits[0].hits, 1);
assert.equal(getShootingDetails(rifle).loadedRounds, 9);
assert.equal(messages.at(-1).flags.doombc.secondaryAttackHits[0].targetId, neighbor.id);
assert.deepEqual(messages.at(-1).flags.doombc.secondaryAttackHits[0].impacts, [{ location: "torso" }]);
assert.equal(cards.at(-1).title, "DOOMBC.Attack.ShortBurst");

await begin(10);
dice.push(6, 6);
await assert.rejects(burst("wideLong", { allocations: { [distant.id]: 1 }, allowDistantTargets: true }), /BurstTargetUnavailable/);
await assert.rejects(burst("wideLong", { allocations: { [neighbor.id]: 2 } }), /BurstAllocationInvalid/);
assert.equal(getShootingDetails(rifle).loadedRounds, 9);
assert.equal(getActionEconomy(shooter).actionPoints, 2);
game.user = { isGM: true };
dice.push(6);
const wide = await burst("wideLong", { allocations: { [distant.id]: 1 }, allowDistantTargets: true });
assert.equal(wide.target, 35);
assert.equal(wide.attack.hits, 2);
assert.equal(wide.attack.dodgePenalty, -20);
assert.equal(wide.attack.shot.rounds, 5);
assert.equal(getShootingDetails(rifle).loadedRounds, 4);
assert.equal(messages.at(-1).flags.doombc.secondaryAttackHits[0].dodgePenalty, -20);

await begin(11);
const beforeBurst = count;
await assert.rejects(burst("long"), /InsufficientRounds/);
assert.equal(count, beforeBurst);
assert.equal(getActionEconomy(shooter).actionPoints, 2);
dice.push(90);
await burst("wideShort");
assert.equal(getShootingDetails(rifle).loadedRounds, 1, "a missed Wide Burst spends the full RoF");
console.log("Fire modes, hit caps, allocation, range boundaries, magazine accounting and payment rollback passed");

assert.deepEqual([1, 11, 12, 4, 17, 68, 100].map(getHitLocation),
  ["head", "rightArm", "leftArm", "torso", "rightLeg", "leftLeg", "leftLeg"]);
assert.equal(getHitLocation(0), null);
assert.deepEqual(getCalledHitLocation("leftLegJoint"), { location: "leftLeg", calledLocation: "leftLegJoint", armorDivisor: 3 });
assert.deepEqual(readHitImpacts({ hits: 1, location: "head" }), [{ location: "head" }]);
assert.deepEqual(readHitImpacts({ hits: 1 }), []);
await begin(12);
await assert.rejects(rollSingleShot(shooter, { targetId: target.id, area: true, location: "eye" }), /HitLocationArea/);
assert.equal(getActionEconomy(shooter).actionPoints, 2);
dice.push(4);
const eye = await rollSingleShot(shooter, { targetId: target.id, location: "eye" });
assert.equal(eye.target, 5);
assert.deepEqual(eye.attack.impacts, [{ location: "head", calledLocation: "eye", ignoreHelmetArmor: true }]);
assert.deepEqual(messages.at(-1).flags.doombc.attackHit.impacts, eye.attack.impacts);
await begin(13);
dice.push(41);
const area = await rollSingleShot(shooter, { targetId: target.id, area: true });
assert.deepEqual(area.attack.impacts, [{ location: "torso" }]);
assert.equal(getHitLocation(area.roll), "rightArm");
await begin(14);
const damage = { pen: 4, damageType: "R", primitive: false, razorSharp: true };
await setShootingProfile(rifle, { singleFire: true, loadedRounds: 1, damage });
dice.push(21);
const penetration = await rollSingleShot(shooter, { targetId: target.id, weaponId: rifle.id, distance: 8 });
assert.deepEqual(penetration.attack.damage, damage);
assert.deepEqual(messages.at(-1).flags.doombc.attackHit.damage, damage);
assert.equal(messages.at(-1).flags.doombc.attackHit.attackSuccesses, penetration.successes);
assert.ok(cards.at(-1).breakdown.some(entry => entry.label === "DOOMBC.Armor.Pen" && entry.value === 8));
console.log("Reversed rolls, called shots, area impacts and legacy hit cards passed");
