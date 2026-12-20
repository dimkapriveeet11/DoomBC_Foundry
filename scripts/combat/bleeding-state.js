import { getSpaceMarineFlag } from "../character/space-marine.js";

export function getBloodLoss(actor) {
  const saved = actor?.getFlag?.("doombc", "bleeding");
  const value = Number.isSafeInteger(saved?.value * 5) && Number.isInteger(saved?.value) && saved.value > 0 ? saved.value : 0;
  return { value, unconscious: saved?.unconscious === true };
}

export function getBloodLossLimit(actor) {
  return actor?.items?.some(item => item.type === "race" && getSpaceMarineFlag(item) === true) ? 10 : 5;
}
