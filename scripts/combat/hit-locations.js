export const hitLocations = Object.freeze(["head", "torso", "leftArm", "rightArm", "leftLeg", "rightLeg"]);

const preciseLocations = Object.freeze({
  neck: { location: "head", armorDivisor: 3 },
  leftArmJoint: { location: "leftArm", armorDivisor: 3 },
  rightArmJoint: { location: "rightArm", armorDivisor: 3 },
  leftLegJoint: { location: "leftLeg", armorDivisor: 3 },
  rightLegJoint: { location: "rightLeg", armorDivisor: 3 },
  eye: { location: "head", ignoreHelmetArmor: true }
});

export const selectiveModifiers = Object.freeze({
  head: -20, torso: -10, leftArm: -20, rightArm: -20, leftLeg: -15, rightLeg: -15,
  neck: -40, leftArmJoint: -40, rightArmJoint: -40, leftLegJoint: -40, rightLegJoint: -40, eye: -50
});

// DoomBC Core, pp. 34–35. A percentile result of 00 remains 100.
export function getHitLocation(roll) {
  if (!Number.isInteger(roll) || roll < 1 || roll > 100) return null;
  const reversed = roll === 100 ? 100 : roll % 10 * 10 + Math.floor(roll / 10);
  if (reversed <= 10) return "head";
  if (reversed <= 20) return "rightArm";
  if (reversed <= 30) return "leftArm";
  if (reversed <= 70) return "torso";
  return reversed <= 85 ? "rightLeg" : "leftLeg";
}

export function getCalledHitLocation(id) {
  if (!Object.hasOwn(selectiveModifiers, id)) return null;
  return Object.hasOwn(preciseLocations, id) ? { ...preciseLocations[id], calledLocation: id } : { location: id };
}

export function getHitLocationLabel(id) {
  const key = Object.hasOwn(preciseLocations, id) ? `DOOMBC.HitLocation.${id}` : `DOOMBC.Cover.Location.${id}`;
  return game.i18n.localize(key);
}

export function getAttackImpacts(hits, { roll, calledLocation, torsoOnly = false } = {}) {
  const first = torsoOnly ? { location: "torso" } : getCalledHitLocation(calledLocation) ?? { location: getHitLocation(roll) };
  if (!first.location) return [];
  return Array.from({ length: hits }, (_, index) => index < 2 ? { ...first } : { location: "torso" });
}

export function readHitImpacts(hit) {
  if (Array.isArray(hit.impacts) && hit.impacts.length === hit.hits &&
      hit.impacts.every(impact => hitLocations.includes(impact?.location))) return hit.impacts;
  // Cards made before location tracking may know only the first location, or none at all.
  if (hitLocations.includes(hit.location)) {
    return getAttackImpacts(hit.hits, { calledLocation: hit.location }).map(impact =>
      impact.location === hit.location && hit.shieldCover ? { ...impact, shieldCover: hit.shieldCover } : impact);
  }
  return [];
}

export function summarizeHitImpacts(impacts) {
  const locations = new Map();
  for (const impact of impacts ?? []) {
    const id = impact.calledLocation ?? impact.location;
    locations.set(id, (locations.get(id) ?? 0) + 1);
  }
  return [...locations].map(([id, count]) => `${getHitLocationLabel(id)}${count > 1 ? ` ×${count}` : ""}`).join(", ");
}
