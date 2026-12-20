import assert from "node:assert/strict";
import { resolveD100Test } from "../scripts/rules/basic-test.js";
import { getCombinedTestDetails, rollCombinedTest } from "../scripts/rules/combined-test.js";
import {
  getExtendedTest, recordExtendedTest, rollExtendedTest, settleExtendedCriticalFailure, startExtendedTest
} from "../scripts/rules/extended-test.js";

const skill = (key, advance, specialization = "") => ({ type: "skill", system: { key, advance, specialization } });
const trait = (traitKey, traitRating) => ({ type: "trait", flags: { doombc: { traitKey, traitRating } } });
function makeActor(flags = {}) {
  return {
    documentName: "Actor", type: "character", flags, writes: 0,
    system: { characteristics: { intelligence: { base: 47 }, strength: { base: 75 } } },
    items: [skill("medicae", 20), skill("forbiddenLore", 10, "Astartes Implants"), trait("unnaturalStrength", 4)],
    async update(changes) {
      for (const [path, value] of Object.entries(changes)) {
        const segments = path.split(".");
        const field = segments.pop();
        const container = segments.reduce((parent, segment) => parent[segment] ??= {}, this);
        container[field] = structuredClone(value);
        this.writes++;
      }
    }
  };
}

const actor = makeActor();
const parts = [
  { skill: "medicae", modifiers: [-30, 50] },
  { skill: "forbiddenLore", specialization: "Astartes Implants", modifiers: [20] }
];
const details = getCombinedTestDetails(actor, parts);
assert.deepEqual(details.components.map(part => part.target), [87, 77]);
assert.equal(details.target, 77);
assert.equal(details.limitingIndex, 1);
assert.throws(() => getCombinedTestDetails(actor, parts.slice(0, 1)), /не менее двух/);
assert.throws(() => getCombinedTestDetails(actor, [...parts, { skill: "forbiddenLore", specialization: "Warp" }]), /требует обучения/);

let evaluated = 0;
const dice = [];
const previousRoll = globalThis.Roll;
const previousGame = globalThis.game;
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d100"); }
  async evaluate() { evaluated++; return { total: await dice.shift() }; }
};
try {
  dice.push(47);
  const rolled = await rollCombinedTest(actor, parts);
  assert.equal(rolled.roll, 47);
  assert.equal(rolled.successes, 4);
  assert.equal(rolled.skill, "forbiddenLore");
  assert.equal(evaluated, 1);
  const automatic = await rollCombinedTest(actor, [parts[0], { skill: "medicae", modifiers: [-67] }]);
  assert.equal(automatic.target, 0);
  assert.equal(automatic.automatic, true);
  assert.equal(automatic.roll, null);
  assert.equal(evaluated, 1);
  dice.push(60, 60);
  const strength = { characteristic: "strength" };
  const intelligence = { characteristic: "intelligence", modifiers: [28] };
  assert.equal((await rollCombinedTest(actor, [strength, intelligence])).successes, 4);
  assert.equal((await rollCombinedTest(actor, [intelligence, strength])).successes, 2);

  const key = "Работа. I";
  assert.equal(getExtendedTest(actor, key), null);
  await assert.rejects(startExtendedTest(actor, key, 0), /положительным/);
  assert.equal((await startExtendedTest(actor, key, 10)).remaining, 10);
  await assert.rejects(startExtendedTest(actor, key, 15), /уже начат/);
  assert.equal((await recordExtendedTest(actor, key, resolveD100Test(60, 20), { attemptId: "shift-1" })).bank, 5);
  const beforeRetry = actor.writes;
  assert.equal((await recordExtendedTest(actor, key, resolveD100Test(60, 20), { attemptId: "shift-1" })).bank, 5);
  assert.equal(actor.writes, beforeRetry);
  assert.equal((await recordExtendedTest(actor, key, resolveD100Test(60, 70))).bank, 5);
  const critical = await recordExtendedTest(actor, key, resolveD100Test(60, 98), { attemptId: "shift-2" });
  assert.equal(critical.bank, 5);
  assert.equal(critical.pendingCritical, true);
  await assert.rejects(rollExtendedTest(actor, key, parts), /должен определить/);

  const reloaded = makeActor(structuredClone(actor.flags));
  assert.deepEqual(getExtendedTest(reloaded, key), critical);
  assert.deepEqual(await recordExtendedTest(reloaded, key, resolveD100Test(60, 98), { attemptId: "shift-2" }), critical);
  globalThis.game = { user: { isGM: false } };
  await assert.rejects(settleExtendedCriticalFailure(reloaded, key, 5), /определяет ГМ/);
  globalThis.game.user.isGM = true;
  await assert.rejects(settleExtendedCriticalFailure(reloaded, key, 4), /от 5 до 15/);
  assert.equal((await settleExtendedCriticalFailure(reloaded, key, 8)).bank, 0);
  assert.equal(getExtendedTest(reloaded, key).lastResult.criticalLoss, 8);
  await assert.rejects(settleExtendedCriticalFailure(reloaded, key, 8), /Нет Критического Провала/);
  dice.push(47);
  assert.equal((await rollExtendedTest(reloaded, key, parts, { attemptId: "shift-3" })).bank, 4);
  assert.equal(getExtendedTest(reloaded, key).lastResult.criticalLoss, null);
  const completed = await recordExtendedTest(reloaded, key, resolveD100Test(70, 10));
  assert.deepEqual([completed.bank, completed.remaining, completed.complete], [11, 0, true]);
  await assert.rejects(rollExtendedTest(reloaded, key, parts), /уже завершён/);
  await assert.rejects(recordExtendedTest(reloaded, "unknown", resolveD100Test(70, 10)), /ещё не начат/);

  await Promise.all([startExtendedTest(reloaded, "parallel A", 12), startExtendedTest(reloaded, "parallel B", 12)]);
  let release;
  dice.push(new Promise(done => { release = done; }));
  const first = rollExtendedTest(reloaded, "parallel A", strength);
  await assert.rejects(rollExtendedTest(reloaded, "parallel A", strength), /предыдущей операции/);
  assert.equal((await recordExtendedTest(reloaded, "parallel B", resolveD100Test(60, 50))).bank, 2);
  release(70);
  assert.equal((await first).bank, 3);
  assert.equal(getExtendedTest(reloaded, "parallel B").bank, 2);
} finally {
  if (previousRoll === undefined) delete globalThis.Roll;
  else globalThis.Roll = previousRoll;
  if (previousGame === undefined) delete globalThis.game;
  else globalThis.game = previousGame;
}

console.log("Combined tests, independent extended banks, critical failure and replay tests passed.");
