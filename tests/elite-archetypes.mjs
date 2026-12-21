import assert from "node:assert/strict";
import { getCharacteristicAdvancementCost } from "../scripts/character/advancement-costs.js";
import { getRepricedExperience } from "../scripts/character/advancement-repricing.js";
import {
  getGladiatorMomentumDetails, getHierophantHordeDetails, getNoteWarriorMusicDetails, getRavenCombatDetails
} from "../scripts/character/cult-champion-details.js";
import {
  applyEliteArchetypeBenefits as applyBenefits, getEliteArchetypePurchaseDetails as quote, listOwnedEliteArchetypes as owned,
  purchaseEliteArchetype as buy, registerEliteArchetype as register, setPossessedDemon
} from "../scripts/character/purchase-elite-archetype.js";
import { getEliteBenefitsState, preUpdateCultElitePatronage } from "../scripts/character/elite-archetype-benefits.js";
import { changePatronage } from "../scripts/character/change-patronage.js";
import { getFlyerRating } from "../scripts/character/flyer.js";
import { getWarpTalonSuitItems, hasWarpforgedArmour, setEliteEquipmentEquipped } from "../scripts/character/elite-equipment.js";
import { getBasePsyRating, getPsyRatingForTalentRequirements, getVerminousConduitBonus, usesDarkArts } from "../scripts/character/psy-rating.js";
import { getRegenerationRating } from "../scripts/character/regeneration.js";
import { getChainsShieldDetails, getHovererRating } from "../scripts/character/wild-psyker.js";
import { getElectroPriestDetails, getMalagraCoilDetails, getTechThrallHordeMagnitude } from "../scripts/character/mechanicum-benefits.js";
import { getMonarchVassalDetails, registerMonarchVassal, selectMonarchVassal } from "../scripts/character/monarch-vassals.js";
import { getTalentPurchaseDetails, purchaseTalent } from "../scripts/character/purchase-talent.js";
import { purchaseSkillAdvancement } from "../scripts/character/purchase-skill-advancement.js";
import { confirmStartingEquipment, planStartingEquipment } from "../scripts/character/starting-equipment.js";
import { checkRequirement, checkTalentPrerequisites, getCharacteristicValue } from "../scripts/character/talent-prerequisites.js";
import { getUnnaturalCharacteristicRating } from "../scripts/character/traits.js";
import { listVeteranAdaptationEquipment } from "../scripts/character/veteran-adaptation.js";
import { getEliteArchetypeDefinition, listEliteArchetypes } from "../scripts/data/elite-archetypes.js";
import { getCoreProfile } from "../scripts/data/core-character-profiles.js";
import { numenEliteArchetypes } from "../scripts/data/numen-choices.js";
import { SKILLS } from "../scripts/data/skill-catalog.js";
import { TALENTS } from "../scripts/data/talent-catalog.js";
import { fixture } from "./helpers/talent-actor.mjs";

function character(isSpaceMarine = false, patronage = "undivided") {
  const actor = fixture(patronage);
  actor.system.creation.step = "complete";
  actor.system.experience.total = 100000;
  actor.system.patronageStereotype = patronage === "khorne" ? "vanguard" : "";
  actor.system.characteristics.toughness = { base: 50 };
  actor.system.characteristics.fellowship = { base: 40 };
  actor.items.push({ type: "race", name: isSpaceMarine ? "Космодесантник" : "Огрин", system: { isSpaceMarine, isHuman: false } });
  actor.update = async changes => updateDocument(actor, changes);
  return actor;
}

const skill = (key, advance, specialization = "") => ({ type: "skill", system: { key, advance, specialization } });
const talent = (key, specialization = "") => ({ type: "talent", system: { key, specialization } });
const trait = (traitKey, traitSpecialization = "") => ({ type: "trait", flags: { doombc: { traitKey, traitSpecialization } } });
globalThis.Roll = class {
  constructor(formula) {
    assert.ok(["3d5", "1d5"].includes(formula));
    this.total = formula === "3d5" ? 8 : 3;
  }
  async evaluate() { return this; }
};

const definitions = listEliteArchetypes();
assert.equal(definitions.length, 39);
assert.ok(definitions.every(({ benefits }) => benefits?.grants?.length));
assert.equal(new Set(definitions.map(({ name }) => name)).size, definitions.length);
assert.deepEqual(numenEliteArchetypes, listEliteArchetypes("human").map(({ name }) => name));
assert.equal(numenEliteArchetypes.length, 26);
assert.equal(getEliteArchetypeDefinition("constructor"), null);
for (const { requirements } of definitions) {
  for (const { type, key } of requirements) {
    if (type === "skill") assert.ok(Object.hasOwn(SKILLS, key));
    if (type === "talent" || type === "distinctTalents") assert.ok(Object.hasOwn(TALENTS, key));
  }
}

const actor = character();
actor.system.experience.spent = 750;
actor.system.corruption = 30;
actor.items.push(skill("techUse", 10), skill("forbiddenLore", 20, "Psykers"), skill("scholasticLore", 20, "Occult"));
assert.throws(() => quote(actor, "badKey"), /не найден/);
assert.equal(quote(actor, "possessed").requiresFormation, true);
assert.equal(quote(actor, "possessed").cost, 1500);
assert.equal(quote(actor, "obliterator").baseXP, 5500);
assert.equal(quote(character(true), "obliterator").baseXP, 4500);
actor.system.creation.step = "abilities";
await assert.rejects(buy(actor, "possessed"), /после подтверждения стартовых способностей/);
actor.system.creation.step = "equipment";
assert.equal(quote(actor, "possessed").requiresFormation, false);
assert.equal((await buy(actor, "possessed")).cost, 1500);
actor.system.creation.step = "complete";
assert.equal((await buy(actor, "warlock")).cost, 3000);
assert.equal((await buy(actor, "obliterator")).cost, 22000);
assert.equal(quote(actor, "monarch").multiplier, 8);
assert.equal(actor.system.experience.spent, 27250);
assert.deepEqual(owned(actor).map(({ key, order, cost }) => [key, order, cost]), [
  ["possessed", 1, 1500], ["warlock", 2, 3000], ["obliterator", 3, 22000]
]);
const ownedPossessed = quote(actor, "possessed");
assert.equal(ownedPossessed.owned, true);
assert.equal(ownedPossessed.order, 1);
assert.equal(ownedPossessed.multiplier, 1);
assert.equal(ownedPossessed.cost, 1500);
assert.equal(ownedPossessed.requiresFormation, false);
assert.equal(ownedPossessed.availableAfter, ownedPossessed.availableBefore);
assert.deepEqual(getRepricedExperience(actor, { patronage: "khorne", patronageStereotype: "vanguard" }),
  { spent: actor.system.experience.spent, purchases: actor.system.experience.purchases });
await assert.rejects(buy(actor, "possessed"), /уже получен/);

const numen = character();
numen.items.push(trait("fatedPath", "  ОбЛиТеРаТоР "));
await buy(numen, "possessed");
assert.deepEqual([quote(numen, "obliterator").cost, quote(numen, "obliterator").requiresFormation], [4500, false]);
await assert.rejects(buy(numen, "obliterator"), /techUse \+10/);
numen.items.push(skill("techUse", 10));
assert.equal((await buy(numen, "obliterator")).cost, 4500);
assert.equal(quote(numen, "warlock").multiplier, 2);
assert.deepEqual(owned(numen).map(({ order, fatedPath }) => [order, fatedPath]), [[1, false], [0, true]]);
numen.items = numen.items.filter(item => item.flags?.doombc?.traitKey !== "fatedPath");
numen.items.push(trait("fatedPath", "Чернокнижник"));
assert.equal(quote(numen, "warlock").discount, 0);
const ownedFatedPath = quote(numen, "obliterator");
assert.equal(ownedFatedPath.fatedPath, true);
assert.equal(ownedFatedPath.order, 0);
assert.equal(ownedFatedPath.cost, 4500);
assert.equal(ownedFatedPath.availableAfter, ownedFatedPath.availableBefore);

const imported = character();
await register(imported, "possessed");
assert.equal(imported.system.experience.spent, 0);
assert.equal(quote(imported, "monarch").cost, 6000);
const ownedImported = quote(imported, "possessed");
assert.equal(ownedImported.order, 1);
assert.equal(ownedImported.cost, 0);
assert.equal(ownedImported.requiresFormation, false);
assert.equal(ownedImported.availableAfter, ownedImported.availableBefore);
await assert.rejects(register(imported, "possessed"), /уже получен/);

const rank = character();
rank.items.push(trait("mechanicumImplants"), talent("ambidextrous"), talent("twoWeaponWielder", "Ranged"));
assert.equal(quote(rank, "techAssassin").requirements.every(check => check.met), true);
await buy(rank, "techAssassin");
rank.items.push(talent("hatred", "Imperium"), talent("hatred", "Astartes"), talent("hatred", "Navy"));
await assert.rejects(buy(rank, "secutor"), /Совместимый ранг Механикума/);
const assassinBeforeRegistration = JSON.stringify(rank);
await assert.rejects(register(rank, "secutor"), /несовместимый ранг Механикума/);
assert.equal(JSON.stringify(rank), assassinBeforeRegistration);
rank.system.experience.purchases.push({
  type: "eliteArchetype", key: "secutor", level: 2, advancementPatronage: "", relation: "special", cost: 0
});
const legacyConflictingRank = JSON.stringify(rank);
await assert.rejects(applyBenefits(rank, "secutor"), /несовместимый ранг Механикума/);
assert.equal(JSON.stringify(rank), legacyConflictingRank);
rank.system.corruption = 30;
await assert.rejects(buy(rank, "armourBearer"), /Без Лат Скитарии и Имплантов/);

const veteran = character(true, "khorne");
veteran.system.experience.spent = 20000;
veteran.items.push(talent("hatred", "Imperium"), talent("hatred", " imperium "), talent("hatred", "Navy"));
assert.equal(quote(veteran, "veteranOfTheLongWar").gmChecks.length, 1);
await assert.rejects(buy(veteran, "veteranOfTheLongWar"), /три разные специализации/);
veteran.items.push(talent("hatred", "Astartes"));
await buy(veteran, "veteranOfTheLongWar", { characteristics: ["weaponSkill", "willpower"] });
await assert.rejects(buy(veteran, "plagueMarine"), /Покровительство nurgle/);
await assert.rejects(buy(veteran, "lacrimallus"), /Человек или абчеловек/);

const psyker = character();
psyker.system.startingPsyRating = 4;
psyker.items.push(trait("psyker"), skill("scholasticLore", 10, "Occult"), { type: "psychicPower", name: "Mind Link" });
assert.equal(quote(psyker, "kenetai").requirements.filter(check => !check.met).length, 1);
await assert.rejects(buy(psyker, "kenetai"), /Известная психосила/);
psyker.items.push({ type: "psychicPower", name: "Precognitive Strike" });
await buy(psyker, "kenetai");
assert.equal(psyker.system.characteristics.weaponSkill.modifier, 5);
assert.equal(psyker.system.characteristics.willpower.modifier, 5);
assert.deepEqual(traitKeys(psyker), ["psyker", "occultBlade", "sharedConsciousness"]);

const onFailure = character();
onFailure.system.experience.total = 1499;
await assert.rejects(buy(onFailure, "possessed"), /Недостаточно опыта/);
onFailure.system.experience.total = 1500;
const originalUpdate = onFailure.update;
const snapshot = JSON.stringify(onFailure);
onFailure.update = async () => { throw new Error("Cannot save elite archetype"); };
await assert.rejects(buy(onFailure, "possessed"), /Cannot save elite archetype/);
assert.equal(JSON.stringify(onFailure), snapshot);
onFailure.update = originalUpdate;
globalThis.game = { user: { isGM: false } };
await assert.rejects(buy(onFailure, "possessed"), /подтверждает ГМ/);
globalThis.game.user.isGM = true;
const buying = buy(onFailure, "possessed");
await assert.rejects(register(onFailure, "warlock"), /Дождитесь/);
await buying;
assert.equal(onFailure.system.experience.spent, 1500);
assert.equal(onFailure.system.experience.purchases.length, 1);
delete globalThis.game;

function updateDocument(document, changes) {
  for (const [path, value] of Object.entries(changes)) {
    const fields = path.split(".");
    const leaf = fields.pop();
    const target = fields.reduce((object, key) => object[key] ??= {}, document);
    target[leaf] = structuredClone(value);
  }
}

function cultCharacter(patronage) {
  const actor = character(true, patronage);
  actor.flags = {};
  actor.system.corruption = 0;
  actor.system.wounds = { max: 21, value: 10 };
  actor.system.patronageStereotype = { slaanesh: "bladeDancer", nurgle: "immortal", khorne: "vanguard", tzeentch: "warlock" }[patronage];
  actor.update = async changes => updateDocument(actor, changes);
  let nextItem = 0;
  actor.createEmbeddedDocuments = async (type, sources) => {
    assert.equal(type, "Item");
    const loaded = sources.map(source => ({ ...structuredClone(source), id: `test-${++nextItem}` }));
    actor.items.push(...loaded);
    return loaded;
  };
  actor.updateEmbeddedDocuments = async (type, sources) => {
    assert.equal(type, "Item");
    for (const { _id, ...changes } of sources) updateDocument(actor.items.find(item => item.id === _id), changes);
  };
  return actor;
}

function traitKeys(actor) {
  return actor.items.filter(item => item.type === "trait").map(item => item.flags?.doombc?.traitKey);
}
const gear = (actor, name) => actor.items.find(item => item.type === "weapon" && item.name === name)?.flags.doombc.equipment;

const noisy = cultCharacter("slaanesh");
noisy.system.creation.step = "equipment";
noisy.system.characteristics.ballisticSkill.modifier = 3;
assert.equal(quote(noisy, "noiseMarine").benefits.corruption, 6);
assert.equal((await buy(noisy, "noiseMarine")).benefitsState, "applied");
assert.equal(noisy.system.characteristics.ballisticSkill.modifier, 8);
assert.equal(noisy.system.characteristics.perception.modifier, 5);
assert.equal(noisy.system.corruption, 6);
assert.deepEqual(traitKeys(noisy), ["intoxicatingUproar", "dreadWail"]);
assert.deepEqual(noisy.items.filter(item => item.type === "talent").map(item => [item.system.key, item.system.specialization]), [
  ["exoticWeaponTraining", "Sonic"], ["heightenedSenses", "All"], ["resistance", "Interrogate"], ["resistance", "Stun"]
]);
assert.equal(gear(noisy, "Sonic Blaster").quantity, 1);
assert.equal(gear(noisy, "Sonic Blaster").usesAmmo, false);
assert.ok(checkRequirement(noisy, { type: "talent", key: "heightenedSenses", specialization: "Hearing" }).met);
await assert.rejects(purchaseTalent(noisy, "heightenedSenses", "Hearing"), /уже приобретён/);
await assert.rejects(purchaseTalent(noisy, "heightenedSenses", "All"), /Недопустимая специализация/);
await assert.rejects(purchaseTalent(noisy, "resistance", "Interrogate"), /Недопустимая специализация/);
noisy.system.creation.step = "complete";
await assert.rejects(changePatronage(noisy, "undivided"), /требует Покровительство slaanesh/);
assert.equal(preUpdateCultElitePatronage(noisy, { "system.patronage": "khorne" }), false);
assert.equal(preUpdateCultElitePatronage(noisy, { system: { patronage: "slaanesh" } }), undefined);
await assert.rejects(register(noisy, "plagueMarine"), /закреплено архетипом/);

const plague = cultCharacter("nurgle");
const createPlagueItems = plague.createEmbeddedDocuments;
plague.createEmbeddedDocuments = async (type, sources) => {
  if (sources.some(item => item.name === "Blight Grenade")) {
    await createPlagueItems(type, sources.filter(item => item.name === "Plague Knife"));
    throw new Error("Cannot finish equipment grant");
  }
  return createPlagueItems(type, sources);
};
await assert.rejects(buy(plague, "plagueMarine"), /ожидает завершения/);
assert.equal(getEliteBenefitsState(plague, "plagueMarine"), "pending");
assert.equal(plague.system.experience.spent, 2500);
assert.equal(plague.system.characteristics.agility.modifier, -10);
assert.equal(plague.system.characteristics.toughness.modifier, 10);
assert.equal(plague.system.characteristics.willpower.modifier, 5);
assert.equal(plague.system.corruption, 7);
assert.equal(gear(plague, "Plague Knife").quantity, 1);
assert.equal(gear(plague, "Blight Grenade"), undefined);
plague.createEmbeddedDocuments = createPlagueItems;
await applyBenefits(plague, "plagueMarine");
assert.equal(getEliteBenefitsState(plague, "plagueMarine"), "applied");
assert.deepEqual(traitKeys(plague), ["nurglesRot", "abominablePhysiology", "infectiousMiasma"]);
assert.equal(gear(plague, "Blight Grenade").quantity, 7);
assert.equal(plague.items.filter(item => item.name === "Plague Knife").length, 1);
const plagueComplete = JSON.stringify(plague);
await applyBenefits(plague, "plagueMarine");
assert.equal(JSON.stringify(plague), plagueComplete);

const berserker = cultCharacter("khorne");
berserker.items.push(talent("frenzy"), talent("fireInBlood"), ...["Imperium", "Navy", "Daemons"].map(name => talent("hatred", name)));
await buy(berserker, "khorneBerserker");
assert.deepEqual(traitKeys(berserker), ["avatarOfSlaughter", "butchersNails", "unstoppableWrath"]);
assert.equal(berserker.system.characteristics.weaponSkill.modifier, 5);
assert.equal(berserker.system.characteristics.strength.modifier, 5);
assert.equal(berserker.system.characteristics.intelligence.modifier, -8);
assert.equal(berserker.system.corruption, 0);
assert.equal(berserker.items.filter(item => item.system?.key === "hatred").length, 3);

const rubric = cultCharacter("tzeentch");
rubric.system.startingPsyRating = 5;
rubric.items.push(trait("psyker"), skill("command", 0));
await buy(rubric, "rubricSorcerer");
assert.equal(rubric.system.characteristics.willpower.modifier, 5);
assert.equal(rubric.system.characteristics.fellowship.modifier, 5);
assert.equal(rubric.system.corruption, 9);
assert.equal(rubric.flags.doombc.rubricGolemSouls, 8);
assert.equal(rubric.items.find(item => item.flags?.doombc?.traitKey === "unnaturalWillpower").flags.doombc.traitRating, 2);
assert.ok(traitKeys(rubric).includes("shieldOfRubric"));
assert.ok(rubric.items.some(item => item.system?.key === "peer" && item.system.specialization === "Thousand Sons"));
assert.equal(getBasePsyRating(rubric), 5);
assert.equal(checkTalentPrerequisites(rubric, "psyRating").requirements.find(requirement => requirement.type === "psyRatingLimit").required, 5);

const priorRubric = cultCharacter("tzeentch");
await assert.rejects(applyBenefits(priorRubric, "rubricSorcerer"), /ещё не получен/);
await register(priorRubric, "rubricSorcerer");
const manuallyGranted = trait("unnaturalWillpower");
manuallyGranted.id = "prior-unnatural";
manuallyGranted.flags.doombc.traitRating = 1;
priorRubric.items.push(manuallyGranted);
await priorRubric.update({ "flags.doombc.rubricGolemSouls": 3 });
await applyBenefits(priorRubric, "rubricSorcerer");
assert.equal(priorRubric.system.experience.spent, 0);
assert.equal(priorRubric.flags.doombc.rubricGolemSouls, 3);
assert.equal(priorRubric.items.find(item => item.id === "prior-unnatural").flags.doombc.traitRating, 2);
assert.equal(owned(priorRubric).length, 1);

const manual = cultCharacter("khorne");
await register(manual, "khorneBerserker");
await manual.update({ "system.characteristics.intelligence.modifier": -8 });
await applyBenefits(manual, "khorneBerserker", { alreadyApplied: true });
assert.equal(getEliteBenefitsState(manual, "khorneBerserker"), "applied");
assert.equal(manual.system.characteristics.intelligence.modifier, -8);
assert.deepEqual(traitKeys(manual), []);

let corruptionRolls = 0;
let die = 3;
globalThis.Roll = class {
  constructor(formula) {
    assert.equal(formula, "1d5");
    corruptionRolls++;
    this.total = die;
  }
  async evaluate() { return this; }
};

const apostle = cultCharacter("slaanesh");
apostle.system.characteristics.fellowship.base = 50;
apostle.system.corruption = 10;
apostle.items.push(skill("charm", 10), skill("forbiddenLore", 0, "Heresy"), skill("forbiddenLore", 0, "Daemons"), talent("demagogue"));
assert.equal(quote(apostle, "darkApostle").benefits.corruptionRoll, "1d5");
assert.equal(corruptionRolls, 0);
const apostlePurchase = await buy(apostle, "darkApostle");
assert.equal(apostlePurchase.corruptionRoll, 3);
assert.equal(apostle.system.corruption, 13);
assert.equal(apostle.system.characteristics.fellowship.modifier, 5);
assert.equal(apostle.system.characteristics.willpower.modifier, 5);
assert.ok(apostle.items.some(item => item.system?.key === "hatred" && item.system.specialization === "Ecclesiarchy"));
assert.deepEqual(traitKeys(apostle), ["harbingerOfHeresy", "darkDevotion"]);
assert.equal(gear(apostle, "Accursed Crozius").rarity, 4);
await applyBenefits(apostle, "darkApostle");
assert.equal(corruptionRolls, 1);
await changePatronage(apostle, "undivided");
assert.equal(apostle.system.patronage, "undivided");

const executioner = cultCharacter("khorne");
executioner.items.push(skill("awareness", 20), skill("forbiddenLore", 10, "Warp"));
const priorDisorder = { name: "Кошмары", roll: 70, severity: 1, minimumSeverity: -2, incurable: true };
await executioner.update({ "flags.doombc.startingDisorder": priorDisorder });
await buy(executioner, "masterOfExecutions");
assert.deepEqual(executioner.flags.doombc.startingDisorder, priorDisorder);
assert.deepEqual(executioner.flags.doombc.mentalDisorders.psychopathy, {
  name: "Психопатия", severity: 0, minimumSeverity: 0, incurable: true
});
assert.equal(executioner.flags.doombc.executionTrophies, 0);
assert.equal(executioner.system.characteristics.fellowship.modifier, -5);
assert.equal(executioner.system.characteristics.weaponSkill.modifier, 5);
assert.equal(executioner.system.characteristics.perception.modifier, 5);
assert.equal(executioner.system.corruption, 3);
assert.deepEqual(traitKeys(executioner), [
  "fanatic", "unnaturalSenses", "warpSight", "singleMindedHunter", "trophyTaker", "hunterSight", "mistwalker", "execution"
]);

const diagnosed = cultCharacter("khorne");
await register(diagnosed, "masterOfExecutions");
await diagnosed.update({
  "flags.doombc.startingDisorder": { name: "Психопатия", roll: 80, severity: -1, minimumSeverity: -2 },
  "flags.doombc.executionTrophies": 2
});
await applyBenefits(diagnosed, "masterOfExecutions");
assert.equal(diagnosed.flags.doombc.startingDisorder.severity, 0);
assert.equal(diagnosed.flags.doombc.startingDisorder.minimumSeverity, 0);
assert.equal(diagnosed.flags.doombc.mentalDisorders, undefined);
assert.equal(diagnosed.flags.doombc.executionTrophies, 2);

const mechadendrites = ["mechatendril", "ballisticMechadendrite", "technicalMechadendrite", "technicalMechadendrite"];
const smith = cultCharacter("undivided");
smith.items.push(skill("techUse", 10), skill("forbiddenLore", 0, "Daemons"),
  skill("trade", 0, "Armourer"), skill("trade", 0, "Weaponsmith"));
const powerArmor = { type: "armor", name: "Power Armour Mk IV", id: "original-plate", flags: {
  doombc: { startingEquipmentSlot: "powerArmor", equipment: {
    rarity: 3, quality: "best", quantity: 1, armorPoints: { torso: 9, leftArm: 6 }
  } }
} };
smith.items.push(powerArmor);
const smithQuote = quote(smith, "warpsmith");
assert.equal(smithQuote.mechadendriteChoices.options.length, 6);
assert.ok(smithQuote.mechadendriteChoices.options.every(option => option.rarity <= 2));
const initialSmith = JSON.stringify(smith);
const rollsBeforeSmith = corruptionRolls;
await assert.rejects(buy(smith, "warpsmith"), /Выберите 4 мехадендрита до R2/);
await assert.rejects(buy(smith, "warpsmith", { mechadendrites: [...mechadendrites.slice(0, 3), "servoArm"] }), /Выберите 4/);
assert.equal(JSON.stringify(smith), initialSmith);
assert.equal(corruptionRolls, rollsBeforeSmith);

const createSmithItems = smith.createEmbeddedDocuments;
smith.createEmbeddedDocuments = async (type, sources) => {
  if (sources.some(item => item.flags?.doombc?.equipment?.cyberneticType === "mechadendrite")) {
    await createSmithItems(type, sources.slice(0, 2));
    throw new Error("Cannot finish mechadendrite grant");
  }
  return createSmithItems(type, sources);
};
await assert.rejects(buy(smith, "warpsmith", { mechadendrites }), /ожидает завершения/);
smith.createEmbeddedDocuments = createSmithItems;
assert.equal(smith.system.experience.spent, 2000);
assert.equal(smith.system.corruption, 3);
assert.equal(getEliteBenefitsState(smith, "warpsmith"), "pending");
assert.deepEqual(smith.flags.doombc.eliteArchetypeMechadendrites.warpsmith, mechadendrites);
die = 5;
await assert.rejects(applyBenefits(smith, "warpsmith", { mechadendrites: [...mechadendrites.slice(0, 3), "opticalMechadendrite"] }),
  /выбором/);
await applyBenefits(smith, "warpsmith");
assert.equal(corruptionRolls, rollsBeforeSmith + 1);
assert.equal(quote(smith, "warpsmith").corruptionRoll, 3);
assert.equal(smith.system.characteristics.toughness.modifier, 5);
assert.equal(smith.system.characteristics.intelligence.modifier, 5);
assert.equal(smith.items.filter(item => item.flags?.doombc?.equipment?.cyberneticType === "mechadendrite").length, 4);
assert.equal(smith.items.filter(item => item.name === "Omnissiah Axe").length, 1);
assert.equal(smith.items.filter(item => item.type === "armor").length, 1);
assert.deepEqual(powerArmor.flags.doombc.equipment, {
  rarity: 3, quality: "best", quantity: 1, warpforged: true, fused: true, fullCoverage: true, exchangeable: false,
  armorPoints: { head: 12, arms: 12, body: 12, legs: 12, torso: 12, leftArm: 12 }
});

const newSmith = cultCharacter("undivided");
newSmith.system.creation.step = "equipment";
newSmith.system.creation.completed.abilities = true;
const gearSelection = { marineArmor: "V", marineWeapon: "bolter" };
const normalPlan = await planStartingEquipment(newSmith, gearSelection);
assert.equal(normalPlan.items.find(item => item.type === "armor").flags.doombc.equipment.warpforged, undefined);
await register(newSmith, "warpsmith");
await applyBenefits(newSmith, "warpsmith", { mechadendrites });
const warpforgedPlan = await planStartingEquipment(newSmith, gearSelection);
assert.equal(warpforgedPlan.items.find(item => item.type === "armor").flags.doombc.equipment.warpforged, true);
await assert.rejects(planStartingEquipment(newSmith, {
  ...gearSelection, exchanges: [{ target: "powerArmor", modifications: ["core:redDot", "core:redDot", "core:redDot"] }]
}), /нельзя обменять/);
await newSmith.update({ "flags.doombc.startingEquipmentPlan": normalPlan });
await confirmStartingEquipment(newSmith, gearSelection);
assert.equal(newSmith.items.find(item => item.type === "armor").flags.doombc.equipment.armorPoints.body, 12);
assert.equal(newSmith.system.experience.spent, 0);
assert.equal(newSmith.system.corruption, 5);

const discordant = cultCharacter("tzeentch");
discordant.items.push(skill("forbiddenLore", 10, "Daemons"), trait("mechanicumImplants"), talent("hatred", "Dark Mechanicum"));
die = 0;
const discordantBefore = JSON.stringify(discordant);
await assert.rejects(buy(discordant, "lordDiscordant"), /от 1 до 5/);
assert.equal(JSON.stringify(discordant), discordantBefore);
die = 4;
await buy(discordant, "lordDiscordant");
assert.equal(discordant.system.characteristics.weaponSkill.modifier, 5);
assert.equal(discordant.system.characteristics.intelligence.modifier, 5);
assert.equal(discordant.system.corruption, 4);
const shell = discordant.items.find(item => item.flags?.doombc?.equipment?.category === "daemonEngineShell");
assert.equal(shell.flags.doombc.equipment.quantity, 1);
assert.equal(discordant.items.find(item => item.flags?.doombc?.traitKey === "daemonic").flags.doombc.traitRating, 2);
assert.deepEqual(discordant.items.filter(item => item.system?.key === "hatred").map(item => item.system.specialization), [
  "Dark Mechanicum", "Adeptus Mechanicus", "Vehicles"
]);
assert.equal(preUpdateCultElitePatronage(discordant, { "system.patronage": "khorne" }), undefined);
delete globalThis.Roll;

const terminator = cultCharacter("undivided");
terminator.system.creation.step = "equipment";
const selectedTerminatorStats = ["ballisticSkill", "willpower"];
await assert.rejects(buy(terminator, "terminatorChampion", { characteristics: ["weaponSkill", "ballisticSkill"] }), /одну характеристику/);
assert.equal(terminator.system.experience.spent, 0);
await buy(terminator, "terminatorChampion", { characteristics: selectedTerminatorStats });
assert.deepEqual(traitKeys(terminator), ["gracefulGiant", "legendaryPlate"]);
assert.equal(terminator.system.characteristics.ballisticSkill.modifier, undefined);
assert.equal(getCharacteristicValue(terminator, "ballisticSkill"), 55);
assert.equal(getCharacteristicValue(terminator, "weaponSkill"), 50);
const terminatorArmor = terminator.items.find(item => item.flags?.doombc?.equipment?.terminatorArmour);
assert.equal(terminatorArmor.flags.doombc.equipment.equipped, true);
await setEliteEquipmentEquipped(terminator, terminatorArmor.id, false);
assert.equal(getCharacteristicValue(terminator, "willpower"), 50);
await setEliteEquipmentEquipped(terminator, terminatorArmor.id);
assert.equal(getCharacteristicValue(terminator, "willpower"), 55);
terminator.items.push(trait("warpforgedPlate"));
assert.equal(getCharacteristicValue(terminator, "willpower"), 50);
await assert.rejects(setEliteEquipmentEquipped(terminator, terminatorArmor.id), /Латы нельзя снять/);

const campaignTerminator = cultCharacter("undivided");
await buy(campaignTerminator, "terminatorChampion", { characteristics: selectedTerminatorStats });
assert.ok(!campaignTerminator.items.some(item => item.type === "armor"));
assert.equal(getCharacteristicValue(campaignTerminator, "willpower"), 50);
campaignTerminator.items.push({ type: "armor", id: "imported-terminator", name: "Terminator Armour" });
await setEliteEquipmentEquipped(campaignTerminator, "imported-terminator");
assert.equal(getCharacteristicValue(campaignTerminator, "willpower"), 55);
await applyBenefits(campaignTerminator, "terminatorChampion");
assert.equal(campaignTerminator.items.filter(item => item.type === "armor").length, 1);

const legacyTerminator = cultCharacter("undivided");
await register(legacyTerminator, "terminatorChampion");
await applyBenefits(legacyTerminator, "terminatorChampion", { alreadyApplied: true, characteristics: selectedTerminatorStats });
assert.equal(getEliteBenefitsState(legacyTerminator, "terminatorChampion"), "applied");
assert.deepEqual(traitKeys(legacyTerminator), []);

function veteranCharacter() {
  const ready = cultCharacter("undivided");
  ready.system.experience.spent = 20000;
  ready.items.push(...["Imperium", "Navy", "Astartes"].map(name => talent("hatred", name)));
  return ready;
}

const survivor = veteranCharacter();
const veteranStats = { characteristics: ["weaponSkill", "fellowship"] };
const adaptation = { archetype: "champion", trait: "inspiringPresence", equipment: "legionPowerAxe" };
await assert.rejects(buy(survivor, "veteranOfTheLongWar", { ...veteranStats, adaptation }), /только при создании/);
for (const selection of [
  { archetype: "numen", trait: "divinelyGifted" }, { archetype: "witch", trait: "psyker" },
  { archetype: "heretek", trait: "masterOfMachines" }
]) await assert.rejects(buy(survivor, "veteranOfTheLongWar", { ...veteranStats, adaptation: selection }), /доступный трейт/);
survivor.items.push(trait("mechanicumImplants"));
assert.ok(quote(survivor, "veteranOfTheLongWar").adaptationChoices.some(choice => choice.key === "heretek"));
survivor.system.creation.step = "equipment";
assert.ok(quote(survivor, "veteranOfTheLongWar").adaptationChoices.some(choice => choice.key === "witch"));
assert.ok(quote(survivor, "veteranOfTheLongWar").adaptationChoices.every(choice => choice.key !== "numen"));
assert.ok(listVeteranAdaptationEquipment("champion").some(item => item.key === "legionPowerAxe" && item.quality === "good"));
await assert.rejects(buy(survivor, "veteranOfTheLongWar", {
  ...veteranStats, adaptation: { ...adaptation, equipment: "legionBolter" }
}), /из комплекта архетипа/);
await buy(survivor, "veteranOfTheLongWar", { ...veteranStats, adaptation });
assert.ok(traitKeys(survivor).includes("inspiringPresence"));
assert.equal(gear(survivor, "Legion Power Axe").quality, "good");
assert.equal(survivor.system.characteristics.weaponSkill.modifier, 5);
assert.equal(survivor.system.characteristics.fellowship.modifier, 5);
assert.equal(survivor.items.filter(item => item.system?.key === "hatred" && item.system.specialization === "Imperium").length, 1);

const adept = veteranCharacter();
adept.system.creation.step = "equipment";
await buy(adept, "veteranOfTheLongWar", {
  ...veteranStats, adaptation: { archetype: "sorcerer", trait: "psyker", equipment: "legionBoltPistol" }
});
assert.ok(traitKeys(adept).includes("psyker"));
assert.equal(adept.system.psykerBinding, "bound");
assert.equal(gear(adept, "Legion Bolt Pistol").quantity, 1);
assert.ok(adept.items.some(item => item.flags?.doombc?.equipment?.quantity === 32 &&
  item.flags?.doombc?.startingEquipmentSlot === "ammo:elite:veteranOfTheLongWar:1"));

const nobleVeteran = veteranCharacter();
const nobleAdaptation = { archetype: "noble", trait: "nobleEugenics", specializations: ["intelligence", "perception"] };
await assert.rejects(buy(nobleVeteran, "veteranOfTheLongWar", {
  ...veteranStats, adaptation: { ...nobleAdaptation, specializations: ["intelligence", "intelligence"] }
}), /разных специализаций/);
await buy(nobleVeteran, "veteranOfTheLongWar", { ...veteranStats, adaptation: nobleAdaptation });
assert.deepEqual(nobleVeteran.items.filter(item => item.flags?.doombc?.traitKey === "nobleEugenics")
  .map(item => item.flags.doombc.traitSpecialization), ["intelligence", "perception"]);

function moritatCandidate(step) {
  const actor = cultCharacter("undivided");
  actor.system.creation.step = step;
  actor.items.push(
    skill("operateAeronautica", 10), skill("stealth", 10), skill("techUse", 10), skill("trade", 10, "Weaponsmith"),
    talent("twoWeaponWielder", "Ranged"), talent("gunslinger")
  );
  return actor;
}

const moritat = moritatCandidate("equipment");
await buy(moritat, "moritat");
assert.equal(moritat.system.characteristics.ballisticSkill.modifier, 5);
assert.equal(moritat.system.characteristics.agility.modifier, 5);
assert.equal(moritat.system.characteristics.fellowship.modifier, -5);
assert.deepEqual(traitKeys(moritat), ["noLordNorServant", "chainShot"]);
assert.equal(getFlyerRating(moritat), 10);
const pack = moritat.items.find(item => item.flags?.doombc?.equipment?.moritatPowerPack);
await setEliteEquipmentEquipped(moritat, pack.id, false);
assert.equal(getFlyerRating(moritat), null);
await setEliteEquipmentEquipped(moritat, pack.id);
assert.equal(getFlyerRating(moritat), 10);
const campaignMoritat = moritatCandidate("complete");
await buy(campaignMoritat, "moritat");
assert.equal(getFlyerRating(campaignMoritat), null);
assert.ok(!campaignMoritat.items.some(item => item.flags?.doombc?.equipment?.moritatPowerPack));

const pausedMoritat = moritatCandidate("equipment");
const createMoritatItems = pausedMoritat.createEmbeddedDocuments;
pausedMoritat.createEmbeddedDocuments = async (type, sources) => {
  if (sources.some(item => item.flags?.doombc?.equipment?.moritatPowerPack)) throw new Error("Cannot issue Moritat pack");
  return createMoritatItems(type, sources);
};
await assert.rejects(buy(pausedMoritat, "moritat"), /ожидает завершения/);
pausedMoritat.system.creation.step = "complete";
pausedMoritat.createEmbeddedDocuments = createMoritatItems;
await applyBenefits(pausedMoritat, "moritat");
assert.equal(getFlyerRating(pausedMoritat), 10);
assert.equal(pausedMoritat.system.experience.spent, 2500);
assert.equal(pausedMoritat.system.characteristics.agility.modifier, 5);

const herald = cultCharacter("undivided");
herald.items.push(skill("charm", 10), skill("command", 10), skill("logic", 10), skill("scholasticLore", 0, "Heraldry"),
  talent("airOfAuthority"), talent("ironDiscipline"));
await buy(herald, "herald");
assert.equal(herald.system.characteristics.fellowship.modifier, 5);
assert.equal(herald.system.characteristics.willpower.modifier, 5);
assert.ok(herald.items.some(item => item.system?.key === "peer" && item.system.specialization === "Собственная банда"));
assert.deepEqual(traitKeys(herald), ["delegate", "livingBanner", "noblesseOblige"]);

function warpTalonCandidate(step) {
  const actor = cultCharacter("undivided");
  actor.system.creation.step = step;
  actor.system.corruption = 50;
  actor.items.push(skill("operateAeronautica", 20), talent("twoWeaponWielder", "Melee"));
  return actor;
}

const talon = warpTalonCandidate("complete");
talon.items.push({ type: "armor", name: "Power Armour Mk VI", id: "talon-armour", flags: { doombc: {
  startingEquipmentSlot: "powerArmor", equipment: { rarity: 3, quantity: 1 }
} } }, { type: "gear", name: "Jump Pack (Raptor Pattern)", id: "talon-pack", flags: { doombc: {
  equipment: { jumpPack: true, rarity: 2, quantity: 1 }
} } });
const priorFlyer = trait("flyer");
priorFlyer.flags.doombc.traitRating = 10;
talon.items.push(priorFlyer);
await buy(talon, "warpTalon");
assert.equal(talon.system.characteristics.weaponSkill.modifier, 10);
assert.equal(talon.system.characteristics.agility.modifier, 10);
assert.equal(talon.system.characteristics.perception.modifier, 5);
assert.equal(talon.system.characteristics.intelligence.modifier, -10);
assert.equal(talon.system.characteristics.fellowship.modifier, -10);
assert.equal(getFlyerRating(talon), 12);
assert.ok(traitKeys(talon).includes("vorpalClaws"));
assert.ok(traitKeys(talon).includes("stuffOfNightmares"));
for (const id of ["talon-armour", "talon-pack"]) {
  const equipment = talon.items.find(item => item.id === id).flags.doombc.equipment;
  assert.ok(equipment.fused && equipment.equipped && equipment.haywireImmune);
  assert.equal(equipment.exchangeable, false);
  await assert.rejects(setEliteEquipmentEquipped(talon, id, false), /нельзя снять/);
}
assert.equal(talon.items.filter(item => item.type === "armor").length, 1);

const stowedTalon = warpTalonCandidate("complete");
stowedTalon.items.push({ type: "armor", id: "stowed-armour", flags: { doombc: {
  startingEquipmentSlot: "powerArmor", equipment: { equipped: false }
} } }, { type: "gear", id: "stowed-pack", flags: { doombc: { equipment: { jumpPack: true, equipped: false } } } });
await buy(stowedTalon, "warpTalon");
for (const item of stowedTalon.items.filter(item => item.id?.startsWith("stowed-"))) {
  assert.equal(item.flags.doombc.equipment.equipped, false);
  assert.equal(item.flags.doombc.equipment.fused, undefined);
}

const startingTalon = warpTalonCandidate("equipment");
startingTalon.system.creation.completed.abilities = true;
startingTalon.items.push(getCoreProfile("archetype", "raptor"));
await buy(startingTalon, "warpTalon");
const talonGear = { marineArmor: "VI", marineWeapon: "bolter", archetypeGear: { melee: [{ uuid: "core:legionChainsword", quantity: 2 }] } };
await assert.rejects(planStartingEquipment(startingTalon, { ...talonGear, exchanges: [
  { target: "powerArmor", modifications: ["core:redDot", "core:redDot", "core:redDot"] }
] }), /нельзя обменять/);
await confirmStartingEquipment(startingTalon, talonGear);
assert.ok(startingTalon.items.find(item => item.flags?.doombc?.startingEquipmentSlot === "powerArmor").flags.doombc.equipment.fused);
assert.ok(startingTalon.items.find(item => item.flags?.doombc?.equipment?.jumpPack).flags.doombc.equipment.fused);

const fleshmetalTalon = warpTalonCandidate("equipment");
fleshmetalTalon.system.creation.completed.abilities = true;
fleshmetalTalon.items.push(getCoreProfile("archetype", "raptor"), trait("fleshmetalBody"));
await buy(fleshmetalTalon, "warpTalon");
await confirmStartingEquipment(fleshmetalTalon, talonGear);
assert.ok(fleshmetalTalon.items.some(item => item.flags?.doombc?.equipment?.jumpPack));
assert.ok(!fleshmetalTalon.items.some(item => item.flags?.doombc?.equipment?.warpTalonFused));

const obliterator = cultCharacter("undivided");
obliterator.items.push(skill("techUse", 10));
obliterator.items.push({ type: "armor", name: "Terminator Armour", id: "old-armour",
  flags: { doombc: { equipment: { terminatorArmour: true, equipped: true } } } });
assert.deepEqual(obliterator.system.wounds, { max: 21, value: 10 });
await buy(obliterator, "obliterator");
assert.deepEqual(obliterator.system.wounds, { max: 31, value: 20 });
assert.equal(obliterator.system.corruption, 5);
assert.equal(obliterator.system.characteristics.ballisticSkill.modifier, 10);
assert.equal(obliterator.system.characteristics.strength.modifier, 30);
assert.equal(obliterator.system.characteristics.toughness.modifier, 10);
assert.equal(obliterator.system.characteristics.agility.modifier, -25);
assert.equal(obliterator.system.characteristics.fellowship.modifier, -15);
assert.equal(obliterator.items.find(item => item.flags?.doombc?.traitKey === "machine").flags.doombc.traitRating, 14);
assert.equal(obliterator.items.find(item => item.flags?.doombc?.traitKey === "unnaturalToughness").flags.doombc.traitRating, 6);
assert.ok(traitKeys(obliterator).includes("livingArsenal"));
await assert.rejects(setEliteEquipmentEquipped(obliterator, "old-armour"), /Плотеметалла/);
await applyBenefits(obliterator, "obliterator");
assert.deepEqual(obliterator.system.wounds, { max: 31, value: 20 });

let possessedRolls = 0;
let possessedDie = 16;
globalThis.Roll = class {
  constructor(formula) {
    assert.equal(formula, "3d5");
    possessedRolls++;
    this.total = possessedDie;
  }
  async evaluate() { return this; }
};
const host = cultCharacter("undivided");
host.system.corruption = 86;
assert.equal(quote(host, "possessed").possessedDemons.length, 5);
await assert.rejects(setPossessedDemon(host, "bloodletter"), /ещё не получен/);
await assert.rejects(buy(host, "possessed", { demon: "unknown" }), /допустимого демона/);
assert.equal(possessedRolls, 0);
await assert.rejects(buy(host, "possessed", { demon: "bloodletter" }), /от 3 до 15/);
assert.equal(host.system.experience.spent, 0);
assert.equal(host.system.corruption, 86);
possessedDie = 12;
const hostPurchase = await buy(host, "possessed", { demon: "bloodletter" });
assert.equal(host.system.corruption, 90);
assert.equal(hostPurchase.corruptionRoll, 12);
assert.deepEqual(hostPurchase.possession, { demon: "bloodletter", symbiosis: 0 });
assert.deepEqual(traitKeys(host), ["twinSpirit", "deadEnd", "invocation", "symbiosis"]);
await assert.rejects(setPossessedDemon(host, "pinkHorror"), /уже выбран/);
await applyBenefits(host, "possessed");
assert.equal(possessedRolls, 2);

const priorHost = cultCharacter("undivided");
priorHost.system.corruption = 95;
await register(priorHost, "possessed");
await setPossessedDemon(priorHost, "pinkHorror");
await priorHost.update({ "flags.doombc.possession.symbiosis": 2 });
await applyBenefits(priorHost, "possessed");
assert.equal(priorHost.system.corruption, 95);
assert.equal(priorHost.system.experience.spent, 0);
assert.deepEqual(quote(priorHost, "possessed").possession, { demon: "pinkHorror", symbiosis: 2 });
delete globalThis.Roll;

const sculptor = cultCharacter("slaanesh");
sculptor.items[0].name = "Человек";
sculptor.items[0].system.isSpaceMarine = false;
sculptor.items.push(skill("medicae", 10), skill("scholasticLore", 10, "Occult"));
await buy(sculptor, "fleshSculptor");
assert.equal(sculptor.system.characteristics.intelligence.modifier, 10);
assert.equal(sculptor.system.characteristics.perception.modifier, 5);
assert.equal(sculptor.system.characteristics.willpower.modifier, -5);
assert.equal(sculptor.system.corruption, 6);
assert.deepEqual(traitKeys(sculptor), ["riteOfFleshmolding", "insanelyMalleable"]);
assert.equal(preUpdateCultElitePatronage(sculptor, { "system.patronage": "khorne" }), false);
await assert.rejects(changePatronage(sculptor, "undivided"), /требует Покровительство slaanesh/);

function mysticCharacter(patronage) {
  const actor = cultCharacter(patronage);
  actor.items[0].name = "Человек";
  actor.items[0].system.isSpaceMarine = false;
  return actor;
}

const wormKing = mysticCharacter("nurgle");
wormKing.system.startingPsyRating = 4;
wormKing.system.corruption = 38;
wormKing.items.push(trait("psyker"), skill("survival", 10));
assert.equal(getRegenerationRating(wormKing), null);
assert.equal(getVerminousConduitBonus(wormKing, "nurgle"), 0);
await buy(wormKing, "wormKing");
assert.equal(wormKing.system.corruption, 45);
assert.equal(wormKing.system.characteristics.toughness.modifier, 5);
assert.equal(wormKing.system.characteristics.intelligence.modifier, 5);
assert.equal(wormKing.system.characteristics.willpower.modifier, 5);
assert.equal(wormKing.system.characteristics.fellowship.modifier, -5);
assert.deepEqual(traitKeys(wormKing), ["psyker", "regeneration", "verminousConduit", "handOfPlenty", "wormMaster"]);
assert.equal(getRegenerationRating(wormKing), 2);
await wormKing.update({ "system.corruption": 50 });
assert.equal(getRegenerationRating(wormKing), 3);
await wormKing.update({ "system.corruption": 9 });
assert.equal(getRegenerationRating(wormKing), 0);
const fixedRegeneration = trait("regeneration");
fixedRegeneration.flags.doombc.traitRating = 2;
wormKing.items.push(fixedRegeneration);
assert.equal(getRegenerationRating(wormKing), 2);
assert.equal(getVerminousConduitBonus(wormKing, " Nurgle "), 1);
assert.equal(getVerminousConduitBonus(wormKing, "Биомантия"), 1);
assert.equal(getVerminousConduitBonus(wormKing, "tzeentch"), 0);
assert.equal(getBasePsyRating(wormKing), 4);
await assert.rejects(changePatronage(wormKing, "khorne", "vanguard"), /требует Покровительство nurgle/);

const bloodsmith = mysticCharacter("khorne");
bloodsmith.items.push(skill("forbiddenLore", 10, "Daemons"), skill("trade", 10, "Weaponsmith"));
await buy(bloodsmith, "bloodsmith");
assert.equal(bloodsmith.system.characteristics.weaponSkill.modifier, 5);
assert.equal(bloodsmith.system.characteristics.strength.modifier, 5);
assert.equal(bloodsmith.system.characteristics.willpower.modifier, 5);
assert.equal(bloodsmith.system.characteristics.fellowship.modifier, -5);
assert.equal(bloodsmith.system.corruption, 8);
assert.deepEqual(traitKeys(bloodsmith), ["valourousAccord", "ringOfBlood"]);
assert.equal(preUpdateCultElitePatronage(bloodsmith, { system: { patronage: "undivided" } }), false);

const archmage = mysticCharacter("tzeentch");
archmage.system.startingPsyRating = 6;
archmage.items.push(trait("psyker"), talent("meditation"), skill("scholasticLore", 10, "Occult"),
  ...["Warp", "Daemons", "Psykers"].map(specialization => skill("forbiddenLore", 10, specialization)),
  skill("deceive", 10), skill("scrutiny", 10));
await buy(archmage, "archmage");
assert.equal(archmage.system.characteristics.intelligence.modifier, 5);
assert.equal(archmage.system.characteristics.willpower.modifier, 5);
assert.equal(archmage.system.characteristics.fellowship.modifier, 5);
assert.equal(archmage.system.characteristics.strength.modifier, -5);
assert.equal(archmage.system.corruption, 9);
assert.equal(getBasePsyRating(archmage), 6);
assert.deepEqual(traitKeys(archmage), ["psyker", "masteryOfForm", "magusSupreme", "wizardStaff"]);
assert.equal(gear(archmage, "Force Staff").quantity, 1);
assert.equal(gear(archmage, "Force Staff").weaponClass, "force");
await assert.rejects(changePatronage(archmage, "undivided"), /требует Покровительство tzeentch/);

let warlockRolls = 0;
globalThis.Roll = class {
  constructor(formula) {
    assert.equal(formula, "1d5");
    warlockRolls++;
    this.total = 4;
  }
  async evaluate() { return this; }
};

function warlockCandidate() {
  const actor = mysticCharacter("undivided");
  actor.system.corruption = 26;
  actor.items.push(skill("forbiddenLore", 20, "Psykers"), skill("scholasticLore", 20, "Occult"), skill("psyniscience", 0));
  return actor;
}

const warlock = warlockCandidate();
assert.equal(getBasePsyRating(warlock), 0);
assert.equal((await buy(warlock, "warlock")).corruptionRoll, 4);
assert.equal(warlock.system.corruption, 30);
assert.deepEqual(traitKeys(warlock), ["darkArts", "transcription"]);
assert.equal(warlock.system.psykerBinding, undefined);
assert.ok(warlock.items.some(item => item.system?.key === "blasphemousIncantation"));
assert.equal(usesDarkArts(warlock), true);
assert.equal(getBasePsyRating(warlock), 2);
assert.equal(quote(warlock, "wildPsyker").requirements.find(requirement => requirement.key === "psyker").met, false);
assert.equal(checkTalentPrerequisites(warlock, "childOfTheWarp").met, true);
for (const key of ["warpSense", "warpWhisper", "aegisOfWill"]) {
  await assert.rejects(purchaseTalent(warlock, key), /недоступен через Dark Arts/);
}
assert.equal(checkTalentPrerequisites(warlock, "psyRating").requirements.find(requirement => requirement.type === "psyRatingLimit").required, 3);
await purchaseTalent(warlock, "psyRating");
assert.equal(getBasePsyRating(warlock), 3);
warlock.items.push(talent("alpha"));
await assert.rejects(purchaseTalent(warlock, "psyRating"), /Лимит PR: 3/);
await warlock.update({ "system.corruption": 40 });
await purchaseTalent(warlock, "psyRating");
assert.equal(getBasePsyRating(warlock), 4);
await applyBenefits(warlock, "warlock");
assert.equal(warlockRolls, 1);
assert.equal(warlock.system.corruption, 40);

const actualPsyker = warlockCandidate();
actualPsyker.items.push(trait("psyker"));
actualPsyker.system.startingPsyRating = 6;
actualPsyker.system.psykerBinding = "unbound";
await buy(actualPsyker, "warlock");
assert.equal(usesDarkArts(actualPsyker), false);
assert.equal(getBasePsyRating(actualPsyker), 6);
assert.equal(actualPsyker.system.psykerBinding, "unbound");
assert.equal(checkTalentPrerequisites(actualPsyker, "warpSense").met, true);
assert.equal(checkTalentPrerequisites(actualPsyker, "psyRating").requirements.find(requirement => requirement.type === "psyRatingLimit").required, 8);
actualPsyker.items = actualPsyker.items.filter(item => item.flags?.doombc?.traitKey !== "psyker");
assert.equal(usesDarkArts(actualPsyker), false);
assert.equal(getBasePsyRating(actualPsyker), 6);
delete globalThis.Roll;

const monarch = mysticCharacter("undivided");
monarch.system.creation.step = "equipment";
monarch.system.experience.spent = 7000;
monarch.items.push(skill("techUse", 20), skill("forbiddenLore", 20, "Psykers"), skill("medicae", 20));
await assert.rejects(registerMonarchVassal(monarch, { name: "Первый", psyRating: 3, powers: [] }), /Корона Полентия/);
await buy(monarch, "monarch");
assert.deepEqual(traitKeys(monarch), ["coronaPolentia", "brainHarvesting"]);
assert.equal(getMonarchVassalDetails(monarch).startingAllowance, 2);
assert.equal(checkTalentPrerequisites(monarch, "childOfTheWarp").met, false);
assert.equal(getBasePsyRating(monarch), 0);
await assert.rejects(registerMonarchVassal(monarch, { name: "Слишком сильный", psyRating: 6, powers: [] }), /не более PR 5/);
await assert.rejects(registerMonarchVassal(monarch, {
  name: "Шесть сил", psyRating: 5, powers: ["A", "B", "C", "D", "E", "F"]
}), /пяти психосил/);
await assert.rejects(registerMonarchVassal(monarch, { name: "Дубликаты", psyRating: 5, powers: ["Mind Link", " mind link "] }),
  /список разных психосил/);
const firstVassal = await registerMonarchVassal(monarch, { name: "Первый в реестре", psyRating: 2, powers: ["Mind Link"] });
await registerMonarchVassal(monarch, { key: "second", name: "Второй", psyRating: 5, powers: ["Precognitive Strike"] });
assert.deepEqual(firstVassal, { key: "первый в реестре", name: "Первый в реестре", psyRating: 2, powers: ["Mind Link"] });
await assert.rejects(registerMonarchVassal(monarch, { key: "second", name: "Дубликат", psyRating: 5, powers: [] }), /уже записан/);
await assert.rejects(registerMonarchVassal(monarch, { name: "Третий", psyRating: 1, powers: [] }), /лимит стартовых вассалов/);
await selectMonarchVassal(monarch, firstVassal.key);
assert.equal(getMonarchVassalDetails(monarch).active.psyRating, 2);
assert.equal(getPsyRatingForTalentRequirements(monarch), 5);
assert.equal(getBasePsyRating(monarch), 0);
assert.equal(checkTalentPrerequisites(monarch, "childOfTheWarp").met, true);
assert.equal(quote(monarch, "wildPsyker").requirements.find(requirement => requirement.key === "psyker").met, false);
assert.equal(quote(monarch, "kenetai").requirements.find(requirement => requirement.key === "psyRating").current, 0);
assert.ok(!monarch.items.some(item => item.type === "psychicPower"));
await selectMonarchVassal(monarch, "second");
assert.equal(getMonarchVassalDetails(monarch).active.key, "second");
await selectMonarchVassal(monarch, null);
assert.equal(getMonarchVassalDetails(monarch).active, null);
monarch.system.creation.step = "complete";
await registerMonarchVassal(monarch, { name: "Новый вассал кампании", psyRating: 7, powers: ["A", "B", "C", "D", "E", "F"] });
assert.equal(getMonarchVassalDetails(monarch).startingAllowance, null);
assert.equal(getPsyRatingForTalentRequirements(monarch), 7);
assert.equal(getBasePsyRating(monarch), 0);

let mysticRolls = 0;
let mysticDie = 7;
globalThis.Roll = class {
  constructor(formula) {
    assert.equal(formula, "2d5");
    mysticRolls++;
    this.total = mysticDie;
  }
  async evaluate() { return this; }
};

const wildPsyker = mysticCharacter("tzeentch");
wildPsyker.system.startingPsyRating = 3;
wildPsyker.system.corruption = 22;
wildPsyker.items.push(trait("psyker"));
const createChains = wildPsyker.createEmbeddedDocuments;
wildPsyker.createEmbeddedDocuments = async () => { throw new Error("Cannot finish Broken Chains"); };
await assert.rejects(buy(wildPsyker, "wildPsyker"), /ожидает завершения/);
assert.equal(wildPsyker.system.experience.spent, 3000);
assert.equal(wildPsyker.system.corruption, 29);
assert.equal(getHovererRating(wildPsyker), null);
assert.equal(getBasePsyRating(wildPsyker), 3);
wildPsyker.createEmbeddedDocuments = createChains;
mysticDie = 10;
await applyBenefits(wildPsyker, "wildPsyker");
assert.equal(mysticRolls, 1);
assert.equal(wildPsyker.system.corruption, 29);
assert.equal(wildPsyker.system.characteristics.willpower.modifier, 10);
assert.equal(wildPsyker.system.characteristics.strength.modifier, -5);
assert.equal(wildPsyker.system.characteristics.toughness.modifier, -5);
assert.equal(getBasePsyRating(wildPsyker), 6);
assert.equal(getHovererRating(wildPsyker), 8);
assert.deepEqual(getChainsShieldDetails(wildPsyker), {
  maxWounds: 18, armorPoints: 6, willpowerBonus: 8, recovery: 6
});
assert.equal(getChainsShieldDetails(wildPsyker, { sustainedPowers: 1 }).recovery, 5);
assert.equal(getChainsShieldDetails(wildPsyker, { sustainedPowers: 4, veil: -1 }).recovery, 0);
assert.equal(getChainsShieldDetails(wildPsyker, { sustainedPowers: 4, veil: 3 }).recovery, 6);
assert.throws(() => getChainsShieldDetails(wildPsyker, { sustainedPowers: -1 }), /число поддерживаемых психосил/);
assert.equal(checkTalentPrerequisites(wildPsyker, "psyRating").requirements.find(requirement => requirement.type === "psyRatingLimit").required, 10);
assert.deepEqual(wildPsyker.system.wounds, { max: 21, value: 10 });
wildPsyker.items.push({ type: "armor", name: "Terminator Armour", id: "incompatible" });
await assert.rejects(setEliteEquipmentEquipped(wildPsyker, "incompatible"), /Порванные Цепи/);
await wildPsyker.update({ "system.characteristics.willpower.modifier": 20 });
assert.equal(getHovererRating(wildPsyker), 9);

const insorcist = mysticCharacter("tzeentch");
insorcist.system.startingPsyRating = 6;
insorcist.items.push(trait("psyker"), talent("totalRecall"), skill("scholasticLore", 10, "Occult"),
  skill("forbiddenLore", 30, "Daemons"), skill("linguistics", 0, "True Tongue"));
assert.equal((await buy(insorcist, "exorcist")).corruptionRoll, 10);
assert.equal(insorcist.system.characteristics.intelligence.modifier, 5);
assert.equal(insorcist.system.corruption, 10);
assert.deepEqual(traitKeys(insorcist), ["psyker", "nameSeal", "markOfSubjugator", "insorcism"]);
assert.equal(getBasePsyRating(insorcist), 6);
assert.equal(getChainsShieldDetails(insorcist), null);
delete globalThis.Roll;

const pitati = mysticCharacter("tzeentch");
pitati.system.startingPsyRating = 4;
pitati.items.push(trait("psyker"), skill("scholasticLore", 10, "Occult"), skill("trade", 0, "Scrimshawer"));
let pitatiRolls = 0;
globalThis.Roll = class {
  constructor(formula) {
    assert.equal(formula, "1d5");
    pitatiRolls++;
    this.total = 4;
  }
  async evaluate() { return this; }
};
assert.equal((await buy(pitati, "pitati")).corruptionRoll, 4);
await applyBenefits(pitati, "pitati");
assert.equal(pitatiRolls, 1);
assert.equal(pitati.system.corruption, 4);
for (const key of ["ballisticSkill", "perception", "willpower"]) assert.equal(pitati.system.characteristics[key].modifier, 3);
assert.deepEqual(traitKeys(pitati), ["psyker", "runicBullet", "runicShot"]);
delete globalThis.Roll;

const electroPriest = mysticCharacter("slaanesh");
electroPriest.items.push(trait("mechanicumImplants"), skill("forbiddenLore", 10, "Mechanicum"));
assert.equal(quote(electroPriest, "electroPriest").gmChecks.length, 1);
assert.equal(getElectroPriestDetails(electroPriest), null);
assert.equal(getCharacteristicAdvancementCost(electroPriest, "toughness", 5), 500);
await buy(electroPriest, "electroPriest");
assert.equal(getCharacteristicValue(electroPriest, "toughness"), 55);
assert.equal(getCharacteristicAdvancementCost(electroPriest, "toughness", 5), 100);
assert.deepEqual(traitKeys(electroPriest), ["mechanicumImplants", "blind", "nimble", "electropriestCoils", "powerFromFlesh", "motiveStimulation"]);
const issuedEquipment = (actor, key) => actor.items.filter(item => item.flags?.doombc?.startingEquipmentSlot?.startsWith(`elite:${key}:`))
  .map(({ name, flags: { doombc: { equipment: { quality, quantity, rarity } } } }) => [name, quality, quantity, rarity]);
assert.deepEqual(issuedEquipment(electroPriest, "electroPriest"), [
  ["Luminen Capacitors", "common", 1, 2], ["Ferric Lure Implants", "best", 1, 2]
]);
assert.deepEqual(getElectroPriestDetails(electroPriest), { frame: "hominis", active: true, coilChargeBonus: 5 });
electroPriest.items.push({ type: "trait", flags: { doombc: { traitKey: "unnaturalWillpower", traitRating: 2 } } });
assert.equal(getElectroPriestDetails(electroPriest).coilChargeBonus, 7);
electroPriest.items.push({ ...trait("machine"), id: "hominis-machine" });
assert.deepEqual(getElectroPriestDetails(electroPriest), { frame: "hominis", active: false, coilChargeBonus: 0 });
assert.equal(getCharacteristicValue(electroPriest, "toughness"), 50);
assert.equal(getCharacteristicAdvancementCost(electroPriest, "toughness", 5), 500);
electroPriest.items.push(trait("divinelyGiftedMutation", "Механоид"));
assert.equal(getElectroPriestDetails(electroPriest).active, true);
electroPriest.items.push(talent("cyberneticRebirth"));
assert.equal(getElectroPriestDetails(electroPriest).active, false);
electroPriest.items.push(talent("fleshmetal"));
assert.equal(getElectroPriestDetails(electroPriest).active, true);

const legacyElectroPriest = mysticCharacter("slaanesh");
await register(legacyElectroPriest, "electroPriest");
for (const key of ["strength", "toughness", "agility"]) legacyElectroPriest.system.characteristics[key].modifier = 7;
await applyBenefits(legacyElectroPriest, "electroPriest", { alreadyApplied: true, characteristicsAlreadyAdded: true });
await applyBenefits(legacyElectroPriest, "electroPriest", { alreadyApplied: true, characteristicsAlreadyAdded: true });
assert.equal(getCharacteristicValue(legacyElectroPriest, "toughness"), 57);
assert.deepEqual(issuedEquipment(legacyElectroPriest, "electroPriest"), []);
legacyElectroPriest.items.push(trait("machine"));
assert.equal(getCharacteristicValue(legacyElectroPriest, "toughness"), 52);

const lacrimallus = mysticCharacter("slaanesh");
lacrimallus.items.push(trait("mechanicumImplants"), skill("medicae", 0), skill("techUse", 10));
assert.equal(getTechThrallHordeMagnitude(lacrimallus), null);
await buy(lacrimallus, "lacrimallus");
assert.equal(lacrimallus.system.characteristics.intelligence.modifier, 5);
assert.equal(lacrimallus.system.characteristics.perception.modifier, 5);
assert.deepEqual(traitKeys(lacrimallus), ["mechanicumImplants", "cyberembrace", "toilseer"]);
assert.equal(getTechThrallHordeMagnitude(lacrimallus), 45);
await lacrimallus.update({ "system.characteristics.perception.advances": 10 });
assert.equal(getTechThrallHordeMagnitude(lacrimallus), 55);

const createAssassinGear = electroPriest.createEmbeddedDocuments;
electroPriest.createEmbeddedDocuments = async (type, sources) => {
  if (sources.every(source => source.type !== "gear")) return createAssassinGear(type, sources);
  await createAssassinGear(type, sources.slice(0, 1));
  throw new Error("Cannot finish Assassin Frame gear");
};
await assert.rejects(buy(electroPriest, "techAssassin"), /ожидает завершения/);
assert.equal(getEliteBenefitsState(electroPriest, "techAssassin"), "pending");
assert.deepEqual(getElectroPriestDetails(electroPriest), { frame: "assassin", active: false, coilChargeBonus: 0 });
assert.equal(getCharacteristicValue(electroPriest, "toughness"), 50);
assert.equal(getCharacteristicAdvancementCost(electroPriest, "toughness", 5), 500);
electroPriest.createEmbeddedDocuments = createAssassinGear;
await applyBenefits(electroPriest, "techAssassin");
assert.equal(electroPriest.system.experience.purchases.filter(({ key }) => key === "techAssassin").length, 1);
assert.equal(electroPriest.system.corruption, 2);
assert.equal(electroPriest.system.characteristics.weaponSkill.modifier, 5);
assert.equal(getCharacteristicValue(electroPriest, "agility"), 55);
assert.equal(getHovererRating(electroPriest), 9);
await electroPriest.update({ "system.characteristics.agility.advances": 5 });
assert.equal(getHovererRating(electroPriest), 10);
assert.deepEqual(issuedEquipment(electroPriest, "techAssassin"), [
  ["Bionic Eye", "best", 2, 1], ["Bionic Hearing", "best", 1, 1],
  ["Bionic Arm", "best", 4, 0], ["Bionic Leg", "best", 2, 0]
]);
const assassinTraits = new Map(electroPriest.items.filter(item => item.type === "trait")
  .map(({ flags: { doombc: trait } }) => [trait.traitKey, trait]));
for (const [key, rating] of Object.entries({ deadlyNaturalWeapons: 4, machine: 4, multipleArms: 2, nimble: 10, unnaturalStrength: 4, unnaturalAgility: 4 })) {
  assert.equal(assassinTraits.get(key).traitRating, rating);
}
assert.equal(assassinTraits.get("deadlyNaturalWeapons").traitSpecialization, "когти");
for (const key of ["undying", "assassinFrame", "paradoxVeil"]) assert.ok(assassinTraits.has(key));

const secutor = mysticCharacter("khorne");
secutor.items.push(trait("mechanicumImplants"), talent("ambidextrous"), talent("twoWeaponWielder", "Ranged"),
  talent("hatred", "Orks"), talent("hatred", "Daemons"), talent("hatred", "Eldar"));
await buy(secutor, "secutor");
await applyBenefits(secutor, "secutor");
const secutorStats = { weaponSkill: 55, ballisticSkill: 55, strength: 55, toughness: 60, intelligence: 45, fellowship: 30 };
for (const [key, value] of Object.entries(secutorStats)) assert.equal(getCharacteristicValue(secutor, key), value);
assert.deepEqual(secutor.system.wounds, { max: 31, value: 20 });
assert.equal(secutor.flags.doombc.mechanicumFrame, "paladin");
assert.equal(getRegenerationRating(secutor), 1);
assert.equal(secutor.items.filter(item => item.system?.key === "hatred" && item.system.specialization === "Все!").length, 1);
assert.deepEqual(issuedEquipment(secutor, "secutor"), [
  ["Bionic Eye", "best", 2, 1], ["Bionic Hearing", "best", 1, 1], ["Bionic Scent", "best", 1, 1],
  ["Bionic Arm", "best", 4, 0], ["Bionic Leg", "best", 2, 0], ["Mag-Boots", "common", 1, 0]
]);

const archmagos = mysticCharacter("tzeentch");
archmagos.system.characteristics.intelligence.base = 55;
archmagos.system.infamy.value = 55;
archmagos.items.push(trait("mechanicumImplants"), skill("forbiddenLore", 0, "Mechanicum"),
  skill("forbiddenLore", 0, "Archeotech"), talent("cyberneticRebirth"), talent("binaryDominion"));
const customImplantUuid = "Compendium.world.cybernetics.Item.custom";
const archmagosChoices = ["bionicArm", "core:bionicArm", "bionicLeg", "bionicEye", "bionicHearing", "bionicScent", "hastaNumerica", customImplantUuid];
const cyberneticChoices = quote(archmagos, "archmagos").cyberneticChoices;
assert.equal(cyberneticChoices.count, 8);
assert.equal(cyberneticChoices.quality, "best");
assert.ok(cyberneticChoices.options.some(({ key }) => key === "bionicArm"));
assert.ok(cyberneticChoices.options.every(({ key }) => key !== "magBoots"));
await assert.rejects(buy(archmagos, "archmagos"), /Выберите 8 элементов/);
await assert.rejects(buy(archmagos, "archmagos", { cybernetics: [...archmagosChoices.slice(0, -1), "magBoots"] }), /не является бионикой/);
await assert.rejects(buy(archmagos, "archmagos", { cybernetics: [...archmagosChoices.slice(0, -1), "hastaNumerica"] }), /выбирается один раз/);
assert.equal(archmagos.system.experience.spent, 0);
assert.equal(archmagos.flags.doombc, undefined);

const previousUuidResolver = globalThis.fromUuid;
let implantTemplateReads = 0;
globalThis.fromUuid = async uuid => {
  assert.equal(uuid, customImplantUuid);
  implantTemplateReads++;
  return { documentName: "Item", type: "gear", toObject: () => ({
    _id: "template", type: "gear", name: "Custom implant", flags: { doombc: { equipment: { category: "cybernetic", rarity: 3 } } }
  }) };
};
const createArchmagosItems = archmagos.createEmbeddedDocuments;
archmagos.createEmbeddedDocuments = async (type, sources) => {
  if (sources.every(source => source.type !== "gear")) return createArchmagosItems(type, sources);
  await createArchmagosItems(type, sources.slice(0, 3));
  throw new Error("Cannot finish Masterpiece Frame");
};
try {
  await assert.rejects(buy(archmagos, "archmagos", { cybernetics: archmagosChoices }), /ожидает завершения/);
} finally {
  if (previousUuidResolver === undefined) delete globalThis.fromUuid;
  else globalThis.fromUuid = previousUuidResolver;
}
assert.equal(getEliteBenefitsState(archmagos, "archmagos"), "pending");
assert.equal(archmagos.system.experience.spent, 4000);
assert.equal(archmagos.flags.doombc.mechanicumFrame, "masterpiece");
assert.equal(getCharacteristicValue(archmagos, "intelligence"), 65);
assert.equal(archmagos.system.corruption, 2);
assert.equal(issuedEquipment(archmagos, "archmagos").length, 3);
archmagos.createEmbeddedDocuments = createArchmagosItems;
await assert.rejects(applyBenefits(archmagos, "archmagos", { cybernetics: [...archmagosChoices].reverse() }), /уже сохранён/);
await applyBenefits(archmagos, "archmagos");
assert.equal(getEliteBenefitsState(archmagos, "archmagos"), "applied");
const archmagosGear = issuedEquipment(archmagos, "archmagos");
assert.equal(archmagosGear.length, 8);
assert.ok(archmagosGear.every(([, quality, quantity]) => quality === "best" && quantity === 1));
assert.deepEqual(archmagosGear.at(-1), ["Custom implant", "best", 1, 3]);
assert.equal(implantTemplateReads, 1);
assert.equal(archmagos.system.experience.purchases.length, 1);
assert.equal(traitKeys(archmagos).filter(key => key === "masterpieceFrame").length, 1);

const malagra = mysticCharacter("slaanesh");
malagra.system.characteristics.intelligence.base = 55;
malagra.system.characteristics.perception.base = 55;
malagra.items.push(trait("mechanicumImplants"), skill("stealth", 10), talent("totalRecall"));
assert.equal(getMalagraCoilDetails(malagra), null);
await buy(malagra, "malagra");
assert.equal(getCharacteristicValue(malagra, "intelligence"), 60);
assert.equal(getCharacteristicValue(malagra, "perception"), 60);
assert.equal(malagra.system.corruption, 2);
assert.deepEqual(getMalagraCoilDetails(malagra), { maxCharges: 10, rechargePerTurn: 1 });
assert.deepEqual(issuedEquipment(malagra, "malagra"), [
  ["Luminen Capacitors", "best", 1, 2], ["Maglev Coils", "best", 1, 2],
  ["Ferric Lure Implants", "best", 1, 2], ["Hasta Numerica", "best", 1, 1]
]);
await assert.rejects(buy(malagra, "archmagos", { cybernetics: archmagosChoices }), /Совместимый ранг Механикума/);
await applyBenefits(malagra, "malagra");
assert.equal(issuedEquipment(malagra, "malagra").length, 4);
await register(malagra, "electroPriest");
await applyBenefits(malagra, "electroPriest", { alreadyApplied: true });
assert.deepEqual(getMalagraCoilDetails(malagra), { maxCharges: 15, rechargePerTurn: 1 });
await malagra.update({ "flags.doombc.mechanicumFrame": "paladin" });
assert.deepEqual(getMalagraCoilDetails(malagra), { maxCharges: 10, rechargePerTurn: 1 });

const cognitae = mysticCharacter("tzeentch");
await assert.rejects(purchaseSkillAdvancement(cognitae, "hypnoProgramming"), /после выдачи архетипом/);
assert.equal(cognitae.system.experience.spent, 0);
cognitae.system.characteristics.intelligence.base = 65;
cognitae.system.characteristics.willpower.base = 55;
cognitae.system.characteristics.fellowship.base = 55;
for (const { type, key, value, specialization } of getEliteArchetypeDefinition("cognitaePuppeteer").requirements) {
  if (type === "skill") cognitae.items.push(skill(key, value, specialization));
}
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d5"); this.total = 3; }
  async evaluate() { return this; }
};
try {
  assert.equal((await buy(cognitae, "cognitaePuppeteer")).corruptionRoll, 3);
} finally {
  delete globalThis.Roll;
}
await applyBenefits(cognitae, "cognitaePuppeteer");
assert.equal(getCharacteristicValue(cognitae, "intelligence"), 70);
assert.equal(getCharacteristicValue(cognitae, "fellowship"), 60);
assert.equal(cognitae.system.corruption, 3);
assert.deepEqual(traitKeys(cognitae), ["riteOfEightSpecks", "veilOfLies", "hypnoProgramming"]);
const hypnoProgramming = cognitae.items.find(item => item.type === "skill" && item.system.key === "hypnoProgramming");
assert.equal(hypnoProgramming.system.advance, 0);
assert.equal(hypnoProgramming.system.characteristic, "willpower");
assert.equal(hypnoProgramming.system.patronage, "undivided");
hypnoProgramming.update = async changes => updateDocument(hypnoProgramming, changes);
const acquiredCognitae = owned(cognitae);
const hypnoAdvance = await purchaseSkillAdvancement(cognitae, "hypnoProgramming");
assert.equal(hypnoAdvance.level, 10);
assert.equal(hypnoAdvance.advancementPatronage, "undivided");
assert.deepEqual(owned(cognitae), acquiredCognitae);

let championRolls = 0;
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d5"); championRolls++; this.total = 4; }
  async evaluate() { return this; }
};

const hierophant = mysticCharacter("undivided");
hierophant.system.characteristics.fellowship.base = 60;
hierophant.items.push(skill("charm", 20), skill("deceive", 20), skill("scrutiny", 20),
  skill("scholasticLore", 20, "Imperial Creed"), skill("forbiddenLore", 20, "Heresy"),
  talent("airOfAuthority"), talent("inspireWrath"));
assert.equal(getHierophantHordeDetails(hierophant), null);
assert.equal((await buy(hierophant, "hierophant")).corruptionRoll, 4);
assert.equal(getCharacteristicValue(hierophant, "intelligence"), 55);
assert.equal(getCharacteristicValue(hierophant, "fellowship"), 65);
assert.equal(hierophant.system.corruption, 4);
assert.deepEqual(traitKeys(hierophant), ["grandAgitator", "masterOfMasses"]);
assert.deepEqual(getHierophantHordeDetails(hierophant, { successes: 5, currentMagnitude: 40 }), {
  initialMagnitude: 50, presenceMagnitudeBonus: 33
});
assert.equal(getHierophantHordeDetails(hierophant, { currentMagnitude: 14 }).presenceMagnitudeBonus, 14);
assert.throws(() => getHierophantHordeDetails(hierophant, { successes: -1 }), /неотрицательные целые/);
await changePatronage(hierophant, "khorne", "vanguard");
assert.equal(hierophant.system.patronage, "khorne");

const noteWarrior = mysticCharacter("slaanesh");
const numericTrait = (traitKey, traitRating, traitSpecialization = "") => ({
  type: "trait", flags: { doombc: { traitKey, traitRating, traitSpecialization } }
});
noteWarrior.items.push(skill("acrobatics", 10), skill("awareness", 10), skill("dodge", 10),
  skill("trade", 0, "Musician"), skill("trade", 0, "Dancer"), numericTrait("unnaturalAgility", 4),
  ...["flip", "hardTarget", "stepAside", "sureStrike", "preciseBlow"].map(key => talent(key)));
assert.equal(getNoteWarriorMusicDetails(noteWarrior), null);
await buy(noteWarrior, "noteWarrior");
assert.equal(getCharacteristicValue(noteWarrior, "weaponSkill"), 52);
assert.equal(getCharacteristicValue(noteWarrior, "agility"), 55);
assert.equal(getCharacteristicValue(noteWarrior, "perception"), 55);
assert.equal(getUnnaturalCharacteristicRating(noteWarrior, "unnaturalAgility"), 6);
assert.equal(getUnnaturalCharacteristicRating(noteWarrior, "unnaturalPerception"), 2);
assert.ok(traitKeys(noteWarrior).includes("sonarSense"));
assert.deepEqual(getNoteWarriorMusicDetails(noteWarrior, { source: "live", successes: 5 }), {
  effectiveSuccesses: 5, testBonus: 15, dodgeReactions: 1
});
assert.equal(getNoteWarriorMusicDetails(noteWarrior, { source: "vox", successes: 5, armour: "power" }).testBonus, 6);
assert.equal(getNoteWarriorMusicDetails(noteWarrior, { source: "live", successes: 5, armour: "autosenses" }).testBonus, 3);
assert.equal(getNoteWarriorMusicDetails(noteWarrior, { source: "recording", successes: 5 }).testBonus, 5);
assert.throws(() => getNoteWarriorMusicDetails(noteWarrior, { source: "live", successes: 1.5 }), /число Успехов/);
await assert.rejects(changePatronage(noteWarrior, "undivided"), /требует Покровительство slaanesh/);

const plagueMonk = mysticCharacter("nurgle");
plagueMonk.items.push(skill("survival", 10), skill("forbiddenLore", 10, "Heresy"), skill("trade", 0, "Chymist"),
  talent("resistance", "Disease"), talent("resistance", "Poison"), numericTrait("unnaturalToughness", 4),
  numericTrait("regeneration", 2), ...["tireless", "trueGrit", "unarmedMaster", "meditation"].map(key => talent(key)));
const createPlagueMonkTraits = plagueMonk.createEmbeddedDocuments;
plagueMonk.createEmbeddedDocuments = async (type, sources) => {
  await createPlagueMonkTraits(type, sources.slice(0, 2));
  throw new Error("Cannot finish Plague Monk traits");
};
await assert.rejects(buy(plagueMonk, "plagueMonk"), /ожидает завершения/);
assert.equal(getEliteBenefitsState(plagueMonk, "plagueMonk"), "pending");
assert.equal(preUpdateCultElitePatronage(plagueMonk, { system: { patronage: "khorne" } }), false);
plagueMonk.createEmbeddedDocuments = createPlagueMonkTraits;
await applyBenefits(plagueMonk, "plagueMonk");
await applyBenefits(plagueMonk, "plagueMonk");
assert.equal(getEliteBenefitsState(plagueMonk, "plagueMonk"), "applied");
assert.deepEqual(plagueMonk.system.wounds, { max: 28, value: 17 });
for (const [key, value] of Object.entries({ weaponSkill: 52, toughness: 55, willpower: 53, perception: 45 })) {
  assert.equal(getCharacteristicValue(plagueMonk, key), value);
}
assert.equal(plagueMonk.system.corruption, 4);
assert.equal(plagueMonk.system.experience.spent, 3500);
assert.equal(getUnnaturalCharacteristicRating(plagueMonk, "unnaturalToughness"), 6);
assert.equal(getRegenerationRating(plagueMonk), 3);
assert.equal(plagueMonk.items.filter(item => item.name === "Regeneration (+1)").length, 1);
assert.ok(traitKeys(plagueMonk).includes("forsakeTheFlame"));

const vitkis = mysticCharacter("khorne");
vitkis.system.patronageStereotype = "berserker";
vitkis.items.push(skill("athletics", 10), skill("command", 0), skill("commonLore", 10, "War"), talent("resistance", "Fear"),
  talent("frenzy"), talent("unshakeableWill"));
const unrelatedCost = getTalentPurchaseDetails(vitkis, "flip").cost;
assert.equal(getCharacteristicAdvancementCost(vitkis, "fellowship", 5), 500);
assert.notEqual(getTalentPurchaseDetails(vitkis, "airOfAuthority").relation, "allied");
await buy(vitkis, "vitkis");
assert.equal(getCharacteristicValue(vitkis, "weaponSkill"), 55);
assert.equal(getCharacteristicValue(vitkis, "intelligence"), 55);
assert.equal(getCharacteristicValue(vitkis, "willpower"), 52);
assert.equal(getUnnaturalCharacteristicRating(vitkis, "unnaturalWeaponSkill"), 2);
assert.equal(getCharacteristicAdvancementCost(vitkis, "fellowship", 5), 100);
assert.equal(getTalentPurchaseDetails(vitkis, "flip").cost, unrelatedCost);
const authority = await purchaseTalent(vitkis, "airOfAuthority");
assert.equal(authority.cost, 150);
assert.equal(getRepricedExperience(vitkis, {}).purchases.find(({ key }) => key === "airOfAuthority").relation, "allied");
await assert.rejects(changePatronage(vitkis, "undivided"), /требует Покровительство khorne/);
assert.equal(championRolls, 4);
delete globalThis.Roll;

const importedVitkis = mysticCharacter("undivided");
await assert.rejects(register(importedVitkis, "vitkis"), /требует Покровительство khorne/);
assert.deepEqual(owned(importedVitkis), []);
await changePatronage(importedVitkis, "khorne", "berserker");
const registeredVitkis = await register(importedVitkis, "vitkis");
await applyBenefits(importedVitkis, "vitkis", { alreadyApplied: true });
assert.equal(getEliteBenefitsState(importedVitkis, "vitkis"), "applied");
assert.equal(importedVitkis.system.experience.spent, 0);

const legacyVitkis = mysticCharacter("undivided");
legacyVitkis.system.experience.purchases = [registeredVitkis];
await assert.rejects(applyBenefits(legacyVitkis, "vitkis", { alreadyApplied: true }), /требует Покровительство khorne/);
assert.equal(getEliteBenefitsState(legacyVitkis, "vitkis"), null);
await changePatronage(legacyVitkis, "khorne", "berserker");
await applyBenefits(legacyVitkis, "vitkis", { alreadyApplied: true });
assert.equal(getEliteBenefitsState(legacyVitkis, "vitkis"), "applied");
assert.equal(legacyVitkis.system.experience.spent, 0);

const finalCorruptionRolls = [];
globalThis.Roll = class {
  constructor(formula) {
    assert.ok(["1d5", "1d10"].includes(formula));
    finalCorruptionRolls.push(formula);
    this.total = formula === "1d10" ? 9 : 4;
  }
  async evaluate() { return this; }
};

const raven = mysticCharacter("tzeentch");
raven.items.push(skill("deceive", 10), skill("medicae", 0), skill("forbiddenLore", 10, "Warp"),
  talent("blindFighting"), talent("disarm"), talent("doubleTeam"), numericTrait("unnaturalWeaponSkill", 1),
  numericTrait("unnaturalIntelligence", 2));
assert.equal(getRavenCombatDetails(raven), null);
assert.equal((await buy(raven, "raven")).corruptionRoll, 4);
assert.equal(getCharacteristicValue(raven, "weaponSkill"), 59);
assert.equal(getCharacteristicValue(raven, "intelligence"), 53);
assert.equal(getUnnaturalCharacteristicRating(raven, "unnaturalWeaponSkill"), 5);
assert.deepEqual(getRavenCombatDetails(raven), { doubleStanceCount: 3, maxBonusInfamyPoints: 7 });
await raven.update({ "system.characteristics.weaponSkill.advances": 5 });
assert.equal(getRavenCombatDetails(raven).doubleStanceCount, 4);
assert.deepEqual(traitKeys(raven).slice(-4), ["unnaturalWeaponSkill", "falseBlade", "stancesOfDeceit", "bladesOfFate"]);
assert.equal(preUpdateCultElitePatronage(raven, { "system.patronage": "undivided" }), false);
await assert.rejects(changePatronage(raven, "undivided"), /требует Покровительство tzeentch/);

const gladiator = cultCharacter("khorne");
gladiator.items.push(...["athletics", "acrobatics", "dodge", "parry"].map(key => skill(key, 10)),
  ...["dieHard", "everythingAWeapon", "ironJaw", "sureStrike", "preciseBlow"].map(key => talent(key)),
  numericTrait("unnaturalAgility", 8));
assert.equal(getGladiatorMomentumDetails(gladiator), null);
await buy(gladiator, "gladiator");
assert.equal(gladiator.system.corruption, 0);
for (const [key, value] of Object.entries({ weaponSkill: 53, strength: 53, agility: 53, fellowship: 43 })) {
  assert.equal(getCharacteristicValue(gladiator, key), value);
}
assert.deepEqual(traitKeys(gladiator).slice(-4), ["momentum", "redSands", "bloodyPerformance", "morituri"]);
assert.deepEqual(getGladiatorMomentumDetails(gladiator, { points: 2 }), { maxPoints: 5, points: 2, testBonus: 10 });
assert.deepEqual(getGladiatorMomentumDetails(gladiator, { points: 8 }), { maxPoints: 5, points: 5, testBonus: 25 });
await gladiator.update({ "system.characteristics.agility.advances": 10 });
assert.equal(getGladiatorMomentumDetails(gladiator).maxPoints, 6);
assert.throws(() => getGladiatorMomentumDetails(gladiator, { points: -1 }), /неотрицательное целое/);
await changePatronage(gladiator, "undivided");

const armourBearer = mysticCharacter("undivided");
armourBearer.system.corruption = 30;
const updateArmourBearer = armourBearer.update;
armourBearer.update = async changes => {
  if (changes["flags.doombc.eliteArchetypeBenefits.armourBearer"] === "applied") throw new Error("Cannot mark Divine Plate applied");
  return updateArmourBearer(changes);
};
await assert.rejects(buy(armourBearer, "armourBearer"), /ожидает завершения/);
assert.equal(quote(armourBearer, "armourBearer").corruptionRoll, 9);
assert.equal(getEliteBenefitsState(armourBearer, "armourBearer"), "pending");
const divinePlate = armourBearer.items.find(item => item.type === "armor" && item.flags?.doombc?.equipment?.divinePlate);
const divineArmorData = divinePlate.flags.doombc.equipment;
assert.deepEqual(divineArmorData.armorPoints, { head: 8, body: 10, arms: 8, legs: 8 });
assert.equal(divineArmorData.naturalArmour, true);
assert.equal(divineArmorData.fused, true);
assert.equal(divineArmorData.equipped, true);
assert.equal(divineArmorData.exchangeable, false);
assert.equal(hasWarpforgedArmour(armourBearer), false);
const otherArmour = { type: "armor", name: "Other armour", flags: { doombc: { equipment: { equipped: true } } } };
assert.deepEqual(getWarpTalonSuitItems([divinePlate, otherArmour]), [otherArmour]);
armourBearer.update = updateArmourBearer;
await assert.rejects(setEliteEquipmentEquipped(armourBearer, divinePlate.id, false), /Божественные Латы нельзя снять/);
await setEliteEquipmentEquipped(armourBearer, divinePlate.id, true);
await applyBenefits(armourBearer, "armourBearer");
await applyBenefits(armourBearer, "armourBearer");
assert.equal(getEliteBenefitsState(armourBearer, "armourBearer"), "applied");
assert.equal(armourBearer.system.experience.spent, 3500);
assert.equal(armourBearer.system.corruption, 39);
assert.equal(armourBearer.items.filter(item => item.type === "armor").length, 1);
assert.deepEqual(traitKeys(armourBearer), ["size", "unnaturalStrength", "unnaturalToughness", "divinePlate"]);
assert.deepEqual(finalCorruptionRolls, ["1d5", "1d10"]);
delete globalThis.Roll;

console.log("Elite archetype acquisition and pricing tests passed.");
