import { getEffectiveMeleeProfile, getMeleeWeapons } from "./melee.js";
import { getStance } from "./stance-state.js";
import { bearingTo } from "./weapon-brace.js";

export const shieldLocations = Object.freeze(["head", "torso", "arm1", "arm2", "leg1", "leg2"]);

export function getShieldCover(combatant, origin, location) {
  const token = combatant.token;
  if (!token?.getCenterPoint || !origin?.getCenterPoint || token.parent !== origin.parent || token.level !== origin.level || !location) return null;
  const direction = bearingTo(token, origin);
  const shields = getMeleeWeapons(combatant.actor).flatMap(weapon => {
    const profile = getEffectiveMeleeProfile(combatant, weapon);
    const shield = profile.shield;
    if (!profile.ready || profile.type !== "shield" || !shield) return [];
    const right = shield.side === "right";
    const facing = ((token.rotation ?? 0) + 180 + (right ? 45 : -45)) % 360;
    const offset = (direction - facing + 540) % 360 - 180;
    if (Math.abs(offset) > 90) return [];
    const protectedLocations = getStance(combatant).id === "defensive" ? [...shield.protection, ...shield.defensive] : shield.protection;
    const side = right ? "right" : "left";
    const other = right ? "left" : "right";
    const parts = { arm1: `${side}Arm`, arm2: `${other}Arm`, leg1: `${side}Leg`, leg2: `${other}Leg` };
    const covered = location === parts.arm1 || protectedLocations.some(part => (parts[part] ?? part) === location);
    return covered ? [{ id: profile.sourceWeaponId ?? weapon.id, name: weapon.name, armor: shield.armor, primitive: shield.primitive }] : [];
  }).sort((a, b) => b.armor - a.armor).filter((entry, index, list) => list.findIndex(shield => shield.id === entry.id) === index)
    .slice(0, 2).map(({ name, armor, primitive }) => ({ name, armor, primitive }));
  return shields.length ? { armor: shields.reduce((sum, shield) => sum + shield.armor, 0), shields } : null;
}
