import assert from "node:assert/strict";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { checkTalentPrerequisites } from "../scripts/character/talent-prerequisites.js";
import { purchaseTalent, getTalentPurchaseDetails } from "../scripts/character/purchase-talent.js";

// Core pp. 77–78. Buy prerequisites first, then all their dependants.
const rows = [
  ["berserkCharge", 1, "khorne", ""],
  ["frenzy", 1, "khorne", ""],
  ["coldFury", 1, "undivided", "W 50, Frenzy"],
  ["fireInBlood", 1, "khorne", "Frenzy"],
  ["hatred", 2, "khorne", ""],
  ["focusedWrath", 1, "khorne", "Hatred"],
  ["battleRage", 2, "khorne", "Frenzy"],
  ["furiousAssault", 2, "khorne", "WS 35"],
  ["mentalRage", 2, "khorne", "Frenzy"],
  ["oneWillGoDown", 2, "khorne", "Hatred"],
  ["recklessCharge", 2, "khorne", ""],
  ["reprise", 2, "slaanesh", "A 50, Furious Assault"],
  ["ridingTheBeast", 2, "khorne", "W 40, Frenzy"],
  ["killingStrike", 2, "khorne", "WS 50"],
  ["vengeance", 2, "khorne", "Inf 40, Hatred"],
  ["woundedBeast", 2, "khorne", "Frenzy"],
  ["hammerBlow", 3, "khorne", "S 40"],
  ["overpower", 3, "khorne", "S 50"]
];
const prices = { allied: [150, 300, 400], neutral: [250, 500, 750], hostile: [400, 750, 1000] };
const enemy = { khorne: "slaanesh", slaanesh: "khorne", nurgle: "tzeentch", tzeentch: "nurgle" };

function fixture(patronage = "tzeentch") {
  return {
    documentName: "Actor", type: "character", name: "Berserker test", items: [],
    system: {
      patronage, creation: { completed: { patronage: true } },
      characteristics: Object.fromEntries(["willpower", "weaponSkill", "strength", "agility"]
        .map(key => [key, { base: 50 }])),
      infamy: { value: 40, points: 100 }, experience: { total: 25000, spent: 0, purchases: [] }
    },
    async createEmbeddedDocuments(type, docs) {
      assert.equal(type, "Item");
      this.items.push(...structuredClone(docs));
      return this.items.slice(-docs.length);
    },
    async update(changes) {
      for (const [path, value] of Object.entries(changes)) {
        const [system, experience, field] = path.split(".");
        this[system][experience][field] = value;
      }
    }
  };
}
async function rejected(actor, args, reason) {
  const before = JSON.stringify(actor);
  await assert.rejects(purchaseTalent(actor, ...args), reason);
  assert.equal(JSON.stringify(actor), before);
}

assert.equal(Object.keys(TALENTS).length, 174);
for (const patronage of ["tzeentch", "khorne", "slaanesh", "nurgle", "undivided"]) {
  const actor = fixture(patronage);
  for (const [key, tier, god, prerequisites] of rows) {
    const definition = TALENTS[key];
    assert.deepEqual([definition.tier, definition.patronage, definition.prerequisites, definition.repeatable],
      [tier, god, prerequisites, false], key);
    const relation = god === patronage && god !== "undivided" ? "allied" : enemy[patronage] === god ? "hostile" : "neutral";
    const cost = prices[relation][tier - 1];
    const spec = key === "hatred" ? "Daemons" : "";
    const result = await purchaseTalent(actor, key, spec);
    assert.deepEqual([result.tier, result.relation, result.cost, result.talent.system.tier], [tier, relation, cost, tier]);
    assert.equal(result.availableBefore - result.availableAfter, cost);
    assert.deepEqual(actor.system.experience.purchases.at(-1), {
      type: "talent", key: spec ? key + ":" + spec : key, level: tier, relation, cost, advancementPatronage: god
    });
    await rejected(actor, [key, spec], /уже приобретён/);
  }
}

const actor = fixture();
const requirementsError = /Не выполнены требования/;
for (const [key, , , labels] of rows) {
  for (const [label, dependency] of [["Frenzy", "frenzy"], ["Hatred", "hatred"], ["Furious Assault", "furiousAssault"]]) {
    if (!labels.includes(label)) continue;
    await rejected(actor, [key], requirementsError);
    assert.ok(checkTalentPrerequisites(actor, key).missing.some(r => r.key === dependency));
  }
}
for (const scope of ["broad", "narrow"]) {
  const a = fixture();
  await purchaseTalent(a, "hatred", "Orks of the Red Moon", { hatredScope: scope });
  for (const key of ["focusedWrath", "oneWillGoDown", "vengeance"]) {
    assert.equal(checkTalentPrerequisites(a, key).met, true, key);
  }
  a.system.infamy.value = 39;
  await rejected(a, ["vengeance"], requirementsError);
}
await purchaseTalent(actor, "frenzy");
await purchaseTalent(actor, "furiousAssault");
for (const [key, stat, threshold] of [
  ["coldFury", "willpower", 50], ["ridingTheBeast", "willpower", 40], ["reprise", "agility", 50],
  ["furiousAssault", "weaponSkill", 35], ["killingStrike", "weaponSkill", 50],
  ["hammerBlow", "strength", 40], ["overpower", "strength", 50]
]) {
  const characteristic = actor.system.characteristics[stat];
  characteristic.base = threshold - 1;
  assert.equal(checkTalentPrerequisites(actor, key).met, false, key);
  characteristic.base++;
  assert.equal(checkTalentPrerequisites(actor, key).met, true, key);
}
const narrow = { hatredScope: "narrow" };
await rejected(actor, ["hatred", " "], /специализацию/);
await rejected(actor, ["hatred", "*"], /специализацию/);
await rejected(actor, ["hatred", "dAeMoNs", narrow], /более узкую/);
await rejected(actor, ["hatred", "Daemons", { hatredScope: "wrong" }], /hatredScope/);
await rejected(actor, ["berserkCharge", "", narrow], /hatredScope/);
for (const [patronage, relation] of [["tzeentch", "neutral"], ["khorne", "allied"], ["slaanesh", "hostile"]]) {
  const a = fixture(patronage);
  const cost = prices[relation][0];
  const preview = getTalentPurchaseDetails(a, "hatred", narrow);
  assert.deepEqual([preview.level, preview.cost], [1, cost]);
  a.system.experience.total = cost - 1;
  await rejected(a, ["hatred", "Bloodletters", narrow], /Недостаточно опыта/);
  a.system.experience.total = cost + prices[relation][1];
  const result = await purchaseTalent(a, "hatred", " Bloodletters ", narrow);
  assert.deepEqual([result.tier, result.cost, result.talent.system.tier], [1, cost, 1]);
  await rejected(a, ["hatred", "bloodletters"], /уже приобретён/);
  await purchaseTalent(a, "hatred", "Daemons");
  assert.deepEqual(a.system.experience.purchases.map(p => [p.key, p.level, p.cost]),
    [["hatred:Bloodletters", 1, cost], ["hatred:Daemons", 2, prices[relation][1]]]);
  assert.equal(a.system.experience.total, a.system.experience.spent);
}
console.log("PASS: 18 Berserker talents, five patronages, dependencies, characteristic/Infamy thresholds, broad and narrow Hatred.");
