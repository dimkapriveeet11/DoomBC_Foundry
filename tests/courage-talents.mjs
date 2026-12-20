import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";

assert.ok(Object.keys(TALENTS).length >= 337);

const actor = fixture();
const { intelligence, willpower } = actor.system.characteristics;
willpower.base = 39;
await rejected(actor, ["jaded"], /W 40/);
willpower.base = 40;
assert.equal(check(actor, "jaded").met, true);

willpower.base = 34;
await rejected(actor, ["unshakeableWill"], /W 35/);
await rejected(actor, ["mindKiller"], /W 35/);
willpower.base = 35;
intelligence.base = 39;
await rejected(actor, ["mindKiller"], /I 40/);
intelligence.base = 40;
assert.equal(check(actor, "mindKiller").met, true);

await buy(actor, "unshakeableWill");
await rejected(actor, ["fearless"], /Nerves of Steel/);
await buy(actor, "nervesOfSteel");
assert.equal(check(actor, "fearless").met, true);

const patronages = ["undivided", "khorne", "nurgle", "slaanesh", "tzeentch"];
const cases = [
  ["fireman", 1, "undivided", [250, 250, 250, 250, 250]],
  ["jaded", 1, "nurgle", [250, 250, 150, 250, 400]],
  ["idolater", 2, "slaanesh", [500, 750, 500, 300, 500]],
  ["mindKiller", 2, "tzeentch", [500, 500, 750, 500, 300]],
  ["nervesOfSteel", 2, "nurgle", [500, 500, 300, 500, 750]],
  ["unshakeableWill", 2, "nurgle", [500, 500, 300, 500, 750]],
  ["fearless", 3, "nurgle", [750, 750, 400, 750, 1000]]
];

for (const [index, patronage] of patronages.entries()) {
  const buyer = fixture(patronage);
  for (const [key, tier, affinity, costs] of cases) {
    const cost = costs[index];
    const result = await buy(buyer, key);
    assert.deepEqual([result.tier, result.patronage, result.availableBefore - result.availableAfter], [tier, affinity, cost], key);
    assert.deepEqual([result.talent.system.key, result.talent.system.tier, result.talent.system.specialization], [key, tier, ""]);
    const history = buyer.system.experience.purchases.at(-1);
    assert.deepEqual([history.key, history.level, history.cost], [key, tier, cost]);
    await rejected(buyer, [key], /уже приобретён/);
  }
}

const noExperience = fixture();
noExperience.system.experience.total = 249;
await rejected(noExperience, ["fireman"], /Недостаточно опыта/);

console.log("PASS: seven Courage talents, prerequisite boundaries, dependency, XP and history for all patronages.");
