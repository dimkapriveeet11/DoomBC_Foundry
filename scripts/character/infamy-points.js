import { getActorCoreSubrace, removesSubraceTrait } from "../data/core-subraces.js";
import { getCoreStartingAbilities } from "../data/core-starting-abilities.js";
import { getNagaInfamyRewards } from "./naga-infamy.js";

export function getMaxInfamyPoints(actor) {
  const naga = getNagaInfamyRewards(actor);
  if (naga) return naga.maxInfamyPoints;
  const maximum = Math.floor((actor.system.infamy?.value ?? 0) / 10);
  const subrace = getActorCoreSubrace(actor);
  if (subrace?.key === "pariah") return 0;
  if (subrace?.key === "heir") return maximum + 1;
  if (subrace?.key === "blunted") return Math.max(1, maximum - (subrace.selected.rank ?? 1));

  const race = actor.items?.find(item => item.type === "race");
  if (race && !removesSubraceTrait(subrace, "stepchildrenOfTheGods") &&
      getCoreStartingAbilities(race).grants.some(grant => grant.type === "trait" && grant.key === "stepchildrenOfTheGods")) {
    return Math.max(1, maximum - 1);
  }
  return maximum;
}

export function preUpdatePariah(actor, changes) {
  if (getActorCoreSubrace(actor)?.key !== "pariah") return;
  if (Object.hasOwn(changes, "system.corruption")) changes["system.corruption"] = 0;
  if (Object.hasOwn(changes, "system.infamy.points")) changes["system.infamy.points"] = 0;
  if (changes.system && Object.hasOwn(changes.system, "corruption")) changes.system.corruption = 0;
  const infamy = changes.system?.infamy ?? changes["system.infamy"];
  if (infamy && Object.hasOwn(infamy, "points")) infamy.points = 0;
}
