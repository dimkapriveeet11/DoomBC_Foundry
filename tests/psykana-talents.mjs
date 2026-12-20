import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { getBasePsyRating } from "../scripts/character/psy-rating.js";
import { getTalentPurchaseDetails, purchaseTalent as buy } from "../scripts/character/purchase-talent.js";

assert.ok(Object.keys(TALENTS).length >= 376);

function train(actor, key, advance, specialization = "") {
  const system = { key, advance, specialization };
  actor.items.push({ type: "skill", system });
  return system;
}

function power(actor, name, sustainable = false) {
  actor.items.push({ type: "psychicPower", name, flags: { doombc: { sustainable } } });
}

async function purchased(actor, key, tier, patronage, cost, request = "", specialization = request) {
  const result = await buy(actor, key, request);
  assert.deepEqual([result.tier, result.patronage, result.availableBefore - result.availableAfter], [tier, patronage, cost], key);
  assert.equal(result.talent.system.patronage, patronage);
  assert.equal(result.talent.system.specialization, specialization);
  const history = actor.system.experience.purchases.at(-1);
  assert.deepEqual([history.key, history.level, history.advancementPatronage, history.cost],
    [specialization ? `${key}:${specialization}` : key, tier, patronage, cost]);
}

const starter = fixture();
starter.system.characteristics.willpower.base = 19;
starter.system.corruption = 10;
assert.equal(getBasePsyRating(starter), 0);
await rejected(starter, ["channel"], /PR 1/);
await buy(starter, "psyRating");
assert.equal(getBasePsyRating(starter), 1);
await buy(starter, "channel");
await buy(starter, "psyRating");
assert.equal(getBasePsyRating(starter), 2);
starter.items.pop();
assert.equal(getBasePsyRating(starter), 2);
await rejected(starter, ["psyRating"], /Лимит PR: 2/);
starter.system.isChaosAligned = false;
await rejected(starter, ["psyRating"], /Лимит PR: 1/);
starter.system.startingPsyRating = Infinity;
await rejected(starter, ["psyRating"], /PR 0/);

const actor = fixture();
actor.system.experience.total = 50000;
actor.system.startingPsyRating = 9;
actor.system.characteristics.willpower.base = 70;
actor.system.corruption = 49;
const psyniscience = train(actor, "psyniscience", 19);
const warp = train(actor, "forbiddenLore", 29, "Warp");
const psykers = train(actor, "forbiddenLore", 29, "Psykers");
train(actor, "forbiddenLore", 30, "Heresy");
train(actor, "logic", 0);
power(actor, "Mind Ward", true);
power(actor, "Mind Lance");
power(actor, "Mind Cloud", true);

await rejected(actor, ["psychicLocus"], /Meditation/);
await buy(actor, "meditation");
await rejected(actor, ["psychicLocus"], /psyniscience \+20/);
psyniscience.advance++;
await rejected(actor, ["techniqueFocus"], /конкретную специализацию/);
await purchased(actor, "techniqueFocus", 1, "undivided", 250, "Mind Ward");
await rejected(actor, ["techniqueFocus", " mind ward "], /уже приобретён/);
await purchased(actor, "techniqueFocus", 1, "undivided", 250, "Mind Lance");

await rejected(actor, ["dreamingOfMind", "Mind Ward"], /Light Sleeper/);
await buy(actor, "lightSleeper");
await rejected(actor, ["dreamingOfMind", "Mind Lance"], /поддерживаемая психосила/);
await purchased(actor, "dreamingOfMind", 2, "tzeentch", 300, "mind ward", "Mind Ward");
await purchased(actor, "dreamingOfMind", 2, "tzeentch", 300, "Mind Cloud");
await rejected(actor, ["unburdened", "Unknown Power"], /Известная психосила/);
await purchased(actor, "unburdened", 2, "tzeentch", 300, "Mind Lance");
await rejected(actor, ["unburdened", "Mind Ward"], /уже приобретён/);

await rejected(actor, ["psychicSpite"], /Hatred/);
await buy(actor, "hatred", "Daemons");
await rejected(actor, ["warpConduit"], /Strong Minded/);
actor.system.characteristics.willpower.base = 29;
await rejected(actor, ["strongMinded"], /W 30/);
actor.system.characteristics.willpower.base = 70;
await purchased(actor, "strongMinded", 2, "tzeentch", 300);
await rejected(actor, ["warpWhisper"], /Warp Sense/);
await purchased(actor, "warpSense", 1, "tzeentch", 150);
await rejected(actor, ["alpha"], /Warp.*30/);
warp.advance++;
await rejected(actor, ["signaturePowers"], /Mastery/);
await rejected(actor, ["mastery", "Forbidden Lore (Psykers)"], /Psykers.*30/);
psykers.advance++;
const masteryPrice = getTalentPurchaseDetails(actor, "mastery", { specialization: "forbidden lore (psykerS)" });
assert.deepEqual([masteryPrice.advancementPatronage, masteryPrice.cost], ["tzeentch", 400]);
await purchased(actor, "mastery", 3, "tzeentch", 400, "forbidden lore (warp)", "Forbidden Lore (Warp)");
await rejected(actor, ["signaturePowers"], /Mastery/);
await purchased(actor, "mastery", 3, "nurgle", 1000, "Forbidden Lore (Heresy)");
await purchased(actor, "mastery", 3, "tzeentch", 400, "Forbidden Lore (Psykers)");
await rejected(actor, ["mastery", "forbidden lore  (psykers)"], /уже приобретён/);
await rejected(actor, ["woundInReality"], /Cor 50/);
actor.system.corruption = 50;

const ordinaryPurchases = [
  ["channel", 1, "tzeentch", 150], ["psychicLocus", 1, "tzeentch", 150],
  ["childOfTheWarp", 2, "undivided", 500], ["corpusConversion", 2, "nurgle", 750],
  ["fastWeaving", 2, "tzeentch", 300], ["psychicPrecision", 2, "tzeentch", 300],
  ["psychicSpite", 2, "undivided", 500], ["sacrifice", 2, "undivided", 500],
  ["warpConduit", 2, "tzeentch", 300], ["warpWhisper", 2, "undivided", 500],
  ["aegisOfWill", 3, "tzeentch", 400], ["alpha", 3, "undivided", 750],
  ["favouredByTheWarp", 3, "tzeentch", 400], ["fluidWeave", 3, "tzeentch", 400],
  ["innumerations", 3, "tzeentch", 400], ["psychicResurgence", 3, "tzeentch", 400],
  ["psychicVampire", 3, "slaanesh", 750], ["restraint", 3, "tzeentch", 400],
  ["signaturePowers", 3, "undivided", 750], ["warpLock", 3, "tzeentch", 400],
  ["woundInReality", 3, "tzeentch", 400]
];
for (const [key, tier, patronage, cost] of ordinaryPurchases) {
  await purchased(actor, key, tier, patronage, cost);
  await rejected(actor, [key], /уже приобретён/);
}
actor.system.startingPsyRating = 14;
await purchased(actor, "psyRating", 3, "undivided", 750);
assert.equal(getBasePsyRating(actor), 15);
await rejected(actor, ["psyRating"], /Лимит PR: 15/);

console.log("PASS: Psykana catalog, PR advancements and limits, lore and power specializations, dependencies and XP.");
