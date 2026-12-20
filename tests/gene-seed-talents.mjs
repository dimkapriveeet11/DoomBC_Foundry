import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";

assert.ok(Object.keys(TALENTS).length >= 348);

function race(name, isSpaceMarine = null) {
  return { type: "race", name, system: { isSpaceMarine } };
}

function readyActor(patronage = "undivided") {
  const actor = fixture(patronage);
  actor.system.characteristics.toughness = { base: 50 };
  const awareness = { key: "awareness", advance: 20, specialization: "" };
  actor.items.push({ type: "skill", system: awareness });
  return { actor, awareness };
}

const patronages = ["undivided", "khorne", "nurgle", "slaanesh", "tzeentch"];
const cases = [
  ["meditation", 1, "tzeentch", [250, 250, 400, 250, 150]],
  ["letItFlow", 1, "khorne", [250, 150, 250, 400, 250]],
  ["tasteTheSoul", 1, "tzeentch", [250, 250, 400, 250, 150]],
  ["temperedCocoon", 1, "nurgle", [250, 250, 150, 250, 400]],
  ["blackMantle", 2, "nurgle", [500, 500, 300, 500, 750]],
  ["herosSleep", 2, "nurgle", [500, 500, 300, 500, 750]],
  ["memoryThief", 3, "tzeentch", [750, 750, 1000, 750, 400]]
];

const { actor, awareness } = readyActor();
const { toughness, perception, intelligence } = actor.system.characteristics;
actor.items.push(race("Custom Legion", true));
await rejected(actor, ["tasteTheSoul"], /Meditation/);
perception.base = 29;
await rejected(actor, ["meditation"], /P 30/);
perception.base = 30;
await buy(actor, "meditation");
assert.equal(check(actor, "tasteTheSoul").met, true);

toughness.base = 49;
for (const key of ["letItFlow", "temperedCocoon"]) await rejected(actor, [key], /T 50/);
toughness.base = 50;
assert.equal(check(actor, "letItFlow").met, true);
assert.equal(check(actor, "temperedCocoon").met, true);

perception.base = 44;
await rejected(actor, ["blackMantle"], /P 45/);
perception.base = 45;
awareness.advance = 10;
await rejected(actor, ["blackMantle"], /awareness \+20/);
awareness.advance = 20;
assert.equal(check(actor, "blackMantle").met, true);

intelligence.base = 49;
await rejected(actor, ["memoryThief"], /I 50/);
intelligence.base = 50;
assert.equal(check(actor, "memoryThief").met, true);

const { actor: human } = readyActor();
human.items.push(race("Human"));
await buy(human, "meditation");
for (const [key] of cases.slice(1)) await rejected(human, [key], /Космодесантник/);

const { actor: legacy } = readyActor();
await rejected(legacy, ["herosSleep"], /Космодесантник/);
legacy.items.push(race("Unclassified legion"));
await rejected(legacy, ["herosSleep"], /Космодесантник/);
legacy.items.pop();
legacy.items.push(race("Astartes", false));
await rejected(legacy, ["herosSleep"], /Космодесантник/);
legacy.items.pop();
legacy.items.push(race("Астартес"));
assert.equal(check(legacy, "herosSleep").met, true);
legacy.items.push(race("Human"));
await rejected(legacy, ["herosSleep"], /Космодесантник/);

for (const [index, patronage] of patronages.entries()) {
  const { actor: buyer } = readyActor(patronage);
  buyer.items.push(race("Custom Legion", true));
  for (const [key, tier, affinity, costs] of cases) {
    const cost = costs[index];
    const result = await buy(buyer, key);
    assert.deepEqual([result.tier, result.patronage, result.availableBefore - result.availableAfter], [tier, affinity, cost], key);
    assert.deepEqual([result.talent.system.key, result.talent.system.tier, result.talent.system.specialization], [key, tier, ""]);
    const history = buyer.system.experience.purchases.at(-1);
    assert.deepEqual([history.key, history.level, history.cost], [key, tier, cost]);
    await rejected(buyer, [key], /уже приобретён/);
  }
}

console.log("PASS: six Gene-Seed talents, Meditation dependency, race compatibility, prerequisites and XP.");
