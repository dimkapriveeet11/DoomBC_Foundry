import { getCharacteristicValue } from "../character/talent-prerequisites.js";
import { getSpaceMarineFlag } from "../character/space-marine.js";
import { getRatedTrait } from "../character/traits.js";
import { hasBrokenChains } from "../character/psy-rating.js";
import { hasFleshmetalBody, isTerminatorArmourBlocked } from "../character/elite-equipment.js";
import { armorPresets, warpforgedArmorAP } from "../data/combat-armor-presets.js";
import { coreArchetypeItems } from "../data/core-archetype-equipment.js";
import { getCoverArmor } from "./cover.js";
import { damageTypes } from "./damage-profile.js";
import { hitLocations } from "./hit-locations.js";

export const armorProperties = Object.freeze(["hard", "soft", "primitive", "conductive", "flak", "rods"]);
const armorSlots = { head: "head", torso: "body", leftArm: "arms", rightArm: "arms", leftLeg: "legs", rightLeg: "legs" };
const slotOrder = ["head", "body", "arms", "legs"];
const fail = key => { throw new Error(game.i18n.localize(`DOOMBC.Armor.${key}`)); };
const nonnegative = value => Number.isSafeInteger(value) && value >= 0;

function cannotWearArmor(item, natural, properties) {
  if (isTerminatorArmourBlocked(item)) return true;
  if (!item.actor || natural) return false;
  if (hasFleshmetalBody(item.actor)) return true;
  return hasBrokenChains(item.actor) &&
    (properties.includes("hard") || item.getFlag("doombc", "startingEquipmentSlot") === "powerArmor");
}

export function getArmorProfile(item) {
  const equipment = item.getFlag("doombc", "equipment") ?? {};
  const name = String(item.name ?? "").trim().toLowerCase().replace(/armor/g, "armour");
  const preset = Object.hasOwn(armorPresets, name) ? armorPresets[name] : null;
  const divinePlate = equipment.divinePlate === true;
  const armorPoints = divinePlate ? coreArchetypeItems.divinePlate.armorPoints : equipment.armorPoints;
  const points = armorPoints ?? Object.fromEntries(slotOrder.map((slot, index) => [slot, preset?.[0][index] ?? 0]));
  const savedProperties = equipment.armorProperties ?? preset?.[1] ?? [];
  const properties = armorProperties.filter(property => savedProperties.includes?.(property));
  const natural = divinePlate || equipment.naturalArmour === true;
  const locked = equipment.fused === true || natural;
  const equipped = locked || (equipment.equipped ?? (item.getFlag("doombc", "startingEquipmentSlot") === "powerArmor"));
  const fixedAP = !divinePlate && equipment.warpforged === true ? warpforgedArmorAP : null;
  return { equipped: equipped === true && !cannotWearArmor(item, natural, properties), locked, natural,
    ...(fixedAP !== null && { fixedAP }),
    ...(divinePlate || fixedAP !== null ? { fixedPoints: true } : {}),
    quality: equipment.quality ?? "common", properties,
    points: Object.fromEntries(hitLocations.map(location => {
      const value = fixedAP ?? points[location] ?? points[armorSlots[location]];
      return [location, nonnegative(value) ? value : 0];
    })) };
}

export async function setArmorProfile(item, { points, equipped, properties } = {}) {
  if (!item?.isOwner || item.type !== "armor") fail("Permission");
  if (typeof equipped !== "boolean" || !hitLocations.every(location => nonnegative(points?.[location])) ||
      !Array.isArray(properties) || properties.some(property => !armorProperties.includes(property)) ||
      (properties.includes("hard") && properties.includes("soft"))) fail("InvalidProfile");
  const current = getArmorProfile(item);
  if (current.locked && current.equipped && !equipped) fail("Locked");
  if (current.fixedPoints && hitLocations.some(location => points[location] !== current.points[location])) {
    fail(current.fixedAP === undefined ? "DivinePlateAP" : "WarpforgedAP");
  }
  if (equipped && cannotWearArmor(item, current.natural, properties)) fail("CannotWear");
  if (equipped && properties.includes("hard") && Array.from(item.actor?.items ?? []).some(other => {
    if (other === item || other.type !== "armor") return false;
    const profile = getArmorProfile(other);
    return profile.equipped && profile.properties.includes("hard") && hitLocations.some(location =>
      points[location] > 0 && profile.points[location] > 0 &&
      !(current.equipped && current.properties.includes("hard") && current.points[location] > 0));
  })) fail("HardOverlap");
  await item.setFlag("doombc", "equipment", {
    equipped, armorPoints: Object.fromEntries(hitLocations.map(location => [location, points[location]])),
    armorProperties: armorProperties.filter(property => properties.includes(property))
  });
  return getArmorProfile(item);
}

function bestProtection(armor, location, impact, { damageType, primitive, ranged, direct }) {
  let best = { armor: 0, name: null };
  for (const { profile, name } of armor) {
    let armor = profile.points[location];
    if (armor === 0 || (impact.ignoreHelmetArmor && location === "head")) continue;
    const { properties, quality } = profile;
    const soft = properties.includes("soft");
    if ((soft && damageType === "I(Cr)") || (properties.includes("conductive") && damageType === "E(El)") ||
        (properties.includes("rods") && (ranged || impact.armorDivisor))) continue;
    if (quality === "best") armor++;
    if (impact.armorDivisor && !soft) armor = Math.floor(armor / impact.armorDivisor) + (quality === "best" ? 2 : 0);
    if (damageType === "X(Fr)" && !direct && properties.includes("flak")) armor *= 2;
    if (primitive && (!properties.includes("primitive") || quality === "best")) armor += Math.min(armor, 6);
    if (armor > best.armor) best = { name, armor };
  }
  return best;
}

export function getToughnessBonus(actor, felling = 0) {
  return Math.max(0, Math.floor((getCharacteristicValue(actor, "toughness") ?? 0) / 10)) +
    Math.max(0, (getRatedTrait(actor, "unnaturalToughness") ?? 0) - felling);
}

// DoomBC Core, pp. 34, 36, 40, 42, 108–109, 165, 169 and 227. This is a calculation with no document writes.
export function resolveHitProtection(actor, impact, {
  pen = 0, damageType = "I", primitive = false, ignoresPrimitive = false, ignoresArmor = false, razorSharp = false,
  successes = 0, felling = 0, type = "melee", area = false, blast, direct = !area && !blast, damage
} = {}) {
  const location = impact?.location;
  if (!actor || !hitLocations.includes(location) || !nonnegative(pen) || !nonnegative(successes) || !nonnegative(felling) || !damageTypes.includes(damageType) ||
      [primitive, ignoresPrimitive, ignoresArmor, razorSharp, area, direct].some(value => typeof value !== "boolean") ||
      !["ranged", "melee"].includes(type) || (damage != null && !nonnegative(damage)) ||
      (blast != null && !["standard", "explosive", "fragmentation"].includes(blast))) fail("InvalidHit");

  const options = { damageType, primitive: primitive && !ignoresPrimitive, ranged: type === "ranged", direct };
  const equipped = Array.from(actor.items ?? []).filter(item => item.type === "armor").map(item => ({
    name: item.name, profile: getArmorProfile(item)
  })).filter(item => item.profile.equipped);
  const worn = bestProtection(equipped.filter(item => !item.profile.natural), location, impact, options);
  const marine = Array.from(actor.items ?? []).some(item => item.type === "race" && getSpaceMarineFlag(item) === true);
  const carapace = marine && location === "torso" && !equipped.some(item => !item.profile.natural && item.profile.points.torso > 0) ? 4 : 0;
  const innate = Math.max(getRatedTrait(actor, "naturalArmour") ?? 0, getRatedTrait(actor, "machine") ?? 0,
    ...equipped.filter(item => item.profile.natural).map(item => item.profile.points[location]), carapace);
  const shield = impact.shieldCover?.shields?.reduce((sum, entry) => {
    const armor = nonnegative(entry.armor) ? entry.armor : 0;
    return sum + armor + (options.primitive && (!entry.primitive || options.ranged) ? Math.min(armor, 6) : 0);
  }, 0) ?? impact.shieldCover?.armor ?? 0;
  const blastType = blast ?? (area ? damageType === "X(Fr)" ? "fragmentation" : damageType === "X" ? "explosive" : "standard" : undefined);
  const cover = blastType ? getCoverArmor(impact.targetCover, location, blastType) : impact.targetCover?.armorAtLocation ?? 0;
  const crushing = damageType === "I(Cr)";
  const bodyArmor = ignoresArmor ? 0 : worn.armor + innate + shield;
  const headReduction = crushing && location === "head" ? Math.floor(bodyArmor / 2) : 0;
  const armorBeforePen = bodyArmor - headReduction + cover;
  const effectivePen = pen * (razorSharp && successes >= 3 ? 2 : 1);
  const armorAfterPen = Math.max(0, armorBeforePen - effectivePen);
  const toughness = getToughnessBonus(actor, felling);
  const absorption = armorAfterPen + toughness;
  const multiplier = crushing ? 3 : 2;
  const breachThreshold = Math.max(0, (bodyArmor - headReduction) * multiplier + cover - effectivePen);
  const coverBreachThreshold = cover > 0 ? Math.max(0, cover * multiplier - effectivePen) : null;
  if ([armorBeforePen, effectivePen, absorption, breachThreshold, coverBreachThreshold ?? 0].some(value => !nonnegative(value))) fail("InvalidHit");
  return { location, pen: effectivePen, worn: ignoresArmor ? 0 : worn.armor, wornName: ignoresArmor ? null : worn.name ?? null,
    innate: ignoresArmor ? 0 : innate, shield: ignoresArmor ? 0 : shield, cover, headReduction,
    armorBeforePen, armorAfterPen, toughness, absorption, breachThreshold, coverBreachThreshold,
    ...(damage != null && { unabsorbed: Math.max(0, damage - absorption), armorBreached: damage > breachThreshold,
      ...(coverBreachThreshold != null && { coverBreached: damage > coverBreachThreshold }) }) };
}
