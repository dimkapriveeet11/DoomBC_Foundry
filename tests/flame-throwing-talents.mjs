import assert from "node:assert/strict";
import { fixture, rejected } from "./helpers/talent-actor.mjs";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { checkTalentPrerequisites as check } from "../scripts/character/talent-prerequisites.js";
import { purchaseTalent as buy } from "../scripts/character/purchase-talent.js";

assert.equal(Object.keys(TALENTS).length, 221);
const expected = [
  ["fireDance", 1, "tzeentch"], ["fireMaze", 1, "tzeentch"], ["friendlyFire", 1, "undivided"],
  ["pyromaniac", 2, "khorne"], ["sprayer", 2, "undivided"], ["torrent", 3, "tzeentch"],
  ["clobber", 1, "khorne"], ["grenadeCooking", 1, "nurgle"], ["volleyThrow", 1, "slaanesh"],
  ["grenadier", 2, "nurgle"], ["balearic", 3, "undivided"], ["runningThrow", 3, "slaanesh"]
];
const skill = (key, advance) => ({ type: "skill", system: { key, advance } });
const flameKeys = ["fireDance", "fireMaze", "pyromaniac", "torrent"];
const human = fixture();
await buy(human, "weaponTraining", "Las");
for (const key of flameKeys) await rejected(human, [key], /Flame/);
await buy(human, "weaponTraining", "flame");
await rejected(human, ["weaponTraining", "FLAME"], /уже приобретён/);
await rejected(human, ["weaponTraining", "Invalid"], /специализац/);
await rejected(human, ["torrent"], /techUse/);
await rejected(human, ["volleyThrow"], /Quick Draw/);
await rejected(human, ["grenadeCooking"], /logic/);
human.items.push(skill("techUse", 0), skill("logic", 0), skill("athletics", 0), skill("acrobatics", 10));
assert.equal(check(human, "clobber").met, true);
await rejected(human, ["balearic"], /athletics/);
await rejected(human, ["runningThrow"], /acrobatics/);
human.items.find(i => i.system.key === "athletics").system.advance = 10;
human.items.find(i => i.system.key === "acrobatics").system.advance = 20;
human.items.push({ type: "talent", system: { key: "quickDraw" } });
for (const [key, tier, god] of expected) {
  const cost = ({ tzeentch: [150,300,400], nurgle: [400,750,1000] })[god]?.[tier-1] ?? [250,500,750][tier-1];
  const result = await buy(human, key);
  assert.deepEqual([result.tier, result.patronage, result.cost], [tier, god, cost]);
  assert.equal(result.availableBefore - result.availableAfter, cost);
  await rejected(human, [key], /уже приобретён/);
}
const marine = fixture();
await rejected(marine, ["legionWeaponTraining"], /Космодесантник/);
marine.items.push({ type: "race", name: "Астартес", system: { isSpaceMarine: false } });
await rejected(marine, ["legionWeaponTraining"], /Космодесантник/);
marine.items[0].system.isSpaceMarine = null;
await buy(marine, "legionWeaponTraining");
marine.items.push(skill("techUse", 0));
for (const key of flameKeys) await buy(marine, key);
assert.equal(marine.items.some(i => i.system.key === "weaponTraining"), false);
console.log("PASS: flame and throwing talents, training specializations, race and Legion equivalence, skill thresholds and purchases.");
