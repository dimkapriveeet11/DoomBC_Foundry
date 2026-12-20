import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { purchaseSkillAdvancement } from "../scripts/character/purchase-skill-advancement.js";
import { getTalentPurchaseDetails, purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";

assert.ok(Object.keys(TALENTS).length >= 341);

function race(name, isSpaceMarine = null) {
  return { type: "race", name, system: { isSpaceMarine } };
}

const patronages = [
  ["undivided", "neutral", [250, 500, 750]],
  ["khorne", "neutral", [250, 500, 750]],
  ["nurgle", "hostile", [400, 750, 1000]],
  ["slaanesh", "neutral", [250, 500, 750]],
  ["tzeentch", "allied", [150, 300, 400]]
];
const talents = [
  ["totalRecall", 1, 30],
  ["foresight", 2, 30],
  ["wisdomOfTheAncients", 2, 40],
  ["infusedKnowledge", 3, 40]
];

for (const [patronage, standardRelation, costs] of patronages) {
  for (const isMarine of [false, true]) {
    const actor = fixture(patronage);
    actor.items.push(race(isMarine ? "Custom Legion" : "Human", isMarine));
    actor.system.infamy.points = 0;
    for (const [key, tier, minimum] of talents) {
      const intelligence = actor.system.characteristics.intelligence;
      intelligence.base = minimum - 1;
      await rejected(actor, [key], new RegExp(`I ${minimum}`));
      intelligence.base = minimum;

      const discounted = isMarine && key === "totalRecall";
      const cost = discounted ? 150 : costs[tier - 1];
      const relation = discounted ? "allied" : standardRelation;
      const preview = getTalentPurchaseDetails(actor, key);
      assert.deepEqual([preview.level, preview.cost, preview.relation, preview.advancementPatronage],
        [tier, cost, relation, "tzeentch"], key);

      const result = await buy(actor, key);
      assert.deepEqual([result.tier, result.relation, result.availableBefore - result.availableAfter],
        [tier, relation, cost], key);
      assert.deepEqual([result.talent.system.key, result.talent.system.patronage], [key, "tzeentch"]);
      const history = actor.system.experience.purchases.at(-1);
      assert.deepEqual([history.key, history.level, history.cost, history.relation, history.advancementPatronage],
        [key, tier, cost, relation, "tzeentch"]);
      await rejected(actor, [key], /уже приобретён/);
    }
    assert.equal(actor.system.infamy.points, 0);
    assert.equal(actor.items.filter(item => item.type === "skill").length, 0);
    await rejected(actor, ["blasphemousIncantation"], /Occult/);
    await purchaseSkillAdvancement(actor, "scholasticLore", "Occult");
    assert.equal(check(actor, "blasphemousIncantation").met, true);
  }
}

const legacy = fixture("nurgle");
assert.equal(getTalentPurchaseDetails(legacy, "totalRecall").cost, 400);
legacy.items.push(race("Astartes"));
assert.equal(getTalentPurchaseDetails(legacy, "totalRecall").cost, 150);
legacy.items.push(race("Human"));
assert.equal(getTalentPurchaseDetails(legacy, "totalRecall").cost, 400);
legacy.items.pop();
legacy.items[0] = race("Astartes", false);
assert.equal(getTalentPurchaseDetails(legacy, "totalRecall").cost, 400);
legacy.items[0] = race("Custom Race");
assert.equal(getTalentPurchaseDetails(legacy, "totalRecall").cost, 400);

console.log("PASS: four Sage talents, Total Recall's Space Marine discount, patronage, history and skill prerequisites.");
