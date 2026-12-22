import assert from "node:assert/strict";
import { getArmorProfile, getToughnessBonus, resolveHitProtection, setArmorProfile } from "../scripts/combat/armor.js";
import { getCalledHitLocation, hitLocations } from "../scripts/combat/hit-locations.js";

globalThis.game = { i18n: { localize: key => key } };
const actor = { documentName: "Actor", items: [], system: { characteristics: { toughness: { base: 45 } } } };
function item(name, equipment, slot) {
  const flags = { equipment, startingEquipmentSlot: slot };
  const armor = { type: "armor", name, actor, isOwner: true, flags: { doombc: flags },
    getFlag(_scope, key) { return flags[key]; },
    async setFlag(_scope, key, value) { flags[key] = { ...flags[key], ...structuredClone(value) }; } };
  actor.items.push(armor);
  return armor;
}
const trait = (traitKey, traitRating) => ({ type: "trait", flags: { doombc: { traitKey, traitRating } } });
actor.items.push(trait("unnaturalToughness", 2), trait("naturalArmour", 3), trait("machine", 4));
const uniform = item("Flak Uniform", { equipped: true });
const vest = item("Flak Vest", { equipped: true });
const helm = item("Carapace Helm", { equipped: true });
const spare = item("Spare armor", { armorPoints: { torso: 20 }, armorProperties: ["hard"], equipped: false });
const starting = item("Power Armour Mk III", {}, "powerArmor");
assert.equal(getArmorProfile(starting).points.torso, 12);
assert.equal(getArmorProfile(starting).equipped, true);
actor.items.pop();
assert.equal(getArmorProfile(uniform).points.leftLeg, 3);
assert.equal(getArmorProfile(vest).points.torso, 4);
assert.equal(getToughnessBonus(actor), 6);
const torso = { location: "torso", targetCover: { armor: 3, locations: ["torso"], armorAtLocation: 3 },
  shieldCover: { armor: 4, shields: [{ armor: 4, primitive: false }] } };
const normal = resolveHitProtection(actor, torso, { pen: 5, damage: 22 });
assert.deepEqual(normal, { location: "torso", pen: 5, worn: 4, wornName: "Flak Vest", innate: 4, shield: 4, cover: 3,
  headReduction: 0, armorBeforePen: 15, armorAfterPen: 10, toughness: 6, absorption: 16,
  breachThreshold: 22, coverBreachThreshold: 1, unabsorbed: 6, armorBreached: false, coverBreached: true });
assert.equal(resolveHitProtection(actor, torso, { pen: 5, damage: 23 }).armorBreached, true);
assert.equal(resolveHitProtection(actor, torso, { pen: 50 }).armorAfterPen, 0);
assert.equal(resolveHitProtection(actor, torso, { pen: 5, razorSharp: true, successes: 2 }).pen, 5);
assert.equal(resolveHitProtection(actor, torso, { pen: 5, razorSharp: true, successes: 3 }).pen, 10);

assert.equal(resolveHitProtection(actor, { location: "torso" }, { primitive: true }).worn, 8);
assert.equal(resolveHitProtection(actor, { location: "torso", shieldCover: { shields: [{ armor: 5, primitive: true }] } },
  { primitive: true, type: "ranged" }).shield, 10);
assert.equal(resolveHitProtection(actor, { location: "torso", shieldCover: { shields: [{ armor: 5, primitive: true }] } },
  { primitive: true, type: "melee" }).shield, 5);
assert.equal(resolveHitProtection(actor, { location: "head" }, { damageType: "E(El)" }).worn, 0);
assert.equal(resolveHitProtection(actor, { location: "head" }, { damageType: "I(Cr)" }).headReduction, 5);
assert.equal(resolveHitProtection(actor, { location: "leftLeg" }, { damageType: "I(Cr)" }).worn, 0);
const blast = resolveHitProtection(actor, torso, { damageType: "X(Fr)", area: true });
assert.equal(blast.worn, 8);
assert.equal(blast.cover, 12);
assert.equal(resolveHitProtection(actor, torso, { damageType: "X(Fr)" }).worn, 4);

const eye = resolveHitProtection(actor, { ...getCalledHitLocation("eye"), shieldCover: { armor: 4 } }, { type: "ranged" });
assert.deepEqual([eye.worn, eye.innate, eye.shield, eye.armorAfterPen], [0, 4, 4, 8]);
const neck = resolveHitProtection(actor, getCalledHitLocation("neck"), { type: "ranged" });
assert.equal(neck.worn, 2);
const points = Object.fromEntries(hitLocations.map(location => [location, 7]));
await assert.rejects(setArmorProfile(spare, { points, equipped: true, properties: ["hard"] }), /HardOverlap/);
await setArmorProfile(helm, { points, equipped: false, properties: ["hard"] });
await setArmorProfile(vest, { points, equipped: false, properties: ["hard"] });
await setArmorProfile(spare, { points, equipped: true, properties: ["hard"] });
assert.equal(resolveHitProtection(actor, { location: "head" }, { primitive: true }).worn, 13);
await assert.rejects(setArmorProfile(spare, { points, equipped: true, properties: ["hard", "soft"] }), /InvalidProfile/);
const warpforged = item("Power Armour Mk IV", {
  warpforged: true, fused: true,
  armorPoints: { head: 12, body: 12, arms: 12, legs: 12, torso: 9, leftArm: 6 }
});
const warpforgedProfile = getArmorProfile(warpforged);
assert.deepEqual(Object.values(warpforgedProfile.points), [12, 12, 12, 12, 12, 12]);
assert.equal(resolveHitProtection(actor, { location: "torso" }).worn, 12);
await assert.rejects(setArmorProfile(warpforged, { points, equipped: true, properties: ["hard"] }), /WarpforgedAP/);
assert.deepEqual(await setArmorProfile(warpforged, warpforgedProfile), warpforgedProfile);
const terminator = item("Imported Terminator Armour", {
  terminatorArmour: true, equipped: true, armorPoints: { torso: 15 }, armorProperties: ["hard"]
});
assert.equal(getArmorProfile(terminator).equipped, false);
assert.equal(resolveHitProtection(actor, { location: "torso" }).worn, 12);
await assert.rejects(setArmorProfile(terminator, { points, equipped: true, properties: [] }), /CannotWear/);
const softArmor = item("Flak Uniform", { equipped: true });
const powerArmor = item("Power Armour Mk VI", { armorProperties: [] }, "powerArmor");
const brokenChains = trait("brokenChains", 0);
actor.items.push(brokenChains);
assert.equal(getArmorProfile(spare).equipped, false);
assert.equal(getArmorProfile(powerArmor).equipped, false);
assert.equal(getArmorProfile(softArmor).equipped, true);
assert.equal(resolveHitProtection(actor, { location: "torso" }).worn, 3);
await assert.rejects(setArmorProfile(softArmor, { points, equipped: true, properties: ["hard"] }), /CannotWear/);
await assert.rejects(setArmorProfile(powerArmor, { points, equipped: true, properties: [] }), /CannotWear/);
actor.items.pop();
const naturalArmor = item("Divine Plate", {
  divinePlate: true, naturalArmour: true, fused: true, armorPoints: { head: 1, body: 2, torso: 22 }
});
const divineProfile = getArmorProfile(naturalArmor);
assert.equal(divineProfile.fixedPoints, true);
assert.deepEqual(divineProfile.points, { head: 8, torso: 10, leftArm: 8, rightArm: 8, leftLeg: 8, rightLeg: 8 });
assert.equal(resolveHitProtection(actor, { location: "torso" }).innate, 10);
await assert.rejects(setArmorProfile(naturalArmor, { ...divineProfile, points: { ...divineProfile.points, torso: 22 } }), /DivinePlateAP/);
await assert.rejects(setArmorProfile(naturalArmor, { ...divineProfile, equipped: false }), /Locked/);
assert.deepEqual(await setArmorProfile(naturalArmor, divineProfile), divineProfile);
actor.items.push(trait("fleshmetalBody", 0), trait("machine", 14));
assert.equal(getArmorProfile(spare).equipped, false);
assert.equal(getArmorProfile(warpforged).equipped, false);
assert.equal(getArmorProfile(naturalArmor).equipped, true);
const fleshmetalProtection = resolveHitProtection(actor, { location: "torso" });
assert.deepEqual([fleshmetalProtection.worn, fleshmetalProtection.innate], [0, 14]);
await assert.rejects(setArmorProfile(spare, { points, equipped: true, properties: [] }), /CannotWear/);
assert.equal((await setArmorProfile(warpforged, getArmorProfile(warpforged))).equipped, false);
console.log("Armor profiles, layers, traits, Pen, precise locations, material properties and breach thresholds passed");
