import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";
import { purchaseTalent as buy } from "../scripts/character/purchase-talent.js";

const groups = [
  [1, "undivided", ["fanning", "needlestorm", "plasmaExpertise", "weaponTech"]],
  [1, "tzeentch", ["galvanicResonance", "litanyOfCleaning", "meltdown", "shocker", "sparks", "wallop", "welder"]],
  [1, "nurgle", ["irradiate"]],
  [2, "undivided", ["fieldAssembly", "plasmaMastery", "tandem"]],
  [2, "tzeentch", ["igniter", "lensTuning"]],
  [3, "nurgle", ["bolterDrill", "batpackDump"]]
];
const actor = fixture();
const addSkill = (key, advance, specialization = "") => {
  const system = { key, advance, specialization };
  actor.items.push({ type: "skill", system });
  return system;
};
assert.ok(Object.keys(TALENTS).length >= 241);
await rejected(actor, ["exoticWeaponTraining"], /специализац/);
const training = await buy(actor, "exoticWeaponTraining", "Arc");
assert.deepEqual([training.cost, training.tier, training.relation], [500, 2, "neutral"]);
await rejected(actor, ["exoticWeaponTraining", "arc"], /уже приобретён/);
await rejected(actor, ["needlestorm"], /Flechette.*Needle/);
await rejected(actor, ["plasmaMastery"], /Plasma Expertise/);
await rejected(actor, ["wallop"], /Solid Projectile/);
await buy(actor, "weaponTraining", "Las");
await rejected(actor, ["meltdown"], /techUse/);
const tech = addSkill("techUse", 0);
assert.equal(check(actor, "meltdown").met, true);
await rejected(actor, ["weaponTech"], /techUse/);
tech.advance = 10;
addSkill("trade", 30, "Chymist");
await rejected(actor, ["tandem"], /Weaponsmith/);
const smith = addSkill("trade", 0, "Weaponsmith");
await rejected(actor, ["fieldAssembly"], /Rapid Reload/);
actor.items.push({ type: "talent", system: { key: "rapidReload" } });
assert.equal(check(actor, "fieldAssembly").met, true);
await rejected(actor, ["tandem"], /Weaponsmith/);
smith.advance = 10;
for (const spec of ["Rad", "Galvanic", "Needle", "Phosphor"]) await buy(actor, "exoticWeaponTraining", spec);
assert.equal(check(actor, "needlestorm").met, true);
const alternate = fixture();
alternate.items.push({ type: "talent", system: { key: "legionWeaponTraining" } });
await rejected(alternate, ["needlestorm"], /Flechette.*Needle/);
assert.equal(check(alternate, "wallop").met, true);
await buy(alternate, "exoticWeaponTraining", "Flechette");
assert.equal(check(alternate, "needlestorm").met, true);
for (const spec of ["Plasma", "Melta", "Bolt", "Solid Projectile"]) await buy(actor, "weaponTraining", spec);
for (const [tier, god, keys] of groups) {
  for (const key of keys) {
    const spec = key === "litanyOfCleaning" ? "Las" : "";
    const cost = { tzeentch: [150,300,400], nurgle: [400,750,1000], undivided: [250,500,750] }[god][tier-1];
    const result = await buy(actor, key, spec);
    assert.deepEqual([result.tier, result.patronage, result.cost], [tier, god, cost], key);
    const history = actor.system.experience.purchases.at(-1);
    assert.deepEqual([history.key, history.level, history.cost], [spec ? key + ":" + spec : key, tier, cost]);
    assert.equal(result.availableBefore - result.availableAfter, cost);
    await rejected(actor, [key, spec], /уже приобретён/);
  }
}
for (const invalid of ["Plasma", "Exotic", "Exotic ()", "Exotic (*)"]) {
  await rejected(actor, ["litanyOfCleaning", invalid], /специализац/);
}
await buy(actor, "litanyOfCleaning", "Exotic (Rad)");
await buy(actor, "litanyOfCleaning", "Exotic (Arc)");
await rejected(actor, ["litanyOfCleaning", " exotic( rad ) "], /уже приобретён/);
assert.equal(actor.system.experience.purchases.at(-1).key, "litanyOfCleaning:Exotic (Arc)");
const imported = fixture();
imported.items.push(
  { type: "skill", system: { key: "techUse", advance: 0 } },
  { type: "talent", system: { key: "litanyOfCleaning", tier: 1, specialization: "exotic(  rAd )" } }
);
await rejected(imported, ["litanyOfCleaning", "Exotic (Rad)"], /уже приобретён/);
const separateLitany = await buy(imported, "litanyOfCleaning", " Exotic( arc ) ");
assert.equal(separateLitany.talent.system.specialization, "Exotic (arc)");
assert.equal(imported.system.experience.purchases.length, 1);

console.log("PASS: 19 gunsmith talents and Exotic Weapon Training, alternatives, specialization identity, XP and history.");
