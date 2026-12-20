import { getActorCoreSubrace } from "../data/core-subraces.js";
import { getSpaceMarineFlag } from "./space-marine.js";

const startingResourceLimit = 60;
const path = "flags.doombc.startingResources";

// DoomBC Core, pp. 4 and 23. Intermediate XP uses the highest threshold reached.
const tiers = [
  { marineXP: 3000, humanXP: 3750, infamy: 0, corruption: 0 },
  { marineXP: 6000, humanXP: 7500, infamy: 10, corruption: 12 },
  { marineXP: 9000, humanXP: 11250, infamy: 20, corruption: 24 },
  { marineXP: 12000, humanXP: 15000, infamy: 30, corruption: 36 },
  { marineXP: 15000, humanXP: 18750, infamy: 40, corruption: 48 },
  { marineXP: 20000, humanXP: 25000, infamy: 50, corruption: 60 },
  { marineXP: 25000, humanXP: 31250, infamy: 60, corruption: 60 },
  { marineXP: 30000, humanXP: 37500, infamy: 60, corruption: 60 }
];

const actorRace = actor => actor.items?.find(item => item.type === "race");
const cap = value => Math.max(0, Math.min(startingResourceLimit, value));

export function isCreatingCharacter(actor) {
  const creation = actor.system.creation;
  return Boolean(creation && creation.active !== false && creation.step !== "complete");
}

function getTier(race, baseXP) {
  if (!race || !Number.isSafeInteger(baseXP)) return null;
  const column = getSpaceMarineFlag(race) === true ? "marineXP" : "humanXP";
  const tier = tiers.findLast(entry => baseXP >= entry[column]);
  return tier ? { threshold: tier[column], infamy: tier.infamy, corruption: tier.corruption } : null;
}

function readStartingResources(actor) {
  const currentInfamy = actor.system.infamy?.value ?? 0;
  const currentCorruption = actor.system.corruption ?? 0;
  const saved = actor.flags?.doombc?.startingResources;
  // Legacy actors only have a total XP field, which may include earned or adjusted XP.
  if (!saved) return { baseXP: null, infamy: currentInfamy, corruption: currentCorruption };
  if (!isCreatingCharacter(actor)) return saved;
  const tier = getTier(actorRace(actor), saved.baseXP);
  return {
    baseXP: saved.baseXP,
    // Keep an explicit GM edit when the next creation operation recomputes the original bonuses.
    infamy: currentInfamy === saved.appliedInfamy ? saved.infamy : currentInfamy - (tier?.infamy ?? 0),
    corruption: currentCorruption === saved.appliedCorruption ? saved.corruption : currentCorruption - (tier?.corruption ?? 0)
  };
}

export function getStartingResourceDetails(actor, {
  baseXP, race = actorRace(actor), infamy, corruption, infamyChange = 0, corruptionChange = 0,
  pariah = getActorCoreSubrace(actor)?.key === "pariah"
} = {}) {
  const current = readStartingResources(actor);
  const experience = baseXP ?? current.baseXP;
  const tier = getTier(race, experience);
  const base = {
    infamy: (infamy ?? current.infamy) + infamyChange,
    corruption: pariah ? 0 : (corruption ?? current.corruption) + corruptionChange
  };
  return {
    baseXP: experience, tier, base,
    infamy: cap(base.infamy + (tier?.infamy ?? 0)),
    corruption: pariah ? 0 : cap(base.corruption + (tier?.corruption ?? 0))
  };
}

export function startingResourceUpdate(actor, options) {
  const { baseXP, base, infamy, corruption } = getStartingResourceDetails(actor, options);
  return {
    "system.infamy.value": infamy,
    "system.corruption": corruption,
    [path]: { baseXP, ...base, appliedInfamy: infamy, appliedCorruption: corruption }
  };
}
