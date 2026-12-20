import { getCurrentMovementAction, requireActionSpend, updateActionEconomy } from "./action-economy.js";
import { getEffectiveMeleeProfile, getMeleeProfile } from "./melee.js";
import { getStance, getStanceWeapons } from "./stance-state.js";

function braceWeaponFor(combatant) {
  const stance = getStance(combatant);
  if (stance.id !== "palisade" || !combatant.token) return null;
  return getStanceWeapons(combatant, stance.id).find(weapon => {
    const profile = getEffectiveMeleeProfile(combatant, weapon);
    return weapon.id === stance.weaponId && ["glaive", "spear"].includes(profile.type) &&
      profile.grip === (getMeleeProfile(weapon).grips[0] ?? undefined);
  });
}

function position(token) {
  return [token.id, token.x, token.y, token.elevation, token.level ?? null];
}

function atOrigin(token, origin) {
  return position(token).every((value, index) => value === origin[index]);
}

export function getWeaponBrace(combatant) {
  const weapon = braceWeaponFor(combatant);
  const saved = combatant.getFlag("doombc", "actionEconomy")?.weaponBrace;
  return weapon && saved?.weaponId === weapon.id && atOrigin(combatant.token, saved.origin) ? saved : null;
}

export function canBraceWeapon(combatant) {
  return Boolean(braceWeaponFor(combatant) && !getWeaponBrace(combatant) && !getCurrentMovementAction(combatant));
}

export function setWeaponBrace(combatant, bearing) {
  return updateActionEconomy(combatant, async save => {
    if (!combatant.isOwner) throw new Error(game.i18n.localize("DOOMBC.CombatActions.Permission"));
    if (bearing == null) return save({ weaponBrace: null });
    if (!canBraceWeapon(combatant) || !Number.isFinite(bearing) || bearing < 0 || bearing >= 360) {
      throw new Error(game.i18n.localize("DOOMBC.WeaponType.BraceUnavailable"));
    }
    const changes = requireActionSpend(combatant, "half", ["physical"]);
    await save({ ...changes, weaponBrace: {
      id: foundry.utils.randomID(), weaponId: braceWeaponFor(combatant).id, origin: position(combatant.token), bearing
    } });
  });
}

export function clearMovedWeaponBrace(token, movement, _operation, user) {
  if (game.users?.activeGM ? !game.user.isActiveGM : game.user !== user) return;
  const combatant = token.combatant;
  const brace = combatant?.getFlag("doombc", "actionEconomy")?.weaponBrace;
  if (!brace) return;
  const moved = !atOrigin(token, brace.origin) || movement.passed.waypoints.some(point =>
    !atOrigin({ ...point, id: token.id }, brace.origin));
  if (!moved) return;
  return updateActionEconomy(combatant, async save => {
    if (combatant.getFlag("doombc", "actionEconomy")?.weaponBrace?.id === brace.id) await save({ weaponBrace: null });
  });
}

export function bearingTo(source, target) {
  const a = source.getCenterPoint();
  const b = target.getCenterPoint();
  return (Math.atan2(b.x - a.x, a.y - b.y) * 180 / Math.PI + 360) % 360;
}

export function inWeaponBraceArc(combatant, attacker, brace) {
  const difference = (bearingTo(combatant.token, attacker.token) - brace.bearing + 540) % 360 - 180;
  return Math.abs(difference) <= 22.5;
}
