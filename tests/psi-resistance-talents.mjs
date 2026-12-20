import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";

assert.ok(Object.keys(TALENTS).length >= 401);

function train(actor, key, advance, specialization = "") {
  const system = { key, advance, specialization };
  actor.items.push({ type: "skill", system });
  return system;
}

const actor = fixture();
const { characteristics } = actor.system;
characteristics.fellowship = { base: 50 };
actor.system.corruption = 59;
await rejected(actor, ["forsaken"], /Cor 60/);
actor.system.corruption = 60;

const heresy = train(actor, "forbiddenLore", 0, "Heresy");
const psykers = train(actor, "forbiddenLore", 10, "Psykers");
const warp = train(actor, "forbiddenLore", 20, "Warp");
train(actor, "forbiddenLore", 10, "Daemons");
await rejected(actor, ["divineProtection"], /Heresy.*10/);
heresy.advance = 10;

characteristics.perception.base = 39;
await rejected(actor, ["witchfinder"], /P 40/);
characteristics.perception.base = 40;
await rejected(actor, ["witchfinder"], /Psykers.*20/);
psykers.advance = 20;

await rejected(actor, ["defiance"], /Hatred/);
await buy(actor, "hatred", "Daemons");
assert.equal(check(actor, "defiance").met, true);
await rejected(actor, ["shieldOfContempt"], /Frenzy/);
await buy(actor, "frenzy");
await rejected(actor, ["shieldOfContempt"], /Psykers/);
await buy(actor, "hatred", "psykers");
assert.equal(check(actor, "shieldOfContempt").met, true);

actor.system.startingPsyRating = 2;
await rejected(actor, ["bastionOfIronWill"], /PR 3/);
await buy(actor, "psyRating");
await rejected(actor, ["bastionOfIronWill"], /Strong Minded/);
await buy(actor, "strongMinded");
characteristics.willpower.base = 39;
await rejected(actor, ["bastionOfIronWill"], /W 40/);
await rejected(actor, ["gazeIntoAbyss"], /W 40/);
characteristics.willpower.base = 40;
actor.system.startingPsyRating = 5;
await rejected(actor, ["psychicCollapse"], /PR 7/);
actor.system.startingPsyRating = 6;
await rejected(actor, ["psychicCollapse"], /Warp.*30/);
warp.advance = 30;

const cases = [
  ["divineProtection", 1, "nurgle", 400],
  ["dontTrustYourEyes", 1, "undivided", 250],
  ["forsaken", 1, "undivided", 250],
  ["infernalFamiliarity", 1, "undivided", 250],
  ["orthoproxy", 1, "undivided", 250],
  ["aetherCocoon", 2, "undivided", 500],
  ["defiance", 2, "khorne", 500],
  ["neuralTriggers", 2, "undivided", 500],
  ["witchfinder", 2, "khorne", 500],
  ["bastionOfIronWill", 3, "tzeentch", 400],
  ["psychicCollapse", 3, "tzeentch", 400],
  ["shieldOfContempt", 3, "khorne", 750],
  ["solipsism", 3, "slaanesh", 750]
];
for (const [key, tier, patronage, cost] of cases) {
  const result = await buy(actor, key);
  assert.deepEqual([result.tier, result.patronage, result.availableBefore - result.availableAfter], [tier, patronage, cost], key);
  assert.deepEqual([result.talent.system.key, result.talent.system.tier], [key, tier]);
  const history = actor.system.experience.purchases.at(-1);
  assert.deepEqual([history.key, history.level, history.cost], [key, tier, cost]);
  await rejected(actor, [key], /уже приобретён/);
}

for (let purchased = 0; purchased < 2; purchased++) {
  const result = await buy(actor, "gazeIntoAbyss");
  assert.deepEqual([result.tier, result.cost], [1, 400]);
}
await rejected(actor, ["gazeIntoAbyss"], /Лимит покупок: 2/);
actor.items.pop();
characteristics.willpower.base = 59;
await rejected(actor, ["gazeIntoAbyss"], /Лимит покупок: 2/);
characteristics.willpower.base = 60;
await buy(actor, "gazeIntoAbyss");
await rejected(actor, ["gazeIntoAbyss"], /Лимит покупок: 3/);
const imported = fixture("nurgle");
imported.items.push({ type: "talent", system: { key: "gazeIntoAbyss" } });
assert.equal((await buy(imported, "gazeIntoAbyss")).cost, 150);
await rejected(imported, ["gazeIntoAbyss"], /Лимит покупок: 2/);

const outsider = fixture();
outsider.system.isChaosAligned = false;
train(outsider, "forbiddenLore", 30, "Heresy");
await rejected(outsider, ["divineProtection"], /покровителе/);
const lore = train(outsider, "scholasticLore", 0, "Imperial Creed");
train(outsider, "logic", 30);
outsider.system.divineProtectionLore = "Logic";
await rejected(outsider, ["divineProtection"], /Logic.*10/);
outsider.system.divineProtectionLore = "scholastic lore (imperial creed)";
await rejected(outsider, ["divineProtection"], /imperial creed.*10/);
lore.advance = 10;
assert.equal((await buy(outsider, "divineProtection")).cost, 400);

console.log("PASS: Psi-Resistance talents, rank limits, patron lore, exact Hatred, PR and purchase history.");
