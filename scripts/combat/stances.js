import { getActionSpendError, getCurrentMovementAction, requireActionSpend, updateActionEconomy } from "./action-economy.js";
import { canUseFootStance, getStance, getStanceWeapons, meleeStances } from "./stance-state.js";
import { getBasicTestDetails, rollPreparedBasicTest } from "../rules/basic-test.js";
import { tryPostTestResult } from "../chat/test-chat.js";
import { getEffectiveMeleeProfile, getMeleeProfile, getMeleeWeapons, getWeaponGrip } from "./melee.js";
import { hasMeleeTraining } from "./weapon-types.js";

const changeTypes = ["physical", "concentration"];

function fail(key) {
  throw new Error(game.i18n.localize(`DOOMBC.CombatActions.${key}`));
}

export function getStanceChangeError(combatant) {
  const saved = combatant.getFlag("doombc", "actionEconomy");
  if (saved?.meleeAttackRound != null && saved.meleeAttackRound === saved.round) return "StanceAfterMelee";
  if (getCurrentMovementAction(combatant)?.phase === "moving") return "MovementPending";
  return getActionSpendError(combatant, "free", changeTypes, { grappleAllowed: true });
}

export function changeStance(combatant, id, { weaponId, grips = {} } = {}) {
  return updateActionEconomy(combatant, async save => {
    if (!combatant.isOwner) fail("Permission");
    if (!meleeStances.includes(id)) fail("StanceInvalid");
    const current = getStance(combatant);
    const weapons = getMeleeWeapons(combatant.actor);
    const selected = Object.entries(grips).flatMap(([itemId, grip]) => {
      const weapon = weapons.find(item => item.id === itemId);
      if (!weapon?.isOwner || !getMeleeProfile(weapon).grips.includes(grip)) fail("GripUnavailable");
      if (grip === getWeaponGrip(combatant, weapon)) return [];
      const profile = getMeleeProfile(weapon);
      if (grip !== profile.grips[0] && !hasMeleeTraining(combatant.actor, profile.type)) fail("GripTraining");
      if (!getEffectiveMeleeProfile(combatant, weapon, { grip }).ready) fail("GripUnavailable");
      return [{ weaponId: itemId, grip }];
    });
    if (current.id === id && (current.weaponId ?? null) === (weaponId ?? null) && !selected.length) return current;
    const error = getStanceChangeError(combatant);
    if (error) fail(error);
    if (id !== "standard" && !canUseFootStance(combatant)) fail("StanceFooting");
    const requiresWeapon = id === "spring" || id === "palisade";
    if (requiresWeapon && !getStanceWeapons(combatant, id, grips).some(weapon => weapon.id === weaponId)) fail("StanceWeapon");
    const changes = requireActionSpend(combatant, "free", changeTypes, { grappleAllowed: true });
    const saved = combatant.getFlag("doombc", "actionEconomy");
    const prior = saved?.weaponGrips ?? [];
    const weaponGrips = [...prior.filter(entry => !selected.some(change => change.weaponId === entry.weaponId)), ...selected];
    const brace = saved?.weaponBrace;
    const releaseBrace = brace && (id !== "palisade" || weaponId !== brace.weaponId ||
      selected.some(change => change.weaponId === brace.weaponId));
    await save({ ...changes, stance: { id, weaponId: requiresWeapon ? weaponId : null },
      ...(selected.length && { weaponGrips }), ...(releaseBrace && { weaponBrace: null }) });
    return getStance(combatant);
  });
}

export function changeWeaponGrips(combatant, grips) {
  const { id, weaponId } = getStance(combatant);
  return changeStance(combatant, id, { weaponId, grips });
}

export function getObservableStances(combatant) {
  const token = combatant.token;
  return Array.from(combatant.parent?.combatants?.values() ?? []).filter(other => other !== combatant &&
    other.actor && !other.isDefeated && other.visible !== false && (!token || token.parent === other.token?.parent) &&
    (game.user.isGM || (!other.token?.hidden && !other.token?.isSecret && other.token?.object?.visible !== false)));
}

export function getStanceInspectionError(combatant) {
  const combat = combatant.parent;
  if (!combatant.isOwner || !combat?.started || combat.combatant?.id !== combatant.id) return "OwnTurn";
  if (combatant.getFlag("doombc", "actionEconomy")?.stanceInspectionRound === combat.round) return "StanceInspectionUsed";
  if (!getObservableStances(combatant).length) return "StanceInspectionTargets";
  return null;
}

// DoomBC Core, p. 38. Observation is once per turn and a threshold of 75 grants automatic success.
export async function inspectStances(combatant, { chat = true } = {}) {
  const combat = combatant.parent;
  const round = combat?.round;
  const result = await updateActionEconomy(combatant, async save => {
    const reason = getStanceInspectionError(combatant);
    if (reason) fail(reason);
    if (combat.round !== round) fail("TurnChanged");
    const details = getBasicTestDetails(combatant.actor, {
      skill: "awareness", characteristic: "weaponSkill", combatant, context: "freeAction", modifiers: [20]
    });
    const test = details.target >= 75 ?
      { ...details, automatic: true, success: true, roll: null, critical: null, successes: 1, failures: 0 } :
      await rollPreparedBasicTest(details);
    if (combat.round !== round || combat.combatant?.id !== combatant.id) fail("TurnChanged");
    const seen = test.success ? getObservableStances(combatant).map(other => ({
      id: other.id, name: other.name || other.actor.name, stance: getStance(other).id
    })) : [];
    await save({ stanceInspectionRound: round });
    return { ...test, stanceInspection: seen };
  });
  if (chat) await tryPostTestResult(combatant.actor, result, { messageMode: "self" });
  return result;
}
