import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { purchaseSkillAdvancement } from "../scripts/character/purchase-skill-advancement.js";
import { purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";

assert.ok(Object.keys(TALENTS).length >= 411);

function train(actor, key, advance, specialization = "") {
  const system = { key, advance, specialization };
  actor.items.push({ type: "skill", system });
  return system;
}

for (const [skill, specialization, mastery] of [
  ["techUse", "", "Tech-Use"],
  ["trade", "Weaponsmith", "Trade (Weaponsmith)"],
  ["trade", "Armourer", "Trade (Armourer)"]
]) {
  const actor = fixture();
  const skills = train(actor, skill, 20, specialization);
  await rejected(actor, ["mastery", mastery], /30/);
  skills.advance = 30;
  await rejected(actor, ["fabricator"], /Mastery/);
  const result = await buy(actor, "mastery", mastery.toLowerCase());
  assert.equal(result.specialization, mastery);
  assert.equal(check(actor, "fabricator").met, true, mastery);
  assert.equal((await buy(actor, "fabricator")).cost, 750);
}

const actor = fixture();
const { characteristics } = actor.system;
characteristics.fellowship = { base: 50 };
characteristics.perception.base = 34;
await rejected(actor, ["journeyman"], /P 35/);
characteristics.perception.base = 35;
characteristics.fellowship.base = 34;
await rejected(actor, ["journeyman"], /F 35/);
characteristics.fellowship.base = 35;
assert.equal(check(actor, "journeyman").met, true);

const techUse = train(actor, "techUse", 0);
await rejected(actor, ["safetyPrecautions"], /P 40/);
characteristics.perception.base = 40;
await rejected(actor, ["safetyPrecautions"], /techUse.*10/);
await rejected(actor, ["juryRigging"], /techUse.*10/);
techUse.advance = 10;

await rejected(actor, ["slowShift"], /logic.*0/);
await rejected(actor, ["stableBuild"], /logic.*0/);
const { skill: logic } = await purchaseSkillAdvancement(actor, "logic");
assert.equal(check(actor, "slowShift").met, true);
assert.equal(check(actor, "stableBuild").met, true);
await rejected(actor, ["prototyping"], /logic.*20/);
logic.system.advance = 20;

characteristics.willpower.base = 34;
await rejected(actor, ["workaholic"], /W 35/);
characteristics.willpower.base = 35;
characteristics.intelligence.base = 39;
await rejected(actor, ["hecatoncheires"], /I 40/);
characteristics.intelligence.base = 40;
await rejected(actor, ["locum"], /I 50/);
characteristics.intelligence.base = 50;

train(actor, "trade", 30, "Engineer");
await buy(actor, "mastery", "Trade (Engineer)");
await rejected(actor, ["fabricator"], /Mastery/);
techUse.advance = 30;
await buy(actor, "mastery", "Tech-Use");

const cases = [
  ["journeyman", 1], ["safetyPrecautions", 1], ["slowShift", 1],
  ["stableBuild", 1], ["workaholic", 1], ["hecatoncheires", 2],
  ["juryRigging", 2], ["fabricator", 3], ["locum", 3], ["prototyping", 3]
];
for (const [key, tier] of cases) {
  const cost = [0, 250, 500, 750][tier];
  const result = await buy(actor, key);
  assert.deepEqual([result.tier, result.patronage, result.availableBefore - result.availableAfter], [tier, "undivided", cost], key);
  assert.deepEqual([result.talent.system.key, result.talent.system.tier], [key, tier]);
  const history = actor.system.experience.purchases.at(-1);
  assert.deepEqual([history.key, history.level, history.cost], [key, tier, cost]);
  await rejected(actor, [key], /уже приобретён/);
}

console.log("PASS: ten Crafting talents, all three Fabricator routes, purchase requirements, XP and history.");
