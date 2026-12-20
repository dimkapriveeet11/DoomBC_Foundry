import assert from "node:assert/strict";
import { getStartingAbilities, confirmStartingAbilities } from "../scripts/character/starting-abilities.js";
import { setPatronage } from "../scripts/character/set-patronage.js";
import { setPatronageStereotype } from "../scripts/character/set-patronage-stereotype.js";
import { checkTalentPrerequisites } from "../scripts/character/talent-prerequisites.js";

function applyChanges(document, changes) {
  for (const [path, value] of Object.entries(changes)) {
    const keys = path.split(".");
    const last = keys.pop();
    const parent = keys.reduce((object, key) => object[key] ??= {}, document);
    parent[last] = structuredClone(value);
  }
}

function character(race, system = {}) {
  let nextItem = 0;
  return {
    documentName: "Actor", type: "character", name: race,
    system: {
      creation: { step: "patronage", completed: { patronage: false, abilities: false } },
      characteristics: { perception: { base: 50 }, willpower: { base: 50 } },
      experience: { total: 3750, spent: 500, purchases: [] }
    },
    items: [{ id: "race", documentName: "Item", type: "race", name: race, system }],
    async update(changes) { applyChanges(this, changes); },
    async updateEmbeddedDocuments(type, docs) {
      assert.equal(type, "Item");
      for (const { _id, ...changes } of docs) applyChanges(this.items.find(item => item.id === _id), changes);
    },
    async createEmbeddedDocuments(type, docs) {
      assert.equal(type, "Item");
      const created = docs.map(item => ({ id: `item-${++nextItem}`, ...structuredClone(item) }));
      this.items.push(...created);
      return created;
    }
  };
}

const humanChoices = { commonLore: ["War", "Imperium", "Imperial Guard", "Underworld"], trade: "Engineer" };
const human = character("Человек");
await assert.rejects(confirmStartingAbilities(human, humanChoices), /Покровительства/);
await setPatronage(human, "undivided");
assert.deepEqual(getStartingAbilities(human).choices.map(({ key, count }) => [key, count]),
  [["commonLore", 4], ["trade", 1]]);
await assert.rejects(confirmStartingAbilities(human, { ...humanChoices, extra: "unavailable" }), /доступные выборы/);
await assert.rejects(confirmStartingAbilities(human, { ...humanChoices, commonLore: ["War", "war", "Imperium", "Underworld"] }),
  /4 разных/);
assert.equal(human.items.length, 1);
assert.equal(human.system.creation.startingAbilityPlan, undefined);

human.items.push({
  id: "existing", type: "skill", name: "Common Lore (War)",
  system: { key: "commonLore", specialization: "war", advance: 10 }
});
human.items.push({ type: "archetype", name: "Test", system: { startingAbilities: [
  { type: "skill", key: "trade", specialization: "Engineer", value: 10 },
  { type: "talent", key: "quickDraw" }
] }});
human.items.push({ type: "subrace", name: "Test", system: { startingAbilities: [
  { type: "skill", key: "awareness", value: 0 },
  { type: "trait", key: "mechanicumImplants" }
] }});
const humanXp = structuredClone(human.system.experience);
assert.equal(await confirmStartingAbilities(human, humanChoices), human);
assert.equal(human.system.creation.step, "equipment");
assert.equal(human.system.creation.completed.abilities, true);
assert.deepEqual(human.system.experience, humanXp);
const humanSkills = human.items.filter(item => item.type === "skill");
assert.equal(humanSkills.length, 7);
assert.equal(humanSkills.find(item => item.id === "existing").system.advance, 10);
assert.equal(humanSkills.find(item => item.system.key === "trade").system.advance, 10);
assert.equal(humanSkills.find(item => item.system.key === "trade").system.patronage, "alwaysAllied");
assert.equal(human.items.find(item => item.flags?.doombc?.traitKey === "fastLearner").flags.doombc.traitRating, 25);
assert.equal(checkTalentPrerequisites(human, "steelRatio").met, true);
const humanItemCount = human.items.length;
await confirmStartingAbilities(human, humanChoices);
assert.equal(human.items.length, humanItemCount);

const marine = character("Custom Legion", { isSpaceMarine: true });
await setPatronage(marine, "khorne");
await setPatronageStereotype(marine, "berserker");
await assert.rejects(confirmStartingAbilities(marine, { commonLore: "War", linguistics: "Battle Cant" }), /War/);
await assert.rejects(confirmStartingAbilities(marine, { commonLore: "Imperium", linguistics: "Low Gothic" }), /Low Gothic/);
await confirmStartingAbilities(marine, { commonLore: "Imperium", linguistics: "battle cant" });
assert.equal(marine.system.creation.step, "equipment");
const marineSkills = marine.items.filter(item => item.type === "skill");
assert.equal(marineSkills.length, 12);
assert.ok(marineSkills.some(item => item.system.key === "operateSurface" && item.system.specialization === ""));
assert.ok(marineSkills.some(item => item.system.key === "navigation" && item.system.specialization === "Surface"));
assert.ok(marineSkills.some(item => item.system.key === "linguistics" && item.system.specialization === "Battle Cant"));
const marineTalents = marine.items.filter(item => item.type === "talent");
assert.equal(marineTalents.length, 12);
assert.deepEqual(marineTalents.filter(item => item.system.key === "resistance").map(item => item.system.specialization),
  ["Cold", "Heat", "Poison"]);
assert.equal(marine.items.filter(item => item.type === "trait").length, 6);
assert.ok(marine.items.some(item => item.name === "Unnatural Toughness (4)"));
assert.ok(marine.items.some(item => item.name === "Gene-Seed"));

const retry = character("Human");
await setPatronage(retry, "undivided");
const createItems = retry.createEmbeddedDocuments.bind(retry);
retry.createEmbeddedDocuments = async (type, docs) => {
  await createItems(type, docs.slice(0, 1));
  throw new Error("Interrupted after creating one Item");
};
await assert.rejects(confirmStartingAbilities(retry, humanChoices), /Interrupted/);
assert.equal(retry.system.creation.step, "abilities");
assert.ok(retry.system.creation.startingAbilityPlan);
assert.equal(getStartingAbilities(retry).choices.length, 0);
retry.createEmbeddedDocuments = createItems;
await confirmStartingAbilities(retry);
assert.equal(retry.items.filter(item => item.type === "skill").length, 6);
assert.equal(retry.items.filter(item => item.type === "trait").length, 2);

const custom = character("Human", { useCoreStartingAbilities: false, startingAbilities: [
  { type: "talent", key: "psyRating", count: 2 },
  { type: "trait", key: "size", name: "Size", value: -1 }
] });
await setPatronage(custom, "undivided");
const firstConfirmation = confirmStartingAbilities(custom);
await assert.rejects(confirmStartingAbilities(custom), /Дождитесь/);
await firstConfirmation;
assert.equal(custom.items.filter(item => item.type === "talent" && item.system.key === "psyRating").length, 2);
assert.ok(custom.items.some(item => item.name === "Size (-1)"));
assert.ok(!custom.items.some(item => item.name === "Fast Learner (25)"));

console.log("PASS: core starting abilities, custom grants, both patronage routes, XP preservation, retries and equipment transition.");
