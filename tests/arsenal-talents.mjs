import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";

assert.equal(Object.keys(TALENTS).length, 263);
const actor = fixture();
const stats = actor.system.characteristics;
stats.willpower.base = 35;
stats.fellowship = { base: 35 };
async function purchase(key, tier, spec = "") {
  const cost = [250, 500, 750][tier - 1];
  const result = await buy(actor, key, spec);
  assert.deepEqual([result.tier, result.relation, result.cost, result.availableBefore - result.availableAfter],
    [tier, "neutral", cost, cost], key);
  const history = actor.system.experience.purchases.at(-1);
  assert.deepEqual([history.key, history.level, history.cost], [spec ? key + ":" + spec : key, tier, cost]);
  await rejected(actor, [key, spec], /уже приобретён/);
}
for (const age of [undefined, null, 500, 500.5, "501"]) {
  actor.system.ageYears = age;
  await rejected(actor, ["ancientWarrior"], /Возраст/);
}
actor.system.ageYears = 501;
for (const key of ["willpower", "fellowship"]) {
  stats[key].base = 34;
  await rejected(actor, ["ancientWarrior"], /Не выполнены требования/);
  stats[key].base = 35;
}
await purchase("ancientWarrior", 1);
await purchase("cursedHeirloom", 1);
actor.system.infamy.value = 39;
await rejected(actor, ["excessiveWealth"], /Inf 40/);
actor.system.infamy.value = 40;
await purchase("excessiveWealth", 1);
for (const stat of ["weaponSkill", "ballisticSkill"]) {
  stats[stat].base = 39;
  await rejected(actor, ["armsMaster"], /Не выполнены требования/);
  stats[stat].base = 40;
}
await purchase("armsMaster", 3);
// Probe the generic grant before a future Core talent depends on Melee Training.
TALENTS.testMeleeRequirement = { key: "testMeleeRequirement", requirements: [
  { type: "talent", key: "meleeTraining", specialization: "Sword" }
] };
try {
  assert.equal(check(fixture(), "testMeleeRequirement").met, false);
  assert.equal(check(actor, "testMeleeRequirement").met, true);
  assert.equal(check(actor, "bolterDrill").met, false);
} finally { delete TALENTS.testMeleeRequirement; }
const meleeSpecs = ["Glaive","Flail","Whip","Spear","Sword","Hammer","Knife","Staff","Axe","Bayonet"];
for (const spec of meleeSpecs) await purchase("meleeTraining", 1, spec);
await rejected(actor, ["meleeTraining", "Shield"], /специализац/);
stats.agility.base = 39;
await rejected(actor, ["armourTraining", "Power"], /A 40/);
stats.agility.base = 40;
await purchase("armourTraining", 2, "Exotic (Mirror)");
await rejected(actor, ["armourTraining", "exotic( mirror )"], /уже приобретён/);
await rejected(actor, ["armourTraining", "Exotic"], /специализац/);
actor.items.push({ type: "race", name: "Человек", system: {} });
await rejected(actor, ["giantsArms"], /Power/);
await purchase("armourTraining", 2, "Power");
const race = actor.items.find(i => i.type === "race");
assert.equal(check(actor, "giantsArms").met, true);
race.name = "Other"; race.system.isSpaceMarine = false;
await rejected(actor, ["giantsArms"], /Человек/);
race.system.isHuman = true; race.system.isSpaceMarine = true;
await rejected(actor, ["giantsArms"], /Человек/);
race.system.isSpaceMarine = false;
await purchase("giantsArms", 3);
actor.system.infamy.value = 60;
stats.fellowship.base = 29;
await rejected(actor, ["peer","Dark Mechanicum"], /F 30/);
stats.fellowship.base = 30;
await purchase("peer", 1, "Imperial Navy");
await rejected(actor, ["lordOfWar"], /Dark Mechanicum/);
await purchase("peer", 1, "Dark Mechanicum");
actor.system.infamy.value = 59;
await rejected(actor, ["lordOfWar"], /Inf 60/);
actor.system.infamy.value = 60;
await purchase("lordOfWar", 3);
console.log("PASS: Arsenal purchases, age and Infamy boundaries, race, training and Peer specializations.");
