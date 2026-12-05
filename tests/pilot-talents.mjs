import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { purchaseTalent as buy } from "../scripts/character/purchase-talent.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";

assert.equal(Object.keys(TALENTS).length, 287);
const skill = (key, advance) => ({ type: "skill", system: { key, advance } });
for (const trained of ["operateSurface", "operateAeronautica", "operateVoidship"]) {
  const actor = fixture();
  actor.items.push(skill("command", 0), skill("dodge", 10));
  await buy(actor, "technicalKnock");
  await rejected(actor, ["pedalToMetal"], /Не выполнены требования/);
  const operate = skill(trained, 0);
  actor.items.push(operate);
  for (const [key, minimum] of [
    ["pedalToMetal", 0], ["pushTheLimit", 0], ["aceOperator", 10], ["rollWithIt", 10],
    ["jink", 20], ["holdHarder", 20], ["tankAce", 30]
  ]) {
    if (minimum > 0) {
      operate.system.advance = minimum - 1;
      assert.equal(check(actor, key).met, false, key);
    }
    operate.system.advance = minimum;
    assert.equal(check(actor, key).met, true, key);
  }
  operate.system.advance = 9;
  assert.equal(check(actor, "dive").met, false);
  operate.system.advance = 10;
  assert.equal(check(actor, "dive").met, trained === "operateAeronautica");
}

const actor = fixture("tzeentch");
actor.items.push(skill("operateAeronautica", 30));
await rejected(actor, ["pushTheLimit"], /Technical Knock/);
await rejected(actor, ["rollWithIt"], /dodge/);
await rejected(actor, ["tankAce", "Chimera"], /command/);
const command = skill("command", 0);
actor.items.push(command, skill("dodge", 10));
assert.equal(check(actor, "tankAce").met, true);
await rejected(actor, ["tankCommander"], /command/);
command.system.advance = 10;
await buy(actor, "technicalKnock");
for (const [key, stat, min] of [
  ["pedalToMetal","perception",40], ["putThatOut","agility",35], ["screechingSteel","strength",45],
  ["hotshotPilot","agility",40], ["senseOfBalance","perception",40], ["tankAce","intelligence",40]
]) {
  actor.system.characteristics[stat].base = min - 1;
  assert.equal(check(actor, key).met, false);
  actor.system.characteristics[stat].base = min;
  assert.equal(check(actor, key).met, true);
}
await rejected(actor, ["tankAce"], /специализац/);
const rows = [
  ["pedalToMetal",1,"slaanesh",250], ["pushTheLimit",1,"undivided",250],
  ["putThatOut",1,"nurgle",400], ["screechingSteel",1,"nurgle",400],
  ["aceOperator",2,"slaanesh",500], ["dive",2,"slaanesh",500], ["hotshotPilot",2,"undivided",500],
  ["jink",2,"slaanesh",500], ["rollWithIt",2,"undivided",500], ["senseOfBalance",2,"nurgle",750],
  ["holdHarder",3,"undivided",750], ["tankAce",3,"tzeentch",400,"Chimera"],
  ["tankAce",3,"tzeentch",400,"Leman Russ"], ["tankCommander",3,"undivided",750]
];
for (const [key, tier, god, cost, specialization = ""] of rows) {
  const result = await buy(actor, key, specialization);
  assert.deepEqual([result.tier, result.patronage, result.availableBefore - result.availableAfter], [tier, god, cost]);
  const history = actor.system.experience.purchases.at(-1);
  assert.deepEqual([history.key, history.level, history.cost], [specialization ? key + ":" + specialization : key, tier, cost]);
  await rejected(actor, [key, specialization.toLowerCase()], /уже приобретён/);
}
console.log("PASS: 13 Pilot talents, three Operate branches, Aeronautica, command, chassis, XP and history.");
