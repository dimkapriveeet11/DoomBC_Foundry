import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { purchaseSkillAdvancement } from "../scripts/character/purchase-skill-advancement.js";
import { getTalentPurchaseDetails, purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";

assert.ok(Object.keys(TALENTS).length >= 323);
const actor = fixture();
const { characteristics } = actor.system;
characteristics.fellowship = { base: 50 };
actor.system.infamy.value = 25;

async function purchase(key, tier, patronage, cost, specialization = "") {
  const result = await buy(actor, key, specialization);
  assert.deepEqual([result.tier, result.patronage, result.availableBefore - result.availableAfter], [tier, patronage, cost], key);
  const item = actor.items.at(-1);
  assert.deepEqual([item.type, item.system.key, item.system.tier, item.system.specialization], ["talent", key, tier, specialization]);
  const history = actor.system.experience.purchases.at(-1);
  assert.deepEqual([history.key, history.level, history.cost], [specialization ? `${key}:${specialization}` : key, tier, cost]);
}

await rejected(actor, ["cluesFromTheCrowds"], /Человек/);
actor.items.push({ type: "race", name: "Human", system: { isHuman: false, isSpaceMarine: true } });
await rejected(actor, ["cluesFromTheCrowds"], /Человек/);
actor.items[0].system = {};
characteristics.fellowship.base = 29;
await rejected(actor, ["cluesFromTheCrowds"], /F 30/);
characteristics.fellowship.base = 34;
await rejected(actor, ["faceInACrowd"], /Clues from the Crowds/);
await purchase("cluesFromTheCrowds", 1, "slaanesh", 250);
await rejected(actor, ["faceInACrowd"], /F 35/);
characteristics.fellowship.base = 39;
await purchase("faceInACrowd", 2, "tzeentch", 300);
await rejected(actor, ["ventriloquist"], /F 40/);
characteristics.fellowship.base = 40;
await purchase("ventriloquist", 1, "tzeentch", 150);
await purchase("coldHearted", 1, "undivided", 250);
await purchase("mimic", 1, "slaanesh", 250);
await purchase("unremarkable", 1, "tzeentch", 150);

actor.system.coverUpCells = 5;
await rejected(actor, ["contactNetwork"], /Cover Up/);
characteristics.intelligence.base = 34;
await rejected(actor, ["coverUp"], /I 35/);
characteristics.intelligence.base = 50;
await purchase("coverUp", 1, "tzeentch", 150);
assert.equal(actor.system.infamy.value, 25);
for (const count of [undefined, 4, 5.5, "5", Infinity]) {
  actor.system.coverUpCells = count;
  await rejected(actor, ["contactNetwork"], /Ячейки Cover Up 5/);
}
actor.system.coverUpCells = 5;
await purchase("contactNetwork", 2, "tzeentch", 300);
assert.equal(actor.system.coverUpCells, 5);

await purchaseSkillAdvancement(actor, "trade", "Engineer");
await rejected(actor, ["polyglot"], /Trade|trade/);
await purchaseSkillAdvancement(actor, "trade", "Linguist");
await purchase("polyglot", 1, "tzeentch", 150);

await rejected(actor, ["goodReputation"], /конкретную специализацию/);
await rejected(actor, ["goodReputation", "*"], /конкретную специализацию/);
await purchase("peer", 1, "undivided", 250, "Dark Mechanicum");
assert.equal(check(actor, "goodReputation").met, false);
assert.equal(check(actor, "goodReputation", "*").met, false);
assert.equal(check(actor, "goodReputation", " dark   mechanICUM ").met, true);
await rejected(actor, ["goodReputation", "Navigator Houses"], /Peer \(Navigator Houses\)/);
await purchase("goodReputation", 2, "undivided", 500, "Dark Mechanicum");
await rejected(actor, ["goodReputation", " dark   mechanicum "], /уже приобретён/);
await purchase("peer", 1, "undivided", 250, "Navigator Houses");
await purchase("goodReputation", 2, "undivided", 500, "Navigator Houses");
assert.equal(actor.system.experience.purchases.filter(entry => entry.key.startsWith("goodReputation:")).length, 2);

assert.deepEqual(TALENTS.enemy.tiers, [1, 2, 3]);
assert.throws(() => getTalentPurchaseDetails(actor, "enemy"), /выдаётся ГМ/);
await rejected(actor, ["enemy", "Dark Mechanicum"], /выдаётся ГМ/);
await rejected(actor, ["enemy"], /выдаётся ГМ/);

await rejected(actor, ["balefulDirge"], /Disturbing Voice/);
await rejected(actor, ["warCry"], /Disturbing Voice/);
await purchase("disturbingVoice", 1, "nurgle", 400);
await rejected(actor, ["balefulDirge"], /intimidate/);
await purchaseSkillAdvancement(actor, "intimidate");
await purchase("balefulDirge", 2, "nurgle", 750);
characteristics.strength.base = 49;
await rejected(actor, ["warCry"], /S 50/);
characteristics.strength.base = 50;
characteristics.willpower.base = 49;
await rejected(actor, ["warCry"], /W 50/);
characteristics.willpower.base = 50;
await purchase("warCry", 3, "nurgle", 1000);
await purchase("pityTheWeak", 2, "khorne", 500);

await rejected(actor, ["inspireWrath"], /Air of Authority/);
await rejected(actor, ["demagogue"], /Inspire Wrath/);
await buy(actor, "airOfAuthority");
await purchase("inspireWrath", 2, "slaanesh", 500);
await purchase("demagogue", 3, "slaanesh", 750);

console.log("PASS: 18 Social talents, organization-specific Peer, Contact Network cells, Enemy award, XP and history.");
