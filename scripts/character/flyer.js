import { getCharacteristicValue } from "./talent-prerequisites.js";
import { agilityFlyerFormula } from "../data/core-starting-abilities.js";
import { getMoritatPackFlyerRating } from "./elite-equipment.js";
import { getUnnaturalCharacteristicRating } from "./traits.js";

// DoomBC Core, pp. 11, 108 and 110.
function getTraitFlyerRating(actor) {
  const traits = actor.items.filter(item => item.type === "trait");
  const flyers = traits.filter(item => item.flags?.doombc?.traitKey === "flyer").map(item => item.flags.doombc);
  const ratings = flyers.filter(flyer => flyer.traitSpecialization !== agilityFlyerFormula &&
    Number.isInteger(flyer.traitRating) && flyer.traitRating >= 0).map(flyer => flyer.traitRating);
  if (flyers.some(flyer => flyer.traitSpecialization === agilityFlyerFormula)) {
    const agility = getCharacteristicValue(actor, "agility");
    const bonus = getUnnaturalCharacteristicRating(actor, "unnaturalAgility");
    if (Number.isFinite(agility)) ratings.push(2 * Math.max(0, Math.floor(agility / 10) + bonus));
  }
  return ratings.length ? Math.max(...ratings) : null;
}

export function getFlyerRating(actor) {
  const trait = getTraitFlyerRating(actor);
  const pack = getMoritatPackFlyerRating(actor);
  if (pack === null) return trait;
  return Math.max(pack, trait ?? 0);
}
