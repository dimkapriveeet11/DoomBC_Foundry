import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";
import { purchaseTalent as buy } from "../scripts/character/purchase-talent.js";

const rows = [
  ["aimFocus", 1, "undivided"],
  ["chamberIn", 1, "undivided"],
  ["controlledBurst", 1, "nurgle"],
  ["deadeyeShot", 1, "tzeentch"],
  ["doubleGrip", 1, "tzeentch"],
  ["doubleTap", 1, "nurgle"],
  ["fireThreat", 1, "nurgle"],
  ["trickShooter", 1, "tzeentch"],
  ["vigilance", 1, "tzeentch"],
  ["bulgingBiceps", 2, "nurgle"],
  ["commando", 2, "undivided"],
  ["coveringFire", 2, "nurgle"],
  ["crackShot", 2, "tzeentch"],
  ["dragoon", 2, "undivided"],
  ["fullFire", 2, "nurgle"],
  ["hairTrigger", 2, "tzeentch"],
  ["hipShooting", 2, "undivided"],
  ["marksman", 2, "tzeentch"],
  ["onThisMark", 2, "undivided"],
  ["saturationFire", 2, "nurgle"],
  ["scanningAdvance", 2, "nurgle"],
  ["sharpshooter", 2, "tzeentch"],
  ["stormOfLead", 2, "nurgle"],
  ["tankHunter", 2, "tzeentch"],
  ["terrorSniper", 2, "tzeentch"],
  ["trackingAim", 2, "tzeentch"],
  ["appliedPhysics", 3, "undivided"],
  ["cageFiring", 3, "nurgle"],
  ["drawFire", 3, "undivided"],
  ["eyeOfVengeance", 3, "tzeentch"],
  ["masterDragoon", 3, "undivided"],
  ["mightyShot", 3, "nurgle"],
  ["runAndGun", 3, "undivided"],
  ["sniperAssassin", 3, "tzeentch"],
  ["sureShot", 3, "tzeentch"],
  ["targetSelection", 3, "undivided"]
];
const skill = (key, advance, specialization = "") => ({ type: "skill", system: { key, advance, specialization } });
const acquired = key => ({ type: "talent", system: { key, specialization: "" } });
const prices = { allied: [150, 300, 400], neutral: [250, 500, 750], hostile: [400, 750, 1000] };
assert.ok(Object.keys(TALENTS).length >= 207);
for (const patronage of ["tzeentch", "nurgle", "undivided", "khorne", "slaanesh"]) {
  const actor = fixture(patronage);
  actor.system.experience.total = 50000;
  actor.items.push(skill("intimidate", 10), skill("logic", 20), skill("commonLore", 20, "War"),
    acquired("quickDraw"), acquired("quickStore"), acquired("rapidReload"));
  for (const [key, tier, god] of rows) {
    const def = TALENTS[key];
    assert.deepEqual([def.tier, def.patronage, def.repeatable], [tier, god, false], key);
    const opposition = { tzeentch: "nurgle", nurgle: "tzeentch" };
    const relation = god === patronage && god !== "undivided" ? "allied" : opposition[god] === patronage ? "hostile" : "neutral";
    const result = await buy(actor, key);
    assert.deepEqual([result.relation, result.cost, result.talent.system.key], [relation, prices[relation][tier - 1], key]);
    assert.equal(result.availableBefore - result.availableAfter, result.cost);
    const history = actor.system.experience.purchases.at(-1);
    assert.deepEqual([history.key, history.level, history.cost], [key, tier, result.cost]);
    await rejected(actor, [key], /уже приобретён/);
  }
}

const actor = fixture();
for (const [dependent, dependency] of [
  ["chamberIn", "rapidReload"], ["masterDragoon", "dragoon"], ["drawFire", "quickDraw"],
  ["runAndGun", "quickStore"], ["sharpshooter", "deadeyeShot"]
]) {
  await rejected(actor, [dependent], /Не выполнены требования/);
  assert.deepEqual(check(actor, dependent).missing.map(r => r.key), [dependency]);
  actor.items.push(acquired(dependency));
  assert.equal(check(actor, dependent).met, true);
}
actor.items.push(skill("commonLore", 30, "Imperium"), skill("commonLore", 19, "War"));
await rejected(actor, ["tankHunter"], /War/);
actor.items.at(-1).system.advance = 20;
assert.equal(check(actor, "tankHunter").met, true);
await rejected(actor, ["fireThreat"], /intimidate/);
actor.items.push(skill("intimidate", 0));
assert.equal(check(actor, "fireThreat").met, true);
actor.items.push(acquired("trickShooter"));
await rejected(actor, ["terrorSniper"], /intimidate/);
actor.items.find(i => i.system.key === "intimidate").system.advance = 10;
assert.equal(check(actor, "terrorSniper").met, true);
actor.items.push(skill("logic", 10));
assert.equal(check(actor, "onThisMark").met, true);
await rejected(actor, ["appliedPhysics"], /logic/);
actor.system.infamy.value = 29;
await rejected(actor, ["eyeOfVengeance"], /Inf 30/);
actor.system.infamy.value = 30;
assert.equal(check(actor, "eyeOfVengeance").met, true);
actor.system.characteristics.ballisticSkill.base = 49;
await rejected(actor, ["crackShot"], /BS 50/);
actor.system.characteristics.ballisticSkill.base = 50;
assert.equal(check(actor, "crackShot").met, true);
actor.system.experience.total = 299;
await rejected(actor, ["crackShot"], /Недостаточно опыта/);
console.log("PASS: 36 Shooter talents, five patronages, dependencies, skill specializations, Infamy and Crack Shot BS 50.");
