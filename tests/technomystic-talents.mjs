import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { TECHNOMYSTIC_TALENTS } from "../scripts/data/mechanicum-talents.js";
import { purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";

assert.ok(Object.keys(TALENTS).length >= 447);
assert.equal(Object.keys(TECHNOMYSTIC_TALENTS).length, 15);

function train(actor, key, advance, specialization = "") {
  const system = { key, advance, specialization };
  actor.items.push({ type: "skill", system });
  return system;
}

async function purchase(actor, key, tier) {
  const cost = [0, 250, 500, 750][tier];
  const result = await buy(actor, key);
  assert.deepEqual([result.tier, result.patronage, result.availableBefore - result.availableAfter], [tier, "undivided", cost], key);
  assert.deepEqual([result.talent.system.key, result.talent.system.tier], [key, tier]);
  const history = actor.system.experience.purchases.at(-1);
  assert.deepEqual([history.key, history.level, history.cost], [key, tier, cost]);
}

const actor = fixture();
const { characteristics } = actor.system;
characteristics.toughness = { base: 45 };
for (const key of Object.keys(TECHNOMYSTIC_TALENTS)) {
  await rejected(actor, [key], /Mechanicum Implants или Cyberdeacon/);
}
actor.items.push({ type: "trait", name: "Mechanicum Implants" });

const techUse = train(actor, "techUse", 0);
await rejected(actor, ["apocryphaCoil"], /techUse.*10/);
techUse.advance = 10;
assert.equal(check(actor, "apocryphaCoil").met, true);
for (const key of ["decompile", "overclock", "powerCache"]) {
  await rejected(actor, [key], /techUse.*20/);
}
techUse.advance = 20;

characteristics.perception.base = 39;
await rejected(actor, ["glimpseOfOmniscience"], /P 40/);
characteristics.perception.base = 40;
characteristics.toughness.base = 44;
await rejected(actor, ["electrovigour"], /T 45/);
characteristics.toughness.base = 45;
characteristics.intelligence.base = 49;
await rejected(actor, ["omnimnesis"], /I 50/);
characteristics.intelligence.base = 50;

await rejected(actor, ["digitalHatred"], /Hatred/);
await buy(actor, "hatred", "Daemons");
train(actor, "forbiddenLore", 30, "Warp");
const ranked = [
  ["noosphericPiety", 1],
  ["virtualMemory", 1],
  ["digitalRevelation", 3]
];
for (const [key] of ranked) await rejected(actor, [key], /Mechanicum.*10/);
const lore = train(actor, "forbiddenLore", 10, "Mechanicum");
for (const [key, tier] of ranked) {
  await purchase(actor, key, tier);
  await rejected(actor, [key], /Mechanicum.*20/);
}
lore.advance = 19;
await rejected(actor, ["recompile"], /Mechanicum.*20/);
lore.advance = 20;
await purchase(actor, "recompile", 2);
for (const [key, tier] of ranked) {
  await purchase(actor, key, tier);
  await rejected(actor, [key], /Mechanicum.*30/);
}
lore.advance = 29;
await rejected(actor, ["votiveMass"], /Mechanicum.*30/);
lore.advance = 30;
for (const [key, tier] of ranked) {
  await purchase(actor, key, tier);
  await rejected(actor, [key], /Лимит покупок: 3/);
  const purchased = actor.items.findIndex(item => item.type === "talent" && item.system.key === key);
  actor.items.splice(purchased, 1);
  await rejected(actor, [key], /Лимит покупок: 3/);
}

for (const [key, tier] of [
  ["apocryphaCoil", 1], ["cloudCognition", 1], ["decompile", 1],
  ["glimpseOfOmniscience", 1], ["motiveEucharist", 1], ["digitalHatred", 2],
  ["overclock", 2], ["powerCache", 2], ["electrovigour", 3],
  ["omnimnesis", 3], ["votiveMass", 3]
]) {
  await purchase(actor, key, tier);
  await rejected(actor, [key], /уже приобретён/);
}

const skitarii = fixture();
const skitariiLore = train(skitarii, "forbiddenLore", 10, "Mechanicum");
skitarii.items.push({ type: "armor", name: "Skitarii War Plate" });
await rejected(skitarii, ["cloudCognition"], /Cyberdeacon/);
await buy(skitarii, "cyberdeacon");
await purchase(skitarii, "cloudCognition", 1);
skitarii.items.push({ type: "talent", system: { key: "virtualMemory" } });
await rejected(skitarii, ["virtualMemory"], /Mechanicum.*20/);
skitariiLore.advance = 20;
await purchase(skitarii, "virtualMemory", 1);

console.log("PASS: fifteen Technomystic talents, Lore rank progression and ceilings, access, prerequisites and XP.");
