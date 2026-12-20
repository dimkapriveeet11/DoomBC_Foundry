import { getCoreArchetype, getCoreRaceKey } from "../data/core-character-profiles.js";
import {
  coreArchetypeItems,
  getCoreArchetypeEquipment,
  matchesEquipmentVariant
} from "../data/core-archetype-equipment.js";
import { coreGear, marineArmor, marineWeapons } from "../data/core-starting-equipment.js";
import { warpforgedArmorAP } from "../data/combat-armor-presets.js";
import { hitLocations } from "../combat/hit-locations.js";
import { applyWarpTalonSuit, getWarpTalonSuitItems, hasFleshmetalBody, hasWarpTalonSuit, warpTalonSuitEquipment } from "./elite-equipment.js";
import { withAdvancementUpdate } from "./advancement-update.js";
import { getStartingResourceDetails, isCreatingCharacter, startingResourceUpdate } from "./starting-resources.js";

const originTypes = ["race", "subrace", "archetype"];
const inventoryTypes = ["gear", "weapon", "armor"];
const qualities = ["poor", "common", "good", "best"];
const purchaseTiers = [[50, 1], [10, 1], [3, 1], [1, 1], [1, 2], [1, 5]];
const weaponForms = { runic: 1, legacy: 2, daemonic: 4 };
const standardToolQualities = ["best", "common", "common", "good", "good"];
const fourToolQualities = ["best", "common", "common", "good"];
const racialToolKits = {
  human: {
    selection: "humanGear", qualities: standardToolQualities, voxBead: true,
    description: "Человеку нужны пять предметов, из них два Good, один Best и два Common."
  },
  ogryn: {
    selection: "ogrynGear", qualities: ["common", "common", "good"],
    description: "Огрину нужны три предмета, из них один Good и два Common."
  },
  ratling: {
    selection: "ratlingGear", qualities: standardToolQualities, voxBead: true,
    description: "Ратлингу нужны пять предметов, из них два Good, один Best и два Common."
  },
  squat: {
    selection: "squatGear", qualities: ["best", "best", "good", "good", "good"], voxBead: true, extraPoints: 2,
    description: "Сквату нужны пять предметов, из них три Good и два Best."
  },
  beastman: {
    selection: "beastmanGear", qualities: ["common", "common", "common", "good"],
    description: "Зверолюду нужны четыре предмета, из них один Good и три Common."
  },
  harpy: {
    selection: "harpyGear", qualities: fourToolQualities,
    description: "Гарпии нужны четыре предмета, из них один Best, один Good и два Common."
  },
  naga: {
    selection: "nagaGear", qualities: fourToolQualities,
    description: "Наге нужны четыре предмета, из них один Best, один Good и два Common."
  },
  splice: {
    selection: "spliceGear", qualities: standardToolQualities, voxBead: true,
    description: "Сплайсу нужны пять предметов, из них два Good, один Best и два Common."
  },
  replicant: {
    selection: "replicantGear", qualities: standardToolQualities, voxBead: true,
    description: "Репликанту нужны пять предметов, из них два Good, один Best и два Common."
  },
  yigori: {
    selection: "yigoriGear", qualities: standardToolQualities, voxBead: true,
    description: "Йигори нужны пять предметов, из них два Good, один Best и два Common."
  }
};
const selectionKeys = [
  ...Object.values(racialToolKits).map(kit => kit.selection),
  "marineArmor", "marineWeapon", "archetypeGear", "purchases", "upgrades", "freeUpgrades",
  "conversions", "exchanges"
];
function assertCharacter(actor) {
  if (actor?.documentName !== "Actor" || actor.type !== "character") {
    throw new Error("DoomBC | Нужен Actor типа character.");
  }
}

function assertEquipmentStep(actor) {
  if (actor.system.creation?.step !== "equipment" || !actor.system.creation.completed?.abilities ||
      actor.system.creation.completed.equipment) {
    throw new Error("DoomBC | Стартовое снаряжение выбирается после подтверждения стартовых способностей.");
  }
}

export function getStartingEquipment(actor) {
  assertCharacter(actor);
  const savedPlan = actor.flags?.doombc?.startingEquipmentPlan;
  if (savedPlan) return { budget: savedPlan.budget, savedPlan: structuredClone(savedPlan) };

  const origins = actor.items.filter(item => originTypes.includes(item.type));
  const races = origins.filter(item => item.type === "race");
  if (races.length !== 1) throw new Error("DoomBC | Для стартового снаряжения требуется ровно одна раса.");
  const [race] = races;
  const raceKey = getCoreRaceKey(race);
  const replicant = raceKey === "replicant";
  const raceKit = race.system.useCoreStartingEquipment === false ? null : raceKey;
  const toolKit = racialToolKits[raceKit];
  const archetype = getCoreArchetype(origins.find(item => item.type === "archetype"));
  const grants = origins.flatMap(origin => Array.from(origin.system.startingEquipment ?? [], (grant, index) => ({
    uuid: grant.uuid, quantity: grant.quantity, slot: `origin:${origin.id}:${index + 1}`
  })));
  const tools = Object.entries(coreGear).map(([key, { name, rarity }]) => ({ uuid: `core:${key}`, name, rarity }));
  const infamy = isCreatingCharacter(actor) ? getStartingResourceDetails(actor).infamy : actor.system.infamy?.value ?? 0;
  return {
    raceKit,
    archetypeGear: getCoreArchetypeEquipment(archetype?.key, { allowLegionWeapons: replicant }),
    budget: Math.max(0, Math.floor(infamy / 10)) + (racialToolKits[raceKey]?.extraPoints ?? 0),
    grants,
    humanGear: tools,
    ...(toolKit && { raceGear: { key: toolKit.selection, qualities: [...toolKit.qualities], suggestions: tools } }),
    ...(raceKey === "ogryn" && { ogrynFitted: true }),
    ...(replicant && { fitLegionArmour: true }),
    ...(toolKit && toolKit.selection !== "humanGear" && {
      [toolKit.selection]: { qualities: [...toolKit.qualities], suggestions: structuredClone(tools) }
    }),
    marineArmor: Object.keys(marineArmor),
    marineWeapons: Object.keys(marineWeapons)
  };
}

function coreItem(type, { name, ...equipment }) {
  return { type, name, flags: { doombc: { equipment } } };
}

function getEquipment(item) {
  return item.flags.doombc.equipment;
}

function hasWarpforgedPlate(actor) {
  return actor.items.some(item => item.type === "trait" && item.flags?.doombc?.traitKey === "warpforgedPlate");
}

function warpforgedEquipment(equipment) {
  const armorPoints = { head: warpforgedArmorAP, arms: warpforgedArmorAP, body: warpforgedArmorAP, legs: warpforgedArmorAP };
  // Foundry merges flags when upgrading existing armor. Replace any saved per-location overrides too.
  for (const location of hitLocations) {
    if (Object.hasOwn(equipment?.armorPoints ?? {}, location)) armorPoints[location] = warpforgedArmorAP;
  }
  return {
    ...equipment, warpforged: true, fused: true, fullCoverage: true, exchangeable: false,
    armorPoints
  };
}

export async function applyWarpforgedPlate(actor) {
  const armor = actor.items.find(item => item.type === "armor" && item.flags?.doombc?.startingEquipmentSlot === "powerArmor");
  const equipment = armor?.flags.doombc.equipment;
  if (!armor || equipment?.warpforged === true) return;
  await actor.updateEmbeddedDocuments("Item", [{
    _id: armor.id, "flags.doombc.equipment": warpforgedEquipment(equipment)
  }]);
}

function setEquipment(item, slot, quantity) {
  const flags = item.flags ??= {};
  const doombc = flags.doombc ??= {};
  const equipment = doombc.equipment ??= {};
  Object.assign(equipment, {
    quantity,
    quality: equipment.quality ?? "common",
    rarity: equipment.rarity ?? null,
    magazine: equipment.magazine ?? 0
  });
  if (!Number.isSafeInteger(quantity) || quantity < 1 ||
      !qualities.includes(equipment.quality) ||
      (equipment.rarity !== null && (!Number.isInteger(equipment.rarity) || Math.abs(equipment.rarity) > 5)) ||
      !Number.isSafeInteger(equipment.magazine) || equipment.magazine < 0 ||
      (equipment.usesAmmo !== undefined && typeof equipment.usesAmmo !== "boolean")) {
    throw new Error(`DoomBC | Некорректные данные стартового предмета «${item.name}».`);
  }
  doombc.startingEquipmentSlot = slot;
  return item;
}

export function getCoreEquipmentItemSource(key, slot, quantity = 1) {
  if (Object.hasOwn(coreGear, key)) return setEquipment(coreItem("gear", coreGear[key]), slot, quantity);
  if (Object.hasOwn(coreArchetypeItems, key)) {
    const { type, ...data } = coreArchetypeItems[key];
    return setEquipment(coreItem(type, data), slot, quantity);
  }
  return null;
}

export async function loadEquipmentItemSource({ uuid, slot, quantity = 1 }, templates) {
  if (typeof uuid !== "string" || !uuid.trim()) {
    throw new Error("DoomBC | Укажите UUID шаблона стартового предмета.");
  }
  if (uuid.startsWith("core:")) {
    const source = getCoreEquipmentItemSource(uuid.slice(5), slot, quantity);
    if (source) return source;
  }

  if (!templates.has(uuid)) {
    const resolveUuid = globalThis.foundry?.utils?.fromUuid ?? globalThis.fromUuid;
    const template = await resolveUuid?.(uuid);
    if (template?.documentName !== "Item" || !inventoryTypes.includes(template.type)) {
      throw new Error(`DoomBC | Шаблон снаряжения «${uuid}» не найден или имеет неподходящий тип.`);
    }
    const { _id, _stats, folder, ownership, sort, ...source } = template.toObject();
    templates.set(uuid, source);
  }
  return setEquipment(structuredClone(templates.get(uuid)), slot, quantity);
}

function selectionRows(value = []) {
  if (!Array.isArray(value) || Array.from(value).some(row => !row || typeof row !== "object" || Array.isArray(row))) {
    throw new Error("DoomBC | Передайте строки выбора стартового снаряжения массивом.");
  }
  return value;
}

async function addArchetypeGrants(items, grants, prefix, templates) {
  for (const [index, grant] of grants.entries()) {
    const slot = `archetype:${prefix}:${index + 1}`;
    const item = await loadEquipmentItemSource({ uuid: grant.uuid, quantity: grant.quantity, slot }, templates);
    const equipment = getEquipment(item);
    equipment.quality = grant.quality;
    if (grant.includedModifications) equipment.includedModifications = [...grant.includedModifications];
    items.set(slot, item);
  }
}

async function addArchetypeKit(items, kit, selection, templates) {
  if (!selection || typeof selection !== "object" || Array.isArray(selection) ||
      Object.keys(selection).some(key => !Object.hasOwn(kit.choices, key))) {
    throw new Error("DoomBC | Передайте только доступные выборы снаряжения архетипа.");
  }
  await addArchetypeGrants(items, kit.fixed, "fixed", templates);
  for (const [key, choice] of Object.entries(kit.choices)) {
    const selected = selection[key];
    if (choice.options) {
      if (typeof selected !== "string" || !Object.hasOwn(choice.options, selected)) {
        throw new Error(`DoomBC | Укажите вариант «${choice.label}».`);
      }
      await addArchetypeGrants(items, choice.options[selected], key, templates);
    } else {
      const rows = selectionRows(selected);
      if (rows.some(row => !Number.isSafeInteger(row.quantity ?? 1) || (row.quantity ?? 1) < 1)) {
        throw new Error(`DoomBC | Укажите корректное количество для «${choice.label}».`);
      }
      if (choice.count !== undefined && rows.reduce((quantity, row) => quantity + (row.quantity ?? 1), 0) !== choice.count) {
        throw new Error(`DoomBC | Для «${choice.label}» требуется ${choice.count} шт.`);
      }
      const weaponSlot = choice.magazineFor && `archetype:${choice.magazineFor}:1`;
      const topics = new Set();
      let totalRarity = 0;
      for (const [index, row] of rows.entries()) {
        const slot = `archetype:${key}:${index + 1}`;
        const item = await loadEquipmentItemSource({ uuid: row.uuid, quantity: row.quantity, slot }, templates);
        const equipment = getEquipment(item);
        const match = choice.variants.find(variant =>
          (row.quality === undefined || row.quality === (variant.quality ?? "common")) &&
          matchesEquipmentVariant(row.uuid, item.type, equipment, variant));
        if (!match) throw new Error(`DoomBC | «${item.name}» не подходит для выбора «${choice.label}».`);
        equipment.quality = match.quality ?? "common";
        if (match.form) equipment.form = match.form;
        if (choice.distinctTopics) {
          const topic = typeof row.topic === "string" ? row.topic.trim().replace(/\s+/g, " ") : "";
          const normalized = topic.toLowerCase();
          if (!topic || equipment.quantity !== 1 || topics.has(normalized)) {
            throw new Error(`DoomBC | Укажите отдельную тему для каждого тома «${choice.label}».`);
          }
          topics.add(normalized);
          equipment.topic = topic;
          item.name = `${item.name} (${topic})`;
        }
        if (choice.totalRarity !== undefined) totalRarity += equipment.rarity * equipment.quantity;
        if (weaponSlot) {
          equipment.unit = "magazine";
          equipment.weaponSlot = weaponSlot;
          equipment.roundsPerMagazine = getEquipment(items.get(weaponSlot)).magazine;
        }
        items.set(slot, item);
      }
      if (choice.totalRarity !== undefined && totalRarity !== choice.totalRarity) {
        throw new Error(`DoomBC | Суммарная редкость для «${choice.label}» должна быть ${choice.totalRarity}.`);
      }
    }
  }
}

async function addRaceKit(items, options, selection, templates) {
  const toolKit = racialToolKits[options.raceKit];
  if (toolKit) {
    const gear = selectionRows(selection[toolKit.selection]);
    const chosenQualities = gear.map(row => row.quality).filter(quality => typeof quality === "string").sort();
    if (gear.length !== toolKit.qualities.length || toolKit.qualities.some((quality, index) => quality !== chosenQualities[index])) {
      throw new Error(`DoomBC | ${toolKit.description}`);
    }
    for (const [index, row] of gear.entries()) {
      const slot = `raceGear${index + 1}`;
      const item = await loadEquipmentItemSource({ uuid: row.uuid, slot }, templates);
      const equipment = getEquipment(item);
      if (item.type !== "gear" || equipment.rarity === null || equipment.rarity > 1 ||
          ["cybernetic", "modification", "ammunition", "chem", "mount", "armorSystem"].includes(equipment.category)) {
        throw new Error(`DoomBC | «${item.name}» не подходит для выбора Снаряжения и Инструментов до R1.`);
      }
      equipment.quality = row.quality;
      items.set(slot, item);
    }
    if (toolKit.voxBead) items.set("voxBead", setEquipment(coreItem("gear", coreGear.voxBead), "voxBead", 1));
  } else if (options.raceKit === "spaceMarine") {
    const { marineArmor: armor, marineWeapon: weapon } = selection;
    if (typeof armor !== "string" || typeof weapon !== "string" ||
        !Object.hasOwn(marineArmor, armor) || !Object.hasOwn(marineWeapons, weapon)) {
      throw new Error("DoomBC | Выберите броню Mk III–VII и оружие Космодесантника.");
    }
    items.set("powerArmor", setEquipment(coreItem("armor", {
      name: `Power Armour Mk ${armor}`, rarity: marineArmor[armor]
    }), "powerArmor", 1));
    items.set("legionWeapon", setEquipment(coreItem("weapon", marineWeapons[weapon]), "legionWeapon", 1));
    items.set("combatKnife", setEquipment(coreItem("weapon", {
      name: "Astartes Combat Knife", rarity: 1
    }), "combatKnife", 1));
  }
}

async function exchangeStartingItems(items, exchanges, templates) {
  const startingSlots = new Set(items.keys());
  for (const [exchangeIndex, { target, modifications }] of exchanges.entries()) {
    const item = items.get(target);
    if (!item || !startingSlots.has(target) ||
        (item.type === "gear" && getEquipment(item).category !== "cybernetic") ||
        !Array.isArray(modifications) || modifications.length !== 3) {
      throw new Error("DoomBC | Обменяйте один стартовый экземпляр оружия, брони или кибернетики на три модификации.");
    }
    if (getEquipment(item).exchangeable === false) {
      throw new Error(`DoomBC | «${item.name}» нельзя обменять при создании персонажа.`);
    }
    if (--getEquipment(item).quantity === 0) items.delete(target);
    for (const [index, uuid] of modifications.entries()) {
      const slot = `modification:${exchangeIndex + 1}:${index + 1}`;
      const modification = await loadEquipmentItemSource({ uuid, slot }, templates);
      const equipment = getEquipment(modification);
      if (modification.type !== "gear" || equipment.category !== "modification" ||
          equipment.rarity === null || equipment.rarity > 2) {
        throw new Error(`DoomBC | «${modification.name}» не является модификацией до R2.`);
      }
      items.set(slot, modification);
    }
  }
}

async function addPurchases(items, purchases, templates) {
  const counts = Array(purchaseTiers.length).fill(0);
  for (const [index, row] of purchases.entries()) {
    const slot = `purchase${index + 1}`;
    const item = await loadEquipmentItemSource({ uuid: row.uuid, slot, quantity: row.quantity }, templates);
    const equipment = getEquipment(item);
    if (equipment.rarity === null || equipment.rarity > 4) {
      throw new Error(`DoomBC | «${item.name}» нельзя купить за стартовые Очки Снаряжения.`);
    }
    if (item.type === "weapon" && equipment.form && equipment.form !== "standard") {
      throw new Error(`DoomBC | Для покупки «${item.name}» используйте шаблон обычного оружия.`);
    }
    counts[Math.max(-1, equipment.rarity) + 1] += equipment.quantity;
    equipment.quality = "common";
    if (item.type === "weapon") equipment.form = "standard";
    items.set(slot, item);
  }
  return purchaseTiers.reduce((cost, [quantity, points], index) =>
    cost + Math.ceil(counts[index] / quantity) * points, 0);
}

function increaseQuality(item, steps) {
  const equipment = getEquipment(item);
  const quality = qualities[qualities.indexOf(equipment.quality) + steps];
  if (!quality) throw new Error(`DoomBC | Качество «${item.name}» не может превышать Best.`);
  equipment.quality = quality;
}

function applyFreeUpgrades(items, targets = [], limit = 0) {
  if (!Array.isArray(targets) || new Set(targets).size !== targets.length ||
      Array.from(targets).some(target => !items.has(target))) {
    throw new Error("DoomBC | Укажите разные позиции для бесплатного повышения качества.");
  }
  const upgraded = targets.map(target => items.get(target));
  const quantity = upgraded.reduce((sum, item) => sum + getEquipment(item).quantity, 0);
  if (quantity > limit) throw new Error(`DoomBC | Бесплатное повышение качества доступно для ${limit} предметов.`);
  for (const item of upgraded) increaseQuality(item, 1);
}

function applyUpgrades(items, upgrades) {
  const seen = new Set();
  let grouped = 0;
  let cost = 0;
  for (const { target, steps } of upgrades) {
    const item = items.get(target);
    const equipment = item && getEquipment(item);
    if (!equipment || seen.has(target) || equipment.rarity === null || equipment.rarity > 4 ||
        !Number.isInteger(steps) || steps < 1) {
      throw new Error(`DoomBC | Недопустимое повышение качества для позиции «${target}».`);
    }
    increaseQuality(item, steps);
    seen.add(target);
    if (equipment.rarity <= 1) {
      grouped += (steps % 2) * equipment.quantity;
      cost += Math.floor(steps / 2) * equipment.quantity;
    } else {
      cost += steps * equipment.quantity;
    }
  }
  return cost + Math.ceil(grouped / 3);
}

function applyConversions(items, conversions) {
  let cost = 0;
  for (const { target, form } of conversions) {
    const item = items.get(target);
    const equipment = item && getEquipment(item);
    if (item?.type !== "weapon" || typeof form !== "string" ||
        !Object.hasOwn(weaponForms, form) || equipment.rarity === null ||
        equipment.rarity > 2 || (equipment.form && equipment.form !== "standard")) {
      throw new Error(`DoomBC | Недопустимая форма оружия для позиции «${target}».`);
    }
    equipment.form = form;
    cost += equipment.quantity * weaponForms[form];
  }
  return cost;
}

export function getStandardAmmo(items) {
  const ammo = [];
  for (const [slot, item] of items) {
    const equipment = getEquipment(item);
    if (item.type !== "weapon" || ["grenade", "bomb"].includes(equipment.category) ||
        !(equipment.usesAmmo ?? (equipment.magazine > 0))) continue;
    const quantity = Math.max(4 * equipment.magazine, 20) * equipment.quantity;
    ammo.push(setEquipment(coreItem("gear", {
      name: `Стандартные боеприпасы (${item.name})`, category: "ammunition", weaponSlot: slot
    }), `ammo:${slot}`, quantity));
  }
  return ammo;
}

function fitOgrynEquipment(items) {
  for (const item of items.values()) {
    const equipment = getEquipment(item);
    equipment.ogrynFitted = true;
    if (item.type === "weapon" && !["grenade", "bomb"].includes(equipment.category)) equipment.ogrynized = true;
  }
}

function markReplicantArmourFitting(items) {
  for (const item of items.values()) {
    const equipment = getEquipment(item);
    if (item.type === "armor" && equipment.legion === true) {
      equipment.requiresReplicantFitting = equipment.replicantFitted !== true;
    }
  }
}

export async function planStartingEquipment(actor, selection = {}) {
  assertCharacter(actor);
  assertEquipmentStep(actor);
  const options = getStartingEquipment(actor);
  if (options.savedPlan) return options.savedPlan;
  const toolSelection = racialToolKits[options.raceKit]?.selection;
  if (!selection || typeof selection !== "object" || Array.isArray(selection) ||
      Object.keys(selection).some(key => !selectionKeys.includes(key)) ||
      (!options.archetypeGear && Object.hasOwn(selection, "archetypeGear")) ||
      (!options.archetypeGear?.freeQualityUpgrades && Object.hasOwn(selection, "freeUpgrades")) ||
      Object.values(racialToolKits).some(kit => kit.selection !== toolSelection && Object.hasOwn(selection, kit.selection)) ||
      (options.raceKit !== "spaceMarine" && (Object.hasOwn(selection, "marineArmor") || Object.hasOwn(selection, "marineWeapon")))) {
    throw new Error("DoomBC | Передайте только доступные выборы стартового снаряжения.");
  }

  const templates = new Map();
  const items = new Map();
  await addRaceKit(items, options, selection, templates);
  if (options.archetypeGear) await addArchetypeKit(items, options.archetypeGear, selection.archetypeGear ?? {}, templates);
  for (const grant of options.grants) items.set(grant.slot, await loadEquipmentItemSource(grant, templates));
  const powerArmor = items.get("powerArmor");
  if (powerArmor && hasWarpforgedPlate(actor)) {
    powerArmor.flags.doombc.equipment = warpforgedEquipment(getEquipment(powerArmor));
  }
  if (hasWarpTalonSuit(actor) && !hasFleshmetalBody(actor)) {
    for (const item of getWarpTalonSuitItems([...items.values()])) {
      item.flags.doombc.equipment = warpTalonSuitEquipment(getEquipment(item));
    }
  }
  await exchangeStartingItems(items, selectionRows(selection.exchanges), templates);
  const purchases = await addPurchases(items, selectionRows(selection.purchases), templates);
  applyFreeUpgrades(items, selection.freeUpgrades, options.archetypeGear?.freeQualityUpgrades);
  const upgrades = applyUpgrades(items, selectionRows(selection.upgrades));
  const conversions = applyConversions(items, selectionRows(selection.conversions));
  const { budget } = options;
  const cost = purchases + upgrades + conversions;
  if (cost > budget) throw new Error(`DoomBC | Нужно ${cost} Очков Снаряжения, доступно ${budget}.`);
  if (options.ogrynFitted) fitOgrynEquipment(items);
  if (options.fitLegionArmour) markReplicantArmourFitting(items);
  return { budget, cost, remaining: budget - cost, items: [...items.values(), ...getStandardAmmo(items)] };
}

export async function confirmStartingEquipment(actor, selection) {
  assertCharacter(actor);
  return withAdvancementUpdate(actor, async () => {
    if (actor.system.creation?.completed?.equipment) return actor;
    assertEquipmentStep(actor);
    const savedPlan = actor.flags?.doombc?.startingEquipmentPlan;
    const plan = savedPlan ?? await planStartingEquipment(actor, selection);
    // Keep the accepted selection before issuing Items so a retry uses the same slots.
    if (!savedPlan) await actor.update({ "flags.doombc.startingEquipmentPlan": plan });
    const existing = new Set(actor.items.map(item => item.flags?.doombc?.startingEquipmentSlot));
    const missing = plan.items.filter(item => !existing.has(item.flags.doombc.startingEquipmentSlot));
    if (missing.length) await actor.createEmbeddedDocuments("Item", missing);
    if (hasWarpforgedPlate(actor)) await applyWarpforgedPlate(actor);
    if (hasWarpTalonSuit(actor)) await applyWarpTalonSuit(actor);
    await actor.update({
      ...startingResourceUpdate(actor),
      "system.creation.completed.equipment": true,
      "system.creation.step": "complete",
      "system.creation.active": false,
      "flags.doombc.startingEquipmentPlan": null
    });
    return actor;
  });
}
