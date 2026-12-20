import assert from "node:assert/strict";
import { applyRace } from "../scripts/character/apply-race.js";
import { applyArchetype } from "../scripts/character/apply-archetype.js";
import { applySubrace } from "../scripts/character/apply-subrace.js";
import { setCharacteristicMethod } from "../scripts/character/set-characteristic-method.js";
import { setPointBuyValue } from "../scripts/character/set-point-buy-value.js";
import { setStartingExperience } from "../scripts/character/set-starting-experience.js";
import { generateCharacteristics } from "../scripts/character/generate-characteristics.js";
import { selectGenerationSet } from "../scripts/character/select-generation-set.js";
import { assignGenerationResult } from "../scripts/character/assign-generation-result.js";
import { confirmGenerationAssignments } from "../scripts/character/confirm-generation-assignments.js";
import { confirmPointBuy } from "../scripts/character/confirm-point-buy.js";
import { getStartingResourceDetails } from "../scripts/character/starting-resources.js";
import { applyCharacteristicShift } from "../scripts/character/apply-characteristic-shift.js";
import { skipSubrace } from "../scripts/character/skip-subrace.js";
import { selectAspiration } from "../scripts/character/select-aspiration.js";
import { confirmAspirations } from "../scripts/character/confirm-aspirations.js";
import { setPatronage } from "../scripts/character/set-patronage.js";
import { setPatronageStereotype } from "../scripts/character/set-patronage-stereotype.js";
import { changePatronage, getPatronageChangeDetails } from "../scripts/character/change-patronage.js";
import { changeAptitude, setAptitudes } from "../scripts/character/set-aptitudes.js";
import { getAdvancementCost, getCharacteristicAdvancementCost } from "../scripts/character/advancement-costs.js";
import { getAvailableExperience, purchaseCharacteristicAdvancement } from "../scripts/character/purchase-characteristic-advancement.js";
import { purchaseSkillAdvancement } from "../scripts/character/purchase-skill-advancement.js";
import { getTalentPurchaseDetails, purchaseTalent } from "../scripts/character/purchase-talent.js";
import { getBasePsyRating } from "../scripts/character/psy-rating.js";
import { getFlyerRating } from "../scripts/character/flyer.js";
import { getNagaInfamyRewards, preUpdateNaga, selectNagaInfamyReward } from "../scripts/character/naga-infamy.js";
import { getMaxInfamyPoints, preUpdatePariah } from "../scripts/character/infamy-points.js";
import { checkTalentPrerequisites } from "../scripts/character/talent-prerequisites.js";
import { getStartingAbilities, confirmStartingAbilities } from "../scripts/character/starting-abilities.js";
import {
  getStartingEquipment, planStartingEquipment, confirmStartingEquipment
} from "../scripts/character/starting-equipment.js";
import { DOOMBC } from "../scripts/core/config.js";
import { listCoreArchetypes, listCoreRaces } from "../scripts/data/core-character-profiles.js";
import { getCoreSubraceSource, listCoreSubraces } from "../scripts/data/core-subraces.js";
import { listSpliceAdaptations } from "../scripts/data/splice-adaptations.js";
import { getMentalDisorder } from "../scripts/data/mental-disorders.js";
import { combineAdvancementRelations, getAptitudePair, listAptitudes } from "../scripts/data/aptitudes.js";
import { SKILLS } from "../scripts/data/skill-catalog.js";
import { TALENTS } from "../scripts/data/talent-catalog.js";

globalThis.Roll = class {
  constructor(formula) {
    if (formula === "1d5") this.total = 4;
    else if (formula === "1d100") this.total = 100;
    else if (formula === "2d10") this.total = 11;
    else {
      assert.match(formula, /^(7|8|9|10|11|12|15|16|17)\+1d5$/);
      this.total = Number.parseInt(formula, 10) + 3;
    }
  }
  async evaluate() { return this; }
};

function update(changes) {
  for (const [path, value] of Object.entries(changes)) {
    const keys = path.split(".");
    const last = keys.pop();
    const parent = keys.reduce((object, key) => object[key] ??= {}, this);
    parent[last] = structuredClone(value);
  }
}

function character(name) {
  const keys = Object.keys(DOOMBC.characteristics).filter(key => key !== "infamy");
  let nextItem = 0;
  return {
    name, documentName: "Actor", type: "character", flags: {}, items: [],
    system: {
      characteristics: Object.fromEntries(keys.map(key => [key, { base: 0, modifier: 0 }])),
      creation: { step: "race", active: true, completed: {} },
      experience: { total: 3750, spent: 0, purchases: [] }
    },
    async update(changes) { update.call(this, changes); },
    async createEmbeddedDocuments(type, documents) {
      assert.equal(type, "Item");
      const created = documents.map(source => ({
        ...structuredClone(source), id: `item-${++nextItem}`, documentName: "Item",
        async update(changes) { update.call(this, changes); }
      }));
      this.items.push(...created);
      return created;
    },
    async deleteEmbeddedDocuments(type, ids) {
      assert.equal(type, "Item");
      this.items = this.items.filter(item => !ids.includes(item.id));
    },
    async updateEmbeddedDocuments(type, documents) {
      assert.equal(type, "Item");
      for (const { _id, ...changes } of documents) await this.items.find(item => item.id === _id).update(changes);
    }
  };
}

async function reachSubrace(actor, race) {
  await applyRace(actor, race);
  await setCharacteristicMethod(actor, "pointBuy");
  assert.equal(actor.system.creation.pointBuy.budget, race === "human" ? 111 : 107);
  await confirmPointBuy(actor);
  if (race === "human") {
    await applyCharacteristicShift(actor, "agility", "strength");
    await applyCharacteristicShift(actor, "perception", "fellowship");
  }
}

async function reachArchetype(actor, race) {
  await reachSubrace(actor, race);
  await skipSubrace(actor);
}

async function completeExampleAspirations(actor) {
  for (const category of ["pride", "disgrace", "motivation"]) await selectAspiration(actor, category, 1);
  await confirmAspirations(actor);
}

async function reachAbilities(actor) {
  await completeExampleAspirations(actor);
  await setPatronage(actor, "undivided");
}

const itemAt = (items, slot) => items.find(item => item.flags?.doombc?.startingEquipmentSlot === slot);
const equipmentAt = (items, slot) => itemAt(items, slot).flags.doombc.equipment;
const skill = (actor, key, specialization = "") => actor.items.find(item => item.type === "skill" &&
  item.system.key === key && item.system.specialization === specialization);

assert.deepEqual(listCoreRaces().map(race => race.key),
  ["human", "spaceMarine", "ogryn", "ratling", "squat", "beastman", "harpy", "naga", "splice", "replicant", "yigori"]);
assert.deepEqual(listCoreArchetypes().map(({ key, race }) => [key, race]), [
  ["apothecary", "spaceMarine"], ["renegade", "human"], ["chosen", "spaceMarine"], ["pirate", "human"],
  ["champion", "spaceMarine"], ["savage", "human"], ["executioner", "spaceMarine"], ["noble", "human"],
  ["havoc", "spaceMarine"], ["raptor", "spaceMarine"], ["seeker", "spaceMarine"], ["outcast", "spaceMarine"],
  ["techmarine", "spaceMarine"], ["sorcerer", "spaceMarine"], ["witch", "human"], ["fugitivePsyker", "human"],
  ["numen", "human"], ["apostate", "human"], ["heresiarch", "human"], ["skitarii", "human"], ["heretek", "human"]
]);

const human = character("Renegade test");
await assert.rejects(applyRace(human, "toString"), /не найден/);
await reachArchetype(human, "human");
assert.equal(human.system.characteristics.weaponSkill.base, 25);
assert.equal(human.items.find(item => item.type === "race").system.bonusRolls, 3);
await assert.rejects(applyArchetype(human, "apothecary"), /недоступен/);
assert.equal(human.items.length, 1);

const originalUpdate = human.update;
human.update = async () => { throw new Error("Cannot finish archetype update"); };
await assert.rejects(applyArchetype(human, "renegade"), /Cannot finish/);
assert.equal(human.items.length, 1);
assert.equal(human.system.creation.step, "archetype");
human.update = originalUpdate;
const selecting = applyArchetype(human, "renegade");
await assert.rejects(applyArchetype(human, "renegade"), /Дождитесь/);
await selecting;
assert.equal(human.system.characteristics.weaponSkill.modifier, 2);
assert.equal(human.system.characteristics.ballisticSkill.modifier, 5);
assert.deepEqual(human.system.wounds, { max: 13, value: 13 });

await reachAbilities(human);
const selections = {
  commonLore: ["War", "Imperium", "Imperial Guard", "Underworld"], trade: "Engineer",
  commandOrIntimidate: "command", survivalOrStealth: "stealth", techUseOrMedicae: "medicae",
  defenseTraining: "parry", weaponTraining: ["Bolt", "Las", "Melta", "Plasma", "Chain", "Solid Projectile"],
  catfallOrCombatSense: "combatSense", firearmTalent: "chamberIn", precisionTalent: "marksman",
  meleeTalent: "doubleTeam", twoWeaponOrHipShooting: "ranged", chargeOrCover: "bayonetCharge",
  aimTalent: "trackingAim", adroit: "ballisticSkill"
};
const abilityChoices = getStartingAbilities(human).choices;
assert.equal(abilityChoices.find(choice => choice.key === "weaponTraining").count, 6);
assert.equal(abilityChoices.find(choice => choice.key === "adroit").options.length, 9);
await assert.rejects(confirmStartingAbilities(human, { ...selections, adroit: "infamy" }), /недоступно/);
await assert.rejects(confirmStartingAbilities(human, {
  ...selections, weaponTraining: ["Bolt", "bolt", "Melta", "Plasma", "Chain", "Solid Projectile"]
}), /6 разных специализаций/);
await confirmStartingAbilities(human, selections);
assert.equal(skill(human, "commonLore", "War").system.advance, 10);
assert.equal(skill(human, "parry").system.advance, 10);
assert.equal(skill(human, "dodge").system.advance, 0);
assert.equal(human.items.filter(item => item.system?.key === "weaponTraining").length, 6);
assert.equal(human.items.find(item => item.system?.key === "twoWeaponWielder").system.specialization, "Ranged");
assert.equal(human.items.find(item => item.flags?.doombc?.traitKey === "adroit").flags.doombc.traitSpecialization,
  "ballisticSkill");

const humanGear = ["chrono", "dataslate", "medkit", "auspex", "combiTool"].map((key, index) => ({
  uuid: `core:${key}`, quality: ["common", "common", "good", "good", "best"][index]
}));
const renegadeGear = {
  primary: "lasgun", secondary: "auxiliaryGrenadeLauncher", sidearm: "boltPistol",
  melee: [{ uuid: "core:chainsword" }],
  weaponMods: ["redDot", "silencer", "customGrip", "reinforced", "extendedMagazine", "backpackFeed"]
    .map(key => ({ uuid: `core:${key}` })),
  armor: "xenoMesh",
  armorMods: ["spikes", "thermal", "insulated", "reflective"].map(key => ({ uuid: `core:${key}` })),
  utility: "rebreather", support: "medkit"
};
const kit = getStartingEquipment(human).archetypeGear;
assert.ok(kit.choices.melee.suggestions.some(({ uuid }) => uuid === "core:powerSword"));
assert.equal(kit.choices.weaponMods.count, 6);
await assert.rejects(planStartingEquipment(human, { humanGear }), /Основное оружие/);
await assert.rejects(planStartingEquipment(human, {
  humanGear, archetypeGear: { ...renegadeGear, melee: [{ uuid: "core:legionChainsword" }] }
}), /не подходит/);
await assert.rejects(planStartingEquipment(human, {
  humanGear, archetypeGear: { ...renegadeGear, weaponMods: [{ uuid: "core:redDot", quantity: 5 }] }
}), /6 шт/);
await assert.rejects(planStartingEquipment(human, {
  humanGear, archetypeGear: { ...renegadeGear, weaponMods: [{ uuid: "core:spikes", quantity: 6 }] }
}), /не подходит/);
const renegadePlan = await planStartingEquipment(human, { humanGear, archetypeGear: renegadeGear });
assert.equal(renegadePlan.cost, 0);
assert.equal(renegadePlan.budget, 2);
assert.equal(equipmentAt(renegadePlan.items, "archetype:primary:1").quality, "best");
assert.equal(equipmentAt(renegadePlan.items, "archetype:melee:1").quality, "good");
assert.equal(itemAt(renegadePlan.items, "archetype:armor:2").name, "Chameleoline Cloak");
assert.equal(equipmentAt(renegadePlan.items, "ammo:archetype:primary:1").quantity, 240);
assert.equal(equipmentAt(renegadePlan.items, "ammo:archetype:secondary:1").quantity, 20);
await confirmStartingEquipment(human, { humanGear, archetypeGear: renegadeGear });
assert.equal(human.system.creation.step, "complete");
assert.equal(human.system.experience.spent, 0);

const rolledOgryn = character("Rolled Ogryn test");
await applyRace(rolledOgryn, "ogryn");
await setCharacteristicMethod(rolledOgryn, "generation");
const ogrynRolls = await generateCharacteristics(rolledOgryn);
assert.equal(ogrynRolls.rollCount, 10);
assert.equal(ogrynRolls.setA.length, 10);
assert.equal(ogrynRolls.setB.length, 10);

const ogryn = character("Ogryn test");
await applyRace(ogryn, "ogryn");
assert.deepEqual(Object.values(ogryn.system.characteristics).map(({ base }) => base), [25, 25, 40, 45, 15, 10, 25, 25, 20]);
assert.equal(ogryn.system.infamy.value, 14);
assert.equal(ogryn.system.corruption, 0);
await setCharacteristicMethod(ogryn, "pointBuy");
assert.equal(ogryn.system.creation.pointBuy.budget, 104);
await confirmPointBuy(ogryn);
assert.equal(ogryn.system.infamy.value, 16);
assert.equal(ogryn.system.creation.shifts.available, 1);
await applyCharacteristicShift(ogryn, "agility", "strength");
assert.equal(ogryn.system.characteristics.agility.shift, 5);
assert.equal(ogryn.system.characteristics.strength.shift, -5);
await skipSubrace(ogryn);
assert.deepEqual(listCoreArchetypes("ogryn").map(({ key }) => key), ["renegade", "pirate", "savage"]);
for (const key of ["apothecary", "noble", "witch", "numen"]) await assert.rejects(applyArchetype(ogryn, key), /недоступен/);
await applyArchetype(ogryn, "renegade");
assert.deepEqual(ogryn.system.wounds, { max: 28, value: 28 });
await reachAbilities(ogryn);
const ogrynAbilityChoices = getStartingAbilities(ogryn).choices;
assert.ok(!ogrynAbilityChoices.some(({ key }) => key === "commonLore" || key === "trade"));
const { commonLore, trade, ...ogrynAbilities } = selections;
await assert.rejects(confirmStartingAbilities(ogryn, selections), /только доступные выборы/);
await confirmStartingAbilities(ogryn, ogrynAbilities);
assert.ok(skill(ogryn, "athletics"));
assert.ok(skill(ogryn, "linguistics", "Low Gothic"));
for (const talent of ["bulgingBiceps", "hardy", "ironJaw", "unarmedWarrior"]) {
  assert.ok(ogryn.items.some(item => item.system?.key === talent));
}
assert.deepEqual(ogryn.items.filter(item => item.system?.key === "resistance").map(item => item.system.specialization), ["Cold", "Heat"]);
const ogrynTraits = new Map(ogryn.items.filter(item => item.type === "trait")
  .map(item => [item.flags.doombc.traitKey, item.flags.doombc.traitRating]));
for (const trait of ["fanatic", "brutePhysiology", "boneHead"]) assert.ok(ogrynTraits.has(trait));
assert.equal(ogrynTraits.get("size"), 1);
assert.equal(ogrynTraits.get("unnaturalStrength"), 6);
assert.equal(ogrynTraits.get("unnaturalToughness"), 6);
assert.ok(!ogrynTraits.has("fastLearner"));

const ogrynGear = humanGear.slice(0, 3);
const ogrynGearOptions = getStartingEquipment(ogryn);
assert.equal(ogrynGearOptions.raceKit, "ogryn");
assert.deepEqual(ogrynGearOptions.ogrynGear.qualities, ["common", "common", "good"]);
assert.ok(ogrynGearOptions.ogrynGear.suggestions.some(({ uuid }) => uuid === "core:combiTool"));
const ogrynGearSelection = { ogrynGear, archetypeGear: renegadeGear };
await assert.rejects(planStartingEquipment(ogryn, { humanGear, archetypeGear: renegadeGear }), /только доступные выборы/);
await assert.rejects(planStartingEquipment(ogryn, { ...ogrynGearSelection, ogrynGear: ogrynGear.slice(1) }), /три предмета/);
await assert.rejects(planStartingEquipment(ogryn, {
  ...ogrynGearSelection, ogrynGear: [...ogrynGear.slice(0, 2), { uuid: "core:medkit", quality: "best" }]
}), /один Good/);
await assert.rejects(planStartingEquipment(ogryn, {
  ...ogrynGearSelection, ogrynGear: [...ogrynGear.slice(0, 2), { uuid: "core:autopistol", quality: "good" }]
}), /не подходит/);
await assert.rejects(planStartingEquipment(ogryn, {
  ...ogrynGearSelection, ogrynGear: [...ogrynGear.slice(0, 2), { uuid: "core:hololith", quality: "good" }]
}), /не подходит/);
const ogrynPlan = await planStartingEquipment(ogryn, ogrynGearSelection);
assert.equal(ogrynPlan.cost, 0);
assert.equal(ogrynPlan.remaining, ogrynPlan.budget);
assert.equal(itemAt(ogrynPlan.items, "voxBead"), undefined);
assert.equal(equipmentAt(ogrynPlan.items, "raceGear3").quality, "good");
for (const slot of ["raceGear1", "raceGear2", "raceGear3", "archetype:armor:1", "archetype:utility:1"]) {
  assert.equal(equipmentAt(ogrynPlan.items, slot).ogrynFitted, true);
  assert.equal(equipmentAt(ogrynPlan.items, slot).ogrynized, undefined);
}
for (const slot of ["archetype:primary:1", "archetype:melee:1"]) {
  assert.equal(equipmentAt(ogrynPlan.items, slot).ogrynFitted, true);
  assert.equal(equipmentAt(ogrynPlan.items, slot).ogrynized, true);
}
assert.equal(equipmentAt(ogrynPlan.items, "archetype:primary:1").rarity, -2);
assert.equal(equipmentAt(ogrynPlan.items, "ammo:archetype:primary:1").quantity, 240);
const ogrynPurchase = { ...ogrynGearSelection, purchases: [{ uuid: "core:autopistol" }, { uuid: "core:legionFragGrenade" }] };
const ogrynPurchasePlan = await planStartingEquipment(ogryn, ogrynPurchase);
assert.equal(ogrynPurchasePlan.cost, 2);
assert.equal(equipmentAt(ogrynPurchasePlan.items, "purchase1").ogrynized, true);
assert.equal(equipmentAt(ogrynPurchasePlan.items, "purchase2").ogrynized, undefined);
const createOgrynEquipment = ogryn.createEmbeddedDocuments;
ogryn.createEmbeddedDocuments = async () => { throw new Error("Cannot grant Ogryn equipment"); };
await assert.rejects(confirmStartingEquipment(ogryn, ogrynPurchase), /Cannot grant/);
assert.equal(equipmentAt(getStartingEquipment(ogryn).savedPlan.items, "purchase1").ogrynized, true);
ogryn.createEmbeddedDocuments = createOgrynEquipment;
await confirmStartingEquipment(ogryn);
assert.equal(ogryn.system.creation.step, "complete");
assert.equal(equipmentAt(ogryn.items, "purchase1").ogrynized, true);
assert.equal(ogryn.system.experience.spent, 0);

const marine = character("Apothecary test");
await reachArchetype(marine, "spaceMarine");
assert.equal(marine.system.characteristics.weaponSkill.base, 30);
assert.equal(marine.items.find(item => item.type === "race").system.bonusRolls, 2);
await assert.rejects(applyArchetype(marine, "renegade"), /недоступен/);
await applyArchetype(marine, "apothecary");
assert.deepEqual(marine.system.wounds, { max: 18, value: 18 });
await reachAbilities(marine);
await confirmStartingAbilities(marine, {
  commonLore: "Imperium", linguistics: "Battle Cant", surgeryTalent: "FastStitches"
});
assert.equal(skill(marine, "athletics").system.advance, 10);
assert.equal(skill(marine, "medicae").system.advance, 10);
assert.ok(skill(marine, "trade", "Chymist"));
assert.ok(marine.items.some(item => item.system?.key === "fastStitches"));
assert.ok(marine.items.some(item => item.flags?.doombc?.traitKey === "legionSurgery"));
const marineGear = {
  marineArmor: "V", marineWeapon: "bolter",
  archetypeGear: { melee: [{ uuid: "core:legionChainaxe" }], chems: [{ uuid: "core:stimm", quantity: 20 }] }
};
const marinePlan = await planStartingEquipment(marine, marineGear);
assert.equal(marinePlan.cost, 0);
assert.equal(equipmentAt(marinePlan.items, "archetype:fixed:1").quality, "good");
assert.equal(equipmentAt(marinePlan.items, "archetype:chems:1").quantity, 20);
assert.equal(equipmentAt(marinePlan.items, "legionWeapon").rarity, 2);
assert.equal(equipmentAt(marinePlan.items, "ammo:legionWeapon").quantity, 96);
await confirmStartingEquipment(marine, marineGear);
assert.equal(marine.system.creation.step, "complete");
assert.equal(marine.system.creation.active, false);

const chosen = character("Chosen test");
await reachArchetype(chosen, "spaceMarine");
await assert.rejects(applyArchetype(chosen, "pirate"), /недоступен/);
await applyArchetype(chosen, "chosen");
assert.deepEqual(chosen.system.wounds, { max: 19, value: 19 });
await reachAbilities(chosen);
await confirmStartingAbilities(chosen, {
  commonLore: "Imperium", linguistics: "High Gothic",
  intimidateOrSecurity: "security", stealthOrWar: "commonLore", defenseTraining: "dodge",
  leapUpOrRapidReload: "leapUp", disarmOrDoubleTap: "doubleTap", sureStrikeOrDeadeyeShot: "deadeyeShot"
});
assert.equal(skill(chosen, "commonLore", "War").system.advance, 10);
assert.equal(skill(chosen, "dodge").system.advance, 10);
assert.ok(skill(chosen, "security"));
for (const key of ["lightningReflexes", "deadeyeShot", "doubleTap"]) {
  assert.ok(chosen.items.some(item => item.system?.key === key));
}
assert.ok(chosen.items.some(item => item.flags?.doombc?.traitKey === "coldKiller"));
const chosenPrimary = getStartingEquipment(chosen).archetypeGear.choices.primary;
assert.ok(chosenPrimary.suggestions.some(({ uuid }) => uuid === "core:legionFlamer"));
assert.ok(chosenPrimary.suggestions.some(({ uuid }) => uuid === "core:legionChainsword"));

const chosenGear = {
  marineArmor: "IV", marineWeapon: "boltPistol",
  archetypeGear: { primary: [{ uuid: "core:legionFlamer" }], secondary: "plasmagun" }
};
await assert.rejects(planStartingEquipment(chosen, {
  ...chosenGear, archetypeGear: { ...chosenGear.archetypeGear, primary: [{ uuid: "core:heavyFlamer" }] }
}), /не подходит/);
await assert.rejects(planStartingEquipment(chosen, {
  ...chosenGear, archetypeGear: { ...chosenGear.archetypeGear, primary: [{ uuid: "core:chainsword" }] }
}), /не подходит/);
const flamerPlan = await planStartingEquipment(chosen, chosenGear);
assert.equal(flamerPlan.cost, 0);
assert.equal(equipmentAt(flamerPlan.items, "ammo:archetype:primary:1").quantity, 24);
assert.equal(equipmentAt(flamerPlan.items, "ammo:archetype:secondary:1").quantity, 96);
const chosenChainGear = {
  ...chosenGear, archetypeGear: { primary: [{ uuid: "core:legionChainsword" }], secondary: "meltagun" }
};
const chainPlan = await planStartingEquipment(chosen, chosenChainGear);
assert.equal(itemAt(chainPlan.items, "ammo:archetype:primary:1"), undefined);
assert.equal(equipmentAt(chainPlan.items, "ammo:archetype:secondary:1").quantity, 24);
await confirmStartingEquipment(chosen, chosenChainGear);
assert.equal(chosen.system.creation.step, "complete");
assert.equal(chosen.system.experience.spent, 0);

const pirate = character("Pirate test");
await reachArchetype(pirate, "human");
await assert.rejects(applyArchetype(pirate, "chosen"), /недоступен/);
await applyArchetype(pirate, "pirate");
assert.deepEqual(pirate.system.wounds, { max: 13, value: 13 });
assert.equal(pirate.system.characteristics.weaponSkill.modifier, 5);
assert.equal(pirate.system.characteristics.ballisticSkill.modifier, 2);
await reachAbilities(pirate);
const pirateAbilities = {
  commonLore: ["Imperium", "Imperial Fleet", "Tech", "Underworld"], trade: "Voidfarer",
  commerceOrIntimidate: "commerce", interrogateOrSecurity: "interrogate", awarenessOrParry: "awareness",
  meleeTraining: ["Sword", "Axe", "Knife"], weaponTraining: ["Bolt", "Las", "Plasma", "Solid Projectile"],
  reactionTalent: "dropAndRoll", movementTalent: "pirouette", closeFighting: "steadyFootwork",
  meleeTalent: "takedown", boardingTalent: "plasmaExpertise", sidearmTalent: "sideblade"
};
await assert.rejects(confirmStartingAbilities(pirate, {
  ...pirateAbilities, meleeTraining: ["Sword", "sword", "Knife"]
}), /3 разных специализаций/);
await confirmStartingAbilities(pirate, pirateAbilities);
assert.equal(skill(pirate, "awareness").system.advance, 10);
assert.equal(skill(pirate, "dodge").system.advance, 10);
assert.ok(skill(pirate, "operateAeronautica"));
assert.ok(skill(pirate, "trade", "Technomat"));
assert.equal(pirate.items.filter(item => item.system?.key === "trade" && item.system.specialization === "Voidfarer").length, 1);
assert.equal(pirate.items.filter(item => item.system?.key === "meleeTraining").length, 3);
assert.equal(pirate.items.filter(item => item.system?.key === "weaponTraining").length, 4);
assert.deepEqual(pirate.items.filter(item => item.system?.key === "twoWeaponWielder")
  .map(item => item.system.specialization).sort(), ["Melee", "Ranged"]);
assert.ok(pirate.items.some(item => item.flags?.doombc?.traitKey === "takeEverything"));

const pirateGear = {
  primary: "voxLegiShotgun", melee: [{ uuid: "core:powerSword" }], restraint: [{ uuid: "core:snareGun" }],
  weaponMods: renegadeGear.weaponMods, armorMods: renegadeGear.armorMods.slice(0, 3),
  utility: "magBoots", support: "chemInjector"
};
await assert.rejects(planStartingEquipment(pirate, {
  humanGear, archetypeGear: { ...pirateGear, armorMods: renegadeGear.armorMods }
}), /3 шт/);
await assert.rejects(planStartingEquipment(pirate, {
  humanGear, archetypeGear: { ...pirateGear, restraint: [{ uuid: "core:chainaxe" }] }
}), /не подходит/);
const piratePlan = await planStartingEquipment(pirate, { humanGear, archetypeGear: pirateGear });
assert.equal(piratePlan.cost, 0);
assert.deepEqual(equipmentAt(piratePlan.items, "archetype:primary:1").includedModifications, ["core:pistolGrip"]);
assert.deepEqual(equipmentAt(piratePlan.items, "archetype:fixed:1").includedModifications, ["core:voidArmor"]);
assert.equal(itemAt(piratePlan.items, "archetype:fixed:2").name, "Void Suit Helmet");
assert.equal(equipmentAt(piratePlan.items, "archetype:restraint:1").quality, "good");
assert.equal(equipmentAt(piratePlan.items, "archetype:utility:1").quality, "good");
assert.equal(equipmentAt(piratePlan.items, "archetype:support:1").quality, "good");
assert.equal(equipmentAt(piratePlan.items, "ammo:archetype:primary:1").quantity, 56);
assert.equal(equipmentAt(piratePlan.items, "ammo:archetype:restraint:1").quantity, 20);
for (const uuid of ["core:webber", "core:shockMaul"]) {
  const plan = await planStartingEquipment(pirate, {
    humanGear, archetypeGear: { ...pirateGear, restraint: [{ uuid }] }
  });
  assert.equal(equipmentAt(plan.items, "archetype:restraint:1").quality, "common");
  assert.equal(Boolean(itemAt(plan.items, "ammo:archetype:restraint:1")), uuid === "core:webber");
}
await confirmStartingEquipment(pirate, { humanGear, archetypeGear: pirateGear });
assert.equal(pirate.system.creation.step, "complete");
assert.equal(pirate.system.experience.spent, 0);
assert.deepEqual(equipmentAt(pirate.items, "archetype:primary:1").includedModifications, ["core:pistolGrip"]);
assert.deepEqual(equipmentAt(pirate.items, "archetype:fixed:1").includedModifications, ["core:voidArmor"]);

const champion = character("Champion test");
await reachArchetype(champion, "spaceMarine");
await assert.rejects(applyArchetype(champion, "savage"), /недоступен/);
await applyArchetype(champion, "champion");
assert.deepEqual(champion.system.wounds, { max: 18, value: 18 });
await reachAbilities(champion);
const championAbilities = {
  commonLore: "Imperium", linguistics: "Battle Cant", scholasticLore: "Tactica Imperialis",
  charmOrDeceive: "charm", intimidateOrScrutiny: "scrutiny", leadershipTalent: "protege",
  authorityTalent: "airOfAuthority", minionOrSureStrike: "minionOfChaos"
};
await assert.rejects(confirmStartingAbilities(champion, {
  ...championAbilities, minionOrSureStrike: "Daemon (Lesser)"
}), /недоступно/);
await confirmStartingAbilities(champion, championAbilities);
assert.ok(skill(champion, "command"));
assert.ok(skill(champion, "scholasticLore", "Tactica Imperialis"));
assert.ok(champion.items.some(item => item.flags?.doombc?.traitKey === "inspiringPresence"));
const minion = champion.items.find(item => item.system?.key === "minionOfChaos");
assert.equal(minion.system.specialization, "Human (Lesser)");
assert.equal(minion.system.tier, 1);
assert.equal(champion.system.experience.spent, 0);

const championGear = {
  marineArmor: "IV", marineWeapon: "bolter", archetypeGear: { melee: [{ uuid: "core:legionPowerAxe" }] }
};
for (const uuid of ["core:powerSword", "core:legionChainsword"]) {
  await assert.rejects(planStartingEquipment(champion, {
    ...championGear, archetypeGear: { melee: [{ uuid }] }
  }), /не подходит/);
}
const championPlan = await planStartingEquipment(champion, championGear);
assert.equal(championPlan.cost, 0);
assert.equal(equipmentAt(championPlan.items, "archetype:melee:1").quality, "good");
assert.equal(equipmentAt(championPlan.items, "archetype:melee:1").rarity, 3);
await confirmStartingEquipment(champion, championGear);
assert.equal(champion.system.creation.step, "complete");

const savage = character("Savage test");
await reachArchetype(savage, "human");
await assert.rejects(applyArchetype(savage, "champion"), /недоступен/);
await applyArchetype(savage, "savage");
assert.equal(savage.system.characteristics.toughness.modifier, 5);
assert.equal(savage.system.characteristics.strength.modifier, 2);
assert.deepEqual(savage.system.wounds, { max: 14, value: 14 });
await reachAbilities(savage);
const savageAbilities = {
  commonLore: ["Imperium", "Imperial Guard", "War", "Underworld"], trade: "Engineer",
  commandCommerceOrIntimidate: "intimidate", interrogateOrScrutiny: "scrutiny",
  stealthOrSleightOfHand: "sleightOfHand", awarenessOrAthletics: "athletics",
  heightenedSenses: ["Hearing", "Smell"], resistance: ["Cold", "Heat"],
  meleeTraining: ["Sword", "Axe", "Knife", "Spear"], weaponTraining: ["Bow", "Chain", "Power"],
  catfallOrIronJaw: "ironJaw", ridingTalent: "defensiveRider", defenseTalent: "bodyguard",
  precisionTalent: "sureStrike", meleeTalent: "highGuard", enduranceTalent: "wrestler"
};
await assert.rejects(confirmStartingAbilities(savage, {
  ...savageAbilities, resistance: ["Cold", "cold"]
}), /2 разных специализаций/);
await confirmStartingAbilities(savage, savageAbilities);
assert.equal(skill(savage, "survival").system.advance, 10);
assert.equal(skill(savage, "navigation", "Surface").system.advance, 10);
assert.equal(skill(savage, "athletics").system.advance, 10);
assert.equal(savage.items.filter(item => item.system?.key === "meleeTraining").length, 4);
assert.equal(savage.items.filter(item => item.system?.key === "weaponTraining").length, 3);
assert.ok(savage.items.some(item => item.flags?.doombc?.traitKey === "survivor"));

const savageGear = {
  primitiveWeapons: ["sword", "spear", "longbow"].map(key => ({ uuid: `core:${key}` })),
  throwingWeapons: "axes", melee: [{ uuid: "core:chainaxe" }],
  weaponMods: [...renegadeGear.weaponMods, { uuid: "core:mono", quantity: 3 }],
  mount: [{ uuid: "core:warhorse" }], mountArmor: [{ uuid: "core:meshBarding" }]
};
const savageChoices = getStartingEquipment(savage).archetypeGear.choices;
assert.ok(savageChoices.mount.suggestions.some(({ uuid }) => uuid === "core:raptorMount"));
assert.ok(savageChoices.mountArmor.suggestions.some(({ uuid }) => uuid === "core:meshBarding"));
await assert.rejects(planStartingEquipment(savage, {
  humanGear, archetypeGear: { ...savageGear, mountArmor: [{ uuid: "core:xenoHides" }] }
}), /не подходит/);
await assert.rejects(planStartingEquipment(savage, {
  humanGear, archetypeGear: { ...savageGear, primitiveWeapons: [{ uuid: "core:legionChainsword", quantity: 3 }] }
}), /не подходит/);
const wrongRacialGear = [...humanGear.slice(0, 4), { uuid: "core:horse", quality: "best" }];
await assert.rejects(planStartingEquipment(savage, {
  humanGear: wrongRacialGear, archetypeGear: savageGear
}), /не подходит/);

const itemTemplate = (name, type, equipment) => ({
  documentName: "Item", type, toObject: () => ({ name, type, flags: { doombc: { equipment } } })
});
const templates = {
  "Item.rareMount": itemTemplate("Rare Mount", "gear", { category: "mount", rarity: 2 }),
  "Item.rareBarding": itemTemplate("Rare Barding", "armor", { category: "mountArmor", baseRarity: 2, rarity: 3 }),
  "Item.inconsistentBarding": itemTemplate("Inconsistent Barding", "armor", {
    category: "mountArmor", baseRarity: 1, rarity: 1
  }),
  "Item.customBarding": itemTemplate("Custom Barding", "armor", { category: "mountArmor", baseRarity: 1, rarity: 2 })
};
globalThis.fromUuid = async uuid => templates[uuid];
for (const [slot, uuid] of [
  ["mount", "Item.rareMount"], ["mountArmor", "Item.rareBarding"], ["mountArmor", "Item.inconsistentBarding"]
]) {
  await assert.rejects(planStartingEquipment(savage, {
    humanGear, archetypeGear: { ...savageGear, [slot]: [{ uuid }] }
  }), /не подходит/);
}
const savagePlan = await planStartingEquipment(savage, { humanGear, archetypeGear: savageGear });
assert.equal(savagePlan.cost, 0);
assert.equal(equipmentAt(savagePlan.items, "archetype:fixed:2").quality, "best");
assert.equal(equipmentAt(savagePlan.items, "archetype:primitiveWeapons:1").quality, "best");
assert.equal(equipmentAt(savagePlan.items, "ammo:archetype:primitiveWeapons:3").quantity, 20);
assert.equal(itemAt(savagePlan.items, "ammo:archetype:throwingWeapons:1"), undefined);
assert.equal(itemAt(savagePlan.items, "archetype:mount:1").name, "Warhorse");
assert.equal(equipmentAt(savagePlan.items, "archetype:mountArmor:1").rarity, 2);
assert.equal(equipmentAt(savagePlan.items, "archetype:throwingWeapons:1").quantity, 6);
assert.deepEqual(equipmentAt(savagePlan.items, "archetype:throwingWeapons:1").includedModifications, ["core:mono"]);
await confirmStartingEquipment(savage, {
  humanGear, archetypeGear: { ...savageGear, mountArmor: [{ uuid: "Item.customBarding" }], throwingWeapons: "knives" }
});
assert.equal(savage.system.creation.step, "complete");
assert.equal(itemAt(savage.items, "archetype:mountArmor:1").name, "Custom Barding");
assert.equal(itemAt(savage.items, "archetype:throwingWeapons:1").name, "Throwing Knife");
assert.equal(equipmentAt(savage.items, "archetype:throwingWeapons:1").quantity, 6);
assert.equal(savage.system.experience.spent, 0);

const executioner = character("Executioner test");
await reachArchetype(executioner, "spaceMarine");
await assert.rejects(applyArchetype(executioner, "noble"), /недоступен/);
await applyArchetype(executioner, "executioner");
assert.deepEqual(executioner.system.wounds, { max: 20, value: 20 });
await reachAbilities(executioner);
await confirmStartingAbilities(executioner, {
  commonLore: "Imperium", linguistics: "Battle Cant",
  intimidateOrScrutiny: "scrutiny", acrobaticsOrAthletics: "athletics", defenseTraining: "parry",
  bladeReaderOrDisarm: "bladeReader", chargeOrFleshRender: "fleshRender", counterOrSwift: "counterAttack"
});
assert.equal(skill(executioner, "athletics").system.advance, 10);
assert.equal(skill(executioner, "parry").system.advance, 10);
assert.ok(executioner.items.some(item => item.system?.key === "bladeReader"));
assert.ok(executioner.items.some(item => item.flags?.doombc?.traitKey === "singleCombat"));
const executionerGear = {
  marineArmor: "V", marineWeapon: "boltPistol",
  archetypeGear: {
    melee: [{ uuid: "core:legionChainaxe" }],
    weaponMods: ["phantasmField", "suspensors", "customGrip"].map(key => ({ uuid: `core:${key}` }))
  }
};
templates["Item.rareWeaponMod"] = itemTemplate("Rare Weapon Modification", "gear", {
  category: "modification", modificationFor: "weapon", rarity: 4
});
await assert.rejects(planStartingEquipment(executioner, {
  ...executionerGear, archetypeGear: { ...executionerGear.archetypeGear, melee: [{ uuid: "core:powerSword" }] }
}), /не подходит/);
await assert.rejects(planStartingEquipment(executioner, {
  ...executionerGear, archetypeGear: {
    ...executionerGear.archetypeGear, weaponMods: [{ uuid: "Item.rareWeaponMod", quantity: 3 }]
  }
}), /не подходит/);
const executionerPlan = await planStartingEquipment(executioner, executionerGear);
assert.equal(executionerPlan.cost, 0);
assert.equal(equipmentAt(executionerPlan.items, "archetype:melee:1").quality, "best");
assert.equal(equipmentAt(executionerPlan.items, "archetype:weaponMods:1").rarity, 3);
const powerPlan = await planStartingEquipment(executioner, {
  ...executionerGear, archetypeGear: { ...executionerGear.archetypeGear, melee: [{ uuid: "core:legionPowerSword" }] }
});
assert.equal(equipmentAt(powerPlan.items, "archetype:melee:1").quality, "common");
await confirmStartingEquipment(executioner, executionerGear);
assert.equal(executioner.system.creation.step, "complete");
assert.equal(executioner.system.experience.spent, 0);

const noble = character("Noble test");
await reachArchetype(noble, "human");
await assert.rejects(applyArchetype(noble, "executioner"), /недоступен/);
await applyArchetype(noble, "noble");
assert.equal(noble.system.characteristics.agility.modifier, 5);
assert.equal(noble.system.characteristics.fellowship.modifier, 2);
assert.deepEqual(noble.system.wounds, { max: 14, value: 14 });
await reachAbilities(noble);
const nobleAbilities = {
  commonLore: ["Imperium", "Imperial Guard", "War", "Underworld"], trade: "Engineer",
  commandOrIntimidate: "command", logicOrTechUse: "logic", stealthOrSurvival: "stealth",
  acrobaticsOrAthletics: "acrobatics", meleeTraining: ["Sword", "Axe", "Knife"],
  weaponTraining: ["Bolt", "Las", "Power", "Solid Projectile"],
  ambidextrousOrLeapUp: "ambidextrous", movementTalent: "catfall", minionOrPresence: "radiantPresence",
  resolveTalent: "decadence", specialistTalent: { option: "exoticWeaponTraining", specialization: "Digital" },
  duelingTalent: "twoWeaponWielder", nobleEugenics: ["fellowship", "willpower"]
};
const nobleChoices = getStartingAbilities(noble).choices;
assert.equal(nobleChoices.find(choice => choice.key === "nobleEugenics").count, 2);
assert.equal(nobleChoices.find(choice => choice.key === "specialistTalent")
  .grantsByOption.exoticWeaponTraining.chooseSpecialization, true);
assert.equal(getCharacteristicAdvancementCost(noble, "fellowship", 5), 250);
for (const selection of [["fellowship", "Fellowship"], [, "willpower"]]) {
  await assert.rejects(confirmStartingAbilities(noble, { ...nobleAbilities, nobleEugenics: selection }), /2 разных вариантов/);
}
await assert.rejects(confirmStartingAbilities(noble, {
  ...nobleAbilities, specialistTalent: "exoticWeaponTraining"
}), /конкретную специализацию/);
await assert.rejects(confirmStartingAbilities(noble, {
  ...nobleAbilities, specialistTalent: { option: "disarm", specialization: "Digital" }
}), /строкой/);
await confirmStartingAbilities(noble, nobleAbilities);
assert.equal(skill(noble, "acrobatics").system.advance, 10);
assert.ok(skill(noble, "scholasticLore", "Heraldry"));
assert.equal(noble.items.find(item => item.system?.key === "peer").system.specialization, "Nobility");
assert.equal(noble.items.find(item => item.system?.key === "exoticWeaponTraining").system.specialization, "Digital");
assert.equal(noble.items.find(item => item.system?.key === "twoWeaponWielder").system.specialization, "Melee");
assert.deepEqual(noble.items.filter(item => item.flags?.doombc?.traitKey === "nobleEugenics")
  .map(item => item.flags.doombc.traitSpecialization), ["fellowship", "willpower"]);
assert.equal(getCharacteristicAdvancementCost(noble, "fellowship", 5), 100);
assert.equal(getCharacteristicAdvancementCost(noble, "agility", 5), 250);

const nobleGear = {
  melee: ["longChainsword", "powerSword"].map(key => ({ uuid: `core:${key}` })),
  sidearm: "orthlakDuelRevolver", digital: "digitalLaser", armor: "lightPowerArmour",
  weaponMods: [...renegadeGear.weaponMods, { uuid: "core:phantasmField", quantity: 3 }],
  armorMods: [...renegadeGear.armorMods, { uuid: "core:phaetonTargeter" }]
};
assert.ok(getStartingEquipment(noble).archetypeGear.choices.armorMods.suggestions
  .some(({ uuid }) => uuid === "core:phaetonTargeter"));
await assert.rejects(planStartingEquipment(noble, {
  humanGear, archetypeGear: { ...nobleGear, melee: [{ uuid: "core:hotshotPistol", quantity: 2 }] }
}), /не подходит/);
await assert.rejects(planStartingEquipment(noble, {
  humanGear, archetypeGear: { ...nobleGear, melee: [{ uuid: "core:sword", quantity: 2 }] }
}), /не подходит/);
const noblePlan = await planStartingEquipment(noble, { humanGear, archetypeGear: nobleGear });
assert.equal(noblePlan.cost, 0);
assert.equal(equipmentAt(noblePlan.items, "archetype:melee:1").quality, "best");
assert.equal(equipmentAt(noblePlan.items, "archetype:melee:2").quality, "good");
assert.equal(equipmentAt(noblePlan.items, "archetype:sidearm:1").quality, "good");
assert.equal(equipmentAt(noblePlan.items, "ammo:archetype:sidearm:1").quantity, 36);
assert.equal(equipmentAt(noblePlan.items, "archetype:digital:1").quality, "good");
assert.equal(equipmentAt(noblePlan.items, "ammo:archetype:digital:1").quantity, 20);
assert.equal(equipmentAt(noblePlan.items, "archetype:armor:1").quality, "good");
assert.equal(equipmentAt(noblePlan.items, "archetype:armorMods:5").category, "armorSystem");
const rareMeleePlan = await planStartingEquipment(noble, {
  humanGear, archetypeGear: { ...nobleGear, melee: [{ uuid: "core:forceStaff", quantity: 2 }] }
});
assert.equal(equipmentAt(rareMeleePlan.items, "archetype:melee:1").quality, "common");
await confirmStartingEquipment(noble, { humanGear, archetypeGear: nobleGear });
assert.equal(noble.system.creation.step, "complete");
assert.equal(noble.system.experience.spent, 0);
await noble.update({ "system.patronage": "khorne", "system.patronageStereotype": "berserker" });
assert.equal(getCharacteristicAdvancementCost(noble, "fellowship", 5), 100);
assert.equal(getCharacteristicAdvancementCost(noble, "willpower", 5), 100);
assert.equal(getCharacteristicAdvancementCost(noble, "agility", 5), 250);
await purchaseCharacteristicAdvancement(noble, "willpower");
assert.equal(noble.system.experience.spent, 100);
assert.equal(noble.system.characteristics.willpower.advances, 5);

const havoc = character("Havoc test");
await reachArchetype(havoc, "spaceMarine");
await applyArchetype(havoc, "havoc");
assert.deepEqual(havoc.system.wounds, { max: 19, value: 19 });
await reachAbilities(havoc);
await confirmStartingAbilities(havoc, {
  commonLore: "Imperium", linguistics: "Battle Cant",
  stealthOrWeaponsmith: "trade", awarenessOrDodge: "awareness", heavyWeaponTalent: "saturationFire"
});
assert.ok(skill(havoc, "techUse"));
assert.equal(skill(havoc, "trade", "Weaponsmith").system.advance, 10);
assert.equal(skill(havoc, "awareness").system.advance, 10);
for (const key of ["rapidReload", "technicalKnock", "saturationFire"]) {
  assert.ok(havoc.items.some(item => item.system?.key === key));
}
assert.ok(havoc.items.some(item => item.flags?.doombc?.traitKey === "firePoint"));
const havocGear = {
  marineArmor: "V", marineWeapon: "bolter",
  archetypeGear: { heavyWeapon: "plasmaCannon", supply: "heavyPowerCable" }
};
const heavyWeapons = [
  ["heavyBolter", 3, 240], ["plasmaCannon", 4, 64], ["multimelta", 3, 48], ["autocannon", 2, 80]
];
for (const [heavyWeapon, rarity, ammo] of heavyWeapons) {
  const plan = await planStartingEquipment(havoc, {
    ...havocGear, archetypeGear: { heavyWeapon, supply: "backpackFeed" }
  });
  assert.equal(plan.cost, 0);
  assert.equal(equipmentAt(plan.items, "archetype:heavyWeapon:1").legion, true);
  assert.equal(equipmentAt(plan.items, "archetype:heavyWeapon:1").rarity, rarity);
  assert.equal(equipmentAt(plan.items, "ammo:archetype:heavyWeapon:1").quantity, ammo);
  assert.equal(itemAt(plan.items, "archetype:supply:1").name, "Backpack Feed");
}
await assert.rejects(planStartingEquipment(havoc, {
  ...havocGear, archetypeGear: { ...havocGear.archetypeGear, heavyWeapon: "plasmaGun" }
}), /Тяжёлое оружие Легиона/);
await assert.rejects(planStartingEquipment(havoc, {
  ...havocGear, archetypeGear: { heavyWeapon: "plasmaCannon" }
}), /Питание тяжёлого оружия/);
await confirmStartingEquipment(havoc, havocGear);
assert.equal(havoc.system.creation.step, "complete");
assert.equal(havoc.system.experience.spent, 0);
assert.equal(itemAt(havoc.items, "archetype:supply:1").name, "Heavy Power Cable");
assert.equal(equipmentAt(havoc.items, "archetype:supply:1").category, "armorSystem");
assert.equal(equipmentAt(havoc.items, "ammo:archetype:heavyWeapon:1").quantity, 64);

const raptor = character("Raptor test");
await reachArchetype(raptor, "spaceMarine");
await applyArchetype(raptor, "raptor");
assert.deepEqual(raptor.system.wounds, { max: 18, value: 18 });
await reachAbilities(raptor);
await confirmStartingAbilities(raptor, {
  commonLore: "Imperium", linguistics: "High Gothic",
  acrobaticsOrStealth: "stealth", intimidateOrSurvival: "survival", assaultTalent: "reaper"
});
assert.equal(skill(raptor, "operateAeronautica").system.advance, 10);
assert.ok(skill(raptor, "stealth"));
assert.ok(skill(raptor, "survival"));
assert.ok(raptor.items.some(item => item.system?.key === "reaper"));
assert.deepEqual(raptor.items.filter(item => item.system?.key === "twoWeaponWielder")
  .map(item => item.system.specialization).sort(), ["Melee", "Ranged"]);
assert.ok(raptor.items.some(item => item.flags?.doombc?.traitKey === "skyPredator"));
const raptorGear = {
  marineArmor: "VI", marineWeapon: "boltPistol",
  archetypeGear: { melee: [{ uuid: "core:legionChainsword" }, { uuid: "core:legionChainaxe" }] }
};
await assert.rejects(planStartingEquipment(raptor, {
  ...raptorGear, archetypeGear: { melee: [{ uuid: "core:legionChainsword" }] }
}), /2 шт/);
templates["Item.rareLegionChainWeapon"] = itemTemplate("Rare Legion Chain Weapon", "weapon", {
  rarity: 2, weaponClass: "chain", legion: true, melee: true
});
for (const uuid of ["core:legionPowerSword", "core:chainsword", "Item.rareLegionChainWeapon"]) {
  await assert.rejects(planStartingEquipment(raptor, {
    ...raptorGear, archetypeGear: { melee: [{ uuid, quantity: 2 }] }
  }), /не подходит/);
}
const raptorPlan = await planStartingEquipment(raptor, raptorGear);
assert.equal(raptorPlan.cost, 0);
assert.equal(equipmentAt(raptorPlan.items, "archetype:fixed:1").pattern, "raptor");
assert.equal(itemAt(raptorPlan.items, "archetype:fixed:2").name, "Legion Frag Grenade");
assert.equal(equipmentAt(raptorPlan.items, "archetype:fixed:2").quantity, 6);
assert.equal(itemAt(raptorPlan.items, "ammo:archetype:fixed:2"), undefined);
await confirmStartingEquipment(raptor, {
  ...raptorGear, archetypeGear: { melee: [{ uuid: "core:legionChainaxe", quantity: 2 }] }
});
assert.equal(raptor.system.creation.step, "complete");
assert.equal(raptor.system.experience.spent, 0);
assert.equal(equipmentAt(raptor.items, "archetype:melee:1").quantity, 2);
assert.equal(equipmentAt(raptor.items, "archetype:fixed:2").quantity, 6);

const seeker = character("Seeker test");
await reachArchetype(seeker, "spaceMarine");
await applyArchetype(seeker, "seeker");
assert.deepEqual(seeker.system.wounds, { max: 19, value: 19 });
await reachAbilities(seeker);
await confirmStartingAbilities(seeker, {
  commonLore: "Imperium", linguistics: "Battle Cant",
  securityOrTechUse: "techUse", acrobaticsOrStealth: "acrobatics", awarenessOrDodge: "dodge",
  chamberOrTrick: "trickShooter", coveringOrHipShooting: "coveringFire"
});
assert.ok(skill(seeker, "techUse"));
assert.ok(skill(seeker, "acrobatics"));
assert.equal(skill(seeker, "dodge").system.advance, 10);
assert.ok(seeker.items.some(item => item.system?.key === "trickShooter"));
assert.ok(seeker.items.some(item => item.flags?.doombc?.traitKey === "bolterVirtuoso"));
const seekerGear = {
  primary: "stormBolter", secondary: "combiFlamer",
  boltMagazinesR2: [{ uuid: "core:krakenBolts", quantity: 3 }, { uuid: "core:hellfireBolts" }],
  boltMagazinesR3: [{ uuid: "core:tempestBolts", quantity: 2 }]
};
const seekerOptions = { marineArmor: "IV", marineWeapon: "boltPistol", archetypeGear: seekerGear };
const magazineChoices = getStartingEquipment(seeker).archetypeGear.choices;
assert.equal(magazineChoices.boltMagazinesR2.count, 4);
assert.equal(magazineChoices.boltMagazinesR3.count, 2);
assert.ok(magazineChoices.boltMagazinesR2.suggestions.some(({ uuid }) => uuid === "core:krakenBolts"));
assert.ok(!magazineChoices.boltMagazinesR2.suggestions.some(({ uuid }) => uuid === "core:tempestBolts"));
await assert.rejects(planStartingEquipment(seeker, {
  ...seekerOptions, archetypeGear: { ...seekerGear, boltMagazinesR2: [{ uuid: "core:tempestBolts", quantity: 4 }] }
}), /не подходит/);
await assert.rejects(planStartingEquipment(seeker, {
  ...seekerOptions, archetypeGear: { ...seekerGear, boltMagazinesR3: [{ uuid: "core:tempestBolts", quantity: 1 }] }
}), /2 шт/);
templates["Item.nonBoltAmmo"] = itemTemplate("Non-bolt Ammunition", "gear", {
  category: "ammunition", ammoFamily: "shell", rarity: 1
});
templates["Item.rareBolts"] = itemTemplate("Rare Bolts", "gear", {
  category: "ammunition", ammoFamily: "bolt", rarity: 4
});
for (const uuid of ["Item.nonBoltAmmo", "Item.rareBolts"]) {
  await assert.rejects(planStartingEquipment(seeker, {
    ...seekerOptions, archetypeGear: { ...seekerGear, boltMagazinesR3: [{ uuid, quantity: 2 }] }
  }), /не подходит/);
}
const seekerKits = [
  ["combiBolter", "combiFlamer", 3, 24, "best"],
  ["stormBolter", "combiMelta", 4, 24, "good"],
  ["stalkerBolter", "combiPlasma", 3, 24, "common"],
  ["atroxBoltRifle", "auxiliaryGrenadeLauncher", 3, 8, "best"]
];
for (const [primary, secondary, rarity, roundsPerMagazine, quality] of seekerKits) {
  const plan = await planStartingEquipment(seeker, {
    ...seekerOptions, archetypeGear: { ...seekerGear, primary, secondary }
  });
  assert.equal(plan.cost, 0);
  const mainWeapon = equipmentAt(plan.items, "archetype:primary:1");
  assert.equal(mainWeapon.rarity, rarity);
  assert.deepEqual(mainWeapon.includedModifications, ["core:ammoSelector"]);
  const r2Magazines = equipmentAt(plan.items, "archetype:boltMagazinesR2:1");
  assert.equal(r2Magazines.quantity, 3);
  assert.equal(r2Magazines.unit, "magazine");
  assert.equal(r2Magazines.roundsPerMagazine, roundsPerMagazine);
  assert.equal(r2Magazines.weaponSlot, "archetype:primary:1");
  assert.equal(equipmentAt(plan.items, "archetype:boltMagazinesR3:1").quantity, 2);
  assert.equal(equipmentAt(plan.items, "ammo:archetype:primary:1").quantity, roundsPerMagazine * 4);
  assert.equal(equipmentAt(plan.items, "archetype:secondary:1").quality, quality);
  assert.equal(equipmentAt(plan.items, "ammo:archetype:secondary:1").quantity, 20);
}
await confirmStartingEquipment(seeker, seekerOptions);
assert.equal(seeker.system.creation.step, "complete");
assert.equal(seeker.system.experience.spent, 0);
assert.equal(equipmentAt(seeker.items, "archetype:boltMagazinesR2:2").roundsPerMagazine, 24);
assert.equal(equipmentAt(seeker.items, "archetype:boltMagazinesR3:1").unit, "magazine");

const outcast = character("Outcast test");
await reachArchetype(outcast, "spaceMarine");
await applyArchetype(outcast, "outcast");
assert.deepEqual(outcast.system.wounds, { max: 20, value: 20 });
await reachAbilities(outcast);
await confirmStartingAbilities(outcast, {
  commonLore: "Imperium", linguistics: "High Gothic",
  acrobaticsOrStealth: "stealth", commerceOrSecurity: "security", blindFightingOrWallop: "blindFighting",
  catfallOrIronJaw: "ironJaw", combatMasterOrHunkerDown: "hunkerDown", breacherOrHipShooting: "breacher"
});
assert.equal(skill(outcast, "survival").system.advance, 10);
assert.ok(skill(outcast, "stealth"));
assert.ok(outcast.items.some(item => item.system?.key === "breacher"));
assert.ok(outcast.items.some(item => item.flags?.doombc?.traitKey === "scrounge"));
const outcastGear = {
  primary: [{ uuid: "core:legionShotgun" }],
  ordnance: [{ uuid: "core:legionSmokeGrenade", quantity: 3 }, { uuid: "core:legionShroudBomb", quantity: 5 }],
  protection: "chameleolineCloak"
};
const outcastOptions = { marineArmor: "VI", marineWeapon: "bolter", archetypeGear: outcastGear };
assert.ok(getStartingEquipment(outcast).archetypeGear.choices.ordnance.suggestions
  .some(({ uuid }) => uuid === "core:legionShroudBomb"));
await assert.rejects(planStartingEquipment(outcast, {
  ...outcastOptions, archetypeGear: { ...outcastGear, ordnance: [{ uuid: "core:legionKrakGrenade", quantity: 7 }] }
}), /8 шт/);
templates["Item.rareLegionBomb"] = itemTemplate("Rare Legion Bomb", "weapon", {
  legion: true, category: "bomb", rarity: 3
});
templates["Item.humanGrenade"] = itemTemplate("Human Grenade", "weapon", {
  legion: false, category: "grenade", rarity: 0
});
for (const uuid of ["Item.rareLegionBomb", "Item.humanGrenade", "core:legionFlamer"]) {
  await assert.rejects(planStartingEquipment(outcast, {
    ...outcastOptions, archetypeGear: { ...outcastGear, ordnance: [{ uuid, quantity: 8 }] }
  }), /не подходит/);
}
const outcastPlan = await planStartingEquipment(outcast, outcastOptions);
assert.equal(outcastPlan.cost, 0);
assert.equal(equipmentAt(outcastPlan.items, "ammo:archetype:primary:1").quantity, 40);
assert.equal(equipmentAt(outcastPlan.items, "archetype:ordnance:1").quantity, 3);
assert.equal(equipmentAt(outcastPlan.items, "archetype:ordnance:2").quantity, 5);
assert.equal(itemAt(outcastPlan.items, "ammo:archetype:ordnance:2"), undefined);
assert.equal(equipmentAt(outcastPlan.items, "archetype:protection:1").quality, "good");

templates["Item.customLegionBomb"] = itemTemplate("Custom Legion Bomb", "weapon", {
  legion: true, category: "bomb", rarity: 2, usesAmmo: true, magazine: 10
});
await confirmStartingEquipment(outcast, {
  ...outcastOptions, archetypeGear: {
    primary: [{ uuid: "core:legionChainaxe" }], ordnance: [{ uuid: "Item.customLegionBomb", quantity: 8 }],
    protection: "boardingShield"
  }
});
assert.equal(outcast.system.creation.step, "complete");
assert.equal(outcast.system.experience.spent, 0);
assert.equal(itemAt(outcast.items, "ammo:archetype:ordnance:1"), undefined);
assert.equal(itemAt(outcast.items, "archetype:protection:1").name, "Legion Boarding Shield");
assert.equal(equipmentAt(outcast.items, "archetype:protection:1").quality, "good");

const techmarine = character("Techmarine test");
await reachArchetype(techmarine, "spaceMarine");
await applyArchetype(techmarine, "techmarine");
assert.deepEqual(techmarine.system.wounds, { max: 20, value: 20 });
assert.deepEqual(techmarine.system.experience.startingCredits, { technoMiracles: 500 });
assert.equal(techmarine.system.experience.total, 3750);
await reachAbilities(techmarine);
await confirmStartingAbilities(techmarine, { commonLore: "Tech", linguistics: "Battle Cant" });
assert.ok(skill(techmarine, "linguistics", "Binary Cant"));
assert.ok(skill(techmarine, "forbiddenLore", "Mechanicum"));
assert.ok(skill(techmarine, "trade", "Armourer"));
assert.ok(skill(techmarine, "trade", "Weaponsmith"));
assert.equal(skill(techmarine, "techUse").system.advance, 10);
assert.ok(techmarine.items.some(item => item.system?.key === "blessingOfSteel"));
assert.deepEqual(techmarine.items.filter(item => item.system?.key === "mechadendriteUse")
  .map(item => item.system.specialization).sort(), ["Utility", "Weapon"]);
assert.ok(techmarine.items.some(item => item.flags?.doombc?.traitKey === "emergencyMaintenance"));
assert.equal(checkTalentPrerequisites(techmarine, "ironGarden").met, true);
assert.equal(getAvailableExperience(techmarine), 3750);

const techmarineGear = {
  marineArmor: "IV", marineWeapon: "bolter",
  archetypeGear: {
    melee: [{ uuid: "core:legionPowerAxe" }], mechadendrite: [{ uuid: "core:technicalMechadendrite" }]
  }
};
const techmarinePlan = await planStartingEquipment(techmarine, techmarineGear);
assert.equal(techmarinePlan.cost, 0);
assert.equal(equipmentAt(techmarinePlan.items, "archetype:fixed:1").quality, "good");
assert.equal(itemAt(techmarinePlan.items, "archetype:fixed:1").name, "Combi-Tool");
assert.equal(equipmentAt(techmarinePlan.items, "archetype:melee:1").quality, "good");
assert.equal(equipmentAt(techmarinePlan.items, "archetype:mechadendrite:1").quality, "good");
templates["Item.rareMechadendrite"] = itemTemplate("Rare Mechadendrite", "gear", {
  category: "cybernetic", cyberneticType: "mechadendrite", rarity: 4
});
templates["Item.otherImplant"] = itemTemplate("Other Implant", "gear", {
  category: "cybernetic", cyberneticType: "implant", rarity: 2
});
for (const uuid of ["Item.rareMechadendrite", "Item.otherImplant"]) {
  await assert.rejects(planStartingEquipment(techmarine, {
    ...techmarineGear, archetypeGear: { ...techmarineGear.archetypeGear, mechadendrite: [{ uuid }] }
  }), /не подходит/);
}
await confirmStartingEquipment(techmarine, {
  ...techmarineGear, archetypeGear: { ...techmarineGear.archetypeGear, mechadendrite: [{ uuid: "core:servoArm" }] }
});
assert.equal(techmarine.system.creation.step, "complete");
assert.equal(equipmentAt(techmarine.items, "archetype:mechadendrite:1").quality, "common");
assert.equal(equipmentAt(techmarine.items, "archetype:mechadendrite:1").rarity, 3);
assert.equal(techmarine.system.experience.startingCredits.technoMiracles, 500);

const sorcerer = character("Sorcerer test");
await reachArchetype(sorcerer, "spaceMarine");
const updateSorcerer = sorcerer.update;
sorcerer.update = async () => { throw new Error("Cannot finish Sorcerer archetype"); };
await assert.rejects(applyArchetype(sorcerer, "sorcerer"), /Cannot finish Sorcerer/);
assert.equal(sorcerer.system.creation.step, "archetype");
assert.equal(sorcerer.system.corruption, 0);
assert.equal(sorcerer.system.experience.startingCredits, undefined);
assert.equal(sorcerer.items.filter(item => item.type === "archetype").length, 0);
sorcerer.update = updateSorcerer;
await applyArchetype(sorcerer, "sorcerer");
assert.deepEqual(sorcerer.system.wounds, { max: 18, value: 18 });
assert.equal(sorcerer.system.corruption, 1);
assert.equal(sorcerer.system.psykerBinding, "bound");
assert.deepEqual(sorcerer.system.experience.startingCredits, { psychicPowers: 500 });
await reachAbilities(sorcerer);
await confirmStartingAbilities(sorcerer, {
  commonLore: "Imperium", linguistics: "High Gothic",
  deceiveOrScrutiny: "scrutiny", meditationOrWarpSense: "warpSense"
});
assert.equal(sorcerer.system.corruption, 8);
assert.ok(skill(sorcerer, "psyniscience"));
assert.ok(skill(sorcerer, "scholasticLore", "Occult"));
for (const specialization of ["Warp", "Daemons", "Psykers"]) {
  assert.ok(skill(sorcerer, "forbiddenLore", specialization));
}
assert.ok(sorcerer.items.some(item => item.flags?.doombc?.traitKey === "psyker"));
assert.ok(sorcerer.items.some(item => item.system?.key === "warpSense"));
assert.equal(sorcerer.items.filter(item => item.system?.key === "psyRating").length, 2);
assert.equal(getBasePsyRating(sorcerer), 2);
assert.equal(getAvailableExperience(sorcerer), 3750);

const sorcererGear = {
  marineArmor: "V", marineWeapon: "boltPistol", archetypeGear: { melee: [{ uuid: "core:legionForceSword" }] }
};
templates["Item.rareLegionForceWeapon"] = itemTemplate("Rare Legion Force Weapon", "weapon", {
  weaponClass: "force", legion: true, melee: true, rarity: 5
});
for (const uuid of ["core:legionPowerAxe", "core:forceStaff", "Item.rareLegionForceWeapon"]) {
  await assert.rejects(planStartingEquipment(sorcerer, {
    ...sorcererGear, archetypeGear: { melee: [{ uuid }] }
  }), /не подходит/);
}
const sorcererPlan = await planStartingEquipment(sorcerer, sorcererGear);
assert.equal(sorcererPlan.cost, 0);
assert.equal(equipmentAt(sorcererPlan.items, "archetype:melee:1").rarity, 4);
assert.equal(equipmentAt(sorcererPlan.items, "ammo:archetype:fixed:1").quantity, 32);
assert.equal(equipmentAt(sorcererPlan.items, "ammo:legionWeapon").quantity, 32);
await confirmStartingEquipment(sorcerer, sorcererGear);
assert.equal(sorcerer.system.creation.step, "complete");
assert.equal(sorcerer.system.experience.spent, 0);
assert.equal(sorcerer.system.experience.startingCredits.psychicPowers, 500);
assert.equal(sorcerer.items.filter(item => item.name === "Legion Bolt Pistol").length, 2);

const witch = character("Witch test");
await reachArchetype(witch, "human");
await applyArchetype(witch, "witch");
assert.deepEqual(witch.system.wounds, { max: 11, value: 11 });
assert.equal(witch.system.characteristics.willpower.modifier, 5);
assert.equal(witch.system.characteristics.perception.modifier, 2);
assert.equal(witch.system.corruption, 4);
assert.equal(witch.system.psykerBinding, "unbound");
assert.equal(witch.system.experience.startingCredits.psychicPowers, 1000);
assert.equal(witch.flags.doombc?.startingDisorder, undefined);
await reachAbilities(witch);
const witchAbilities = {
  commonLore: ["Imperium", "Imperial Guard", "War", "Underworld"], trade: "Engineer",
  deceiveOrIntimidate: "deceive", dodgeOrParry: "dodge", weaponTraining: "Solid Projectile",
  childOfTheWarpOrSacrifice: "childOfTheWarp"
};
await assert.rejects(confirmStartingAbilities(witch, { ...witchAbilities, weaponTraining: "Bolt" }), /недоступно/);
await confirmStartingAbilities(witch, witchAbilities);
assert.equal(witch.system.corruption, 11);
assert.equal(getBasePsyRating(witch), 3);
assert.equal(getAvailableExperience(witch), 3750);
assert.ok(skill(witch, "forbiddenLore", "Daemons"));
assert.ok(skill(witch, "psyniscience"));
assert.ok(witch.items.some(item => item.system?.key === "childOfTheWarp"));
assert.deepEqual(witch.items.filter(item => item.system?.key === "weaponTraining")
  .map(item => item.system.specialization).sort(), ["Primary", "Solid Projectile"]);
assert.ok(witch.items.some(item => item.flags?.doombc?.traitKey === "chaosPsyker"));
const witchOptions = { humanGear, archetypeGear: { sidearm: "laspistol", melee: "sword" } };
const witchPlan = await planStartingEquipment(witch, witchOptions);
assert.equal(witchPlan.cost, 0);
assert.equal(equipmentAt(witchPlan.items, "archetype:melee:1").quality, "good");
assert.equal(equipmentAt(witchPlan.items, "ammo:archetype:sidearm:1").quantity, 120);
assert.deepEqual(equipmentAt(witchPlan.items, "archetype:fixed:1").includedModifications, ["core:mono"]);
assert.deepEqual(witchPlan.items.filter(item => item.flags.doombc.startingEquipmentSlot.startsWith("archetype:fixed:"))
  .map(item => item.name), ["Knife", "Flak Uniform", "Flak Vest", "Psy Focus"]);
assert.equal(itemAt(witchPlan.items, "ammo:archetype:fixed:1"), undefined);
await confirmStartingEquipment(witch, { humanGear, archetypeGear: { sidearm: "stubRevolver", melee: "neuralWhip" } });
assert.equal(witch.system.creation.step, "complete");
assert.equal(equipmentAt(witch.items, "ammo:archetype:sidearm:1").quantity, 24);
assert.equal(itemAt(witch.items, "archetype:melee:1").name, "Neural Whip");
assert.equal(witch.system.experience.spent, 0);

assert.equal(getMentalDisorder(3), "Мания величия");
assert.equal(getMentalDisorder(4), "Гермофобия");
assert.equal(getMentalDisorder(98), "Тревожное расстройство");
assert.equal(getMentalDisorder(99), "Галлюцинации");
assert.throws(() => getMentalDisorder(101), /от 1 до 100/);
assert.equal(new Set(Array.from({ length: 100 }, (_, index) => getMentalDisorder(index + 1))).size, 34);

const fugitive = character("Fugitive Psyker test");
await reachArchetype(fugitive, "human");
const updateFugitive = fugitive.update;
fugitive.update = async () => { throw new Error("Cannot finish Fugitive Psyker archetype"); };
await assert.rejects(applyArchetype(fugitive, "fugitivePsyker"), /Cannot finish Fugitive/);
assert.equal(fugitive.flags.doombc?.startingDisorder, undefined);
assert.equal(fugitive.items.some(item => item.type === "archetype"), false);
fugitive.update = updateFugitive;
await applyArchetype(fugitive, "fugitivePsyker");
assert.deepEqual(fugitive.system.wounds, { max: 10, value: 10 });
assert.equal(fugitive.system.characteristics.willpower.modifier, 10);
assert.equal(fugitive.system.characteristics.intelligence.modifier, -3);
assert.equal(fugitive.system.corruption, 1);
assert.equal(fugitive.system.psykerBinding, "bound");
assert.equal(fugitive.system.experience.startingCredits.psychicPowers, 1000);
const startingDisorder = fugitive.flags.doombc.startingDisorder;
assert.deepEqual(startingDisorder, {
  name: "Галлюцинации", roll: 100, severity: 0, minimumSeverity: -2, incurable: true
});
await reachAbilities(fugitive);
await confirmStartingAbilities(fugitive, {
  commonLore: ["Imperium", "Imperial Guard", "War", "Underworld"], trade: "Engineer",
  dodgeOrParry: "parry", strongMindedOrWarpWhisper: "warpWhisper"
});
assert.equal(getBasePsyRating(fugitive), 2);
assert.equal(skill(fugitive, "psyniscience").system.advance, 10);
for (const specialization of ["Warp", "Daemons", "Psykers"]) {
  assert.equal(skill(fugitive, "forbiddenLore", specialization).system.advance, 10);
}
assert.ok(fugitive.items.some(item => item.system?.key === "warpWhisper"));
assert.equal(fugitive.items.find(item => item.system?.key === "resistance").system.specialization, "Psychic Powers");
assert.ok(fugitive.items.some(item => item.flags?.doombc?.traitKey === "imperialSanctioning"));
const fugitivePlan = await planStartingEquipment(fugitive, { humanGear });
assert.equal(fugitivePlan.cost, 0);
assert.equal(itemAt(fugitivePlan.items, "archetype:fixed:1").name, "Force Staff");
assert.deepEqual(equipmentAt(fugitivePlan.items, "archetype:fixed:2").includedModifications, ["core:mono"]);
assert.equal(itemAt(fugitivePlan.items, "archetype:fixed:3").name, "Flak Uniform");
await confirmStartingEquipment(fugitive, { humanGear });
assert.equal(fugitive.system.creation.step, "complete");
assert.equal(fugitive.system.experience.spent, 0);
assert.equal(getAvailableExperience(fugitive), 3750);
assert.deepEqual(fugitive.flags.doombc.startingDisorder, startingDisorder);

const skitarii = character("Skitarii test");
await reachArchetype(skitarii, "human");
await applyArchetype(skitarii, "skitarii");
assert.deepEqual(skitarii.system.wounds, { max: 14, value: 14 });
assert.equal(skitarii.system.characteristics.perception.modifier, 5);
assert.equal(skitarii.system.characteristics.toughness.modifier, 2);
await reachAbilities(skitarii);
const skitariiAbilities = {
  commonLore: ["Imperium", "Imperial Guard", "War", "Tech"], trade: "Engineer",
  commandOrIntimidate: "command", securityOrStealth: "security", defenseTraining: "parry",
  meleeTraining: ["Sword", "Axe"], weaponTraining: ["Bolt", "Shock", "Power"],
  exoticWeaponTraining: ["Galvanic", "Flechette", "Transon"],
  ambidextrousOrTechnicalKnock: "technicalKnock", closeFighting: "bodyguard", resilienceTalent: "orthoproxy",
  precisionTalent: "marksman", twoWeaponOrScanning: "scanningAdvance", movementTalent: "reposition"
};
await assert.rejects(confirmStartingAbilities(skitarii, {
  ...skitariiAbilities, exoticWeaponTraining: ["Rad", " rad ", "Arc"]
}), /3 разных специализаций/);
await confirmStartingAbilities(skitarii, skitariiAbilities);
assert.equal(skill(skitarii, "awareness").system.advance, 10);
assert.equal(skill(skitarii, "parry").system.advance, 10);
assert.ok(skill(skitarii, "operateAeronautica"));
assert.ok(skill(skitarii, "operateSurface"));
assert.deepEqual(skitarii.items.filter(item => item.system?.key === "exoticWeaponTraining")
  .map(item => item.system.specialization), ["Galvanic", "Flechette", "Transon"]);
assert.ok(skitarii.items.some(item => item.flags?.doombc?.traitKey === "myOwnMaster"));
assert.ok(skitarii.items.some(item => item.system?.key === "scanningAdvance"));

const skitariiGear = {
  primary: "arcRifle", sidearm: "flechetteBlaster", melee: [{ uuid: "core:transonicBlade" }],
  weaponMods: [...renegadeGear.weaponMods, { uuid: "core:mono" }],
  modules: [{ uuid: "core:rangerVisors" }, { uuid: "core:targetFocusModule" }]
};
const skitariiOptions = { humanGear, archetypeGear: skitariiGear };
const skitariiPreview = getStartingEquipment(skitarii).archetypeGear;
assert.equal(skitariiPreview.freeQualityUpgrades, 3);
assert.ok(skitariiPreview.choices.modules.suggestions.some(({ uuid }) => uuid === "core:rangerVisors"));
await assert.rejects(planStartingEquipment(skitarii, {
  ...skitariiOptions, archetypeGear: { ...skitariiGear, modules: [{ uuid: "core:bionicEye", quantity: 2 }] }
}), /не подходит/);
await assert.rejects(planStartingEquipment(skitarii, {
  ...skitariiOptions, exchanges: [{ target: "archetype:fixed:1", modifications: ["core:mono", "core:redDot", "core:thermal"] }]
}), /нельзя обменять/);
const freeUpgrades = ["archetype:fixed:1", "archetype:sidearm:1", "archetype:modules:2"];
await assert.rejects(planStartingEquipment(skitarii, {
  ...skitariiOptions, freeUpgrades: [...freeUpgrades, "archetype:melee:1"]
}), /для 3 предметов/);
await assert.rejects(planStartingEquipment(skitarii, {
  ...skitariiOptions, freeUpgrades: ["archetype:fixed:1", "archetype:fixed:1"]
}), /разные позиции/);
await assert.rejects(planStartingEquipment(skitarii, {
  ...skitariiOptions, archetypeGear: { ...skitariiGear, weaponMods: [{ uuid: "core:mono", quantity: 7 }] },
  freeUpgrades: ["archetype:weaponMods:1"]
}), /для 3 предметов/);
await assert.rejects(planStartingEquipment(skitarii, {
  ...skitariiOptions, archetypeGear: { ...skitariiGear, primary: "radiumCarbine" },
  freeUpgrades: ["archetype:primary:1"]
}), /превышать Best/);
const skitariiPlan = await planStartingEquipment(skitarii, { ...skitariiOptions, freeUpgrades });
assert.equal(skitariiPlan.cost, 0);
assert.equal(equipmentAt(skitariiPlan.items, "archetype:fixed:1").includedModifications.length, 6);
assert.equal(equipmentAt(skitariiPlan.items, "archetype:fixed:1").quality, "good");
assert.equal(equipmentAt(skitariiPlan.items, "archetype:sidearm:1").quality, "best");
assert.equal(equipmentAt(skitariiPlan.items, "archetype:modules:1").quality, "good");
assert.equal(equipmentAt(skitariiPlan.items, "archetype:modules:2").quality, "good");
assert.equal(equipmentAt(skitariiPlan.items, "ammo:archetype:primary:1").quantity, 120);
assert.equal(equipmentAt(skitariiPlan.items, "ammo:archetype:sidearm:1").quantity, 400);
const skitariiWithPaidUpgrade = {
  ...skitariiOptions, freeUpgrades, upgrades: [{ target: "archetype:primary:1", steps: 1 }]
};
assert.equal((await planStartingEquipment(skitarii, skitariiWithPaidUpgrade)).cost, 1);
await confirmStartingEquipment(skitarii, skitariiWithPaidUpgrade);
assert.equal(skitarii.system.creation.step, "complete");
assert.equal(itemAt(skitarii.items, "archetype:fixed:1").name, "Skitarii War Plate");
assert.equal(equipmentAt(skitarii.items, "archetype:fixed:1").exchangeable, false);
assert.equal(checkTalentPrerequisites(skitarii, "cyberdeacon").requirements
  .find(requirement => requirement.type === "skitariiWarPlate").met, true);

const heretek = character("Heretek test");
await reachArchetype(heretek, "human");
await applyArchetype(heretek, "heretek");
assert.deepEqual(heretek.system.wounds, { max: 15, value: 15 });
assert.equal(heretek.system.characteristics.intelligence.modifier, 5);
assert.equal(heretek.system.characteristics.toughness.modifier, 2);
assert.equal(heretek.system.experience.startingCredits.technoMiracles, 750);
await reachAbilities(heretek);
assert.ok(checkTalentPrerequisites(heretek, "minionOfChaos", "Machine (Ordinary)").requirements
  .some(requirement => requirement.key === "infamy" && !requirement.met));
await confirmStartingAbilities(heretek, {
  commonLore: ["Imperium", "Imperial Guard", "War", "Tech"], trade: "Chymist",
  awarenessOrMedicae: "medicae", dodgeOrParry: "dodge", commerceOrSecurity: "commerce",
  forbiddenLore: "Archeotech", scholasticLore: "Chymistry", additionalTrade: "engineer",
  weaponTraining: ["Bolt", "Las", "Primary", "Shock"], exoticWeaponTraining: "Phosphor",
  memoryTalent: "virtualMemory", meditationOrTotalRecall: "meditation", armourMongerOrWeaponTech: "weaponTech",
  minionOrColdHearted: "minionOfChaos"
});
assert.equal(skill(heretek, "commonLore", "Tech").system.advance, 20);
assert.equal(skill(heretek, "forbiddenLore", "Mechanicum").system.advance, 10);
assert.ok(skill(heretek, "forbiddenLore", "Archeotech"));
assert.ok(skill(heretek, "trade", "Engineer"));
assert.equal(heretek.items.find(item => item.system?.key === "minionOfChaos").system.specialization, "Machine (Lesser)");
assert.ok(!checkTalentPrerequisites(heretek, "minionOfChaos", "Machine (Ordinary)").requirements
  .some(requirement => requirement.key === "infamy"));
assert.ok(checkTalentPrerequisites(heretek, "minionOfChaos", "Human (Ordinary)").requirements
  .some(requirement => requirement.key === "infamy" && !requirement.met));
assert.equal(getAvailableExperience(heretek), 3750);
const heretekGear = {
  sidearm: "phosphorBlastPistol", melee: "poleaxe",
  cybernetics: [
    { uuid: "core:bionicEye", quality: "good" }, { uuid: "core:bionicArm" },
    { uuid: "core:corticalImplant" }, { uuid: "core:autosanguine" }
  ],
  mechanicumCybernetics: ["efmCircuits", "noosphericEmitters", "maglevCoils"].map(key => ({ uuid: `core:${key}` })),
  mechadendrites: [{ uuid: "core:mechatendril" }, { uuid: "core:plasmaCutter" }]
};
await assert.rejects(planStartingEquipment(heretek, {
  humanGear, archetypeGear: heretekGear, freeUpgrades: ["archetype:fixed:1"]
}), /доступные выборы/);
await assert.rejects(planStartingEquipment(heretek, {
  humanGear, archetypeGear: { ...heretekGear, cybernetics: [{ uuid: "core:corticalImplant", quantity: 4, quality: "best" }] }
}), /не подходит/);
await assert.rejects(planStartingEquipment(heretek, {
  humanGear, archetypeGear: { ...heretekGear, mechanicumCybernetics: [{ uuid: "core:rangerVisors", quantity: 3 }] }
}), /не подходит/);
const heretekPlan = await planStartingEquipment(heretek, { humanGear, archetypeGear: heretekGear });
assert.equal(heretekPlan.cost, 0);
assert.equal(equipmentAt(heretekPlan.items, "archetype:fixed:3").quality, "best");
assert.equal(equipmentAt(heretekPlan.items, "archetype:fixed:5").quality, "good");
assert.equal(equipmentAt(heretekPlan.items, "archetype:melee:1").quality, "best");
assert.deepEqual(equipmentAt(heretekPlan.items, "archetype:melee:1").includedModifications, ["core:mono"]);
assert.equal(equipmentAt(heretekPlan.items, "archetype:cybernetics:1").quality, "good");
assert.equal(equipmentAt(heretekPlan.items, "archetype:cybernetics:2").quality, "best");
assert.equal(equipmentAt(heretekPlan.items, "archetype:cybernetics:3").quality, "good");
assert.equal(equipmentAt(heretekPlan.items, "archetype:mechadendrites:1").quality, "best");
assert.equal(equipmentAt(heretekPlan.items, "archetype:mechadendrites:2").quality, "common");
assert.equal(equipmentAt(heretekPlan.items, "ammo:archetype:sidearm:1").quantity, 24);
await confirmStartingEquipment(heretek, { humanGear, archetypeGear: heretekGear });
assert.equal(heretek.system.creation.step, "complete");
assert.equal(heretek.system.experience.spent, 0);
assert.equal(heretek.system.experience.startingCredits.technoMiracles, 750);

const apostate = character("Apostate test");
await reachArchetype(apostate, "human");
await applyArchetype(apostate, "apostate");
assert.deepEqual(apostate.system.wounds, { max: 12, value: 12 });
assert.equal(apostate.system.characteristics.fellowship.modifier, 5);
assert.equal(apostate.system.characteristics.intelligence.modifier, 2);
await reachAbilities(apostate);
const apostateInfamy = apostate.system.infamy.value;
const apostateAbilities = {
  commonLore: ["Imperium", "Imperial Guard", "War", "Tech"], trade: "Chymist",
  scholasticLore: ["Occult", "Numerology", "Tactica Imperialis"], forbiddenLore: ["Heresy", "Warp", "Daemons"],
  dodgeOrParry: "parry", interrogateOrSleightOfHand: "sleightOfHand", intimidateOrCommerce: "commerce",
  utilitySkill: "logic", charmOrDeceive: "charm", commandOrInquiry: "inquiry",
  hatred: ["Ecclesiarchy", "Inquisition"], peer: ["Daemons", "Free Traders"], weaponTraining: ["Las", "Chain", "Solid Projectile"],
  subtleTalent: "cluesFromTheCrowds", presenceTalent: "radiantPresence", socialTalent: "mimic", leadershipTalent: "Human (Ordinary)",
  coverUpCells: [{ name: "Port", infamy: 4 }, { name: "Archive", infamy: 3 }, { name: "Hive", infamy: 3 }]
};
assert.equal(getStartingAbilities(apostate).choices.find(choice => choice.key === "coverUpCells").infamyBudget, 10);
await assert.rejects(confirmStartingAbilities(apostate, { ...apostateAbilities, coverUpCells: [{ name: "Port", infamy: 5 }] }), /от 1 до 4/);
await assert.rejects(confirmStartingAbilities(apostate, { ...apostateAbilities, coverUpCells: apostateAbilities.coverUpCells.slice(1) }), /10 Inf/);
await assert.rejects(confirmStartingAbilities(apostate, {
  ...apostateAbilities, coverUpCells: [{ name: "Port", infamy: 4 }, { name: " PORT ", infamy: 3 }, { name: "Hive", infamy: 3 }]
}), /разные названия/);
const apostateUpdate = apostate.update;
apostate.update = async function (changes) {
  if (changes["system.creation.completed.abilities"]) throw new Error("Cannot finish Apostate abilities");
  return apostateUpdate.call(this, changes);
};
await assert.rejects(confirmStartingAbilities(apostate, apostateAbilities), /Cannot finish/);
apostate.update = apostateUpdate;
await confirmStartingAbilities(apostate);
assert.equal(apostate.system.infamy.value, apostateInfamy);
assert.equal(apostate.system.coverUpCells, 3);
assert.deepEqual(apostate.items.filter(item => item.flags?.doombc?.traitKey === "coverUpCell")
  .map(item => [item.flags.doombc.traitSpecialization, item.flags.doombc.traitRating]), [["Port", 4], ["Archive", 3], ["Hive", 3]]);
assert.equal(skill(apostate, "charm").system.advance, 10);
assert.equal(skill(apostate, "inquiry").system.advance, 10);
assert.ok(skill(apostate, "linguistics", "True Tongue"));
assert.equal(apostate.items.find(item => item.system?.key === "minionOfChaos").system.specialization, "Human (Ordinary)");
const humanRequirements = checkTalentPrerequisites(apostate, "minionOfChaos", "Human (Ordinary)").requirements;
assert.ok(humanRequirements.some(requirement => requirement.key === "command"));
assert.ok(!humanRequirements.some(requirement => requirement.key === "infamy"));
assert.ok(checkTalentPrerequisites(apostate, "minionOfChaos", "Daemon (Ordinary)").requirements
  .some(requirement => requirement.key === "infamy" && !requirement.met));
const apostateGear = {
  sidearm: "autopistol", melee: [{ uuid: "core:longChainsword" }], armor: "meshArmour", device: "hololith", tools: "disguiseKit"
};
const apostatePlan = await planStartingEquipment(apostate, { humanGear, archetypeGear: apostateGear });
assert.equal(equipmentAt(apostatePlan.items, "archetype:sidearm:1").quality, "best");
assert.equal(equipmentAt(apostatePlan.items, "ammo:archetype:sidearm:1").quantity, 72);
assert.equal(equipmentAt(apostatePlan.items, "archetype:melee:1").quality, "good");
assert.equal(equipmentAt(apostatePlan.items, "archetype:device:1").quality, "good");
assert.equal(equipmentAt(apostatePlan.items, "archetype:tools:1").quality, "best");
await confirmStartingEquipment(apostate, { humanGear, archetypeGear: apostateGear });
assert.equal(apostate.system.creation.step, "complete");

const heresiarch = character("Heresiarch test");
await reachArchetype(heresiarch, "human");
await applyArchetype(heresiarch, "heresiarch");
assert.deepEqual(heresiarch.system.wounds, { max: 12, value: 12 });
assert.equal(heresiarch.system.characteristics.intelligence.modifier, 5);
assert.equal(heresiarch.system.characteristics.willpower.modifier, 2);
await reachAbilities(heresiarch);
await confirmStartingAbilities(heresiarch, {
  commonLore: ["Imperium", "Imperial Guard", "War", "Tech"], trade: "Chymist",
  dodgeOrParry: "dodge", interrogateOrIntimidate: "intimidate", inquiryOrScrutiny: "scrutiny",
  meleeTraining: ["Sword", "Knife"], weaponTraining: ["Las", "Primary", "Shock"], ritualTalent: "ritePuzzler"
});
assert.equal(skill(heresiarch, "command").system.advance, 10);
assert.equal(skill(heresiarch, "scrutiny").system.advance, 10);
assert.equal(skill(heresiarch, "scholasticLore", "Occult").system.advance, 10);
assert.equal(skill(heresiarch, "forbiddenLore", "Daemons").system.advance, 20);
assert.ok(skill(heresiarch, "linguistics", "Battle Cant"));
assert.equal(heresiarch.items.find(item => item.system?.key === "minionOfChaos").system.specialization, "Daemon (Greater)");
const daemonRequirements = checkTalentPrerequisites(heresiarch, "minionOfChaos", "Daemon (Ordinary)").requirements;
assert.ok(daemonRequirements.some(requirement => requirement.key === "willpower"));
assert.ok(!daemonRequirements.some(requirement => requirement.key === "infamy"));
assert.ok(checkTalentPrerequisites(heresiarch, "minionOfChaos", "Human (Ordinary)").requirements
  .some(requirement => requirement.key === "infamy" && !requirement.met));
const heresiarchGear = {
  sidearm: "autopistol", melee: [{ uuid: "core:sword" }], armor: "fullFlakArmour", mysticTool: [{ uuid: "core:leadCage" }],
  tomes: [{ uuid: "core:unholyTomes", topic: "Daemons" }, { uuid: "core:unholyTomes", topic: "Warp lore" }],
  ritualRecords: ["recordChains", "recordThousandEyes", "recordSealOfContempt", "recordWordOfPowerBinding"].map(key => ({ uuid: `core:${key}` }))
};
const ritualPreview = getStartingEquipment(heresiarch).archetypeGear.choices.ritualRecords;
assert.equal(ritualPreview.totalRarity, 11);
assert.equal(ritualPreview.suggestions.find(({ uuid }) => uuid === "core:recordChains").rarity, 2);
assert.equal(ritualPreview.suggestions.find(({ uuid }) => uuid === "core:recordWordOfPowerBinding").rarity, 3);
const planHeresiarch = changes => planStartingEquipment(heresiarch, { humanGear, archetypeGear: { ...heresiarchGear, ...changes } });
await assert.rejects(planHeresiarch({ tomes: [heresiarchGear.tomes[1], { uuid: "core:unholyTomes", topic: "  WARP   LORE " }] }), /отдельную тему/);
await assert.rejects(planHeresiarch({ tomes: [{ uuid: "core:unholyTomes", topic: "Daemons", quantity: 2 }] }), /отдельную тему/);
await assert.rejects(planHeresiarch({ ritualRecords: heresiarchGear.ritualRecords.slice(1) }), /должна быть 11/);
await assert.rejects(planHeresiarch({ ritualRecords: [...heresiarchGear.ritualRecords, { uuid: "core:recordChains" }] }), /должна быть 11/);
templates["Item.rareRitualRecord"] = itemTemplate("Rare ritual record", "gear", { rarity: 4, category: "ritualRecord" });
await assert.rejects(planHeresiarch({ ritualRecords: [{ uuid: "Item.rareRitualRecord" }] }), /не подходит/);
await assert.rejects(planHeresiarch({ mysticTool: [{ uuid: "core:loudHailer" }] }), /не подходит/);
await assert.rejects(planHeresiarch({ melee: [{ uuid: "core:powerSword" }] }), /не подходит/);
const athamePlan = await planHeresiarch({ melee: [{ uuid: "core:sacrificialAthame" }], mysticTool: [{ uuid: "core:combiTool" }] });
assert.equal(equipmentAt(athamePlan.items, "archetype:melee:1").rarity, 5);
const heresiarchPlan = await planHeresiarch();
assert.equal(equipmentAt(heresiarchPlan.items, "archetype:melee:1").form, "runic");
assert.equal(equipmentAt(heresiarchPlan.items, "archetype:melee:1").quality, "best");
assert.equal(equipmentAt(heresiarchPlan.items, "archetype:armor:1").quality, "good");
await confirmStartingEquipment(heresiarch, { humanGear, archetypeGear: heresiarchGear });
assert.equal(heresiarch.system.creation.step, "complete");
assert.equal(equipmentAt(heresiarch.items, "archetype:tomes:2").topic, "Warp lore");
assert.equal(equipmentAt(heresiarch.items, "archetype:ritualRecords:4").category, "ritualRecord");
assert.equal(heresiarch.system.experience.spent, 0);

const numen = character("Numen test");
await reachArchetype(numen, "human");
assert.deepEqual(listCoreArchetypes().find(({ key }) => key === "numen").characteristicBonusChoices.amounts, [5, 2]);
await assert.rejects(applyArchetype(numen, "numen"), /две разные характеристики/);
await assert.rejects(applyArchetype(numen, "numen", { characteristicBonuses: { infamy: 5, strength: 2 } }), /две разные/);
await assert.rejects(applyArchetype(numen, "numen", { characteristicBonuses: { strength: 5, perception: 5 } }), /две разные/);
const bonuses = { strength: 5, agility: 2 };
const numenUpdate = numen.update;
numen.update = async () => { throw new Error("Cannot finish Numen archetype"); };
await assert.rejects(applyArchetype(numen, "numen", { characteristicBonuses: bonuses }), /Cannot finish/);
assert.ok(!numen.items.some(item => item.type === "archetype"));
numen.update = numenUpdate;
await applyArchetype(numen, "numen", { characteristicBonuses: bonuses });
assert.equal(numen.system.wounds.max, 13);
assert.equal(numen.system.characteristics.strength.modifier, 5);
assert.equal(numen.system.characteristics.agility.modifier, 2);
assert.deepEqual(numen.items.find(item => item.type === "archetype").system.characteristicBonuses, bonuses);
await reachAbilities(numen);
const numenChoices = getStartingAbilities(numen).choices;
assert.equal(numenChoices.find(choice => choice.key === "commonLore").count, 6);
assert.equal(numenChoices.find(choice => choice.key === "divinelyGifted").gifts.length, 0);
const tierOneOptions = numenChoices.find(choice => choice.key === "tierOneTalents").talentOptions;
assert.ok(!tierOneOptions.some(({ key }) => key === "jaded" || key === "enemy"));
assert.ok(tierOneOptions.find(({ key }) => key === "minionOfChaos").specializations.every(spec => spec.endsWith("(Lesser)")));
const tierOneTalents = [
  "ambidextrous", "quickDraw", "lightningReflexes", "combatSense", "catfall", "deadeyeShot", "cluesFromTheCrowds",
  { key: "heightenedSenses", specialization: "Sight" }, { key: "heightenedSenses", specialization: "Hearing" },
  { key: "weaponTraining", specialization: "Las" }, { key: "minionOfChaos", specialization: "Human (Lesser)" },
  { key: "peer", specialization: "Free Traders" }
];
const numenAbilities = {
  commonLore: ["Imperium", "Imperial Guard", "War", "Tech", "Tech-Priests", "Underworld"], trade: "Chymist",
  scholasticLore: ["Occult", "Numerology"], forbiddenLore: ["Warp", "Daemons"],
  acrobaticsOrAthletics: "athletics", charmOrIntimidate: "charm", medicaeOrTechUse: "medicae", stealthOrSecurity: "stealth",
  tierOneTalents, tierTwoTalents: ["foresight", { key: "minionOfChaos", specialization: "Beast (Ordinary)" }],
  divinelyGifted: { type: "mutation", name: "крылья", submutation: "Крылья Летучей Мыши" }, fatedPath: "гладиатор"
};
await assert.rejects(confirmStartingAbilities(numen, {
  ...numenAbilities, commonLore: ["Imperium", "Imperial Guard", "War", "Tech", "Underworld", "war"]
}), /6 разных специализаций/);
await assert.rejects(confirmStartingAbilities(numen, { ...numenAbilities, tierOneTalents: tierOneTalents.slice(1) }), /12 стартовых/);
await assert.rejects(confirmStartingAbilities(numen, { ...numenAbilities, tierOneTalents: [...tierOneTalents.slice(1), "quickDraw"] }), /уже выбран/);
await assert.rejects(confirmStartingAbilities(numen, {
  ...numenAbilities, tierTwoTalents: ["foresight", { key: "minionOfChaos", specialization: "Beast (Greater)" }]
}), /уровня 2/);
await assert.rejects(confirmStartingAbilities(numen, { ...numenAbilities, fatedPath: "Чемпион-Терминатор" }), /Элитный Архетип/);
await assert.rejects(confirmStartingAbilities(numen, { ...numenAbilities, divinelyGifted: { type: "gift", name: "Лик Нургла" } }), /своего Покровителя/);
await assert.rejects(confirmStartingAbilities(numen, { ...numenAbilities, divinelyGifted: { type: "mutation", name: "Крылья" } }), /субмутацию/);
for (const name of ["Знания Веков", "Доспехи Богов"]) {
  await assert.rejects(confirmStartingAbilities(numen, { ...numenAbilities, divinelyGifted: { type: "mutation", name } }), /доступную мутацию/);
}
await confirmStartingAbilities(numen, numenAbilities);
assert.equal(numen.items.filter(item => item.type === "talent").length, 15);
assert.equal(numen.items.filter(item => item.type === "skill" && item.system.key === "commonLore").length, 6);
assert.equal(numen.items.find(item => item.flags?.doombc?.traitKey === "divinelyGiftedMutation").name,
  "Крылья (Крылья Летучей Мыши)");
assert.equal(numen.items.find(item => item.flags?.doombc?.traitKey === "fatedPath").flags.doombc.traitSpecialization, "Гладиатор");

const numenGear = {
  melee: [{ uuid: "core:chainsword" }, { uuid: "core:longChainsword" }],
  ranged: [{ uuid: "core:plasmaGun" }], armor: [{ uuid: "core:fullFlakArmour" }],
  weaponMods: [{ uuid: "core:mono", quantity: 6 }], armorMods: [{ uuid: "core:insulated", quantity: 3 }]
};
const numenGearPreview = getStartingEquipment(numen).archetypeGear.choices;
assert.equal(numenGearPreview.ranged.suggestions.find(({ uuid }) => uuid === "core:plasmaGun").rarity, 2);
assert.equal(numenGearPreview.armor.suggestions.find(({ uuid }) => uuid === "core:fullFlakArmour").quality, "best");
assert.ok(!numenGearPreview.ranged.suggestions.some(({ uuid }) => uuid === "core:legionFragGrenade"));
const planNumen = changes => planStartingEquipment(numen, { humanGear, archetypeGear: { ...numenGear, ...changes } });
await assert.rejects(planNumen({ melee: numenGear.melee.slice(1) }), /требуется 2 шт/);
await assert.rejects(planNumen({ armor: [{ uuid: "core:carapaceHelm" }] }), /не подходит/);
await assert.rejects(planNumen({ armor: [{ uuid: "core:fullFlakArmour", quality: "good" }] }), /не подходит/);
await assert.rejects(planNumen({ ranged: [{ uuid: "core:laspistol" }] }), /не подходит/);
await assert.rejects(planNumen({ ranged: [{ uuid: "core:legionFragGrenade" }] }), /не подходит/);
await assert.rejects(planNumen({ ranged: [{ uuid: "core:legionPlasmaGun" }] }), /не подходит/);
await assert.rejects(planNumen({ armorMods: [{ uuid: "core:mono", quantity: 3 }] }), /не подходит/);
const numenPlan = await planNumen();
assert.equal(equipmentAt(numenPlan.items, "archetype:melee:1").quality, "best");
assert.equal(equipmentAt(numenPlan.items, "archetype:melee:2").quality, "good");
assert.equal(equipmentAt(numenPlan.items, "archetype:ranged:1").quality, "common");
assert.equal(equipmentAt(numenPlan.items, "ammo:archetype:ranged:1").quantity, 80);
assert.equal(equipmentAt(numenPlan.items, "archetype:armor:1").quality, "best");
await confirmStartingEquipment(numen, { humanGear, archetypeGear: numenGear });
assert.equal(numen.system.creation.step, "complete");
assert.equal(numen.system.experience.spent, 0);

const alignedNumen = character("Aligned Numen test");
await reachArchetype(alignedNumen, "human");
await applyArchetype(alignedNumen, "numen", { characteristicBonuses: bonuses });
for (const category of ["pride", "disgrace", "motivation"]) await selectAspiration(alignedNumen, category, 1);
await confirmAspirations(alignedNumen);
await setPatronage(alignedNumen, "nurgle");
await setPatronageStereotype(alignedNumen, "meister");
const godGifts = getStartingAbilities(alignedNumen).choices.find(choice => choice.key === "divinelyGifted").gifts;
assert.ok(godGifts.includes("Лик Нургла"));
assert.ok(!godGifts.includes("Лик Тзинча"));
await assert.rejects(confirmStartingAbilities(alignedNumen, {
  ...numenAbilities, divinelyGifted: { type: "gift", name: "Лик Тзинча" }
}), /своего Покровителя/);
await confirmStartingAbilities(alignedNumen, { ...numenAbilities, divinelyGifted: { type: "gift", name: "лик нургла" } });
assert.equal(alignedNumen.items.find(item => item.flags?.doombc?.traitKey === "divinelyGiftedGift").name, "Лик Нургла");
assert.ok(!alignedNumen.items.some(item => item.flags?.doombc?.traitKey === "divinelyGiftedMutation"));

const ratling = character("Ratling test");
await applyRace(ratling, "ratling");
assert.deepEqual(Object.values(ratling.system.characteristics).map(({ base }) => base), [25, 35, 15, 20, 30, 25, 30, 25, 25]);
assert.equal(ratling.system.infamy.value, 14);
assert.equal(ratling.system.corruption, 0);
assert.equal(ratling.items.find(item => item.type === "race").system.bonusRolls, 1);
await setStartingExperience(ratling, 3450);
assert.equal(ratling.system.experience.total, 3450);
await setStartingExperience(ratling, 50, { applyFastLearner: true });
assert.equal(ratling.system.experience.total, 58);
await setStartingExperience(ratling, 3000, { applyFastLearner: true });
await setStartingExperience(ratling, 3000, { applyFastLearner: true });
assert.equal(ratling.system.experience.total, 3450);
await setCharacteristicMethod(ratling, "pointBuy");
assert.equal(ratling.system.creation.pointBuy.budget, 104);
await confirmPointBuy(ratling);
assert.equal(ratling.system.infamy.value, 16);
assert.equal(ratling.system.creation.shifts.available, 1);
await applyCharacteristicShift(ratling, "perception", "strength");
await skipSubrace(ratling);
assert.deepEqual(listCoreArchetypes("ratling").map(({ key }) => key),
  ["renegade", "pirate", "savage", "witch", "numen", "apostate", "heresiarch"]);
for (const key of ["skitarii", "fugitivePsyker", "apothecary"]) await assert.rejects(applyArchetype(ratling, key), /недоступен/);
await applyArchetype(ratling, "numen", { characteristicBonuses: { ballisticSkill: 5, perception: 2 } });
assert.deepEqual(ratling.system.wounds, { max: 9, value: 9 });
await reachAbilities(ratling);
const ratlingChoices = getStartingAbilities(ratling).choices;
assert.equal(ratlingChoices.find(({ key }) => key === "commonLore").count, 4);
assert.deepEqual(ratlingChoices.find(({ key }) => key === "trade").excluded, ["Cook"]);
const ratlingTalents = tierOneTalents.filter(entry => entry !== "combatSense" && entry.specialization !== "Sight")
  .concat("rapidReload", "coverUp");
const ratlingAbilities = { ...numenAbilities, commonLore: numenAbilities.commonLore.slice(0, 4), tierOneTalents: ratlingTalents };
await assert.rejects(confirmStartingAbilities(ratling, numenAbilities), /4 разных специализаций/);
await assert.rejects(confirmStartingAbilities(ratling, { ...ratlingAbilities, trade: " cook " }), /недоступно/);
await assert.rejects(confirmStartingAbilities(ratling, { ...ratlingAbilities, tierOneTalents }), /combatSense.*недоступен/);
await confirmStartingAbilities(ratling, ratlingAbilities);
assert.equal(skill(ratling, "stealth").system.advance, 10);
assert.equal(ratling.items.filter(item => item.system?.key === "stealth").length, 1);
assert.equal(skill(ratling, "sleightOfHand").system.advance, 10);
assert.ok(skill(ratling, "linguistics", "Low Gothic"));
assert.ok(skill(ratling, "trade", "Cook"));
assert.ok(skill(ratling, "trade", "Chymist"));
assert.equal(ratling.items.filter(item => item.type === "skill" && item.system.key === "commonLore").length, 4);
assert.deepEqual(ratling.items.filter(item => item.system?.key === "heightenedSenses").map(item => item.system.specialization),
  ["Sight", "Smell", "Taste", "Hearing"]);
const ratlingTraits = new Map(ratling.items.filter(item => item.type === "trait")
  .map(item => [item.flags.doombc.traitKey, item.flags.doombc.traitRating]));
for (const trait of ["runt", "barefoot", "theQuickAndTheDead"]) assert.ok(ratlingTraits.has(trait));
assert.equal(ratlingTraits.get("size"), -1);
assert.equal(ratlingTraits.get("unnaturalBallisticSkill"), 2);
assert.equal(ratlingTraits.get("unnaturalPerception"), 2);
assert.equal(ratlingTraits.get("fastLearner"), 15);
const ratlingGearPreview = getStartingEquipment(ratling);
assert.equal(ratlingGearPreview.raceKit, "ratling");
assert.deepEqual(ratlingGearPreview.ratlingGear.qualities, ["best", "common", "common", "good", "good"]);
assert.ok(ratlingGearPreview.archetypeGear.choices.weaponMods.suggestions.some(({ uuid }) => uuid === "core:compact"));
const ratlingGearSelection = {
  ratlingGear: humanGear,
  archetypeGear: { ...numenGear, weaponMods: [{ uuid: "core:compact" }, { uuid: "core:mono", quantity: 5 }] }
};
await assert.rejects(planStartingEquipment(ratling, { humanGear, archetypeGear: ratlingGearSelection.archetypeGear }), /только доступные выборы/);
await assert.rejects(planStartingEquipment(ratling, { ...ratlingGearSelection, ratlingGear: humanGear.slice(1) }), /пять предметов/);
await assert.rejects(planStartingEquipment(ratling, {
  ...ratlingGearSelection, ratlingGear: [...humanGear.slice(0, 4), { uuid: "core:hololith", quality: "best" }]
}), /не подходит/);
const ratlingPlan = await planStartingEquipment(ratling, ratlingGearSelection);
assert.equal(ratlingPlan.cost, 0);
assert.equal(ratlingPlan.items.filter(item => /^raceGear/.test(item.flags.doombc.startingEquipmentSlot)).length, 5);
assert.equal(itemAt(ratlingPlan.items, "voxBead").name, "Vox-Bead");
assert.equal(equipmentAt(ratlingPlan.items, "archetype:weaponMods:1").rarity, -1);
assert.equal(equipmentAt(ratlingPlan.items, "archetype:ranged:1").ogrynized, undefined);
await confirmStartingEquipment(ratling, ratlingGearSelection);
assert.equal(ratling.system.creation.step, "complete");
assert.equal(getAvailableExperience(ratling), 3450);

const squat = character("Squat test");
await applyRace(squat, "squat");
assert.deepEqual(Object.values(squat.system.characteristics).map(({ base }) => base), [25, 25, 30, 35, 20, 30, 25, 30, 20]);
assert.equal(squat.system.infamy.value, 14);
assert.equal(squat.system.corruption, 0);
const squatRace = squat.items.find(item => item.type === "race");
assert.equal(squatRace.system.bonusRolls, 1);
assert.equal(squatRace.system.isSpaceMarine, false);
await setStartingExperience(squat, 3000, { applyFastLearner: true });
assert.equal(squat.system.experience.total, 3300);
await setCharacteristicMethod(squat, "pointBuy");
assert.equal(squat.system.creation.pointBuy.budget, 104);
await confirmPointBuy(squat);
assert.equal(squat.system.infamy.value, 16);
assert.equal(squat.system.creation.shifts.available, 1);
await applyCharacteristicShift(squat, "intelligence", "fellowship");
await skipSubrace(squat);
assert.deepEqual(listCoreArchetypes("squat").map(({ key }) => key),
  ["renegade", "pirate", "savage", "noble", "witch", "apostate", "heresiarch"]);
for (const key of ["apothecary", "heretek", "numen"]) await assert.rejects(applyArchetype(squat, key), /недоступен/);
await applyArchetype(squat, "pirate");
assert.deepEqual(squat.system.wounds, { max: 13, value: 13 });
await reachAbilities(squat);
assert.equal(getStartingAbilities(squat).choices.find(({ key }) => key === "trade").value, 10);
await assert.rejects(confirmStartingAbilities(squat, pirateAbilities), /2 разных специализаций/);
await assert.rejects(confirmStartingAbilities(squat, { ...pirateAbilities, trade: ["Voidfarer", " voidfarer "] }), /2 разных специализаций/);
await confirmStartingAbilities(squat, { ...pirateAbilities, trade: ["Voidfarer", "Engineer"] });
assert.equal(skill(squat, "techUse").system.advance, 0);
assert.equal(skill(squat, "trade", "Voidfarer").system.advance, 10);
assert.equal(skill(squat, "trade", "Engineer").system.advance, 10);
assert.equal(skill(squat, "trade", "Technomat").system.advance, 0);
assert.equal(squat.items.filter(item => item.system?.key === "trade" && item.system.specialization === "Voidfarer").length, 1);
for (const key of ["hunkerDown", "tireless", "workaholic"]) assert.ok(squat.items.some(item => item.system?.key === key));
const squatTraits = new Map(squat.items.filter(item => item.type === "trait")
  .map(item => [item.flags.doombc.traitKey, item.flags.doombc.traitRating]));
for (const key of ["sturdy", "cleverHands", "hardAsStone", "sureTread", "voidInVeins"]) assert.ok(squatTraits.has(key));
assert.equal(squatTraits.get("blunted"), 1);
assert.equal(squatTraits.get("unnaturalStrength"), 2);
assert.equal(squatTraits.get("unnaturalToughness"), 4);
assert.equal(squatTraits.get("fastLearner"), 10);

const squatPreview = getStartingEquipment(squat);
assert.equal(squatPreview.raceKit, "squat");
assert.deepEqual(squatPreview.squatGear.qualities, ["best", "best", "good", "good", "good"]);
assert.equal(squatPreview.budget, Math.floor(squat.system.infamy.value / 10) + 2);
const squatGear = humanGear.map(({ uuid }, index) => ({ uuid, quality: index < 3 ? "good" : "best" }));
const squatGearSelection = { squatGear, archetypeGear: pirateGear };
await assert.rejects(planStartingEquipment(squat, { humanGear, archetypeGear: pirateGear }), /только доступные выборы/);
await assert.rejects(planStartingEquipment(squat, { ...squatGearSelection, squatGear: humanGear }), /три Good и два Best/);
await assert.rejects(planStartingEquipment(squat, {
  ...squatGearSelection, squatGear: [...squatGear.slice(0, 4), { uuid: "core:hololith", quality: "best" }]
}), /не подходит/);
const squatPurchase = { ...squatGearSelection, purchases: [{ uuid: "core:hololith", quantity: 4 }] };
const squatPlan = await planStartingEquipment(squat, squatPurchase);
assert.equal(squatPlan.cost, 4);
assert.equal(squatPlan.remaining, 0);
assert.equal(itemAt(squatPlan.items, "voxBead").name, "Vox-Bead");
assert.equal(equipmentAt(squatPlan.items, "raceGear1").quality, "good");
assert.equal(equipmentAt(squatPlan.items, "raceGear4").quality, "best");
await assert.rejects(planStartingEquipment(squat, { ...squatPurchase, purchases: [{ uuid: "core:hololith", quantity: 5 }] }), /доступно 4/);
await confirmStartingEquipment(squat, squatPurchase);
assert.equal(squat.system.creation.step, "complete");
assert.equal(getAvailableExperience(squat), 3300);

const beastman = character("Beastman test");
await applyRace(beastman, "beastman");
assert.deepEqual(Object.values(beastman.system.characteristics).map(({ base }) => base), [25, 25, 35, 35, 25, 15, 25, 25, 15]);
assert.equal(beastman.system.infamy.value, 14);
assert.equal(beastman.system.corruption, 5);
assert.equal(beastman.items.find(item => item.type === "race").system.bonusRolls, 2);
await setStartingExperience(beastman, 3000, { applyFastLearner: true });
assert.equal(beastman.system.experience.total, 3600);
await setCharacteristicMethod(beastman, "pointBuy");
assert.equal(beastman.system.creation.pointBuy.budget, 107);
await confirmPointBuy(beastman);
assert.equal(beastman.system.corruption, 5);
assert.equal(beastman.system.creation.shifts.available, 2);
await applyCharacteristicShift(beastman, "agility", "intelligence");
await applyCharacteristicShift(beastman, "strength", "fellowship");
await skipSubrace(beastman);
assert.deepEqual(listCoreArchetypes("beastman").map(({ key }) => key),
  ["renegade", "pirate", "savage", "witch", "apostate", "heresiarch"]);
for (const key of ["apothecary", "noble", "numen"]) await assert.rejects(applyArchetype(beastman, key), /недоступен/);
await applyArchetype(beastman, "renegade");
assert.equal(beastman.system.wounds.max, 13);
await reachAbilities(beastman);
assert.equal(getTalentPurchaseDetails(beastman, "leapUp").cost, 150);
assert.equal(getAdvancementCost(beastman, "skill", 0, "alwaysAllied", "trade"), 300);
assert.equal(getAdvancementCost(human, "skill", 0, "alwaysAllied", "trade"), 100);
assert.equal(getStartingAbilities(beastman).choices.find(({ key }) => key === "commonLore").count, 2);
assert.ok(!getStartingAbilities(beastman).choices.some(({ key }) => key === "trade"));
const { trade: humanTrade, ...beastmanAbilities } = { ...selections, commonLore: ["War", "Imperium"] };
await confirmStartingAbilities(beastman, { ...beastmanAbilities, survivalOrStealth: "survival" });
assert.ok(skill(beastman, "linguistics", "Low Gothic"));
assert.equal(beastman.items.filter(item => item.system?.key === "survival").length, 1);
assert.ok(beastman.items.some(item => item.system?.key === "unarmedWarrior"));
assert.deepEqual(beastman.items.filter(item => item.system?.key === "heightenedSenses").map(item => item.system.specialization),
  ["Hearing", "Smell"]);
const beastmanTraits = beastman.items.filter(item => item.type === "trait").map(item => item.flags.doombc);
assert.deepEqual(beastmanTraits.filter(trait => trait.traitKey === "naturalWeapons").map(trait => [trait.traitSpecialization, trait.traitRating]),
  [["Рога", 1], ["Укус", 1], ["Когти", 1], ["Копыта", 1]]);
for (const [key, rating] of [["bite", 2], ["digitigrade", 1], ["unnaturalStrength", 2], ["unnaturalToughness", 2], ["fastLearner", 20]]) {
  assert.equal(beastmanTraits.find(trait => trait.traitKey === key).traitRating, rating);
}
assert.ok(beastmanTraits.some(trait => trait.traitKey === "stepchildrenOfTheGods"));

const beastmanPreview = getStartingEquipment(beastman);
assert.equal(beastmanPreview.raceKit, "beastman");
assert.deepEqual(beastmanPreview.beastmanGear.qualities, ["common", "common", "common", "good"]);
assert.equal(beastmanPreview.budget, Math.floor(beastman.system.infamy.value / 10));
const beastmanGear = humanGear.slice(0, 4).map(({ uuid }, index) => ({ uuid, quality: index === 3 ? "good" : "common" }));
const beastmanGearSelection = { beastmanGear, archetypeGear: renegadeGear };
await assert.rejects(planStartingEquipment(beastman, { ...beastmanGearSelection, beastmanGear: humanGear.slice(0, 4) }), /один Good/);
const beastmanPlan = await planStartingEquipment(beastman, beastmanGearSelection);
assert.equal(beastmanPlan.cost, 0);
assert.equal(itemAt(beastmanPlan.items, "voxBead"), undefined);
assert.equal(equipmentAt(beastmanPlan.items, "raceGear4").quality, "good");
await confirmStartingEquipment(beastman, beastmanGearSelection);
assert.equal(beastman.system.creation.step, "complete");

for (const key of ["leapUp", "jumper", "preternaturalSpeed", "sprint", "tireless", "steadyFootwork"]) {
  const details = getTalentPurchaseDetails(beastman, key);
  assert.equal(details.relation, "allied");
  assert.equal(details.cost, getAdvancementCost(beastman, "talent", details.level, "alwaysAllied"));
}
assert.equal(getTalentPurchaseDetails(beastman, "quickDraw").relation, "neutral");
assert.equal(getTalentPurchaseDetails(beastman, "mastery", { specialization: "Common Lore (Imperium)" }).cost, 1000);
for (const [key, spec, cost] of [["commonLore", "Imperium", 500], ["trade", "Engineer", 300],
  ["scholasticLore", "Occult", 300], ["forbiddenLore", "Warp", 300]]) {
  const purchase = await purchaseSkillAdvancement(beastman, key, spec);
  assert.equal(purchase.relation, "hostile");
  assert.equal(purchase.cost, cost);
}
const leapUp = await purchaseTalent(beastman, "leapUp");
assert.equal(leapUp.relation, "allied");
assert.equal(leapUp.cost, 150);
assert.equal(beastman.system.experience.purchases[0].advancementPatronage, "alwaysAllied");
assert.equal(getAvailableExperience(beastman), 2050);

async function reachBeastmanSubrace(actor) {
  await applyRace(actor, "beastman");
  await setCharacteristicMethod(actor, "pointBuy");
  await confirmPointBuy(actor);
  await applyCharacteristicShift(actor, "agility", "intelligence");
  await applyCharacteristicShift(actor, "strength", "fellowship");
}

const subraceCases = [
  { key: "slaangor", patronage: "slaanesh", stereotype: "bladeDancer", bonuses: ["agility", "perception"],
    trait: "digitigrade", rating: 3, talent: "slaangorFiendblood" },
  { key: "pestigor", patronage: "nurgle", stereotype: "meister", bonuses: ["toughness", "intelligence"],
    trait: "toxic", rating: 1, talent: "pestigorMourner" },
  { key: "khorngor", patronage: "khorne", stereotype: "vanguard", bonuses: ["weaponSkill", "strength"],
    trait: "brutalCharge", rating: 2, talent: "khorngorButcher", requirement: "hatred" },
  { key: "tzaangor", patronage: "tzeentch", stereotype: "sage", bonuses: ["intelligence", "fellowship"],
    talent: "tzaangorEnlightened", requirement: "forbiddenLore" }
];
assert.deepEqual(listCoreSubraces("beastman").map(({ key, patronage, xpCost }) => [key, patronage, xpCost]),
  subraceCases.map(({ key, patronage }) => [key, patronage, 750]));
assert.deepEqual(listCoreSubraces("spaceMarine"), []);
const otherRace = character("Non-Beastman subrace test");
await reachArchetype(otherRace, "human");
otherRace.system.creation.step = "subrace";
await assert.rejects(applySubrace(otherRace, "slaangor"), /требует расу/);
await assert.rejects(applySubrace(otherRace, "unknown"), /субрасы Core.*не найден/);
const customSubrace = { type: "subrace", name: "Custom Mutant", system: { parentRace: "Человек", xpCost: 500, corruption: 5 } };
await applySubrace(otherRace, { ...customSubrace, documentName: "Item", toObject: () => structuredClone(customSubrace) });
assert.equal(otherRace.system.experience.spent, 500);
assert.equal(otherRace.system.corruption, 5);
assert.equal(otherRace.system.creation.step, "archetype");

const characterTraits = actor => actor.items.filter(item => item.type === "trait").map(item => item.flags.doombc);
const naturalWeaponKinds = traits => traits.filter(trait => trait.traitKey === "naturalWeapons").map(trait => trait.traitSpecialization);
for (const example of subraceCases) {
  const { key, patronage, stereotype, bonuses, trait, rating, talent, requirement } = example;
  const actor = character(`Core ${key} test`);
  await reachBeastmanSubrace(actor);
  if (key === "slaangor") {
    await setStartingExperience(actor, 749);
    await assert.rejects(applySubrace(actor, key), /Нужно 750 XP, доступно 749 XP/);
    await setStartingExperience(actor, 3750);
    const actorUpdate = actor.update;
    actor.update = async () => { throw new Error("Cannot update subrace Actor"); };
    await assert.rejects(applySubrace(actor, key), /Cannot update/);
    assert.ok(!actor.items.some(item => item.type === "subrace"));
    assert.equal(actor.system.experience.spent, 0);
    actor.update = actorUpdate;
  }
  await applySubrace(actor, key);
  assert.equal(actor.system.creation.step, "archetype");
  assert.equal(actor.system.patronage, patronage);
  assert.equal(actor.system.experience.spent, 750);
  for (const characteristic of bonuses) assert.equal(actor.system.characteristics[characteristic].modifier, 5);
  await applyArchetype(actor, "renegade");
  await completeExampleAspirations(actor);
  await assert.rejects(setPatronage(actor, "undivided"), /требует Покровительство/);
  await assert.rejects(setPatronageStereotype(actor, patronage === "nurgle" ? "sage" : "meister"), /не относится/);
  await setPatronage(actor, patronage);
  await setPatronageStereotype(actor, stereotype);
  if (key === "tzaangor") assert.equal(getAdvancementCost(actor, "skill", 0, "alwaysAllied", "trade"), 100);
  await confirmStartingAbilities(actor, beastmanAbilities);
  const traits = characterTraits(actor);
  if (trait) assert.deepEqual(traits.filter(entry => entry.traitKey === trait).map(entry => entry.traitRating), [rating]);
  if (key === "khorngor") assert.equal(actor.items.filter(item => item.system?.key === "frenzy").length, 1);
  if (key === "tzaangor") {
    assert.deepEqual(naturalWeaponKinds(traits), ["Укус", "Копыта"]);
    assert.ok(!traits.some(entry => ["aversionToOrder", "stepchildrenOfTheGods"].includes(entry.traitKey)));
    assert.ok(traits.some(entry => entry.traitKey === "clovenOne"));
  } else {
    assert.equal(naturalWeaponKinds(traits).length, 4);
  }
  const initialRequirements = checkTalentPrerequisites(actor, talent).requirements;
  assert.ok(initialRequirements.some(row => row.type === "subrace" && row.met));
  assert.ok(initialRequirements.some(row => row.key === "infamy" && !row.met));
  assert.ok(initialRequirements.some(row => row.key === "corruption" && !row.met));
  for (const other of subraceCases.filter(candidate => candidate.key !== key)) {
    assert.ok(checkTalentPrerequisites(actor, other.talent).requirements.some(row => row.type === "subrace" && !row.met));
  }
  await actor.update({ "system.corruption": 30, "system.infamy.value": 30 });
  if (requirement) {
    assert.ok(checkTalentPrerequisites(actor, talent).requirements.some(row => row.key === requirement && !row.met));
    if (requirement === "hatred") await actor.createEmbeddedDocuments("Item", [
      { type: "talent", name: "Hatred (Ecclesiarchy)", system: { key: "hatred", specialization: "Ecclesiarchy" } }
    ]);
    else await purchaseSkillAdvancement(actor, "forbiddenLore", "Daemons");
  }
  const learned = await purchaseTalent(actor, talent);
  assert.equal(learned.cost, 400);
  assert.equal(learned.relation, "allied");
  await confirmStartingEquipment(actor, beastmanGearSelection);
  await assert.rejects(applySubrace(actor, key), /уже выбрана субраса/);
}

async function buildAlignedBeastman(actor, patronage, stereotype) {
  await reachBeastmanSubrace(actor);
  await skipSubrace(actor);
  await applyArchetype(actor, "renegade");
  await completeExampleAspirations(actor);
  await setPatronage(actor, patronage);
  await setPatronageStereotype(actor, stereotype);
  await confirmStartingAbilities(actor, beastmanAbilities);
  await confirmStartingEquipment(actor, beastmanGearSelection);
}

const lateSlaangor = character("Slaangor mutation test");
await buildAlignedBeastman(lateSlaangor, "slaanesh", "bladeDancer");
assert.deepEqual(characterTraits(lateSlaangor).filter(entry => entry.traitKey === "digitigrade")
  .map(entry => entry.traitRating), [1]);
await applySubrace(lateSlaangor, "slaangor");
assert.deepEqual(characterTraits(lateSlaangor).filter(entry => entry.traitKey === "digitigrade")
  .map(entry => entry.traitRating), [3]);
assert.equal(lateSlaangor.system.creation.step, "complete");
assert.equal(lateSlaangor.system.experience.spent, 750);

const lateTzaangor = character("Tzaangor mutation retry test");
await buildAlignedBeastman(lateTzaangor, "tzeentch", "sage");
const intelligenceBeforeMutation = lateTzaangor.system.characteristics.intelligence.modifier;
await assert.rejects(applySubrace(lateTzaangor, "pestigor"), /требует подтверждённое Покровительство/);
assert.equal(lateTzaangor.system.experience.spent, 0);
const deleteTraits = lateTzaangor.deleteEmbeddedDocuments;
lateTzaangor.deleteEmbeddedDocuments = async () => { throw new Error("Cannot remove inherited traits"); };
await assert.rejects(applySubrace(lateTzaangor, "tzaangor"), /Cannot remove/);
assert.equal(lateTzaangor.flags.doombc.pendingCoreSubrace, "tzaangor");
assert.equal(lateTzaangor.system.experience.spent, 750);
lateTzaangor.deleteEmbeddedDocuments = deleteTraits;
await applySubrace(lateTzaangor, "tzaangor");
assert.equal(lateTzaangor.system.experience.spent, 750);
assert.equal(lateTzaangor.system.characteristics.intelligence.modifier, intelligenceBeforeMutation + 5);
assert.equal(lateTzaangor.flags.doombc.pendingCoreSubrace, null);
assert.deepEqual(naturalWeaponKinds(characterTraits(lateTzaangor)), ["Укус", "Копыта"]);
assert.ok(!characterTraits(lateTzaangor).some(entry => entry.traitKey === "aversionToOrder"));
assert.equal((await purchaseSkillAdvancement(lateTzaangor, "trade", "Engineer")).cost, 100);

const harpy = character("Harpy test");
await applyRace(harpy, "harpy");
assert.deepEqual(Object.values(harpy.system.characteristics).map(({ base }) => base), [25, 25, 25, 20, 35, 25, 30, 25, 20]);
assert.equal(harpy.system.infamy.value, 19);
assert.equal(harpy.system.corruption, 5);
assert.equal(harpy.items.find(item => item.type === "race").system.bonusRolls, 2);
await setStartingExperience(harpy, 3000, { applyFastLearner: true });
assert.equal(harpy.system.experience.total, 3450);
await setCharacteristicMethod(harpy, "pointBuy");
assert.equal(harpy.system.creation.pointBuy.budget, 107);
await confirmPointBuy(harpy);
assert.equal(harpy.system.creation.shifts.available, 2);
await applyCharacteristicShift(harpy, "strength", "toughness");
await applyCharacteristicShift(harpy, "perception", "fellowship");
await skipSubrace(harpy);
assert.deepEqual(listCoreArchetypes("harpy").map(({ key }) => key),
  ["renegade", "pirate", "savage", "noble", "witch", "numen", "apostate", "heresiarch"]);
for (const key of ["apothecary", "raptor", "skitarii"]) await assert.rejects(applyArchetype(harpy, key), /недоступен/);
await applyArchetype(harpy, "numen", { characteristicBonuses: { strength: 5, perception: 2 } });
assert.equal(harpy.system.wounds.max, 13);
await reachAbilities(harpy);
const harpyAbilityChoices = getStartingAbilities(harpy).choices;
assert.equal(harpyAbilityChoices.find(({ key }) => key === "commonLore").count, 4);
assert.equal(harpyAbilityChoices.find(({ key }) => key === "trade").count, 1);
await confirmStartingAbilities(harpy, { ...numenAbilities, commonLore: numenAbilities.commonLore.slice(0, 4) });
assert.equal(skill(harpy, "operateAeronautica").system.advance, 10);
assert.ok(skill(harpy, "linguistics", "Low Gothic"));
assert.ok(skill(harpy, "trade", "Chymist"));
for (const key of ["flyingKick", "pirouette", "raptor"]) assert.ok(harpy.items.some(item => item.system?.key === key));
const harpyTraits = characterTraits(harpy);
assert.deepEqual(harpyTraits.filter(entry => entry.traitKey === "deadlyNaturalWeapons").map(
  entry => [entry.traitSpecialization, entry.traitRating]), [["Когти на руках", 2], ["Когти на ногах", 2]]);
assert.equal(harpyTraits.find(entry => entry.traitKey === "razorTalons").traitSpecialization, "Когти на ногах");
assert.equal(harpyTraits.find(entry => entry.traitKey === "unnaturalAgility").traitRating, 2);
assert.equal(harpyTraits.find(entry => entry.traitKey === "flyer").traitSpecialization, "A.b×2");
for (const key of ["hollowBones", "limitedLift"]) assert.ok(harpyTraits.some(entry => entry.traitKey === key));
assert.equal(getFlyerRating(human), null);
assert.equal(getFlyerRating(harpy), 10);

const harpyPreview = getStartingEquipment(harpy);
assert.equal(harpyPreview.raceKit, "harpy");
assert.deepEqual(harpyPreview.harpyGear.qualities, ["best", "common", "common", "good"]);
const harpyGear = humanGear.slice(0, 4).map(({ uuid }, index) => ({ uuid, quality: ["common", "common", "good", "best"][index] }));
const harpySelection = { harpyGear, archetypeGear: numenGear };
await assert.rejects(planStartingEquipment(harpy, { ...harpySelection, harpyGear: humanGear.slice(0, 4) }), /один Best, один Good/);
await assert.rejects(planStartingEquipment(harpy, { ...harpySelection, humanGear }), /только доступные выборы/);
await assert.rejects(planStartingEquipment(harpy, {
  ...harpySelection, harpyGear: [...harpyGear.slice(0, 3), { uuid: "core:hololith", quality: "best" }]
}), /не подходит/);
const harpyPlan = await planStartingEquipment(harpy, harpySelection);
assert.equal(harpyPlan.cost, 0);
assert.equal(itemAt(harpyPlan.items, "voxBead"), undefined);
assert.equal(equipmentAt(harpyPlan.items, "raceGear4").quality, "best");
await confirmStartingEquipment(harpy, harpySelection);
assert.equal(harpy.system.creation.step, "complete");
await purchaseCharacteristicAdvancement(harpy, "agility");
assert.equal(getFlyerRating(harpy), 12);

const naga = character("Naga test");
const updateNaga = naga.update;
naga.update = async function (changes) {
  if (preUpdateNaga(this, changes) === false) return;
  const { flags, ...updates } = changes;
  for (const threshold of Object.keys(flags?.doombc?.nagaInfamyRewards ?? {})) {
    updates[`flags.doombc.nagaInfamyRewards.${threshold}.reached`] = true;
  }
  return updateNaga.call(this, updates);
};
await applyRace(naga, "naga");
assert.deepEqual(Object.values(naga.system.characteristics).map(({ base }) => base), [25, 25, 30, 35, 30, 20, 25, 25, 20]);
assert.equal(naga.system.infamy.value, 24);
assert.equal(naga.system.corruption, 5);
assert.equal(naga.items.find(item => item.type === "race").system.bonusRolls, 2);
assert.equal(getNagaInfamyRewards(human), null);
assert.equal(getNagaInfamyRewards(naga).maxInfamyPoints, 2);
await setStartingExperience(naga, 3000, { applyFastLearner: true });
assert.equal(naga.system.experience.total, 3000);
await setCharacteristicMethod(naga, "pointBuy");
assert.equal(naga.system.creation.pointBuy.budget, 107);
await confirmPointBuy(naga);
assert.equal(naga.system.creation.shifts.available, 2);
await applyCharacteristicShift(naga, "strength", "intelligence");
await applyCharacteristicShift(naga, "perception", "fellowship");
await skipSubrace(naga);
assert.deepEqual(listCoreArchetypes("naga").map(({ key }) => key), ["renegade", "pirate", "savage", "apostate", "heresiarch"]);
for (const key of ["apothecary", "noble", "witch", "numen"]) await assert.rejects(applyArchetype(naga, key), /недоступен/);
await applyArchetype(naga, "renegade");
await completeExampleAspirations(naga);
assert.equal(naga.system.patronage, "slaanesh");
assert.equal(naga.system.infamy.value, 31);
assert.deepEqual(naga.flags.doombc.nagaInfamyRewards, { 30: { reached: true } });
await assert.rejects(setPatronage(naga, "undivided"), /требует Покровительство slaanesh/);
assert.equal(preUpdateNaga(naga, { system: { patronage: null } }), false);
await naga.update({ "system.patronage": "nurgle" });
assert.equal(naga.system.patronage, "slaanesh");
await assert.rejects(setPatronageStereotype(naga, "meister"), /не относится/);
await setPatronageStereotype(naga, "bladeDancer");
assert.equal(getStartingAbilities(naga).choices.find(({ key }) => key === "commonLore").count, 3);
assert.ok(!getStartingAbilities(naga).choices.some(({ key }) => key === "trade"));
await assert.rejects(selectNagaInfamyReward(naga, 30, "arms"), /стартовые способности/);
await confirmStartingAbilities(naga, { ...beastmanAbilities, commonLore: ["War", "Imperium", "Underworld"] });
assert.ok(skill(naga, "linguistics", "Low Gothic"));
for (const key of ["ambidextrous", "preternaturalSpeed", "sprint"]) assert.ok(naga.items.some(item => item.system?.key === key));
assert.equal(naga.items.find(item => item.system?.key === "hatred").system.specialization, "Наги");
for (const [key, rating] of [["bite", 3], ["multipleArms", 4], ["naturalArmour", 3], ["nimble", 10], ["size", 1], ["toxic", 3]]) {
  assert.equal(characterTraits(naga).find(entry => entry.traitKey === key).traitRating, rating);
}
for (const key of ["crawler", "darkSight", "sturdy", "abominablePhysiology", "adaptiveVenom", "constrictor", "darkPrincesChild", "vanityUnbound"]) {
  assert.ok(characterTraits(naga).some(entry => entry.traitKey === key));
}
const nagaPreview = getStartingEquipment(naga);
assert.equal(nagaPreview.raceKit, "naga");
assert.deepEqual(nagaPreview.nagaGear.qualities, ["best", "common", "common", "good"]);
const nagaSelection = { nagaGear: harpyGear, archetypeGear: renegadeGear };
await assert.rejects(planStartingEquipment(naga, { ...nagaSelection, nagaGear: beastmanGear }), /один Best/);
await assert.rejects(planStartingEquipment(naga, { ...nagaSelection, harpyGear }), /только доступные выборы/);
const nagaPlan = await planStartingEquipment(naga, nagaSelection);
assert.equal(itemAt(nagaPlan.items, "voxBead"), undefined);
assert.equal(equipmentAt(nagaPlan.items, "raceGear4").quality, "best");
await confirmStartingEquipment(naga, nagaSelection);
assert.equal(naga.system.creation.step, "complete");

await assert.rejects(selectNagaInfamyReward(naga, 60, "arms"), /ещё не достигла Inf 60/);
const nagaEmbeddedUpdate = naga.updateEmbeddedDocuments;
naga.updateEmbeddedDocuments = async () => { throw new Error("Cannot update Multiple Arms"); };
await assert.rejects(selectNagaInfamyReward(naga, 30, "arms"), /Cannot update Multiple Arms/);
assert.ok(getNagaInfamyRewards(naga).rewards.find(entry => entry.threshold === 30).pendingApplication);
await assert.rejects(selectNagaInfamyReward(naga, 30, "infamyPoints"), /уже выбрана/);
naga.updateEmbeddedDocuments = nagaEmbeddedUpdate;
await selectNagaInfamyReward(naga, 30, "arms");
await selectNagaInfamyReward(naga, 30, "arms");
assert.equal(characterTraits(naga).find(entry => entry.traitKey === "multipleArms").traitRating, 6);
assert.ok(!getNagaInfamyRewards(naga).rewards.find(entry => entry.threshold === 30).pendingApplication);

const nestedInfamy = { system: { infamy: { value: 91 } } };
preUpdateNaga(naga, nestedInfamy);
assert.deepEqual(nestedInfamy.flags.doombc.nagaInfamyRewards, { 60: { reached: true }, 90: { reached: true } });
await naga.update({ "system.infamy.value": 91 });
await naga.update({ "system.infamy.value": 28 });
assert.ok(getNagaInfamyRewards(naga).rewards.every(entry => entry.reached));
await selectNagaInfamyReward(naga, 60, "infamyPoints");
await selectNagaInfamyReward(naga, 60, "infamyPoints");
await selectNagaInfamyReward(naga, 90, "arms");
assert.equal(getNagaInfamyRewards(naga).maxInfamyPoints, 4);
assert.equal(naga.system.infamy.points ?? 0, 0);
assert.deepEqual(characterTraits(naga).filter(entry => entry.traitKey === "multipleArms").map(entry => entry.traitRating), [8]);

const spliceCatalog = listSpliceAdaptations();
assert.deepEqual(Object.values(spliceCatalog).map(group => group.length), [4, 4, 4, 6]);
assert.deepEqual(spliceCatalog.advanced.find(choice => choice.key === "advancedPhysiology").characteristics,
  ["strength", "toughness", "agility", "perception"]);
const standardSplice = character("Core Splice with base adaptations");
const standardAdaptations = { sensory: "electroreception", defensive: "amphibian", offensive: "retractableClaws" };
await assert.rejects(applyRace(standardSplice, "splice"), /по одной сенсорной/);
await assert.rejects(applyRace(standardSplice, "human", { adaptations: standardAdaptations }), /у профиля Сплайса/);
await assert.rejects(applyRace(standardSplice, "splice", { adaptations: { ...standardAdaptations, sensory: "regeneration" } }),
  /продвинутые адаптации выбираются только дополнительно/i);
await assert.rejects(applyRace(standardSplice, "splice", { adaptations: { ...standardAdaptations, extra: ["amphibian"] } }),
  /разные адаптации/);
await assert.rejects(applyRace(standardSplice, "splice", { adaptations: { ...standardAdaptations, extra: ["advancedPhysiology"] } }),
  /для Продвинутой Физиологии/i);
await assert.rejects(applyRace(standardSplice, "splice", {
  adaptations: { ...standardAdaptations, extra: ["resilience", "largeMaw", "nightPredator", "regeneration"] }
}), /не более трёх/);
assert.equal(standardSplice.system.creation.step, "race");
assert.equal(standardSplice.items.length, 0);
await applyRace(standardSplice, "splice", { adaptations: standardAdaptations });
assert.equal(standardSplice.system.characteristics.toughness.base, 30);
assert.equal(standardSplice.system.corruption, 0);
assert.equal(standardSplice.system.infamy.value, 19);
assert.equal(getStartingAbilities(standardSplice).grants.find(grant => grant.key === "unstableGenome").value, 1);
assert.ok(getStartingAbilities(standardSplice).grants.some(grant => grant.key === "amphibious"));
await setStartingExperience(standardSplice, 3000, { applyFastLearner: true });
assert.equal(standardSplice.system.experience.total, 3450);
await applyRace(standardSplice, "splice", { adaptations: { ...standardAdaptations, extra: ["resilience", "regeneration"] } });
await setStartingExperience(standardSplice, 3000, { applyFastLearner: true });
assert.equal(standardSplice.system.experience.total, 3150);
assert.equal(getStartingAbilities(standardSplice).grants.find(grant => grant.key === "unstableGenome").value, 3);

const splice = character("Splice Numen test");
const spliceAdaptations = {
  sensory: "nightPredator", defensive: "defensiveReflexes", offensive: "largeMaw",
  extra: ["resilience", "prehensileFeet", { key: "advancedPhysiology", characteristic: "perception" }]
};
await applyRace(splice, "splice", { adaptations: spliceAdaptations });
const spliceRace = splice.items.find(item => item.type === "race");
assert.equal(spliceRace.system.bonusRolls, 2);
assert.equal(spliceRace.system.characteristicShifts, 2);
assert.equal(spliceRace.system.woundsBonus, 3);
assert.deepEqual(spliceRace.flags.doombc.spliceAdaptations.extra, [
  { key: "resilience" }, { key: "prehensileFeet" }, { key: "advancedPhysiology", characteristic: "perception" }
]);
await setStartingExperience(splice, 3000, { applyFastLearner: true });
assert.equal(splice.system.experience.total, 3000);
await setCharacteristicMethod(splice, "pointBuy");
assert.equal(splice.system.creation.pointBuy.budget, 107);
await setPointBuyValue(splice, "perception", 15);
await confirmPointBuy(splice);
await applyCharacteristicShift(splice, "perception", "strength");
await applyCharacteristicShift(splice, "agility", "fellowship");
await skipSubrace(splice);
assert.deepEqual(listCoreArchetypes("splice").map(({ key }) => key),
  ["renegade", "pirate", "savage", "noble", "witch", "numen", "apostate", "heresiarch"]);
for (const key of ["apothecary", "raptor", "skitarii"]) await assert.rejects(applyArchetype(splice, key), /недоступен/);
await applyArchetype(splice, "numen", { characteristicBonuses: { strength: 5, agility: 2 } });
assert.equal(splice.system.wounds.max, 16);
await reachAbilities(splice);
assert.equal(getTalentPurchaseDetails(splice, "headGuard").cost, 150);
assert.equal(getStartingAbilities(splice).choices.find(({ key }) => key === "commonLore").count, 6);
const spliceAbilities = {
  ...numenAbilities, heightenedSenses: ["Taste", "Touch"], resistance: ["Cold", "Disease"],
  catfallOrDieHard: "dieHard", unnaturalCharacteristic: "strength"
};
await assert.rejects(confirmStartingAbilities(splice, { ...spliceAbilities, heightenedSenses: ["Sight", "Touch"] }), /уже выбран/);
await assert.rejects(confirmStartingAbilities(splice, { ...spliceAbilities, resistance: ["Cold", "cold"] }), /разных специализаций/);
await assert.rejects(confirmStartingAbilities(splice, { ...spliceAbilities, unnaturalCharacteristic: "willpower" }), /недоступно/);
await confirmStartingAbilities(splice, spliceAbilities);
const spliceTraits = characterTraits(splice);
for (const [key, rating] of [["bite", 1], ["digitigrade", 2], ["quadruped", 1], ["nimble", 10],
  ["fastLearner", 0], ["unstableGenome", 4], ["unnaturalStrength", 2], ["unnaturalPerception", 2]]) {
  assert.equal(spliceTraits.find(trait => trait.traitKey === key).traitRating, rating);
}
assert.ok(spliceTraits.some(trait => trait.traitKey === "darkSight"));
assert.equal(spliceTraits.find(trait => trait.traitKey === "multipleArms").traitSpecialization, "+2");
assert.equal(spliceTraits.find(trait => trait.traitKey === "deadlyNaturalWeapons").traitSpecialization, "Укус");
assert.equal(spliceTraits.filter(trait => trait.traitKey === "spliceAdaptation").length, 6);
assert.equal(splice.items.filter(item => item.system?.key === "heightenedSenses").length, 4);
for (const key of ["lightSleeper", "dieHard"]) assert.ok(splice.items.some(item => item.system?.key === key));

const splicePreview = getStartingEquipment(splice);
assert.equal(splicePreview.raceKit, "splice");
assert.deepEqual(splicePreview.spliceGear.qualities, ["best", "common", "common", "good", "good"]);
const spliceSelection = { spliceGear: humanGear, archetypeGear: numenGear };
await assert.rejects(planStartingEquipment(splice, { ...spliceSelection, humanGear }), /только доступные выборы/);
assert.equal(itemAt((await planStartingEquipment(splice, spliceSelection)).items, "voxBead").name, "Vox-Bead");
await confirmStartingEquipment(splice, spliceSelection);
assert.equal(splice.system.creation.step, "complete");
for (const key of ["adrenalineRush", "flip", "hardTarget", "headGuard", "salto", "stepAside"]) {
  const details = getTalentPurchaseDetails(splice, key);
  assert.equal(details.relation, "allied");
  assert.equal(details.cost, getAdvancementCost(splice, "talent", details.level, "alwaysAllied"));
}
assert.equal(getTalentPurchaseDetails(splice, "quickDraw").relation, "neutral");
await purchaseSkillAdvancement(splice, "awareness");
assert.equal((await purchaseTalent(splice, "headGuard")).cost, 150);

const replicant = character("Replicant test");
const createReplicantRace = replicant.createEmbeddedDocuments;
replicant.createEmbeddedDocuments = async () => { throw new Error("Cannot create Replicant race"); };
await assert.rejects(applyRace(replicant, "replicant"), /Cannot create Replicant race/);
assert.equal(replicant.flags.doombc.replicantLifespan, 18);
replicant.createEmbeddedDocuments = createReplicantRace;
const DefaultRoll = globalThis.Roll;
try {
  globalThis.Roll = class extends DefaultRoll {
    constructor(formula) {
      assert.notEqual(formula, "15+1d5", "Replicant lifespan must remain fixed on retry");
      super(formula);
    }
  };
  await applyRace(replicant, "replicant");
} finally {
  globalThis.Roll = DefaultRoll;
}
assert.equal(replicant.flags.doombc.replicantLifespan, 18);
assert.equal(replicant.system.ageYears, undefined);
assert.deepEqual(Object.values(replicant.system.characteristics).map(({ base }) => base), [25, 25, 35, 35, 25, 20, 20, 25, 25]);
assert.equal(replicant.system.infamy.value, 14);
assert.equal(replicant.system.corruption, 0);
const replicantRace = replicant.items.find(item => item.type === "race");
assert.equal(replicantRace.system.bonusRolls, 2);
assert.equal(replicantRace.system.isSpaceMarine, false);
await setStartingExperience(replicant, 3000, { applyFastLearner: true });
assert.equal(replicant.system.experience.total, 3300);
await setCharacteristicMethod(replicant, "pointBuy");
assert.equal(replicant.system.creation.pointBuy.budget, 107);
await confirmPointBuy(replicant);
assert.equal(replicant.system.creation.shifts.available, 2);
await applyCharacteristicShift(replicant, "strength", "intelligence");
await applyCharacteristicShift(replicant, "toughness", "perception");
await skipSubrace(replicant);
assert.deepEqual(listCoreArchetypes("replicant").map(({ key }) => key),
  ["renegade", "pirate", "savage", "apostate", "heresiarch", "skitarii"]);
for (const key of ["apothecary", "techmarine", "witch", "numen"]) await assert.rejects(applyArchetype(replicant, key), /недоступен/);
await applyArchetype(replicant, "renegade");
await reachAbilities(replicant);
const replicantAbilities = { ...selections, commonLore: ["War", "Imperium"], resistance: ["Cold", "Heat"] };
await assert.rejects(confirmStartingAbilities(replicant, { ...replicantAbilities, resistance: ["Heat", "heat"] }), /разных специализаций/);
await confirmStartingAbilities(replicant, replicantAbilities);
assert.equal(skill(replicant, "trade", "Engineer").system.advance, 10);
assert.equal(skill(replicant, "commonLore", "War").system.advance, 10);
assert.ok(skill(replicant, "linguistics", "Low Gothic"));
for (const key of ["bulgingBiceps", "frenzy", "hardy", "ironJaw"]) assert.ok(replicant.items.some(item => item.system?.key === key));
assert.deepEqual(replicant.items.filter(item => item.system?.key === "resistance").map(item => item.system.specialization), ["Cold", "Heat"]);
const replicantTraits = characterTraits(replicant);
for (const [key, rating] of [["size", 1], ["unnaturalStrength", 4], ["unnaturalToughness", 4], ["fastLearner", 10]]) {
  assert.equal(replicantTraits.find(trait => trait.traitKey === key).traitRating, rating);
}
for (const key of ["alchemMonster", "enduring", "hulking", "hypnoScars", "serumHook", "expirationDate", "geneticDecay"]) {
  assert.ok(replicantTraits.some(trait => trait.traitKey === key));
}
assert.ok(!replicantTraits.some(trait => trait.traitKey === "geneSeed"));

const replicantPreview = getStartingEquipment(replicant);
assert.equal(replicantPreview.raceKit, "replicant");
assert.deepEqual(replicantPreview.replicantGear.qualities, ["best", "common", "common", "good", "good"]);
assert.ok(replicantPreview.archetypeGear.choices.melee.suggestions.some(({ uuid }) => uuid === "core:legionChainaxe"));
assert.ok(!replicantPreview.archetypeGear.choices.melee.suggestions.some(({ uuid }) => uuid === "core:legionPowerAxe"));
const replicantGearSelection = {
  replicantGear: humanGear,
  archetypeGear: { ...renegadeGear, melee: [{ uuid: "core:legionChainaxe" }] }
};
await assert.rejects(planStartingEquipment(replicant, { ...replicantGearSelection, marineArmor: "V" }), /только доступные выборы/);
await assert.rejects(planStartingEquipment(replicant, {
  ...replicantGearSelection, replicantGear: [...humanGear.slice(0, 4), { uuid: "core:replicantSerum", quality: "best" }]
}), /не подходит/);
await assert.rejects(planStartingEquipment(replicant, {
  ...replicantGearSelection, archetypeGear: { ...renegadeGear, melee: [{ uuid: "core:legionPowerAxe" }] }
}), /не подходит/);
templates["Item.replicantArmour"] = itemTemplate("Legion Armour", "armor", { rarity: 1, legion: true });
templates["Item.fittedReplicantArmour"] = itemTemplate("Fitted Legion Armour", "armor", { rarity: 1, legion: true, replicantFitted: true });
const replicantPurchases = { ...replicantGearSelection, purchases: [
  { uuid: "core:replicantSerum", quantity: 10 }, { uuid: "Item.replicantArmour" }, { uuid: "Item.fittedReplicantArmour" }
] };
const replicantPlan = await planStartingEquipment(replicant, replicantPurchases);
assert.equal(replicantPlan.cost, 2);
assert.equal(replicantPlan.remaining, 0);
assert.equal(itemAt(replicantPlan.items, "voxBead").name, "Vox-Bead");
assert.equal(equipmentAt(replicantPlan.items, "archetype:melee:1").legion, true);
assert.equal(equipmentAt(replicantPlan.items, "archetype:melee:1").quality, "good");
assert.equal(equipmentAt(replicantPlan.items, "purchase1").rarity, 0);
assert.equal(equipmentAt(replicantPlan.items, "purchase2").requiresReplicantFitting, true);
assert.equal(equipmentAt(replicantPlan.items, "purchase3").requiresReplicantFitting, false);
await confirmStartingEquipment(replicant, replicantPurchases);
assert.equal(replicant.system.creation.step, "complete");
assert.equal(equipmentAt(replicant.items, "purchase2").requiresReplicantFitting, true);
assert.equal(getAvailableExperience(replicant), 3300);

const yigori = character("Yigori test");
await applyRace(yigori, "yigori");
assert.deepEqual(Object.values(yigori.system.characteristics).map(({ base }) => base), [25, 25, 30, 30, 30, 30, 30, 25, 30]);
assert.equal(yigori.system.infamy.value, 19);
assert.equal(yigori.system.corruption, 0);
assert.equal(yigori.items.find(item => item.type === "race").system.bonusRolls, 3);
assert.equal(yigori.items.find(item => item.type === "race").system.isSpaceMarine, false);
await setStartingExperience(yigori, 3000, { applyFastLearner: true });
assert.equal(yigori.system.experience.total, 3000);
await setCharacteristicMethod(yigori, "pointBuy");
assert.equal(yigori.system.creation.pointBuy.budget, 111);
await confirmPointBuy(yigori);
assert.equal(yigori.system.creation.shifts.available, 2);
await applyCharacteristicShift(yigori, "perception", "strength");
await applyCharacteristicShift(yigori, "agility", "toughness");
await skipSubrace(yigori);
assert.deepEqual(listCoreArchetypes("yigori").map(({ key }) => key),
  ["renegade", "pirate", "savage", "noble", "witch", "apostate", "heresiarch"]);
for (const key of ["apothecary", "raptor", "skitarii", "numen"]) await assert.rejects(applyArchetype(yigori, key), /недоступен/);
await applyArchetype(yigori, "pirate");
assert.equal(yigori.system.wounds.max, 13);
await reachAbilities(yigori);
assert.equal(getTalentPurchaseDetails(yigori, "totalRecall").cost, 250);
assert.equal(getStartingAbilities(yigori).choices.find(({ key }) => key === "commonLore").count, 4);
await confirmStartingAbilities(yigori, { ...pirateAbilities, meleeTalent: "doubleTeam" });
assert.ok(skill(yigori, "linguistics", "Low Gothic"));
assert.equal(skill(yigori, "trade", "Voidfarer").system.advance, 0);
assert.equal(yigori.items.filter(item => item.system?.key === "ambidextrous").length, 1);
assert.equal(yigori.items.filter(item => item.system?.key === "doubleTeam").length, 1);
for (const key of ["frenzy", "jumper", "leapUp", "sprint", "totalRecall", "unarmedWarrior"]) {
  assert.ok(yigori.items.some(item => item.system?.key === key));
}
assert.deepEqual(yigori.items.filter(item => item.system?.key === "heightenedSenses").map(item => item.system.specialization), ["Sight", "Smell"]);
assert.deepEqual(yigori.items.filter(item => item.system?.key === "resistance").map(item => item.system.specialization), ["Cold", "Heat", "Poison"]);
const yigoriTraits = characterTraits(yigori);
for (const key of ["unnaturalStrength", "unnaturalAgility", "unnaturalToughness"]) {
  assert.equal(yigoriTraits.find(trait => trait.traitKey === key).traitRating, 2);
}
for (const key of ["newMen", "angelHunters", "packConsciousness", "pheromoneGlands"]) {
  assert.ok(yigoriTraits.some(trait => trait.traitKey === key));
}
assert.ok(!yigoriTraits.some(trait => trait.traitKey === "geneSeed" || trait.traitKey === "fastLearner"));

const yigoriPreview = getStartingEquipment(yigori);
assert.equal(yigoriPreview.raceKit, "yigori");
assert.deepEqual(yigoriPreview.yigoriGear.qualities, ["best", "common", "common", "good", "good"]);
const yigoriSelection = { yigoriGear: humanGear, archetypeGear: pirateGear };
await assert.rejects(planStartingEquipment(yigori, { ...yigoriSelection, humanGear }), /только доступные выборы/);
await assert.rejects(planStartingEquipment(yigori, {
  ...yigoriSelection, archetypeGear: { ...pirateGear, melee: [{ uuid: "core:legionChainaxe" }] }
}), /не подходит/);
const yigoriPlan = await planStartingEquipment(yigori, yigoriSelection);
assert.equal(yigoriPlan.cost, 0);
assert.equal(itemAt(yigoriPlan.items, "voxBead").name, "Vox-Bead");
assert.equal(equipmentAt(yigoriPlan.items, "raceGear5").quality, "best");
await confirmStartingEquipment(yigori, yigoriSelection);
assert.equal(yigori.system.creation.step, "complete");
assert.equal(getAvailableExperience(yigori), 3000);

const legacy = character("Legacy test");
const raceSource = { type: "race", name: "Custom human", system: { characteristics: { weaponSkill: 26 } } };
await applyRace(legacy, {
  ...raceSource, documentName: "Item", uuid: "Item.customRace",
  system: { toObject: () => structuredClone(raceSource.system) },
  toObject: () => structuredClone(raceSource)
});
assert.equal(legacy.system.characteristics.weaponSkill.base, 26);
assert.equal(legacy.items[0].flags.doombc.sourceUuid, "Item.customRace");
legacy.system.creation.step = "archetype";
const custom = {
  type: "archetype", name: "Custom archetype",
  system: { allowedRaces: ["custom human"], characteristicBonuses: { weaponSkill: 4 }, woundsFormula: "12+1d5" }
};
await applyArchetype(legacy, { ...custom, documentName: "Item", toObject: () => structuredClone(custom) });
assert.equal(legacy.system.characteristics.weaponSkill.modifier, 4);
assert.equal(legacy.system.wounds.max, 15);
assert.equal(legacy.system.creation.step, "aspiration");

const humanSubraces = listCoreSubraces("human");
assert.deepEqual(humanSubraces.map(({ key, xpCost }) => [key, xpCost]), [
  ["mutant", 500], ["blunted", 500], ["afriel", 750], ["heir", 1000], ["pariah", 1500], ["discordant", 1500]
]);
assert.equal(humanSubraces[0].choices.mutations.length, 12);
assert.deepEqual([1, 2, 3, 4].map(rank => getCoreSubraceSource("blunted", { rank }).system.xpCost), [500, 750, 1000, 1250]);
assert.throws(() => getCoreSubraceSource("blunted", { rank: 5 }), /1 до 4/);
assert.throws(() => getCoreSubraceSource("mutant", { mutation: "Циклоп", submutation: 2, alliedSkill: "deceive" }), /результат/);

async function completeHumanSubrace(actor) {
  await applyArchetype(actor, "renegade");
  await reachAbilities(actor);
  await confirmStartingAbilities(actor, selections);
  await confirmStartingEquipment(actor, { humanGear, archetypeGear: renegadeGear });
  assert.equal(actor.system.creation.step, "complete");
}

const mutant = character("Mutant test");
await reachSubrace(mutant, "human");
const mutantOptions = { mutation: "животный гибрид", alliedSkill: "forbiddenLore" };
await assert.rejects(applySubrace(mutant, "mutant", mutantOptions), /результат/);
const originalMutantUpdate = mutant.update;
mutant.update = async () => { throw new Error("Cannot finish subrace update"); };
await assert.rejects(applySubrace(mutant, "mutant", { ...mutantOptions, submutation: 4 }), /Cannot finish/);
mutant.update = originalMutantUpdate;
assert.equal(mutant.items.length, 1);
assert.equal(mutant.system.experience.spent, 0);
await applySubrace(mutant, "mutant", { ...mutantOptions, submutation: 4 });
assert.equal(mutant.system.experience.spent, 500);
assert.equal(mutant.system.corruption, 5);
assert.equal(mutant.items.find(item => item.type === "subrace").flags.doombc.subraceChoices.submutation, 4);
await completeHumanSubrace(mutant);
assert.ok(mutant.items.some(item => item.flags?.doombc?.traitKey === "mutation" && /субмутация 4/.test(item.name)));
assert.equal((await purchaseSkillAdvancement(mutant, "forbiddenLore", "Mutants")).cost, 100);
assert.equal((await purchaseSkillAdvancement(mutant, "forbiddenLore", "Warp")).cost, 200);
assert.equal(getTalentPurchaseDetails(mutant, "mastery", { specialization: "Forbidden Lore (Mutants)" }).cost, 400);
assert.equal(getTalentPurchaseDetails(mutant, "mastery", { specialization: "Forbidden Lore (Warp)" }).cost, 750);
await assert.rejects(applySubrace(human, "heir"), /Нельзя выбрать субрасу/);

const deceptiveMutant = character("Deceptive Mutant test");
await reachSubrace(deceptiveMutant, "human");
await applySubrace(deceptiveMutant, getCoreSubraceSource("mutant", { mutation: "Циклоп", alliedSkill: "deceive" }));
await applyArchetype(deceptiveMutant, "renegade");
await reachAbilities(deceptiveMutant);
assert.equal(getAdvancementCost(deceptiveMutant, "skill", 0, "slaanesh", "deceive"), 100);
assert.equal(getAdvancementCost(deceptiveMutant, "skill", 0, "tzeentch", "forbiddenLore", "Mutants"), 200);

const blunted = character("Blunted test");
await reachSubrace(blunted, "human");
await applySubrace(blunted, "blunted", { rank: 4 });
assert.equal(blunted.system.experience.spent, 1250);
for (const key of ["witch", "fugitivePsyker"]) {
  await assert.rejects(applyArchetype(blunted, key), /недоступен для субрасы/);
  assert.ok(!listCoreArchetypes("human", "blunted").some(archetype => archetype.key === key));
}
await assert.rejects(applyArchetype(blunted, {
  ...custom, documentName: "Item",
  system: { startingAbilities: [{ type: "trait", key: "psyker" }] }
}), /недоступен для субрасы/);
assert.equal(getMaxInfamyPoints(blunted), 1);
await blunted.update({ "system.infamy.value": 70 });
assert.equal(getMaxInfamyPoints(blunted), 3);
await completeHumanSubrace(blunted);
assert.ok(blunted.items.some(item => item.flags?.doombc?.traitKey === "blunted" && item.flags.doombc.traitRating === 4));

const afriel = character("Afriel test");
await reachSubrace(afriel, "human");
const afrielChoices = {
  characteristics: ["agility", "toughness"],
  skills: ["deceive", { key: "forbiddenLore", specialization: "Mutants" }, { key: "forbiddenLore", specialization: "Warp" }]
};
await assert.rejects(applySubrace(afriel, "afriel", { ...afrielChoices, characteristics: ["agility", "agility"] }), /две разные/);
await assert.rejects(applySubrace(afriel, "afriel", { ...afrielChoices, skills: ["deceive", "forbiddenLore", "awareness"] }), /специализацию/);
await assert.rejects(applySubrace(afriel, "afriel", {
  ...afrielChoices, skills: [...afrielChoices.skills.slice(1), { key: "forbiddenLore", specialization: "  WARP  " }]
}), /три разных/);
await applySubrace(afriel, "afriel", afrielChoices);
assert.equal(afriel.system.experience.spent, 750);
await completeHumanSubrace(afriel);
assert.equal((await purchaseCharacteristicAdvancement(afriel, "agility")).cost, 100);
assert.equal(getCharacteristicAdvancementCost(afriel, "willpower", 5), 250);
assert.equal((await purchaseSkillAdvancement(afriel, "deceive")).cost, 100);
assert.equal((await purchaseSkillAdvancement(afriel, "forbiddenLore", "warp")).cost, 100);
assert.equal((await purchaseSkillAdvancement(afriel, "forbiddenLore", "Daemons")).cost, 200);

const heir = character("Heir test");
await reachSubrace(heir, "human");
await applySubrace(heir, "heir");
assert.equal(heir.system.experience.spent, 1000);
assert.equal(getMaxInfamyPoints(heir), 3);
await completeHumanSubrace(heir);
const anointed = heir.items.find(item => item.flags?.doombc?.traitKey === "anointed");
assert.equal(anointed.flags.doombc.traitRating, 5);
assert.equal(anointed.flags.doombc.traitSpecialization, "Демон-Принц");

const pariah = character("Pariah test");
await reachSubrace(pariah, "human");
await pariah.update({ "system.corruption": 4, "system.infamy.points": 3 });
await applySubrace(pariah, "pariah");
assert.equal(pariah.system.experience.spent, 1500);
assert.equal(pariah.system.corruption, 0);
assert.equal(pariah.system.infamy.points, 0);
assert.equal(getMaxInfamyPoints(pariah), 0);
await assert.rejects(applyArchetype(pariah, "witch"), /недоступен для субрасы/);
await assert.rejects(applyArchetype(pariah, "fugitivePsyker"), /недоступен для субрасы/);
await completeHumanSubrace(pariah);
assert.equal(pariah.system.corruption, 0);
const nestedPariahChange = { system: { corruption: 5, infamy: { value: 30, points: 2 } } };
preUpdatePariah(pariah, nestedPariahChange);
assert.deepEqual(nestedPariahChange, { system: { corruption: 0, infamy: { value: 30, points: 0 } } });
const flatPariahChange = { "system.corruption": 5, "system.infamy.points": 2 };
preUpdatePariah(pariah, flatPariahChange);
assert.deepEqual(flatPariahChange, { "system.corruption": 0, "system.infamy.points": 0 });

const discordant = character("Discordant test");
await reachSubrace(discordant, "human");
await applySubrace(discordant, "discordant");
assert.equal(discordant.system.experience.spent, 1500);
for (const key of ["heretek", "skitarii"]) {
  await assert.rejects(applyArchetype(discordant, key), /недоступен для субрасы/);
  assert.ok(!listCoreArchetypes("human", "discordant").some(archetype => archetype.key === key));
}
await completeHumanSubrace(discordant);
assert.deepEqual(discordant.items.filter(item => item.system?.key === "enemy")
  .map(item => [item.system.specialization, item.system.tier]), [["Adeptus Mechanicus", 1], ["Dark Mechanicum", 1]]);
assert.equal(getMaxInfamyPoints(naga), getNagaInfamyRewards(naga).maxInfamyPoints);
assert.equal(getMaxInfamyPoints(beastman), Math.max(1, Math.floor(beastman.system.infamy.value / 10) - 1));
assert.equal(getMaxInfamyPoints(lateTzaangor), Math.floor(lateTzaangor.system.infamy.value / 10));

const aptitudeChoices = ["A", "Fin", "P", "FC", "F", "Soc", "I", "Knw"];
const aptitudeCodes = listAptitudes().map(({ key }) => key);
assert.equal(aptitudeCodes.length, 18);
assert.deepEqual(listAptitudes().filter(({ automatic }) => automatic).map(({ key }) => key), ["Gen"]);
for (const key of Object.keys(SKILLS)) {
  const pair = getAptitudePair("skill", key);
  if (pair) assert.ok(pair.length === 2 && pair.every(code => aptitudeCodes.includes(code)), key);
  else assert.ok(["commonLore", "trade"].includes(key));
}
const dynamicTalentSpecs = { beyondHuman: "A", mastery: "Forbidden Lore (Mutants)", minionOfChaos: "Machine (Lesser)" };
const talentsWithoutPair = ["soundConstitution", "enemy", "slaangorFiendblood", "pestigorMourner", "khorngorButcher", "tzaangorEnlightened"];
for (const key of Object.keys(TALENTS)) {
  const pair = getAptitudePair("talent", key, dynamicTalentSpecs[key]);
  if (pair) assert.ok(pair.length === (key === "psyRating" ? 1 : 2) && pair.every(code => aptitudeCodes.includes(code)), key);
  else assert.ok(talentsWithoutPair.includes(key));
}
assert.deepEqual(getAptitudePair("talent", "mastery", "Operate (Voidship)"), ["I", "FC"]);
assert.deepEqual(getAptitudePair("talent", "minionOfChaos", "Machine (Lesser)"), ["I", "Soc"]);
const relations = ["allied", "neutral", "hostile"];
assert.deepEqual(relations.map(patronage => relations.map(aptitude => combineAdvancementRelations(patronage, aptitude))), [
  ["allied", "allied", "neutral"], ["allied", "neutral", "hostile"], ["neutral", "hostile", "hostile"]
]);

const apt = character("Aptitude pricing test");
await reachArchetype(apt, "human");
await applyArchetype(apt, "renegade");
globalThis.game = { settings: { get: (_scope, key) => key === "advancementMode" ? "aptitudes" : false }, user: { isGM: false } };
await reachAbilities(apt);
assert.equal(apt.system.creation.step, "aptitudes");
assert.equal(apt.system.advancementMode, "aptitudes");
await assert.rejects(purchaseCharacteristicAdvancement(apt, "agility"), /восемь разных/);
await assert.rejects(setAptitudes(apt, [...aptitudeChoices.slice(0, -1), "Gen"]), /Общая/);
await assert.rejects(setAptitudes(apt, [...aptitudeChoices.slice(0, -1), "A"]), /восемь разных/);
await assert.rejects(setAptitudes(apt, aptitudeChoices, { mode: "combined" }), /разрешённый режим/);
await setAptitudes(apt, aptitudeChoices);
assert.equal(apt.system.creation.step, "abilities");
assert.deepEqual(apt.system.aptitudes, aptitudeChoices);
await confirmStartingAbilities(apt, selections);
await confirmStartingEquipment(apt, { humanGear, archetypeGear: renegadeGear });
await apt.update({ "system.experience.spent": 200 });
assert.equal((await purchaseCharacteristicAdvancement(apt, "agility")).cost, 100);
assert.equal(getCharacteristicAdvancementCost(apt, "willpower", 5), 500);
assert.equal(getAdvancementCost(apt, "skill", 0, "khorne", "athletics"), 200);
assert.equal(getAdvancementCost(apt, "skill", 0, "khorne", "parry"), 300);
assert.equal(getAdvancementCost(apt, "skill", 0, "undivided", "commonLore", "War"), 100);
assert.equal(getTalentPurchaseDetails(apt, "beyondHuman", { specialization: "A" }).cost, 400);
assert.equal(getTalentPurchaseDetails(apt, "paranoia").cost, 300);
assert.equal(getTalentPurchaseDetails(apt, "psyRating").cost, 750);
assert.equal(getTalentPurchaseDetails(apt, "soundConstitution").cost, 100);
for (const cost of [100, 200, 350, 550]) assert.equal((await purchaseSkillAdvancement(apt, "logic")).cost, cost);
assert.equal((await purchaseTalent(apt, "mastery", "Logic")).cost, 400);
await apt.deleteEmbeddedDocuments("Item", [skill(apt, "logic").id]);
await apt.update({ "system.experience.total": apt.system.experience.spent });
const preChangeSpent = apt.system.experience.spent;
const change = changeAptitude(apt, "I", "Def", " Black Ship ");
await assert.rejects(changeAptitude(apt, "Knw", "Tec", "Black Ship"), /Дождитесь/);
await change;
assert.ok(apt.system.aptitudes.includes("Def"));
assert.deepEqual(apt.system.aptitudeChangeStories, ["black ship"]);
assert.equal(apt.system.experience.spent - preChangeSpent, 950);
assert.equal(getAvailableExperience(apt), -950);
assert.equal(apt.system.experience.purchases.find(purchase => purchase.key === "mastery:Logic").cost, 750);
assert.equal(apt.system.experience.spent - apt.system.experience.purchases.reduce((sum, purchase) => sum + purchase.cost, 0), 200);
await assert.rejects(purchaseCharacteristicAdvancement(apt, "agility"), /Недостаточно опыта/);
await assert.rejects(changeAptitude(apt, "Def", "I", "BLACK SHIP"), /уже менялась/);
const originalAptitudeUpdate = apt.update;
apt.update = async () => { throw new Error("Cannot save aptitude change"); };
await assert.rejects(changeAptitude(apt, "Def", "I", "Second story"), /Cannot save/);
assert.equal(getAvailableExperience(apt), -950);
assert.deepEqual(apt.system.aptitudeChangeStories, ["black ship"]);
apt.update = originalAptitudeUpdate;
await changeAptitude(apt, "Def", "I", "Second story");
assert.equal(apt.system.experience.spent, preChangeSpent);

const combined = character("Combined pricing test");
await reachArchetype(combined, "human");
await applyArchetype(combined, "renegade");
await completeExampleAspirations(combined);
globalThis.game.settings.get = (_scope, key) => key === "advancementMode" ? "combined" : false;
await setPatronage(combined, "slaanesh");
assert.equal(combined.system.creation.step, "patronage");
await setPatronageStereotype(combined, "bladeDancer");
assert.equal(combined.system.creation.step, "aptitudes");
await setAptitudes(combined, aptitudeChoices);
assert.equal(getCharacteristicAdvancementCost(combined, "agility", 5), 100);
assert.equal(getCharacteristicAdvancementCost(combined, "intelligence", 5), 250);
assert.equal(getCharacteristicAdvancementCost(combined, "toughness", 5), 500);
assert.equal(getAdvancementCost(combined, "skill", 0, "khorne", "parry"), 300);
await confirmStartingAbilities(combined, selections);
await confirmStartingEquipment(combined, { humanGear, archetypeGear: renegadeGear });
assert.equal((await purchaseCharacteristicAdvancement(combined, "intelligence")).cost, 250);
await changeAptitude(combined, "Knw", "Tec", "First story");
assert.equal(combined.system.experience.purchases[0].cost, 500);

await assert.rejects(setAptitudes(mutant, aptitudeChoices), /выполняет ГМ/);
globalThis.game.user.isGM = true;
await setAptitudes(mutant, aptitudeChoices);
assert.equal(getAdvancementCost(mutant, "skill", 0, "tzeentch", "forbiddenLore", "Mutants"), 100);
assert.equal(getTalentPurchaseDetails(mutant, "mastery", { specialization: "Forbidden Lore (Mutants)" }).cost, 400);
await setAptitudes(afriel, aptitudeChoices);
assert.equal(getCharacteristicAdvancementCost(afriel, "toughness", 5), 100);
await setAptitudes(beastman, aptitudeChoices);
assert.equal(getAdvancementCost(beastman, "skill", 0, "alwaysAllied", "commonLore", "War"), 300);
const generatedMarine = character("Advanced marine");
await setStartingExperience(generatedMarine, 6000);
await applyRace(generatedMarine, "spaceMarine");
assert.deepEqual([generatedMarine.system.infamy.value, generatedMarine.system.corruption], [29, 12]);
await setCharacteristicMethod(generatedMarine, "generation");
await generateCharacteristics(generatedMarine);
await selectGenerationSet(generatedMarine, "A");
for (const [slot, key] of Object.keys(generatedMarine.system.characteristics).entries()) {
  await assignGenerationResult(generatedMarine, key, slot);
}
const generation = confirmGenerationAssignments(generatedMarine);
await assert.rejects(confirmGenerationAssignments(generatedMarine), /Дождитесь/);
await generation;
assert.deepEqual([generatedMarine.system.infamy.value, generatedMarine.system.corruption], [33, 12]);

const advancedHuman = character("Advanced human");
await reachSubrace(advancedHuman, "human");
await setStartingExperience(advancedHuman, 7499);
assert.deepEqual([advancedHuman.system.infamy.value, advancedHuman.system.corruption], [21, 0]);
await setStartingExperience(advancedHuman, 25000);
assert.deepEqual([advancedHuman.system.infamy.value, advancedHuman.system.corruption], [60, 60]);
await applySubrace(advancedHuman, "mutant", { ...mutantOptions, submutation: 4 });
await applyArchetype(advancedHuman, "witch");
await completeExampleAspirations(advancedHuman);
assert.deepEqual([advancedHuman.system.infamy.value, advancedHuman.system.corruption], [60, 60]);
const savedBase = getStartingResourceDetails(advancedHuman).base;
assert.equal(savedBase.infamy, 26);
assert.equal(savedBase.corruption, 16);
await setStartingExperience(advancedHuman, 7500);
assert.deepEqual([advancedHuman.system.infamy.value, advancedHuman.system.corruption], [36, savedBase.corruption + 12]);
await setStartingExperience(advancedHuman, 7500);
assert.deepEqual([advancedHuman.system.infamy.value, advancedHuman.system.corruption], [36, savedBase.corruption + 12]);

const fastStart = character("Fast Learner at an XP boundary");
await applyRace(fastStart, "ratling");
await setStartingExperience(fastStart, 7000, { applyFastLearner: true });
assert.equal(fastStart.system.experience.total, 8050);
assert.deepEqual([fastStart.system.infamy.value, fastStart.system.corruption], [14, 0]);

const advancedPariah = character("Advanced pariah");
await reachSubrace(advancedPariah, "human");
await setStartingExperience(advancedPariah, 18750);
await applySubrace(advancedPariah, "pariah");
await setStartingExperience(advancedPariah, 7500);
assert.deepEqual([advancedPariah.system.infamy.value, advancedPariah.system.corruption], [31, 0]);
assert.equal(advancedPariah.system.infamy.points, 0);

const thresholds = [
  [3000, 3750, 0, 0], [6000, 7500, 10, 12], [9000, 11250, 20, 24], [12000, 15000, 30, 36],
  [15000, 18750, 40, 48], [20000, 25000, 50, 60], [25000, 31250, 60, 60], [30000, 37500, 60, 60]
];
let prior = null;
for (const [marineXP, humanXP, infamy, corruption] of thresholds) {
  for (const [index, [actor, xp]] of [[generatedMarine, marineXP], [advancedHuman, humanXP]].entries()) {
    assert.deepEqual(getStartingResourceDetails(actor, { baseXP: xp }).tier, { threshold: xp, infamy, corruption });
    assert.deepEqual(getStartingResourceDetails(actor, { baseXP: xp - 1 }).tier,
      prior && { threshold: prior[index], infamy: prior[2], corruption: prior[3] });
  }
  prior = [marineXP, humanXP, infamy, corruption];
}

const legacyStart = character("Legacy XP total");
legacyStart.system.experience.total = 25000;
await applyRace(legacyStart, "human");
assert.equal(legacyStart.system.infamy.value, 19);
assert.equal(getStartingResourceDetails(legacyStart).tier, null);
await legacyStart.update({ "system.creation.step": "complete", "system.creation.active": false,
  "system.infamy.value": 79, "system.corruption": 63 });
await setStartingExperience(legacyStart, 37500);
assert.deepEqual([legacyStart.system.infamy.value, legacyStart.system.corruption], [79, 63]);

delete globalThis.game;

const patronageBefore = JSON.stringify(heir);
assert.throws(() => getPatronageChangeDetails(heir, "constructor"), /Неизвестное Покровительство/);
assert.throws(() => getPatronageChangeDetails(heir, "nurgle"), /Укажите стереотип/);
assert.throws(() => getPatronageChangeDetails(heir, "nurgle", "bladeDancer"), /не относится/);
assert.throws(() => getPatronageChangeDetails(heir, "undivided"), /уже действует/);
assert.throws(() => getPatronageChangeDetails(legacy, "nurgle", "immortal"), /после создания/);
assert.equal(JSON.stringify(heir), patronageBefore);

assert.equal((await purchaseCharacteristicAdvancement(heir, "agility")).cost, 250);
assert.equal((await purchaseSkillAdvancement(heir, "forbiddenLore", "Heresy")).cost, 200);
assert.equal((await purchaseSkillAdvancement(heir, "charm")).cost, 200);
assert.equal((await purchaseTalent(heir, "lightningReflexes")).cost, 250);
assert.equal((await purchaseTalent(heir, "soundConstitution")).cost, 100);
assert.equal(heir.system.experience.spent, 2000);
const originalPatronageItems = JSON.stringify(heir.items);
const quoteSlaanesh = getPatronageChangeDetails(heir, " Slaanesh ", "bladeDancer");
assert.deepEqual(quoteSlaanesh, {
  previousPatronage: "undivided", patronage: "slaanesh", patronageStereotype: "bladeDancer",
  spentBefore: 2000, spentAfter: 1650, availableBefore: 1750, availableAfter: 2100
});
assert.equal(heir.system.patronage, "undivided");
assert.equal(heir.system.experience.spent, 2000);

globalThis.game = { user: { isGM: false } };
await assert.rejects(changePatronage(heir, "slaanesh", "bladeDancer"), /проводит ГМ/);
globalThis.game.user.isGM = true;
assert.equal(await changePatronage(heir, "slaanesh", "bladeDancer"), heir);
assert.equal(heir.system.patronageStereotype, "bladeDancer");
assert.equal(heir.system.experience.spent, 1650);
assert.equal(JSON.stringify(heir.items), originalPatronageItems);
assert.throws(() => getPatronageChangeDetails(heir, "slaanesh", "hedonist"), /уже действует/);
assert.throws(() => getPatronageChangeDetails(heir, "undivided", "bladeDancer"), /Неделимый/);

await heir.update({ "system.experience.total": 1650 });
const savedHeirUpdate = heir.update;
const failedChangeBefore = JSON.stringify(heir);
heir.update = async () => { throw new Error("Cannot save patronage change"); };
await assert.rejects(changePatronage(heir, "nurgle", "immortal"), /Cannot save/);
assert.equal(JSON.stringify(heir), failedChangeBefore);
heir.update = savedHeirUpdate;
const quoteNurgle = getPatronageChangeDetails(heir, "nurgle", "immortal");
assert.equal(quoteNurgle.spentAfter, 2120);
assert.equal(quoteNurgle.availableAfter, -470);
const patronageChange = changePatronage(heir, "nurgle", "immortal");
await assert.rejects(purchaseCharacteristicAdvancement(heir, "agility"), /Дождитесь/);
await patronageChange;
assert.equal(getAvailableExperience(heir), -470);
assert.deepEqual(heir.system.experience.purchases.map(({ key, cost, relation }) => [key, cost, relation]), [
  ["agility", 500, "hostile"], ["forbiddenLore:Heresy", 100, "allied"],
  ["charm", 200, "neutral"], ["lightningReflexes", 250, "neutral"], ["soundConstitution", 70, "special"]
]);
assert.equal(heir.system.experience.purchases.find(purchase => purchase.key === "forbiddenLore:Heresy").advancementPatronage, "nurgle");
await assert.rejects(purchaseTalent(heir, "soundConstitution"), /Недостаточно опыта/);
await changePatronage(heir, "undivided");
assert.equal(heir.system.patronageStereotype, "");
assert.equal(heir.system.experience.spent, 2000);
assert.equal(JSON.stringify(heir.items), originalPatronageItems);
assert.equal(heir.system.creation.step, "complete");

assert.equal(getPatronageChangeDetails(combined, "tzeentch", "sage").availableAfter - getAvailableExperience(combined), 400);
await changePatronage(combined, "tzeentch", "sage");
assert.equal(combined.system.experience.purchases[0].cost, 100);
assert.ok(combined.system.aptitudes.includes("Tec"));
assert.equal(getPatronageChangeDetails(apt, "khorne", "vanguard").spentAfter, apt.system.experience.spent);
await changePatronage(apt, "khorne", "vanguard");
assert.equal(apt.system.advancementMode, "aptitudes");

await assert.rejects(changePatronage(naga, "nurgle", "immortal"), /требует Покровительство slaanesh/);
await assert.rejects(changePatronage(lateTzaangor, "undivided"), /требует Покровительство tzeentch/);
delete globalThis.game;

console.log("Core character profile tests passed.");
