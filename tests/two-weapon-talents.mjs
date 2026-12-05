import assert from "node:assert/strict";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";
import { fixture, rejected } from "./helpers/talent-actor.mjs";

// Each list contains purchases opened by the indicated TWW specialization(s).
const melee = ["maineGauche", "brawler", "crossblock", "pounder", "sideblade", "bladeDancer", "savage"];
const ranged = ["allGunsBlazing", "fanOfKnives", "independentTargeting", "gunslinger"];
const both = ["gunGuard", "sidearm"];
assert.equal(Object.keys(TALENTS).length, 254);
for (const first of ["Melee", "Ranged"]) {
  const actor = fixture();
  await buy(actor, "unarmedWarrior");
  await buy(actor, "twoWeaponWielder", first);
  const available = first === "Melee" ? melee : ranged;
  for (const key of available) assert.equal(check(actor, key).met, true, key);
  for (const key of [...(first === "Melee" ? ranged : melee), ...both]) {
    await rejected(actor, [key], /Two Weapon Wielder/);
  }
  await buy(actor, "twoWeaponWielder", first === "Melee" ? "Ranged" : "Melee");
  for (const key of both) assert.equal(check(actor, key).met, true, key);
}

const actor = fixture("khorne");
await buy(actor, "twoWeaponWielder", "Melee");
await buy(actor, "twoWeaponWielder", "Ranged");
await rejected(actor, ["brawler"], /Unarmed Warrior/);
await buy(actor, "unarmedWarrior");
const rows = [
  ["maineGauche", 1, "undivided", 250, {weaponSkill: 35}],
  ["allGunsBlazing", 2, "nurgle", 500, {ballisticSkill: 35}],
  ["brawler", 2, "undivided", 500, {}],
  ["crossblock", 2, "nurgle", 500, {weaponSkill: 40}],
  ["fanOfKnives", 2, "slaanesh", 750, {ballisticSkill: 40}],
  ["gunGuard", 2, "undivided", 500, {agility: 40}],
  ["independentTargeting", 2, "undivided", 500, {ballisticSkill: 40}],
  ["pounder", 2, "khorne", 300, {strength: 40}],
  ["sideblade", 2, "undivided", 500, {weaponSkill: 35}],
  ["bladeDancer", 3, "undivided", 750, {weaponSkill: 40}],
  ["gunslinger", 3, "undivided", 750, {ballisticSkill: 40}],
  ["savage", 3, "undivided", 750, {weaponSkill: 40}],
  ["sidearm", 3, "undivided", 750, {weaponSkill: 40, ballisticSkill: 40}]
];
for (const [key, tier, god, cost, thresholds] of rows) {
  for (const [stat, threshold] of Object.entries(thresholds)) {
    actor.system.characteristics[stat].base = threshold - 1;
    await rejected(actor, [key], /Не выполнены требования/);
    actor.system.characteristics[stat].base = threshold;
  }
  const result = await buy(actor, key);
  assert.deepEqual([result.tier, result.patronage, result.availableBefore - result.availableAfter], [tier, god, cost], key);
  const history = actor.system.experience.purchases.at(-1);
  assert.deepEqual([history.key, history.level, history.cost], [key, tier, cost]);
  await rejected(actor, [key], /уже приобретён/);
}
console.log("PASS: 13 dual-wield talents, single and combined specializations, Brawler dependency, characteristic boundaries, prices and duplicates.");
