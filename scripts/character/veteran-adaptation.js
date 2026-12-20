import { getCoreArchetype, getCoreProfile, listCoreArchetypes } from "../data/core-character-profiles.js";
import { coreArchetypeItems, getCoreArchetypeEquipment, matchesEquipmentVariant } from "../data/core-archetype-equipment.js";
import { coreGear } from "../data/core-starting-equipment.js";
import { hasTrait } from "./talent-prerequisites.js";

function isCreating(actor) {
  return actor.system.creation?.step === "equipment";
}

export function getVeteranAdaptationChoices(actor) {
  return listCoreArchetypes().flatMap(({ key, name }) => {
    if (key === "numen") return [];
    if (key === "heretek" && !hasTrait(actor, "mechanicumImplants", ["mechanicum implants", "импланты механикум"])) return [];
    const profile = getCoreProfile("archetype", key);
    if (profile.system.psykerBinding && !isCreating(actor)) return [];
    const traits = profile.system.startingAbilities.filter(grant => grant.type === "trait");
    const choices = getCoreArchetype(profile).choices.filter(choice => choice.grantsByOption &&
      Object.values(choice.grantsByOption).every(grant => grant.type === "trait"));
    return [{ key, name, traits: [
      ...traits.map(grant => ({ key: grant.key, name: grant.name })),
      ...choices.map(choice => ({ key: choice.key, name: choice.label, count: choice.count, options: choice.options }))
    ] }];
  });
}

function getCoreEquipmentData(uuid) {
  const key = uuid.startsWith("core:") ? uuid.slice(5) : "";
  if (Object.hasOwn(coreArchetypeItems, key)) return coreArchetypeItems[key];
  if (Object.hasOwn(coreGear, key)) return { type: "gear", ...coreGear[key] };
  return null;
}

export function listVeteranAdaptationEquipment(archetypeKey) {
  if (archetypeKey === "numen") return [];
  const kit = getCoreArchetypeEquipment(archetypeKey);
  if (!kit) return [];
  const grants = [...kit.fixed];
  for (const choice of Object.values(kit.choices)) {
    if (choice.options) grants.push(...Object.values(choice.options).flat());
    if (!choice.variants || choice.magazineFor || choice.distinctTopics) continue;
    for (const { uuid } of choice.suggestions ?? []) {
      const equipment = getCoreEquipmentData(uuid);
      if (!equipment) continue;
      if (choice.totalRarity !== undefined &&
          (!Number.isInteger(equipment.rarity) || equipment.rarity > choice.totalRarity)) continue;
      const variant = choice.variants.find(candidate => matchesEquipmentVariant(uuid, equipment.type, equipment, candidate));
      if (variant) grants.push({ uuid, quality: variant.quality ?? "common" });
    }
  }
  const options = new Map();
  for (const { uuid, quality, includedModifications } of grants) {
    const equipment = getCoreEquipmentData(uuid);
    if (!equipment) continue;
    const key = uuid.slice(5);
    const id = `${key}:${quality}`;
    if (!options.has(id)) options.set(id, { key, name: equipment.name, quality, ...(includedModifications && { includedModifications }) });
  }
  return Array.from(options.values());
}

export function resolveVeteranAdaptation(actor, adaptation) {
  if (adaptation === undefined) return null;
  const source = getVeteranAdaptationChoices(actor).find(({ key }) => key === adaptation?.archetype);
  const choice = source?.traits.find(({ key }) => key === adaptation?.trait);
  if (!choice) throw new Error("DoomBC | Выберите доступный трейт базового архетипа для Адаптации Ветерана.");
  const profile = getCoreProfile("archetype", source.key);
  let grants;
  if (choice.options) {
    const selected = adaptation.specializations;
    if (!Array.isArray(selected) || selected.length !== choice.count || new Set(selected).size !== choice.count ||
        Array.from(selected).some(option => !choice.options.includes(option))) {
      throw new Error(`DoomBC | Для «${choice.name}» выберите ${choice.count} разных специализаций.`);
    }
    const definition = getCoreArchetype(profile).choices.find(({ key }) => key === choice.key);
    grants = selected.map(option => definition.grantsByOption[option]);
  } else {
    if (adaptation.specializations !== undefined) throw new Error(`DoomBC | «${choice.name}» не требует специализации.`);
    grants = [profile.system.startingAbilities.find(grant => grant.type === "trait" && grant.key === choice.key)];
  }
  const result = { archetype: source.key, trait: choice.key, grants };
  if (choice.key === "psyker" && profile.system.psykerBinding) result.psykerBinding = profile.system.psykerBinding;
  if (adaptation.equipment !== undefined) {
    if (!isCreating(actor)) throw new Error("DoomBC | Предмет по Адаптации доступен только при создании персонажа.");
    const { key, quality } = typeof adaptation.equipment === "string" ? { key: adaptation.equipment } : adaptation.equipment ?? {};
    const candidates = listVeteranAdaptationEquipment(source.key)
      .filter(option => option.key === key && (quality === undefined || quality === option.quality));
    if (candidates.length !== 1) throw new Error("DoomBC | Для Адаптации выберите один предмет и доступное качество из комплекта архетипа.");
    const { name, ...item } = candidates[0];
    result.equipment = { ...item, quantity: 1 };
  }
  return result;
}
