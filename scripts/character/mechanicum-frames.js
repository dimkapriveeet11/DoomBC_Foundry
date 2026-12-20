import { electroPriestCharacteristics } from "../data/mechanicum-elite-benefits.js";
import { hasTrait } from "./traits.js";

const mechanoidNames = ["mechanoid", "механоид"];

export function getMechanicumFrame(actor) {
  const frame = actor.flags?.doombc?.mechanicumFrame;
  if (frame) return frame;
  if (hasTrait(actor, "assassinFrame", ["assassin frame", "фрейм ассасина"])) return "assassin";
  if (hasTrait(actor, "paladinFrame", ["paladin frame", "фрейм паладина"])) return "paladin";
  if (hasTrait(actor, "masterpieceFrame", ["masterpiece frame", "фрейм шедевра"])) return "masterpiece";
  return "hominis";
}

export function isElectroPriestActive(actor) {
  if (actor.flags?.doombc?.eliteArchetypeBenefits?.electroPriest !== "applied" || getMechanicumFrame(actor) !== "hominis") return false;
  const hasTalent = key => actor.items?.some(item => item.type === "talent" && item.system?.key === key);
  if (hasTalent("fleshmetal")) return true;
  if (hasTalent("cyberneticRebirth")) return false;
  if (!hasTrait(actor, "machine", ["machine", "машина"])) return true;
  return hasTrait(actor, "mechanoid", mechanoidNames) || (actor.items?.some(item => {
    if (item.type !== "trait") return false;
    const key = item.flags?.doombc?.traitKey ?? item.system?.key;
    const specialization = item.flags?.doombc?.traitSpecialization ?? item.system?.specialization;
    return ["mutation", "divinelyGiftedMutation"].includes(key) && mechanoidNames.includes(String(specialization).trim().toLowerCase());
  }) ?? false);
}

export function getElectroPriestCharacteristicBonus(actor, key) {
  return Object.hasOwn(electroPriestCharacteristics, key) && isElectroPriestActive(actor) ? electroPriestCharacteristics[key] : 0;
}
