import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { GENERAL_TALENTS } from "../scripts/data/general-talents.js";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { getTalentPurchaseDetails, purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";

assert.ok(Object.keys(TALENTS).length >= 454);
assert.equal(Object.keys(GENERAL_TALENTS).length, 7);
assert.equal(TALENTS.mastery.name, "Mastery");

const actor = fixture();
const { characteristics } = actor.system;
characteristics.intelligence.base = 39;
await rejected(actor, ["combatFormation"], /I 40/);
characteristics.intelligence.base = 40;
characteristics.perception.base = 29;
await rejected(actor, ["combatSense"], /P 30/);
characteristics.perception.base = 30;
characteristics.agility.base = 39;
for (const key of ["fastestHand", "rapidReaction"]) await rejected(actor, [key], /A 40/);
characteristics.agility.base = 40;

const ordinary = [
  ["combatFormation", 1, "tzeentch", 150],
  ["combatSense", 1, "undivided", 250],
  ["lightningReflexes", 1, "slaanesh", 250],
  ["fastestHand", 2, "slaanesh", 500],
  ["paranoia", 2, "tzeentch", 300],
  ["rapidReaction", 2, "slaanesh", 500]
];
for (const [key, tier, patronage, cost] of ordinary) {
  const result = await buy(actor, key);
  assert.deepEqual([result.tier, result.patronage, result.availableBefore - result.availableAfter], [tier, patronage, cost], key);
  assert.deepEqual([result.talent.system.key, result.talent.system.tier], [key, tier]);
  const history = actor.system.experience.purchases.at(-1);
  assert.deepEqual([history.key, history.level, history.cost], [key, tier, cost]);
  await rejected(actor, [key], /уже приобретён/);
}

const buyer = fixture("slaanesh");
buyer.system.patronageStereotype = "bladeDancer";
buyer.items.push({ type: "race", name: "Space Marine", system: { isSpaceMarine: true } });
const specializations = [
  ["WS", "weaponSkill", "neutral", 750],
  ["BS", "ballisticSkill", "neutral", 750],
  ["S", "strength", "neutral", 750],
  ["T", "toughness", "hostile", 1000],
  ["A", "agility", "allied", 400],
  ["I", "intelligence", "hostile", 1000],
  ["P", "perception", "neutral", 750],
  ["W", "willpower", "neutral", 750],
  ["F", "fellowship", "neutral", 750]
];
assert.deepEqual(TALENTS.beyondHuman.specializations, specializations.map(([code]) => code));
assert.equal(check(buyer, "beyondHuman").met, false);
await rejected(buyer, ["beyondHuman"], /необходимо выбрать специализацию/);
await rejected(buyer, ["beyondHuman", "Inf"], /Недопустимая специализация/);
for (const [, key] of specializations) buyer.system.characteristics[key] = { base: 70 };
for (const [code, key, relation, cost] of specializations) {
  buyer.system.characteristics[key].base = 69;
  await rejected(buyer, ["beyondHuman", code], new RegExp(`${code} 70`));
  buyer.system.characteristics[key].advances = 1;
  const preview = getTalentPurchaseDetails(buyer, "beyondHuman", { specialization: code.toLowerCase() });
  assert.deepEqual([preview.level, preview.relation, preview.cost], [3, relation, cost], code);
  const result = await buy(buyer, "beyondHuman", code.toLowerCase());
  assert.deepEqual([result.talent.system.specialization, result.relation, result.availableBefore - result.availableAfter],
    [code, relation, cost], code);
  const history = buyer.system.experience.purchases.at(-1);
  assert.deepEqual([history.key, history.level, history.cost, history.relation], [`beyondHuman:${code}`, 3, cost, relation]);
  await rejected(buyer, ["beyondHuman", code], /уже приобретён/);
}
assert.equal(buyer.items.some(item => item.type === "trait"), false);

buyer.system.patronageStereotype = "intriguer";
assert.equal(getTalentPurchaseDetails(buyer, "beyondHuman", { specialization: "F" }).cost, 400);
assert.equal(getTalentPurchaseDetails(buyer, "beyondHuman", { specialization: "I" }).cost, 750);
const undivided = fixture("undivided");
assert.equal(getTalentPurchaseDetails(undivided, "beyondHuman", { specialization: "A" }).cost, 750);

const retry = fixture();
const create = retry.createEmbeddedDocuments.bind(retry);
const update = retry.update.bind(retry);
retry.createEmbeddedDocuments = async (type, sources) => {
  const [created] = await create(type, sources);
  created.id = "combat-sense";
  return [created];
};
retry.deleteEmbeddedDocuments = async (type, ids) => {
  assert.equal(type, "Item");
  retry.items = retry.items.filter(item => !ids.includes(item.id));
};
retry.update = async () => { throw new Error("XP write failed"); };
await rejected(retry, ["combatSense"], /XP write failed/);
retry.update = async () => retry;
await rejected(retry, ["combatSense"], /не сохранил покупку/);
const createTalent = retry.createEmbeddedDocuments;
retry.createEmbeddedDocuments = async () => [];
await rejected(retry, ["combatSense"], /не создал предмет/);
retry.createEmbeddedDocuments = createTalent;
retry.update = update;
assert.equal((await buy(retry, "combatSense")).cost, 250);
assert.equal(retry.items.length, 1);
assert.equal(retry.system.experience.purchases.length, 1);
assert.equal(retry.system.experience.spent, 250);

console.log("PASS: General talents, Beyond Human's nine specializations, prices, history and purchase recovery.");
