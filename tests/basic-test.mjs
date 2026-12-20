import assert from "node:assert/strict";
import { getBasicTestDetails, resolveD100Test, rollBasicTest } from "../scripts/rules/basic-test.js";

const skill = (key, advance, specialization = "") => ({ type: "skill", system: { key, advance, specialization } });
const trait = (traitKey, traitRating, flags = {}) => ({ type: "trait", flags: { doombc: { traitKey, traitRating, ...flags } } });
const actor = {
  documentName: "Actor", type: "character",
  system: {
    characteristics: { intelligence: { base: 45, creation: 5, shift: -3, advances: 5 }, strength: { base: 75 }, agility: { base: 40 } },
    infamy: { value: 110 }, corruption: 25
  },
  items: [skill("techUse", 20), skill("trade", 10, "Dancer"), skill("commonLore", 0, "War"), trait("unnaturalStrength", 4)]
};

const techUse = getBasicTestDetails(actor, { skill: "techUse", modifiers: [-10] });
assert.deepEqual(techUse, {
  characteristic: "intelligence", characteristicValue: 52, skill: "techUse", skillName: "Tech-Use", specialization: "",
  trained: true, skillBonus: 20, modifiers: [-10], target: 62, unnaturalRating: 0
});
for (const [roll, successes, failures, critical] of [
  [4, 6, 0, "success"], [5, 6, 0, "success"], [6, 6, 0, null], [35, 3, 0, null],
  [52, 2, 0, null], [53, 1, 0, null], [62, 1, 0, null], [63, 0, 1, null],
  [71, 0, 1, null], [72, 0, 2, null], [73, 0, 2, null], [95, 0, 4, null],
  [96, 0, 4, "failure"], [100, 0, 4, "failure"]
]) {
  const result = resolveD100Test(techUse.target, roll);
  assert.deepEqual([result.successes, result.failures, result.critical, result.success], [successes, failures, critical, successes > 0], `Roll ${roll}`);
}
assert.deepEqual(resolveD100Test(1, 5), {
  target: 1, roll: 5, automatic: false, success: true, critical: "success", successes: 1, failures: 0, unnaturalRating: 0, unnaturalSuccesses: 0
});
assert.deepEqual(resolveD100Test(125, 96), {
  target: 125, roll: 96, automatic: false, success: false, critical: "failure", successes: 0, failures: 1, unnaturalRating: 0, unnaturalSuccesses: 0
});
assert.deepEqual(resolveD100Test(0, 1), {
  target: 0, roll: null, automatic: true, success: false, critical: null, successes: 0, failures: 1, unnaturalRating: 0, unnaturalSuccesses: 0
});
for (const value of [0, -1, 101, 2.5, "35", NaN]) assert.throws(() => resolveD100Test(62, value), /Бросок d100/);
assert.throws(() => resolveD100Test(62.5, 35), /Предел теста/);
assert.throws(() => resolveD100Test(62, 35, { unnaturalRating: -1 }), /Рейтинг/);

const strength = getBasicTestDetails(actor, { characteristic: "strength" });
assert.equal(strength.target, 75);
assert.equal(resolveD100Test(strength.target, 54, strength).successes, 5);
assert.equal(resolveD100Test(strength.target, 80, strength).unnaturalSuccesses, 0);
actor.items.push(trait("unnaturalStrength", 3, { traitAdditive: true, traitSpecialization: "bonus" }));
const increasedStrength = getBasicTestDetails(actor, { characteristic: "strength", modifiers: [10, -5] });
assert.equal(increasedStrength.target, 80);
assert.equal(resolveD100Test(increasedStrength.target, 69, increasedStrength).unnaturalSuccesses, 3);

assert.equal(getBasicTestDetails(actor, { skill: "athletics" }).target, 55);
assert.deepEqual(getBasicTestDetails(actor, { skill: "commonLore", specialization: " wAr " }).skillBonus, 0);
const dancer = getBasicTestDetails(actor, { skill: "trade", specialization: "Dancer", characteristic: "agility" });
assert.equal(dancer.target, 50);
assert.equal(dancer.skillName, "Trade (Dancer)");
assert.equal(getBasicTestDetails(actor, { skill: "trade", specialization: "Musician" }).skillBonus, -20);
assert.throws(() => getBasicTestDetails(actor, { skill: "forbiddenLore", specialization: "Warp" }), /требует обучения/);
assert.throws(() => getBasicTestDetails(actor, { skill: "hypnoProgramming" }), /требует обучения/);
assert.throws(() => getBasicTestDetails(actor, { skill: "trade" }), /специализацию/);
assert.throws(() => getBasicTestDetails(actor, { skill: "trade", specialization: "*" }), /специализацию/);
assert.throws(() => getBasicTestDetails(actor, { skill: "techUse", specialization: "Dancer" }), /специализацию/);
assert.throws(() => getBasicTestDetails(actor, { skill: "constructor" }), /Неизвестный Навык/);
assert.throws(() => getBasicTestDetails(actor, {}), /Характеристику/);
assert.throws(() => getBasicTestDetails(actor, { characteristic: "intelligence", modifiers: ["10"] }), /Модификаторы/);
assert.throws(() => getBasicTestDetails(actor, { characteristic: "intelligence", modifiers: Array(1) }), /Модификаторы/);
assert.throws(() => getBasicTestDetails(actor, { characteristic: "intelligence", modifiers: [Number.MAX_SAFE_INTEGER] }), /числовые границы/);

actor.system.characteristics.strength.modifier = 35;
assert.equal(getBasicTestDetails(actor, { characteristic: "strength", modifiers: [20] }).target, 120);
assert.equal(getBasicTestDetails(actor, { characteristic: "infamy" }).target, 110);
assert.equal(getBasicTestDetails(actor, { characteristic: "corruption" }).target, 25);

const previousRoll = globalThis.Roll;
let rolls = 0;
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d100"); rolls++; }
  async evaluate() { return { total: 35 }; }
};
try {
  const result = await rollBasicTest(actor, { skill: "techUse", modifiers: [-10] });
  assert.equal(result.skillName, "Tech-Use");
  assert.equal(result.target, 62);
  assert.equal(result.roll, 35);
  assert.equal(result.successes, 3);

  assert.equal((await rollBasicTest(actor, { characteristic: "intelligence", modifiers: [-52] })).automatic, true);
  assert.equal((await rollBasicTest(actor, { characteristic: "intelligence", modifiers: [-60] })).roll, null);
  await assert.rejects(rollBasicTest(actor, { skill: "forbiddenLore", specialization: "Warp" }), /требует обучения/);
  assert.equal(rolls, 1);
} finally {
  if (previousRoll === undefined) delete globalThis.Roll;
  else globalThis.Roll = previousRoll;
}

console.log("Basic d100, critical bounds, skill training, automatic failure and Unnatural rating tests passed.");
