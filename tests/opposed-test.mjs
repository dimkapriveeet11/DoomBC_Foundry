import assert from "node:assert/strict";
import { resolveD100Test } from "../scripts/rules/basic-test.js";
import { resolveOpposedTest, rollOpposedTest } from "../scripts/rules/opposed-test.js";

const test = (target, roll, unnaturalRating = 0) => resolveD100Test(target, roll, { unnaturalRating });
const outcome = ({ winner, successes, resolution }) => [winner, successes, resolution];

assert.deepEqual(outcome(resolveOpposedTest(test(70, 20), test(60, 30))), ["attacker", 2, "degrees"]);
const successful = test(62, 35);
const failed = test(62, 73);
assert.deepEqual(outcome(resolveOpposedTest(successful, failed)), ["attacker", 5, "degrees"]);
assert.deepEqual(outcome(resolveOpposedTest(failed, successful)), ["defender", 5, "degrees"]);
const safe = resolveOpposedTest(successful, failed, { safe: true });
assert.equal(safe.mode, "vss");
assert.deepEqual(outcome(safe), ["attacker", 3, "degrees"]);
assert.deepEqual(outcome(resolveOpposedTest(failed, successful, { safe: true })), ["defender", 3, "degrees"]);
for (const safe of [false, true]) {
  assert.deepEqual(outcome(resolveOpposedTest(test(25, 60), test(25, 45), { safe })), ["defender", 1, "degrees"]);
  assert.deepEqual(outcome(resolveOpposedTest(test(65, 52), test(60, 49), { safe })), ["attacker", 1, "target"]);
  assert.deepEqual(outcome(resolveOpposedTest(test(40, 55), test(45, 56), { safe })), ["defender", 1, "target"]);
  assert.deepEqual(outcome(resolveOpposedTest(test(60, 52), test(60, 55), { safe })), [null, 0, "tie"]);
}

const amelia = test(75, 58, 2);
assert.equal(amelia.successes, 3);
assert.deepEqual(outcome(resolveOpposedTest(test(70, 30), amelia)), ["defender", 1, "unnaturalTie"]);
assert.deepEqual(outcome(resolveOpposedTest(test(78, 35), amelia)), ["attacker", 1, "unnaturalTie"]);
assert.deepEqual(outcome(resolveOpposedTest(test(75, 35), amelia)), [null, 0, "unnaturalTie"]);
assert.deepEqual(outcome(resolveOpposedTest(test(70, 30, 2), amelia)), ["attacker", 3, "degrees"]);
assert.deepEqual(outcome(resolveOpposedTest(amelia, test(70, 58))), ["attacker", 1, "degrees"]);
const failedWithOneRank = test(55, 70, 1);
assert.equal(failedWithOneRank.unnaturalRating, 1);
assert.equal(failedWithOneRank.unnaturalSuccesses, 0);
assert.deepEqual(outcome(resolveOpposedTest(test(50, 25), failedWithOneRank, { safe: true })), ["defender", 1, "unnaturalTie"]);

const betterFailure = test(60, 61);
assert.deepEqual(outcome(resolveOpposedTest(betterFailure, test(60, 95))), ["attacker", 3, "degrees"]);
assert.deepEqual(outcome(resolveOpposedTest(betterFailure, test(60, 95), { psychic: true })), [null, 0, "psychicFailure"]);
assert.deepEqual(outcome(resolveOpposedTest(betterFailure, null, { psychic: true, safe: true })), [null, 0, "psychicFailure"]);
assert.deepEqual(outcome(resolveOpposedTest(successful, failed, { psychic: true })), ["attacker", 5, "degrees"]);
assert.throws(() => resolveOpposedTest(successful), /результат базового/);
assert.throws(() => resolveOpposedTest(successful, failed, { safe: "false" }), /логическими/);
assert.throws(() => resolveOpposedTest({ target: 60, successes: 2, failures: 1 }, failed), /результат базового/);

const makeActor = (strength, toughness, items = []) => ({
  documentName: "Actor", type: "character", system: { characteristics: { strength: { base: strength }, toughness: { base: toughness } } }, items
});
const attacker = { actor: makeActor(70, 40), characteristic: "strength" };
const defender = { actor: makeActor(40, 60), characteristic: "toughness" };
const rolls = [];
let evaluated = 0;
const previous = globalThis.Roll;
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d100"); }
  async evaluate() { evaluated++; return { total: rolls.shift() }; }
};
try {
  rolls.push(20, 71);
  const rolled = await rollOpposedTest(attacker, defender, { safe: true });
  assert.deepEqual(outcome(rolled), ["attacker", 6, "degrees"]);
  assert.equal(rolled.attacker.target, 70);
  assert.equal(rolled.defender.target, 60);
  assert.equal(evaluated, 2);

  rolls.push(71);
  const psychic = await rollOpposedTest(attacker, defender, { psychic: true });
  assert.equal(psychic.resolution, "psychicFailure");
  assert.equal(psychic.defender, null);
  assert.equal(evaluated, 3);

  const automatic = await rollOpposedTest({ ...attacker, modifiers: [-70] }, defender, { psychic: true });
  assert.equal(automatic.attacker.automatic, true);
  assert.equal(automatic.defender, null);
  assert.equal(evaluated, 3);

  await assert.rejects(rollOpposedTest(attacker, { ...defender, characteristic: "missing" }), /Характеристику/);
  await assert.rejects(rollOpposedTest(attacker, defender, { psychic: 1 }), /логическими/);
  assert.equal(evaluated, 3);
} finally {
  if (previous === undefined) delete globalThis.Roll;
  else globalThis.Roll = previous;
}
console.log("Opposed and safe opposed tests, target ties, Unnatural Characteristics and psychic cancellation passed.");
