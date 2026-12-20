import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { getTalentPurchaseDetails, purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";

assert.ok(Object.keys(TALENTS).length >= 432);

function train(actor, key, advance, specialization = "") {
  const system = { key, advance, specialization };
  actor.items.push({ type: "skill", system });
  return system;
}

function trait(name, key = "") {
  return { type: "trait", name, system: { key } };
}

async function purchase(actor, key, tier, specialization = "") {
  const cost = [0, 250, 500, 750][tier];
  const result = await buy(actor, key, specialization);
  assert.deepEqual([result.tier, result.patronage, result.availableBefore - result.availableAfter], [tier, "undivided", cost], key);
  assert.deepEqual([result.talent.system.key, result.talent.system.tier, result.talent.system.specialization],
    [key, tier, specialization]);
  const history = actor.system.experience.purchases.at(-1);
  assert.deepEqual([history.key, history.level, history.cost],
    [specialization ? `${key}:${specialization}` : key, tier, cost]);
}

const actor = fixture();
const { characteristics } = actor.system;
characteristics.toughness = { base: 50 };
actor.system.corruption = 49;
actor.system.wounds = { value: 8, max: 10 };
actor.items.push({ type: "race", name: "Human", system: { isSpaceMarine: false } });
assert.equal(getTalentPurchaseDetails(actor, "soundConstitution").limit, 7);
await rejected(actor, ["steelRatio"], /Mechanicum Implants/);
actor.items.push({ type: "armor", name: "Mechanicum Implants" });
await rejected(actor, ["steelRatio"], /Mechanicum Implants/);
actor.items.push(trait("Renamed", "mechanicumImplants"));

await rejected(actor, ["binaryFlock"], /Binary Dominion/);
await rejected(actor, ["binaryDominion"], /logic.*techUse/);
train(actor, "logic", 10);
const techUse = train(actor, "techUse", 10);
await purchase(actor, "binaryDominion", 1);
await purchase(actor, "binaryFlock", 2);

await rejected(actor, ["infiniteOptimization"], /medicae.*10/);
const medicae = train(actor, "medicae", 10);
await purchase(actor, "infiniteOptimization", 1);
await rejected(actor, ["cyberpreacher"], /medicae.*techUse/);
medicae.advance = 20;
techUse.advance = 20;

await rejected(actor, ["ironGarden"], /Weapon/);
await purchase(actor, "mechadendriteUse", 2, "Utility");
await rejected(actor, ["ironGarden"], /Weapon/);
await purchase(actor, "mechadendriteUse", 2, "Weapon");
await rejected(actor, ["mechadendriteUse", "weapon"], /уже приобретён/);
await purchase(actor, "ironGarden", 1);

await rejected(actor, ["cyberneticRebirth"], /Tech-Use/);
await rejected(actor, ["fleshIsWeak"], /Machine/);
await rejected(actor, ["fleshmetal"], /Cor 50.*Machine/);
techUse.advance = 30;
await buy(actor, "mastery", "Tech-Use");
await purchase(actor, "cyberneticRebirth", 3);
assert.equal(check(actor, "fleshIsWeak").met, true);
await rejected(actor, ["fleshmetal"], /Cor 50/);
actor.system.corruption = 50;

await rejected(actor, ["blessingOfSteel"], /Weaponsmith.*Armourer/);
const weaponsmith = train(actor, "trade", 20, "Weaponsmith");
await rejected(actor, ["testudo"], /Weaponsmith.*30/);
weaponsmith.advance = 30;
characteristics.weaponSkill.base = 44;
await rejected(actor, ["testudo"], /WS 45/);
characteristics.weaponSkill.base = 45;
characteristics.willpower.base = 20;

for (const [key, tier] of [
  ["calculusLogi", 1], ["steelRatio", 1], ["blessingOfSteel", 2],
  ["cyberpreacher", 2], ["fleshmetal", 3], ["masterEngineseer", 3], ["testudo", 3]
]) {
  await purchase(actor, key, tier);
  await rejected(actor, [key], /уже приобретён/);
}
assert.equal(getTalentPurchaseDetails(actor, "soundConstitution").limit, 12);
assert.deepEqual(actor.system.wounds, { value: 8, max: 10 });

for (const [key, tier, count] of [
  ["cyberMantleCalibration", 1, 5], ["cyberneticExcellence", 2, 3], ["fleshIsWeak", 2, 3]
]) {
  for (let at = 0; at < count; at++) await purchase(actor, key, tier);
  await rejected(actor, [key], new RegExp(`Лимит покупок: ${count}`));
  actor.items.pop();
  await rejected(actor, [key], new RegExp(`Лимит покупок: ${count}`));
}
characteristics.intelligence.base = 60;
await purchase(actor, "cyberMantleCalibration", 1);
await purchase(actor, "cyberneticExcellence", 2);
await rejected(actor, ["fleshIsWeak"], /Лимит покупок: 3/);
characteristics.intelligence.base = 70;
await purchase(actor, "fleshIsWeak", 2);

const armorer = fixture();
armorer.items.push(trait("Импланты Механикум"), trait("Machine (2)"));
train(armorer, "trade", 0, "Armourer");
await purchase(armorer, "blessingOfSteel", 2);
await purchase(armorer, "fleshIsWeak", 2);

const skitarii = fixture();
train(skitarii, "forbiddenLore", 10, "Mechanicum");
const armor = { type: "armor", name: "Skitarii War Plate" };
skitarii.items.push(armor);
await rejected(skitarii, ["steelRatio"], /Mechanicum Implants/);
await buy(skitarii, "cyberdeacon");
assert.equal(check(skitarii, "steelRatio").met, true);
skitarii.items.splice(skitarii.items.indexOf(armor), 1);
await rejected(skitarii, ["steelRatio"], /Mechanicum Implants/);
skitarii.items.push(armor);
await purchase(skitarii, "steelRatio", 1);

console.log("PASS: sixteen Mechanicum talents, access routes, dependencies, repeat limits, Steel Ratio and XP.");
