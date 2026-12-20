import { getActionSpendError, getCurrentMovementAction, requireActionSpend, updateActionEconomy } from "./action-economy.js";
import { getGrapple, getGrappleArms, getGrapplePressure, grappleChanges } from "./grapple-state.js";
import { getGrappleMovement, getMovementDetails } from "./movement.js";
import { getMeleeProfile, getMeleeWeapons } from "./melee.js";
import { getActorSize, getUnnaturalCharacteristicRating, hasTrait } from "../character/traits.js";
import { getCharacteristicValue } from "../character/talent-prerequisites.js";
import { getBasicTestDetails, rollPreparedBasicTest } from "../rules/basic-test.js";
import { resolveOpposedTest } from "../rules/opposed-test.js";
import { tryPostTestResult } from "../chat/test-chat.js";
import { getCalledHitLocation, selectiveModifiers } from "./hit-locations.js";

const physical = ["physical", "grapple"];
const attack = [...physical, "attack"];
const actions = Object.freeze({
  release: { holding: true, cost: "free", types: physical },
  hands: { holding: true, cost: "free", types: [...physical, "concentration"] },
  squeeze: { holding: true, cost: "half", types: physical },
  lock: { holding: true, cost: "half", types: attack, opposed: true },
  overpower: { holding: true, cost: "full", types: attack, opposed: true },
  throw: { holding: true, cost: "full", types: attack },
  bite: { holding: true, cost: "free", types: physical },
  breakFree: { holding: false, cost: "full", types: physical, opposed: true },
  slipFree: { holding: false, cost: "full", types: physical, opposed: true },
  takeControl: { holding: false, cost: "full", types: physical, opposed: true }
});

const fail = key => { throw new Error(game.i18n.localize(`DOOMBC.CombatActions.${key}`)); };
const actionState = combatant => combatant.getFlag("doombc", "actionEconomy");
const canBite = actor => hasTrait(actor, "bite", ["bite", "укус"]) ||
  getMeleeWeapons(actor).some(weapon => getMeleeProfile(weapon).type === "bite");

export function getGrappleActionOptions(combatant) {
  const grapple = getGrapple(combatant);
  if (!grapple) return [];
  return Object.entries(actions).filter(([id, action]) => action.holding === grapple.holding &&
    (id !== "bite" || canBite(combatant.actor))).map(([id, action]) => {
    const cost = id === "throw" && grapple.record.hands >= 2 ? "half" : action.cost;
    const reason = id === "bite" && actionState(combatant)?.grappleBiteRound === combatant.parent.round ? "GrappleBiteUsed" :
      getCurrentMovementAction(combatant)?.phase === "moving" ? "AttackFinishMovement" : getActionSpendError(combatant, cost, action.types);
    return { id, cost, reason };
  });
}

async function rollGrappleTest(combatant, other, skill, modifier, rounds, assistance) {
  const smaller = Math.min(0, getActorSize(combatant.actor) - getActorSize(other.actor));
  const test = getBasicTestDetails(combatant.actor, {
    combatant, skill, context: "grapple", assistance,
    modifiers: [modifier, smaller * 10, getGrapplePressure(combatant)].filter(Boolean)
  });
  let best = await rollPreparedBasicTest(test);
  const rolls = [best.roll];
  for (let index = 1; index < rounds; index++) {
    const next = await rollPreparedBasicTest(test);
    rolls.push(next.roll);
    if (next.successes - next.failures > best.successes - best.failures) best = next;
  }
  return rolls.length > 1 ? { ...best, grappleRolls: rolls } : best;
}

function strengthBonus(actor) {
  return Math.max(0, Math.floor((getCharacteristicValue(actor, "strength") ?? 0) / 10)) +
    getUnnaturalCharacteristicRating(actor, "unnaturalStrength");
}

async function useSubject(combatant, opponent, variant) {
  const bonus = strengthBonus(combatant.actor);
  if (variant === "swing" && getActorSize(opponent.actor) > getActorSize(combatant.actor)) fail("GrappleThrowInvalid");
  if (["heavy", "maxLoad"].includes(variant)) {
    const test = await rollGrappleTest(combatant, opponent, "athletics", variant === "maxLoad" ? -30 : 0, 1);
    const limit = test.success ? `1d10 + ${bonus + 2 * test.successes}` : null;
    return { test, limit, damage: test.success ? `1d10 + ${bonus + test.successes}` : null };
  }
  if (!["light", "swing"].includes(variant)) fail("GrappleThrowInvalid");
  const swing = variant === "swing";
  const test = await rollPreparedBasicTest(getBasicTestDetails(combatant.actor, {
    combatant, characteristic: swing ? "weaponSkill" : "ballisticSkill", context: "grapple",
    modifiers: swing ? [-20] : []
  }));
  const size = Math.max(0, getActorSize(opponent.actor));
  return { test, limit: swing ? "2–3" : bonus * 3, damage: swing ? `${1 + size}d10 + ${bonus}` : `1d5 + ${bonus}` };
}

// DoomBC Core, pp. 28 and 41. The acting owner updates only their own combatant.
export async function rollGrappleAction(combatant, id, {
  hands, canCarry, effect = "prone", damage = true, fatigue = true, variant, location, assistance, defenseAssistance, chat = true
} = {}) {
  const actor = combatant.actor;
  const combat = combatant.parent;
  const round = combat?.round;
  const { result, opponent } = await updateActionEconomy(combatant, async save => {
    const grapple = getGrapple(combatant);
    const option = getGrappleActionOptions(combatant).find(action => action.id === id);
    if (!grapple || !option) fail("GrappleUnavailable");
    if (option.reason) fail(option.reason);
    const { record, opponent } = grapple;
    const change = { revision: record.revision + 1 };
    const detail = { id, won: true };
    let update = {};
    let test;
    if (id === "release") change.ended = true;
    if (id === "hands") {
      if (!Number.isSafeInteger(hands) || hands < 1 || hands > getGrappleArms(combatant) || typeof canCarry !== "boolean") fail("GrappleHandsInvalid");
      Object.assign(change, { hands, canCarry });
      detail.hands = hands;
    }
    if (id === "squeeze") {
      const targetRound = actionState(opponent)?.round ?? 0;
      const points = record.squeeze?.targetRound === targetRound ? record.squeeze.points + 1 : 1;
      change.squeeze = { targetRound, points };
      detail.penalty = points * -10;
    }
    if (actions[id].opposed) {
      const skill = id === "slipFree" ? "acrobatics" : "athletics";
      const offense = await rollGrappleTest(combatant, opponent, skill, id === "takeControl" ? -20 : 0,
        grapple.holding ? record.hands : 1, assistance);
      const defense = await rollGrappleTest(opponent, combatant, "athletics", 0, grapple.holding ? 1 : record.hands, defenseAssistance);
      test = resolveOpposedTest(offense, defense);
      detail.won = test.winner === "attacker";
      if (detail.won) {
        if (["breakFree", "slipFree"].includes(id)) change.ended = true;
        if (id === "takeControl") {
          Object.assign(change, { controllerId: combatant.id, subjectId: opponent.id, hands: 1, canCarry: false, squeeze: null });
          update = { actionPoints: 1, grappleFollowUpRound: round };
        }
        if (id === "lock") {
          if (damage) detail.damage = `1d5 + ${strengthBonus(actor)}`;
          if (fatigue) detail.fatigue = 1;
          if (getMeleeWeapons(actor).some(weapon => {
            const profile = getMeleeProfile(weapon);
            return profile.ready && profile.type === "claws";
          })) detail.claws = true;
        }
        if (id === "overpower") {
          if (effect === "prone") change.prone = { targetId: opponent.id, revision: change.revision };
          else if (effect === "move") {
            const limit = Math.min(test.successes, ...[combatant, opponent].map(fighter =>
              getMovementDetails(fighter.actor, { combatant: fighter }).modes.ground.speed));
            detail.limit = limit;
            update.movementAction = getGrappleMovement(combatant, limit);
          } else fail("GrappleEffectInvalid");
        }
      }
    }
    if (id === "throw") {
      const { test: roll, damage: amount, limit } = await useSubject(combatant, opponent, variant);
      test = roll;
      Object.assign(detail, { won: roll.success, variant, damage: amount, limit });
      if (variant === "light" || (variant !== "swing" && roll.success)) change.ended = true;
    }
    if (id === "bite") {
      if (location && !Object.hasOwn(selectiveModifiers, location)) fail("GrappleEffectInvalid");
      if (location) test = await rollPreparedBasicTest(getBasicTestDetails(actor, {
        combatant, characteristic: "weaponSkill", context: "grapple",
        modifiers: [selectiveModifiers[location], Math.min(0, getActorSize(actor) - getActorSize(opponent.actor)) * 10]
      }));
      detail.won = test?.success ?? true;
      if (detail.won) Object.assign(detail, getCalledHitLocation(location ?? "torso"));
      update.grappleBiteRound = round;
    }
    const current = getGrapple(combatant);
    if (combat.round !== round || combat.combatant?.id !== combatant.id || combatant.actor !== actor ||
        current?.record.id !== record.id || current.record.revision !== record.revision) fail("TurnChanged");
    const cost = requireActionSpend(combatant, option.cost, actions[id].types);
    await save({ ...cost, ...update, ...grappleChanges(combatant, record, change) });
    return { result: { ...test, grappleAction: detail }, opponent };
  });
  if (chat) await tryPostTestResult(actor, result, { opponent: opponent.actor });
  return result;
}
