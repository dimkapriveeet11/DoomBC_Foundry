import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { purchaseSkillAdvancement } from "../scripts/character/purchase-skill-advancement.js";
import { getTalentPurchaseDetails, purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";

assert.ok(Object.keys(TALENTS).length >= 330);
assert.equal(TALENTS.minionOfChaos.specializations.length, 23);

function owner(patronage = "tzeentch") {
  const actor = fixture(patronage);
  actor.system.characteristics.fellowship = { base: 50 };
  const createItems = actor.createEmbeddedDocuments.bind(actor);
  let nextId = 0;
  actor.createEmbeddedDocuments = async (...args) => {
    const items = await createItems(...args);
    for (const item of items) item.id = `item-${++nextId}`;
    return items;
  };
  return actor;
}

function train(actor, key, advance, specialization = "") {
  const system = { key, advance, specialization };
  actor.items.push({ type: "skill", system });
  return system;
}

async function purchase(actor, key, tier, cost, specialization = "") {
  const result = await buy(actor, key, specialization);
  assert.deepEqual([result.tier, result.availableBefore - result.availableAfter], [tier, cost], key);
  assert.deepEqual([result.talent.system.key, result.talent.system.tier, result.talent.system.specialization],
    [key, tier, specialization]);
  const history = actor.system.experience.purchases.at(-1);
  assert.deepEqual([history.key, history.level, history.cost],
    [specialization ? `${key}:${specialization}` : key, tier, cost]);
  return result.talent;
}

const actor = owner();
await rejected(actor, ["belovedLeader"], /charm/);
await purchaseSkillAdvancement(actor, "charm");
actor.system.characteristics.fellowship.base = 39;
await rejected(actor, ["belovedLeader"], /F 40/);
actor.system.characteristics.fellowship.base = 40;
await purchase(actor, "belovedLeader", 1, 250);
actor.system.characteristics.fellowship.base = 34;
await rejected(actor, ["unholyDevotion"], /F 35/);
actor.system.characteristics.fellowship.base = 35;
await purchase(actor, "unholyDevotion", 3, 750);
await rejected(actor, ["betrayer"], /Cold Hearted/);
await buy(actor, "coldHearted");
await rejected(actor, ["betrayer"], /intimidate/);
await purchaseSkillAdvancement(actor, "intimidate");
await purchase(actor, "betrayer", 2, 500);
actor.system.infamy.value = 34;
await rejected(actor, ["tyrant"], /Inf 35/);
actor.system.infamy.value = 35;
await purchase(actor, "tyrant", 2, 500);
actor.system.characteristics.fellowship.base = 40;
actor.system.infamy.value = 59;
await rejected(actor, ["lordOfChaos"], /Inf 60/);
actor.system.infamy.value = 60;
await rejected(actor, ["lordOfChaos"], /Air of Authority/);
await buy(actor, "airOfAuthority");
await purchase(actor, "lordOfChaos", 3, 750);

await rejected(actor, ["cannonFodder", "missing-id"], /собственного миньона/);
await purchaseSkillAdvancement(actor, "command");
const first = await purchase(actor, "minionOfChaos", 1, 250, "Human (Lesser)");
const second = await purchase(actor, "minionOfChaos", 1, 250, "Human (Lesser)");
actor.system.infamy.value = 49;
await rejected(actor, ["cannonFodder", first.id], /Inf 50/);
actor.system.infamy.value = 50;
await purchase(actor, "cannonFodder", 1, 250, first.id);
await rejected(actor, ["cannonFodder", first.id], /уже приобретён/);
await purchase(actor, "cannonFodder", 1, 250, second.id);
assert.equal(actor.items.filter(item => item.system.key === "minionOfChaos").length, 2);

const groups = [
  ["Human", "fellowship", "command", ""],
  ["Beast", "perception", "survival", ""],
  ["Machine", "intelligence", "techUse", ""],
  ["Daemon", "willpower", "forbiddenLore", "Daemons"],
  ["Thrall-Wyrd", "willpower", "forbiddenLore", "Psykers"]
];
const ranks = [
  ["Lesser", 1, 35, 0, 0],
  ["Ordinary", 2, 45, 10, 30],
  ["Greater", 3, 50, 20, 50],
  ["Superior", 3, 55, 30, 60],
  ["Horde", 3, 50, 20, 45]
];
for (const [group, characteristic, skill, specialization] of groups) {
  const supported = group === "Thrall-Wyrd" ? ranks.slice(0, 3) : ranks;
  for (const [rank, tier, minimum, advance, infamy] of supported) {
    const candidate = owner("undivided");
    const choice = `${group} (${rank})`;
    const level = candidate.system.characteristics[characteristic];
    level.base = minimum - 1;
    candidate.system.infamy.value = infamy;
    await rejected(candidate, ["minionOfChaos", choice], /Не выполнены требования/);
    level.base = minimum;
    await rejected(candidate, ["minionOfChaos", choice], /Не выполнены требования/);
    const trained = train(candidate, skill, advance, specialization);
    if (advance > 0) {
      trained.advance--;
      await rejected(candidate, ["minionOfChaos", choice], /Не выполнены требования/);
      trained.advance++;
    }
    if (infamy > 0) {
      candidate.system.infamy.value--;
      await rejected(candidate, ["minionOfChaos", choice], new RegExp(`Inf ${infamy}`));
      candidate.system.infamy.value++;
    }
    const cost = [0, 250, 500, 750][tier];
    const preview = getTalentPurchaseDetails(candidate, "minionOfChaos", { specialization: choice.toLowerCase() });
    assert.deepEqual([preview.level, preview.cost], [tier, cost]);
    const item = await purchase(candidate, "minionOfChaos", tier, cost, choice);
    assert.deepEqual(item.system.requirements.map(rule => rule.key),
      infamy ? [characteristic, skill, "infamy"] : [characteristic, skill]);
  }
}

const lore = owner();
train(lore, "forbiddenLore", 30, "Daemons");
await rejected(lore, ["minionOfChaos", "Thrall-Wyrd (Lesser)"], /Psykers/);
train(lore, "forbiddenLore", 0, "Psykers");
await purchase(lore, "minionOfChaos", 1, 250, "Thrall-Wyrd (Lesser)");

const roster = owner();
roster.system.characteristics.perception.base = 60;
roster.system.characteristics.fellowship.base = 39;
roster.system.infamy.value = 60;
train(roster, "survival", 30);
train(roster, "command", 30);
for (let count = 0; count < 3; count++) await buy(roster, "minionOfChaos", "Beast (Lesser)");
await rejected(roster, ["minionOfChaos", "Human (Lesser)"], /Лимит миньонов: 3/);
roster.system.characteristics.fellowship.base = 40;
await buy(roster, "minionOfChaos", "Human (Lesser)");
await rejected(roster, ["minionOfChaos", "Beast (Lesser)"], /Лимит миньонов: 4/);
roster.system.characteristics.fellowship.base = 50;
await buy(roster, "airOfAuthority");
await buy(roster, "lordOfChaos");
await buy(roster, "minionOfChaos", "Beast (Superior)");
roster.system.characteristics.intelligence.base = 60;
train(roster, "techUse", 30);
await rejected(roster, ["minionOfChaos", "Machine (Superior)"], /один превосходящий/);
await buy(roster, "minionOfChaos", "Machine (Horde)");
assert.equal(check(roster, "minionOfChaos", "Beast (Lesser)").requirements.find(rule => rule.type === "minionLimit").required, 7);
roster.system.isMinion = true;
await rejected(roster, ["minionOfChaos", "Beast (Lesser)"], /Миньоны не могут/);
assert.equal(check(roster, "minionOfChaos").met, false);
await rejected(roster, ["minionOfChaos", "Thrall-Wyrd (Horde)"], /Недопустимая специализация/);
assert.throws(() => getTalentPurchaseDetails(roster, "minionOfChaos"), /необходимо выбрать специализацию/);

console.log("PASS: seven Minion talents, 23 variants, prices, roster limits, distinct targets and dependent purchases.");
