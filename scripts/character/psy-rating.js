import { countTalentAdvances } from "./talent-advances.js";
import { hasTrait } from "./traits.js";
import { getMonarchTalentRating } from "./monarch-vassals.js";

export function usesDarkArts(actor) {
  const hasPsykerBinding = ["bound", "unbound", "daemonic"].includes(actor.system.psykerBinding);
  return hasTrait(actor, "darkArts", ["dark arts", "тёмные искусства", "темные искусства"]) &&
    !hasPsykerBinding && !hasTrait(actor, "psyker", ["psyker", "псайкер"]);
}

export function hasBrokenChains(actor) {
  return hasTrait(actor, "brokenChains", ["broken chains", "порванные цепи"]);
}

// Core, pp. 97, 137 and 289. Dark Arts starts at PR 2 for psychic powers.
export function getBasePsyRating(actor) {
  const starting = actor.system.startingPsyRating ?? 0;
  if (!Number.isInteger(starting) || starting < 0) return null;
  const base = usesDarkArts(actor) ? Math.max(2, starting) : starting;
  const chains = hasBrokenChains(actor) ? 3 : 0;
  return base + countTalentAdvances(actor, "psyRating") + chains;
}

export function getPsyRatingForTalentRequirements(actor) {
  const personal = getBasePsyRating(actor);
  const borrowed = getMonarchTalentRating(actor);
  return borrowed === null ? personal : Math.max(personal ?? 0, borrowed);
}

const conduitDisciplines = new Set(["nurgle", "biomancy", "нургл", "нургла", "биомантия"]);

// Core, p. 134. Verminous Conduit modifies the effective rating of an individual power.
export function getVerminousConduitBonus(actor, discipline) {
  const key = String(discipline ?? "").trim().toLowerCase();
  return conduitDisciplines.has(key) &&
    hasTrait(actor, "verminousConduit", ["verminous conduit", "паразитический проводник"]) ? 1 : 0;
}
