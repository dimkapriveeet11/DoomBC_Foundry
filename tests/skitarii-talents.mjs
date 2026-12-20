import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { purchaseSkillAdvancement } from "../scripts/character/purchase-skill-advancement.js";
import { purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";

assert.ok(Object.keys(TALENTS).length >= 416);

function train(actor, key, advance, specialization = "") {
  const system = { key, advance, specialization };
  actor.items.push({ type: "skill", system });
  return system;
}

const actor = fixture();
const { characteristics } = actor.system;
characteristics.toughness = { base: 50 };
train(actor, "forbiddenLore", 30, "Warp");
const techUse = train(actor, "techUse", 0);
const original = { type: "armor", name: "  SKITARII  WAR PLATE " };
actor.items.push(original);

await rejected(actor, ["boonOfOmnissiah"], /Chymist.*Weaponsmith/);
await purchaseSkillAdvancement(actor, "trade", "Chymist");
await rejected(actor, ["boonOfOmnissiah"], /Weaponsmith/);
await purchaseSkillAdvancement(actor, "trade", "Weaponsmith");
assert.equal(check(actor, "boonOfOmnissiah").met, true);

await rejected(actor, ["deliveranceOfArkhan"], /techUse.*10/);
techUse.advance = 10;

await rejected(actor, ["skitariiAlpha"], /Mechanicum.*0/);
const { skill: lore } = await purchaseSkillAdvancement(actor, "forbiddenLore", "Mechanicum");
assert.equal(check(actor, "skitariiAlpha").met, true);
for (const key of ["cyberdeacon", "shiftingMantle"]) {
  await rejected(actor, [key], /Mechanicum.*10/);
}
lore.system.advance = 10;
characteristics.intelligence.base = 39;
for (const key of ["cyberdeacon", "shiftingMantle"]) await rejected(actor, [key], /I 40/);
characteristics.intelligence.base = 40;
characteristics.toughness.base = 39;
await rejected(actor, ["skitariiAlpha"], /T 40/);
characteristics.toughness.base = 40;

const cases = [
  ["boonOfOmnissiah", 1, 250],
  ["deliveranceOfArkhan", 1, 250],
  ["cyberdeacon", 2, 500],
  ["skitariiAlpha", 2, 500],
  ["shiftingMantle", 3, 750]
];
actor.items.splice(actor.items.indexOf(original), 1);
actor.items.push({ type: "gear", name: "Skitarii War Plate", flags: { doombc: { skitariiWarPlate: true } } });
actor.items.push({ type: "armor", name: "Other Power Armour" });
actor.items.push({ type: "armor", name: "Боевые Латы Скитарии", flags: { doombc: { skitariiWarPlate: false } } });
for (const [key] of cases) await rejected(actor, [key], /Боевые Латы Скитарии/);
const renamed = { type: "armor", name: "Rad Cohort", flags: { doombc: { skitariiWarPlate: true } } };
actor.items.push(renamed);
for (const [key, tier, cost] of cases) {
  const result = await buy(actor, key);
  assert.deepEqual([result.tier, result.patronage, result.availableBefore - result.availableAfter], [tier, "undivided", cost], key);
  assert.deepEqual([result.talent.system.key, result.talent.system.tier], [key, tier]);
  const history = actor.system.experience.purchases.at(-1);
  assert.deepEqual([history.key, history.level, history.cost], [key, tier, cost]);
  await rejected(actor, [key], /уже приобретён/);
}

console.log("PASS: five Skitarii talents, installed war plate recognition, both Trades, Lore and XP.");
