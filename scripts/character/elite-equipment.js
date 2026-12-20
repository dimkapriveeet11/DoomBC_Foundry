import { hasBrokenChains } from "./psy-rating.js";
import { hasTrait } from "./traits.js";

function equipmentKind(item) {
  const data = item.flags?.doombc?.equipment;
  const name = String(item.name ?? "").trim().toLowerCase();
  if (item.type === "armor" && data?.divinePlate === true) return "divinePlate";
  if (item.type === "armor" && (data?.terminatorArmour === true ||
      ["terminator armour", "terminator armor", "терминаторская броня"].includes(name))) return "terminatorArmour";
  if (item.type === "gear" && (data?.moritatPowerPack === true || name === "moritat power pack")) return "moritatPowerPack";
  return null;
}

export function hasWarpforgedArmour(actor) {
  return actor.items?.some(item => {
    const data = item.flags?.doombc?.equipment;
    return (item.type === "armor" && data?.fused === true && !data.naturalArmour) ||
      (item.type === "trait" && item.flags?.doombc?.traitKey === "warpforgedPlate");
  }) ?? false;
}

export function hasWarpTalonSuit(actor) {
  return actor.items?.some(item => item.type === "trait" && item.flags?.doombc?.traitKey === "warpTalonSuit") ?? false;
}

export function hasFleshmetalBody(actor) {
  return hasTrait(actor, "fleshmetalBody", ["fleshmetal body", "тело из плотеметалла"]);
}

function isJumpPack(item) {
  const data = item.flags?.doombc?.equipment;
  return item.type === "gear" && (data?.jumpPack === true || equipmentKind(item) === "moritatPowerPack" ||
    /^(?:jump pack\b|прыжковый ранец(?:\s|$))/i.test(String(item.name ?? "").trim()));
}

export function getWarpTalonSuitItems(items) {
  const equipment = item => item.flags?.doombc?.equipment;
  const armor = items.filter(item => item.type === "armor" && !equipment(item)?.naturalArmour);
  const pack = items.filter(isJumpPack);
  const wornArmor = armor.find(item => equipment(item)?.fused) ?? armor.find(item => equipment(item)?.equipped) ??
    armor.find(item => item.flags?.doombc?.startingEquipmentSlot === "powerArmor" && equipment(item)?.equipped !== false);
  const wornPack = pack.find(item => equipment(item)?.fused) ?? pack.find(item => equipment(item)?.equipped) ??
    (pack.length === 1 && equipment(pack[0])?.equipped !== false ? pack[0] : null);
  return [wornArmor, wornPack].filter(Boolean);
}

export function warpTalonSuitEquipment(equipment) {
  return { ...equipment, warpTalonFused: true, fused: true, equipped: true, exchangeable: false, haywireImmune: true };
}

export async function applyWarpTalonSuit(actor) {
  if (hasFleshmetalBody(actor)) return;
  const updates = getWarpTalonSuitItems(actor.items).filter(item => item.flags?.doombc?.equipment?.warpTalonFused !== true)
    .map(item => ({ _id: item.id, "flags.doombc.equipment": warpTalonSuitEquipment(item.flags?.doombc?.equipment) }));
  if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
}

function isEquipped(item, kind) {
  return item.flags?.doombc?.equipment?.equipped === true && equipmentKind(item) === kind;
}

export function isTerminatorArmourBlocked(item, actor = item.actor) {
  return Boolean(actor && equipmentKind(item) === "terminatorArmour" &&
    (hasFleshmetalBody(actor) || hasBrokenChains(actor) ||
      (!item.flags?.doombc?.equipment?.fused && hasWarpforgedArmour(actor))));
}

export function hasEquippedTerminatorArmour(actor) {
  return actor.items?.some(item => isEquipped(item, "terminatorArmour") && !isTerminatorArmourBlocked(item, actor)) ?? false;
}

export function getTerminatorCharacteristicBonus(actor, key) {
  const selected = actor.flags?.doombc?.eliteArchetypeSelections?.terminatorChampion?.characteristics;
  return selected?.includes(key) && hasEquippedTerminatorArmour(actor) ? 5 : 0;
}

export function getMoritatPackFlyerRating(actor) {
  return !hasFleshmetalBody(actor) && actor.items?.some(item => isEquipped(item, "moritatPowerPack")) ? 10 : null;
}

export async function setEliteEquipmentEquipped(actor, itemId, equipped = true) {
  if (actor?.documentName !== "Actor" || actor.type !== "character") {
    throw new Error("DoomBC | Нужен Actor типа character.");
  }
  const item = actor.items.find(candidate => candidate.id === itemId);
  const kind = item && equipmentKind(item);
  const data = item?.flags?.doombc?.equipment;
  if ((!kind && !data?.warpTalonFused) || typeof equipped !== "boolean") {
    throw new Error("DoomBC | Укажите принадлежащую персонажу терминаторскую броню, ранец Моритата или сросшийся предмет и состояние экипировки.");
  }
  if (kind === "divinePlate" && !equipped) throw new Error("DoomBC | Божественные Латы нельзя снять.");
  if (equipped && kind !== "divinePlate") {
    if (hasFleshmetalBody(actor)) throw new Error("DoomBC | Тело Из Плотеметалла заменяет носимую экипировку.");
    if (item.type === "armor" && hasBrokenChains(actor)) {
      throw new Error("DoomBC | Порванные Цепи не позволяют надеть жёсткую или силовую броню.");
    }
  }
  if (!equipped && data?.fused) throw new Error("DoomBC | Сросшуюся экипировку нельзя снять.");
  if (equipped && isTerminatorArmourBlocked(item, actor)) {
    throw new Error("DoomBC | Закалённые Варпом Латы нельзя снять.");
  }
  await actor.updateEmbeddedDocuments("Item", [{ _id: item.id, "flags.doombc.equipment.equipped": equipped }]);
  return actor;
}
