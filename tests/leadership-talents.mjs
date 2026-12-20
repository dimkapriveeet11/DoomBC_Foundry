import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { purchaseSkillAdvancement } from "../scripts/character/purchase-skill-advancement.js";
import { getTalentPurchaseDetails, purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";

assert.ok(Object.keys(TALENTS).length >= 308);
const actor = fixture();
const addSkill = (key, advance, specialization = "") => {
  const system = { key, advance, specialization };
  actor.items.push({ type: "skill", system });
  return system;
};
actor.system.characteristics.fellowship = { base: 50 };
actor.system.infamy.value = 60;
actor.system.corruption = 60;
const command = addSkill("command", 30);
addSkill("linguistics", 9, "Low Gothic");
addSkill("linguistics", 30, "");
addSkill("linguistics", 30, "*");
await rejected(actor, ["eloquence"], /linguistics/);
addSkill("linguistics", 10, "High Gothic");
assert.equal(check(actor, "eloquence").met, true);
await rejected(actor, ["protege"], /Battle Cant/);
await purchaseSkillAdvancement(actor, "linguistics", "battle cant");
assert.equal(check(actor, "protege").met, true);
addSkill("trade", 30, "Engineer");
await rejected(actor, ["battleSigns"], /Linguist/);
await purchaseSkillAdvancement(actor, "trade", "Linguist");
addSkill("commonLore", 30, "Imperium");
await rejected(actor, ["bringItDown"], /War/);
addSkill("commonLore", 10, "War");
await rejected(actor, ["rancor"], /Hatred/);
await buy(actor, "hatred", "Pirates");
await rejected(actor, ["fanOut"], /Reposition/);
await buy(actor, "reposition");
await rejected(actor, ["intoTheJawsOfHell"], /Iron Discipline/);
for (const [object, key, min] of [
  [actor.system.infamy, "value", 60], [actor.system, "corruption", 60], [command, "advance", 30]
]) {
  object[key] = min - 1;
  await rejected(actor, ["voiceOfGod"], /Не выполнены требования/);
  object[key] = min;
}
for (const [key, level] of [["logic",10],["charm",20],["deceive",20],["scrutiny",10],["intimidate",10]]) {
  addSkill(key, level);
}
const groups = [
  [1,"slaanesh",250,["airOfAuthority","radiantPresence"]],
  [1,"undivided",250,["battleSigns","warChant"]],
  [1,"khorne",250,["fieldExecution","rally","rancor"]],
  [2,"khorne",500,["backToBack"]],
  [2,"tzeentch",300,["bravado"]],
  [2,"slaanesh",500,["camaraderie","eloquence","ironDiscipline","protege"]],
  [2,"nurgle",750,["dutyAboveAll"]],
  [2,"undivided",500,["livingLegend"]],
  [3,"undivided",750,["adjutant","bringItDown"]],
  [3,"slaanesh",750,["fanOut","intoTheJawsOfHell"]],
  [3,"khorne",750,["frontlineCommander","voiceOfGod"]]
];
const vitkis = fixture("khorne");
vitkis.system.advancementMode = "combined";
vitkis.system.aptitudes = ["WS", "BS", "S", "T", "A", "Fin", "Def", "Tec"];
vitkis.items.push({ type: "trait", flags: { doombc: { traitKey: "bloodFather" } } });
const alliedCosts = { 1: 150, 2: 300, 3: 400 };
for (const [tier, god, cost, keys] of groups) {
  for (const key of keys) {
    const vitkisPrice = getTalentPurchaseDetails(vitkis, key);
    assert.deepEqual([vitkisPrice.relation, vitkisPrice.cost], ["allied", alliedCosts[tier]], key);
    const result = await buy(actor, key);
    assert.deepEqual([result.tier, result.patronage, result.availableBefore - result.availableAfter], [tier, god, cost], key);
    const item = actor.items.at(-1);
    assert.deepEqual([item.type, item.system.key, item.system.tier], ["talent", key, tier]);
    const history = actor.system.experience.purchases.at(-1);
    assert.deepEqual([history.key, history.level, history.cost], [key, tier, cost]);
    await rejected(actor, [key], /уже приобретён/);
  }
}
console.log("PASS: 21 Leadership talents, language specializations, talent dependencies, XP and history.");
