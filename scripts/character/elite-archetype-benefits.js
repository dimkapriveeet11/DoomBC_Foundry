import { getEliteArchetypeDefinition } from "../data/elite-archetypes.js";
import { cultEliteBenefits } from "../data/cult-elite-benefits.js";
import { requirePossessedDemon } from "../data/warp-elite-benefits.js";
import { coreArchetypeItems } from "../data/core-archetype-equipment.js";
import { applyAbilityGrants } from "./starting-abilities.js";
import { applyWarpforgedPlate, getCoreEquipmentItemSource, getStandardAmmo } from "./starting-equipment.js";
import { applyWarpTalonSuit, hasWarpforgedArmour } from "./elite-equipment.js";
import { resolveVeteranAdaptation } from "./veteran-adaptation.js";
import { getSavedMasterpieceCybernetics, resolveMasterpieceCybernetics } from "./masterpiece-cybernetics.js";

const statePath = key => `flags.doombc.eliteArchetypeBenefits.${key}`;

export function getEliteBenefitsState(actor, key) {
  return actor.flags?.doombc?.eliteArchetypeBenefits?.[key] ?? null;
}

export function getEliteMechadendriteChoices(profile) {
  const choice = profile.benefits?.mechadendrites;
  if (!choice) return null;
  const options = Object.entries(coreArchetypeItems)
    .filter(([, item]) => item.cyberneticType === "mechadendrite" && Number.isInteger(item.rarity) && item.rarity <= choice.maxRarity)
    .map(([key, { name, rarity }]) => ({ key, name, rarity }));
  return { ...choice, options };
}

function validateMechadendrites(profile, selection) {
  const choice = getEliteMechadendriteChoices(profile);
  if (!choice) return null;
  const allowed = new Set(choice.options.map(({ key }) => key));
  if (!Array.isArray(selection) || selection.length !== choice.count || Array.from(selection).some(key => !allowed.has(key))) {
    throw new Error(`DoomBC | Выберите ${choice.count} мехадендрита до R${choice.maxRarity}.`);
  }
  return [...selection];
}

export function getCultElitePatronageLock(actor) {
  const purchase = Array.from(actor.system?.experience?.purchases ?? [])
    .find(entry => entry.type === "eliteArchetype" && Object.hasOwn(cultEliteBenefits, entry.key));
  if (!purchase) return null;
  const { name, patronage } = getEliteArchetypeDefinition(purchase.key);
  return { name, patronage };
}

export function preUpdateCultElitePatronage(actor, changes) {
  const patronage = Object.hasOwn(changes, "system.patronage") ? changes["system.patronage"] : changes.system?.patronage;
  if (patronage === undefined) return;
  const lock = getCultElitePatronageLock(actor);
  if (lock && patronage !== lock.patronage) {
    globalThis.ui?.notifications?.warn(`DoomBC | «${lock.name}» сохраняет Покровительство ${lock.patronage}.`);
    return false;
  }
}

function selectCharacteristics(choices, selected) {
  if (!choices) return null;
  if (!Array.isArray(selected) || selected.length !== choices.length ||
      choices.some(group => selected.filter(key => group.includes(key)).length !== 1)) {
    throw new Error("DoomBC | Выберите одну характеристику из WS/BS и одну из W/F.");
  }
  return [...selected];
}

export function getPossessionUpdate(actor, demon) {
  const previous = actor.flags?.doombc?.possession;
  const selected = demon === undefined ? previous?.demon ?? null : requirePossessedDemon(demon);
  if (previous?.demon && selected !== previous.demon) throw new Error("DoomBC | Демон Одержимого уже выбран.");
  return { "flags.doombc.possession": { ...previous, demon: selected, symbiosis: previous?.symbiosis ?? 0 } };
}

export async function prepareEliteBenefitsUpdate(actor, profile, options = {}) {
  const { key, benefits } = profile;
  if (!benefits) return {};
  const updates = { [statePath(key)]: "pending" };
  if (benefits.possession) Object.assign(updates, getPossessionUpdate(actor, options.demon));
  if (benefits.mechanicumFrame) updates["flags.doombc.mechanicumFrame"] = benefits.mechanicumFrame;
  const selection = validateMechadendrites(profile, options.mechadendrites);
  if (selection) updates[`flags.doombc.eliteArchetypeMechadendrites.${key}`] = selection;
  const characteristics = selectCharacteristics(benefits.characteristicChoices, options.characteristics);
  const adaptation = benefits.adaptation ? resolveVeteranAdaptation(actor, options.adaptation) : null;
  const cybernetics = await resolveMasterpieceCybernetics(profile, options.cybernetics);
  const startingEquipment = benefits.startingEquipment && actor.system.creation?.step === "equipment" ?
    benefits.startingEquipment : null;
  if (characteristics || adaptation || startingEquipment || cybernetics) {
    updates[`flags.doombc.eliteArchetypeSelections.${key}`] = {
      ...(characteristics && { characteristics }), ...(adaptation && { adaptation }), ...(startingEquipment && { startingEquipment }),
      ...(cybernetics && { cybernetics })
    };
  }
  if (adaptation?.psykerBinding && !actor.system.psykerBinding) updates["system.psykerBinding"] = adaptation.psykerBinding;
  const bonuses = benefits.conditionalCharacteristics ? {} : { ...benefits.characteristics };
  if (characteristics && !benefits.conditionalCharacteristics) {
    for (const characteristic of characteristics) bonuses[characteristic] = (bonuses[characteristic] ?? 0) + 5;
  }
  for (const [characteristic, bonus] of Object.entries(bonuses)) {
    updates[`system.characteristics.${characteristic}.modifier`] =
      (actor.system.characteristics[characteristic].modifier ?? 0) + bonus;
  }
  let corruption = benefits.corruption ?? 0;
  if (benefits.corruptionRoll) {
    const [dice, sides] = benefits.corruptionRoll.split("d").map(Number);
    const roll = (await new Roll(benefits.corruptionRoll).evaluate()).total;
    if (!Number.isSafeInteger(roll) || roll < dice || roll > dice * sides) {
      throw new Error(`DoomBC | Бросок Порчи должен дать от ${dice} до ${dice * sides}.`);
    }
    corruption += roll;
    updates[`flags.doombc.eliteArchetypeCorruptionRolls.${key}`] = roll;
  }
  if (corruption) {
    const current = actor.system.corruption ?? 0;
    const increase = Math.min(corruption, Math.max(0, (benefits.maximumCorruption ?? Infinity) - current));
    updates["system.corruption"] = current + increase;
  }
  if (benefits.wounds) {
    const maximum = actor.system.wounds?.max ?? 0;
    updates["system.wounds.max"] = maximum + benefits.wounds;
    updates["system.wounds.value"] = (actor.system.wounds?.value ?? maximum) + benefits.wounds;
  }
  if (benefits.rubricGolemSouls !== undefined && actor.flags?.doombc?.rubricGolemSouls === undefined) {
    updates["flags.doombc.rubricGolemSouls"] = benefits.rubricGolemSouls;
  }
  if (benefits.executionTrophies !== undefined && actor.flags?.doombc?.executionTrophies === undefined) {
    updates["flags.doombc.executionTrophies"] = benefits.executionTrophies;
  }
  if (benefits.psychopathy) {
    const flags = actor.flags?.doombc;
    const starting = flags?.startingDisorder?.name === "Психопатия";
    const existing = starting ? flags.startingDisorder : flags?.mentalDisorders?.psychopathy;
    const minimumSeverity = Math.max(0, existing?.minimumSeverity ?? 0);
    const path = starting ? "startingDisorder" : "mentalDisorders.psychopathy";
    updates[`flags.doombc.${path}`] = {
      ...existing, name: "Психопатия", severity: Math.max(minimumSeverity, existing?.severity ?? 0), minimumSeverity, incurable: true
    };
  }
  return updates;
}

export async function finishEliteBenefits(actor, profile, { mechadendrites, cybernetics } = {}) {
  const { key, benefits } = profile;
  const state = getEliteBenefitsState(actor, key);
  if (!benefits || state === "applied") return;
  if (state !== "pending") throw new Error(`DoomBC | Выдача «${profile.name}» ещё не начата.`);
  const savedMechadendrites = validateMechadendrites(profile, actor.flags?.doombc?.eliteArchetypeMechadendrites?.[key]);
  if (savedMechadendrites && mechadendrites !== undefined &&
      validateMechadendrites(profile, mechadendrites).some((gear, index) => gear !== savedMechadendrites[index])) {
    throw new Error("DoomBC | Выбор мехадендритов уже сохранён. Завершите выдачу с исходным выбором.");
  }
  const ownedSlots = new Set(actor.items.map(item => item.flags?.doombc?.startingEquipmentSlot));
  const selected = actor.flags?.doombc?.eliteArchetypeSelections?.[key];
  const masterpieceItems = getSavedMasterpieceCybernetics(profile, selected?.cybernetics, cybernetics)
    .filter(item => !ownedSlots.has(item.flags.doombc.startingEquipmentSlot));
  const equipmentGrants = [...(benefits.equipment ?? []), ...(savedMechadendrites ?? []).map(gear => ({ key: gear, quantity: 1 })),
    ...(selected?.startingEquipment ?? []), ...(selected?.adaptation?.equipment ? [selected.adaptation.equipment] : [])];
  const equipment = equipmentGrants.flatMap(({ key: gear, quantity, quality, includedModifications }, index) => {
    const slot = `elite:${key}:${index + 1}`;
    const source = getCoreEquipmentItemSource(gear, slot, quantity);
    if (!source) throw new Error(`DoomBC | Предмет «${gear}» для Элитного Архетипа не найден.`);
    const data = source.flags.doombc.equipment;
    if (quality) data.quality = quality;
    if (includedModifications) data.includedModifications = [...includedModifications];
    if (data.terminatorArmour) data.equipped = !hasWarpforgedArmour(actor);
    if (data.moritatPowerPack) data.equipped = true;
    const adaptationAmmo = selected?.adaptation?.equipment && index === equipmentGrants.length - 1 ?
      getStandardAmmo(new Map([[slot, source]])) : [];
    return [source, ...adaptationAmmo].filter(item => !ownedSlots.has(item.flags.doombc.startingEquipmentSlot));
  });
  try {
    await applyAbilityGrants(actor, [...benefits.grants, ...(selected?.adaptation?.grants ?? [])]);
    if (equipment.length || masterpieceItems.length) await actor.createEmbeddedDocuments("Item", [...equipment, ...masterpieceItems]);
    if (benefits.warpforgedPlate) await applyWarpforgedPlate(actor);
    if (benefits.warpTalonSuit) await applyWarpTalonSuit(actor);
    await markEliteBenefitsApplied(actor, key);
  } catch (error) {
    throw new Error(`DoomBC | Выдача «${profile.name}» ожидает завершения. Повторите applyEliteArchetypeBenefits. ${error.message}`,
      { cause: error });
  }
}

export function markEliteBenefitsApplied(actor, key, updates = {}) {
  return actor.update({ ...updates, [statePath(key)]: "applied" });
}
