import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";
import { purchaseTalent as buy } from "../scripts/character/purchase-talent.js";

const skill = (key, advance, specialization = "") => ({ type: "skill", system: { key, advance, specialization } });
assert.ok(Object.keys(TALENTS).length >= 274);
for (const key of ["survival", "operateSurface"]) {
  const actor = fixture();
  actor.items.push(skill("operateAeronautica", 30), skill("operateVoidship", 30));
  await rejected(actor, ["trot"], /Не выполнены требования/);
  const option = skill(key, 0);
  actor.items.push(option);
  await buy(actor, "trot");
  option.system.advance = 9;
  await rejected(actor, ["skilledRider"], /Не выполнены требования/);
  option.system.advance = 10;
  await buy(actor, "skilledRider");
  assert.equal(check(actor, "mountSense").met, key === "survival");
}

const actor = fixture("khorne");
actor.items.push(skill("operateAeronautica", 30), skill("trade", 0, "Engineer"));
await rejected(actor, ["roadkill"], /operateSurface/);
const surface = skill("operateSurface", 19);
actor.items.push(surface);
await rejected(actor, ["roadkill"], /operateSurface/);
surface.system.advance = 20;
const trade = actor.items.find(i => i.system.key === "trade");
trade.system.specialization = "Weaponsmith";
await rejected(actor, ["roadkill"], /Engineer/);
trade.system.specialization = "Engineer";
await rejected(actor, ["squire"], /command/);
actor.items.push(skill("command", 0), skill("survival", 19));
await rejected(actor, ["dragonKnight"], /survival/);
actor.items.at(-1).system.advance = 20;
for (const [key, stat, min] of [
  ["ironMount", "perception", 30], ["hussar", "weaponSkill", 40],
  ["unstoppableCharge", "weaponSkill", 40], ["squire", "agility", 40]
]) {
  actor.system.characteristics[stat].base = min - 1;
  await rejected(actor, [key], /Не выполнены требования/);
  actor.system.characteristics[stat].base = min;
  assert.equal(check(actor, key).met, true, key);
}
const groups = [
  [1, "nurgle", 250, ["defensiveRider", "trot"]],
  [1, "undivided", 250, ["saddleJump", "skilledRider"]],
  [2, "slaanesh", 750, ["ironMount", "mountSense"]],
  [2, "khorne", 300, ["hussar", "unstoppableCharge"]],
  [2, "undivided", 500, ["squire"]],
  [3, "undivided", 750, ["dragonKnight"]],
  [3, "khorne", 400, ["roadkill"]]
];
for (const [tier, god, cost, keys] of groups) {
  for (const key of keys) {
    const result = await buy(actor, key);
    assert.deepEqual([result.tier, result.patronage, result.availableBefore - result.availableAfter], [tier, god, cost], key);
    const history = actor.system.experience.purchases.at(-1);
    assert.deepEqual([history.key, history.level, history.cost], [key, tier, cost]);
    await rejected(actor, [key], /уже приобретён/);
  }
}
const imported = fixture("khorne");
imported.items.push(skill("operateSurface", 0), skill("operateSurface", 20), skill("trade", 0, "Engineer"));
const importedRoadkill = check(imported, "roadkill");
assert.equal(importedRoadkill.met, true);
assert.equal(importedRoadkill.requirements.find(({ key }) => key === "operateSurface").current, 20);
assert.equal((await buy(imported, "roadkill")).cost, 400);

console.log("PASS: 11 Rider talents, skill alternatives and imported ranks, Engineer specialization, costs and duplicates.");
