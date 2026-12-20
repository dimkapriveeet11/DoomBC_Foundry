import { findTalent, getCharacteristicValue } from "../character/talent-prerequisites.js";
import { hasTrait } from "../character/traits.js";
import { rollBasicTest } from "../rules/basic-test.js";
import { getStrengthBonus } from "./damage-profile.js";
import { removeSourcedCombatStatuses, setCombatStatus } from "./status-effects.js";

const isTurnDuration = turns => Number.isSafeInteger(turns) && turns > 0;
const isConcussive = rating => Number.isSafeInteger(rating) && Number.isSafeInteger(10 * rating);

export function hasDamageStun(hit) {
  return isTurnDuration(hit?.stunTurns) || isConcussive(hit?.concussive) || hit?.shocking === true;
}

async function resistStun(actor, combatant, modifier, advantage = false) {
  const modifiers = [modifier];
  if (hasTrait(actor, "sturdy", ["sturdy", "надежный", "надёжный"])) modifiers.push(20);
  if (findTalent(actor, "resistance", "Stun")) modifiers.push(10);
  const { target, roll, failures, rolls } = await rollBasicTest(actor, {
    characteristic: "toughness", context: "solo", combatant, modifiers, advantage
  });
  return { target, roll, failures, ...(rolls && { rolls }) };
}

export async function prepareDamageStun({ actor, combatant, damageType, hits }) {
  const outcomes = [];
  for (const hit of hits.filter(hasDamageStun)) {
    const outcome = { hitId: hit.id, turns: isTurnDuration(hit.stunTurns) ? hit.stunTurns : 0, rounds: 0, prone: false };
    const concussive = isConcussive(hit.concussive);
    if ((concussive || hit.shocking === true) && !Number.isSafeInteger(getCharacteristicValue(actor, "toughness"))) {
      outcome.manual = true;
    } else {
      // DoomBC Core, pp. 167 and 170. Concussive requires a hit and Shocking requires armor breach.
      if (concussive) {
        outcome.test = await resistStun(actor, combatant, -10 * hit.concussive,
          damageType.startsWith("X") && Boolean(findTalent(actor, "thumper")));
        outcome.rounds = outcome.test.failures;
        outcome.prone = outcome.rounds > 0 && outcome.rounds >= getStrengthBonus(actor);
      }
      if (hit.shocking === true) {
        outcome.shockTest = await resistStun(actor, combatant, 0);
        outcome.rounds = Math.max(outcome.rounds, outcome.shockTest.failures);
      }
    }
    outcomes.push(outcome);
  }
  return { outcomes, applied: false };
}

export async function applyDamageStun({ combatant, key, attackerId }, { outcomes }) {
  if (!combatant?.parent?.started) return;
  const anchorId = combatant.parent.combatants.has(attackerId) ? attackerId : undefined;
  for (const { hitId, turns, rounds, prone } of outcomes) {
    const source = outcomes.length === 1 ? `${key}:stun` : `${key}:stun:${hitId}`;
    if (turns) await setCombatStatus(combatant, "stun", { unit: "turn", duration: turns, anchorId, source: `${source}:turn` });
    if (rounds) await setCombatStatus(combatant, "stun", { unit: "round", duration: rounds, source: `${source}:round` });
    if (prone) await setCombatStatus(combatant, "prone", { source: `${source}:prone` });
  }
}

export function cancelDamageStun(actor, key, hitId) {
  const application = actor.getFlag("doombc", "woundApplications")?.[key];
  const sources = [`${key}:stun:${hitId}`];
  // Previously recorded attacks pooled their statuses across all successful hits.
  if (application?.stun?.outcomes?.every(outcome => application.canceledHits?.includes(outcome.hitId))) {
    sources.push(`${key}:stun`);
  }
  return removeSourcedCombatStatuses(actor, sources.flatMap(source => ["turn", "round", "prone"].map(unit => `${source}:${unit}`)));
}
