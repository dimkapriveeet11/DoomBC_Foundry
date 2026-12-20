import { corruptionRegenerationFormula } from "../data/cult-elite-benefits.js";
import { getRatedTrait } from "./traits.js";

// Core, p. 134. A formula-based trait is re-evaluated when Corruption changes.
export function getRegenerationRating(actor) {
  return getRatedTrait(actor, "regeneration", data => {
    if (data.traitSpecialization !== corruptionRegenerationFormula) return data.traitRating;
    const corruption = actor.system.corruption;
    return Number.isFinite(corruption) && corruption >= 0 ? Math.ceil(Math.floor(corruption / 10) / 2) : null;
  });
}
