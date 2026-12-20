import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { purchaseSkillAdvancement } from "../scripts/character/purchase-skill-advancement.js";
import { purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";

assert.ok(Object.keys(TALENTS).length >= 387);

function train(actor, key, advance, specialization = "") {
  const system = { key, advance, specialization };
  actor.items.push({ type: "skill", system });
  return system;
}

const actor = fixture();
const { characteristics, infamy } = actor.system;
characteristics.fellowship = { base: 50 };
infamy.value = 29;
await rejected(actor, ["gloriousPurpose"], /Inf 30/);
infamy.value = 30;
assert.equal(check(actor, "gloriousPurpose").met, true);

const heresy = train(actor, "forbiddenLore", 30, "Heresy");
for (const key of ["eruditeInfernal", "infernalMaster"]) {
  await rejected(actor, [key], /Daemons.*10/);
}
const daemons = train(actor, "forbiddenLore", 0, "daemons");
for (const key of ["eruditeInfernal", "infernalMaster"]) {
  await rejected(actor, [key], /Daemons.*10/);
}
daemons.advance = 10;
assert.equal(check(actor, "eruditeInfernal").met, true);
assert.equal(check(actor, "infernalMaster").met, true);

train(actor, "trade", 30, "Engineer");
await rejected(actor, ["instructor"], /Instructor.*0/);
await purchaseSkillAdvancement(actor, "trade", "Instructor");
characteristics.fellowship.base = 39;
await rejected(actor, ["instructor"], /F 40/);
characteristics.fellowship.base = 40;
assert.equal(check(actor, "instructor").met, true);

const warp = train(actor, "forbiddenLore", 0, "Warp");
await rejected(actor, ["scapegoat"], /Warp.*10/);
warp.advance = 10;
assert.equal(check(actor, "scapegoat").met, true);
await rejected(actor, ["warprod"], /Warp.*20/);
warp.advance = 20;
assert.equal(check(actor, "warprod").met, true);

heresy.advance = 10;
await rejected(actor, ["divineMask"], /Heresy.*20/);
heresy.advance = 20;
assert.equal(check(actor, "divineMask").met, true);

const interrogation = train(actor, "interrogate", 10);
await rejected(actor, ["brainwashing"], /interrogate.*20/);
interrogation.advance = 20;
assert.equal(check(actor, "brainwashing").met, true);

const logic = train(actor, "logic", 20);
await rejected(actor, ["fallbacks"], /logic.*30/);
logic.advance = 30;
assert.equal(check(actor, "fallbacks").met, true);

characteristics.intelligence.base = 49;
characteristics.willpower.base = 49;
await rejected(actor, ["ritePuzzler"], /I 50/);
await rejected(actor, ["dominator"], /W 50/);
characteristics.intelligence.base = 50;
characteristics.willpower.base = 50;
assert.equal(check(actor, "ritePuzzler").met, true);
assert.equal(check(actor, "dominator").met, true);

const patronages = ["undivided", "khorne", "nurgle", "slaanesh", "tzeentch"];
const cases = [
  ["gloriousPurpose", 1, "khorne", [250, 150, 250, 400, 250]],
  ["eruditeInfernal", 1, "tzeentch", [250, 250, 400, 250, 150]],
  ["infernalMaster", 1, "undivided", [250, 250, 250, 250, 250]],
  ["instructor", 1, "undivided", [250, 250, 250, 250, 250]],
  ["brainwashing", 2, "tzeentch", [500, 500, 750, 500, 300]],
  ["divineMask", 2, "tzeentch", [500, 500, 750, 500, 300]],
  ["dominator", 2, "undivided", [500, 500, 500, 500, 500]],
  ["ritePuzzler", 2, "tzeentch", [500, 500, 750, 500, 300]],
  ["scapegoat", 2, "tzeentch", [500, 500, 750, 500, 300]],
  ["fallbacks", 3, "tzeentch", [750, 750, 1000, 750, 400]],
  ["warprod", 3, "tzeentch", [750, 750, 1000, 750, 400]]
];

const training = actor.items.filter(item => item.type === "skill");
for (const [index, patronage] of patronages.entries()) {
  const buyer = fixture(patronage);
  buyer.system.characteristics.fellowship = { base: 40 };
  buyer.items.push(...structuredClone(training));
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

console.log("PASS: eleven Occultist talents, exact lore and trade requirements, prerequisites and XP.");
