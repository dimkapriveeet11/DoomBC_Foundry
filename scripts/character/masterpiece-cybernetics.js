import { coreArchetypeItems } from "../data/core-archetype-equipment.js";
import { loadEquipmentItemSource } from "./starting-equipment.js";

export function getMasterpieceCyberneticsChoices(profile) {
  const count = profile.benefits?.masterpieceCybernetics;
  if (!count) return null;
  const options = Object.entries(coreArchetypeItems).filter(([, item]) => item.category === "cybernetic")
    .map(([key, { name, rarity }]) => ({ key, name, rarity }));
  return { count, quality: "best", options };
}

function parseSelection(values, count) {
  const ids = Array.isArray(values) ? Array.from(values, value => typeof value === "string" ? value.trim() : "") : [];
  if (ids.length !== count || ids.some(id => !id)) {
    throw new Error(`DoomBC | Выберите ${count} элементов бионики или кибернетики для Фрейма Шедевра.`);
  }
  return ids.map(id => id.includes(":") || id.includes(".") ? id : `core:${id}`);
}

export async function resolveMasterpieceCybernetics(profile, choices) {
  const count = profile.benefits?.masterpieceCybernetics;
  if (!count) return null;
  const ids = parseSelection(choices, count);
  const templates = new Map();
  const selection = [];
  const mechanicum = new Set();
  for (const [index, uuid] of ids.entries()) {
    const slot = `elite:${profile.key}:cybernetic:${index + 1}`;
    const source = await loadEquipmentItemSource({ uuid, slot }, templates);
    const gear = source.flags.doombc.equipment;
    if (source.type !== "gear" || gear.category !== "cybernetic") {
      throw new Error(`DoomBC | «${source.name}» не является бионикой или кибернетикой.`);
    }
    if (gear.cyberneticType === "mechanicum") {
      const name = source.name.trim().toLowerCase();
      if (mechanicum.has(name)) throw new Error(`DoomBC | Имплант Механикум «${source.name}» выбирается один раз.`);
      mechanicum.add(name);
    }
    gear.quality = "best";
    selection.push({ uuid, source });
  }
  return selection;
}

export function getSavedMasterpieceCybernetics(profile, saved, choices) {
  const count = profile.benefits?.masterpieceCybernetics;
  if (!count) return [];
  if (!Array.isArray(saved) || saved.length !== count) throw new Error("DoomBC | Выбор для Фрейма Шедевра не сохранён.");
  if (choices !== undefined && parseSelection(choices, count).some((uuid, index) => uuid !== saved[index].uuid)) {
    throw new Error("DoomBC | Выбор для Фрейма Шедевра уже сохранён. Завершите выдачу с исходным выбором.");
  }
  return saved.map(({ source }) => structuredClone(source));
}
