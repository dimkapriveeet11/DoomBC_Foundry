import assert from "node:assert/strict";
import { getBasicTestDetails, resolveD100Test, rollBasicTest } from "../scripts/rules/basic-test.js";
import { rollCombinedTest } from "../scripts/rules/combined-test.js";
import { rollExtendedTest, startExtendedTest } from "../scripts/rules/extended-test.js";
import { resolveOpposedTest, rollOpposedTest } from "../scripts/rules/opposed-test.js";

const skill = (key, advance, specialization = "") => ({ type: "skill", system: { key, advance, specialization } });
function makeActor(id, items = [], type = "character") {
  return {
    id, name: id, type, documentName: "Actor", items, flags: {},
    system: { characteristics: { intelligence: { base: 52 } } },
    async update(changes) {
      for (const [path, value] of Object.entries(changes)) {
        const parts = path.split(".");
        const field = parts.pop();
        const container = parts.reduce((parent, segment) => parent[segment] ??= {}, this);
        container[field] = structuredClone(value);
      }
    }
  };
}

const lead = makeActor("lead", [skill("techUse", 20), skill("medicae", 0), skill("forbiddenLore", 10, "Warp")]);
const novice = makeActor("novice", [skill("techUse", 0), skill("forbiddenLore", 20, "Daemons")]);
const experienced = makeActor("experienced", [skill("techUse", 10), skill("forbiddenLore", 0, "Warp")], "npc");
const expert = makeActor("expert", [skill("techUse", 30)]);
const untrained = makeActor("untrained");
const techUse = { skill: "techUse", modifiers: [-10] };
const withHelp = { ...techUse, assistance: { assistants: [novice, experienced] } };

const details = getBasicTestDetails(lead, withHelp);
assert.equal(details.target, 82);
assert.deepEqual(details.assistance, { count: 2, minAssistants: 0, maxAssistants: 2, minimumAdvance: 0, targetBonus: 20 });
const success = resolveD100Test(details.target, 82, { assistantCount: 2 });
assert.deepEqual([success.successes, success.assistantSuccesses], [3, 2]);
const failure = resolveD100Test(details.target, 83, { assistantCount: 2 });
assert.deepEqual([failure.failures, failure.assistantSuccesses], [1, 0]);
assert.equal(resolveD100Test(100, 96, { assistantCount: 2 }).assistantSuccesses, 0);
assert.equal(resolveD100Test(0, undefined, { assistantCount: 2 }).assistantSuccesses, 0);
assert.equal(resolveD100Test(82, 82, { assistantCount: 2, unnaturalRating: 4 }).successes, 5);
assert.throws(() => resolveD100Test(82, 82, { assistantCount: -1 }), /Число ассистентов/);

assert.throws(() => getBasicTestDetails(lead, { ...techUse, assistance: { assistants: [novice, experienced, expert] } }), /от 0 до 2/);
assert.equal(getBasicTestDetails(lead, { ...techUse, assistance: {
  assistants: [novice, experienced, expert], minAssistants: 3, maxAssistants: 4
} }).target, 92);
assert.throws(() => getBasicTestDetails(lead, { ...withHelp,
  assistance: { ...withHelp.assistance, minAssistants: 3, maxAssistants: 4 } }), /от 3 до 4/);
assert.throws(() => getBasicTestDetails(lead, { ...techUse,
  assistance: { assistants: [novice], minimumAdvance: 10 } }), /уровне \+10/);
assert.throws(() => getBasicTestDetails(lead, { ...techUse, assistance: { assistants: [untrained] } }), /владеть Навыком/);
assert.throws(() => getBasicTestDetails(lead, { skill: "forbiddenLore", specialization: "Warp", assistance: { assistants: [novice] } }), /Warp/);
assert.equal(getBasicTestDetails(lead, { skill: "forbiddenLore", specialization: "Warp", assistance: { assistants: [experienced] } }).target, 72);
assert.equal(getBasicTestDetails(lead, { characteristic: "intelligence", assistance: { assistants: [untrained] } }).target, 62);
assert.throws(() => getBasicTestDetails(lead, { ...techUse, assistance: { assistants: [lead] } }), /отличается от исполнителя/);
assert.throws(() => getBasicTestDetails(lead, { ...techUse, assistance: { assistants: [novice, { ...novice }] } }), /разных ассистентов/);
assert.throws(() => getBasicTestDetails(lead, { ...techUse, assistance: { assistants: [null] } }), /должен быть Actor/);
assert.throws(() => getBasicTestDetails(lead, { ...techUse, assistance: [] }), /объектом assistance/);
for (const context of ["freeAction", "reaction", "attack", "psychic", "poisonResistance", "fearResistance", "solo"]) {
  assert.throws(() => getBasicTestDetails(lead, { ...withHelp, context }), /без ассистентов/);
}

let rolls = 0;
const dice = [68, 57, 60, 68, 50];
const previous = globalThis.Roll;
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d100"); }
  async evaluate() { rolls++; return { total: dice.shift() }; }
};
try {
  const single = { ...techUse, assistance: { assistants: [experienced] } };
  assert.equal((await rollBasicTest(lead, single)).assistantSuccesses, 1);
  const combined = await rollCombinedTest(lead, [single, { skill: "medicae", modifiers: [15] }]);
  assert.deepEqual(combined.components.map(component => component.target), [72, 67]);
  assert.equal(combined.skill, "medicae");
  assert.equal(combined.successes, 2);
  assert.equal(combined.assistantSuccesses, undefined);

  await startExtendedTest(lead, "helped", 5);
  const extended = await rollExtendedTest(lead, "helped", single);
  assert.equal(extended.bank, 3);

  const attacker = { actor: lead, ...single };
  const defender = { actor: expert, characteristic: "intelligence" };
  const opposed = await rollOpposedTest(attacker, defender);
  assert.equal(opposed.attacker.assistantSuccesses, 1);
  assert.equal(opposed.winner, "attacker");
  assert.equal(opposed.successes, 1);
  await assert.rejects(rollOpposedTest(attacker, defender, { psychic: true }), /без ассистентов/);
  await assert.rejects(rollOpposedTest(defender, attacker, { psychic: true }), /без ассистентов/);
  assert.throws(() => resolveOpposedTest(success, failure, { psychic: true }), /без ассистентов/);
  assert.equal(rolls, 5);
} finally {
  if (previous === undefined) delete globalThis.Roll;
  else globalThis.Roll = previous;
}

console.log("Test assistance limits, training, ineligible actions, combined, extended and opposed integration passed.");
