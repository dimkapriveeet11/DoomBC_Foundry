import { criticalTables } from "../data/critical-tables.js";
import { getCharacteristicValue } from "../character/talent-prerequisites.js";
import { rollBasicTest } from "../rules/basic-test.js";
import { addCriticalBloodLoss } from "./bleeding.js";
import { damageTypes } from "./damage-profile.js";
import { recordDeathLocked } from "./death.js";
import { getDivineProtection, isCanceledHit, isDeathPending } from "./death-state.js";
import { addCriticalFatigue, setCombatStatus } from "./status-effects.js";
import { getWoundTargets, hasExtremeEffect, updateWoundActor } from "./wounds.js";

const scope = "doombc";
const resolutionFlag = "criticalResolutions";
const areas = Object.freeze({ head: "head", torso: "torso", leftArm: "arm", rightArm: "arm", leftLeg: "leg", rightLeg: "leg" });
const firstPage = 44;
const families = ["I", "R", "X", "E", "C"];
// First immediately fatal level by damage family and location in Core, pp. 44–48.
const fatalThresholds = {
  I: { head: 8, torso: 9, arm: 9, leg: 9 },
  R: { head: 8, torso: 9, arm: 9, leg: 9 },
  X: { head: 6, torso: 8, arm: 8, leg: 8 },
  E: { head: 8, torso: 9, arm: 10, leg: 10 },
  C: { head: 10, torso: 10, arm: 10, leg: 10 }
};

function getFatalRule(family, area, level) {
  if (level >= fatalThresholds[family][area]) return "immediate";
  if (family === "C" && level === 9) return area === "head" ? "endTurn" : "toughness";
  if (family === "R" && area === "torso" && level === 8) return "toughness";
  return null;
}

function fail(key) {
  throw new Error(game.i18n.localize(`DOOMBC.Critical.${key}`));
}

export function getCriticalEffect(record) {
  const { level, location, damageType } = record ?? {};
  if (!Number.isSafeInteger(level) || level < 1 || !Object.hasOwn(areas, location) || !damageTypes.includes(damageType)) return null;
  const family = damageType[0];
  const area = areas[location];
  const tableLevel = Math.min(level, 10);
  const entry = criticalTables[family][area][tableLevel - 1];
  const fatal = getFatalRule(family, area, tableLevel);
  return { level, tableLevel, location, damageType, family, area, page: firstPage + families.indexOf(family),
    en: entry.en, ru: entry.ru, automatic: entry.automatic.map(effect => ({ ...effect })), ...(fatal && { fatal }) };
}

export function getCriticalOutcomes(target, result = target.applied) {
  if (!result || result.protected) return [];
  const receipts = target.actor.getFlag(scope, resolutionFlag);
  const wounds = new Map();
  let restored = 0;
  for (const hit of result.hits) {
    if (result.canceledHits?.includes(hit.hitId)) restored += hit.before - hit.after;
    else if (hit.critical && hit.critical.level > restored) {
      wounds.set(hit.hitId, { ...hit.critical, level: hit.critical.level - restored });
    }
  }
  return target.hits.flatMap(hit => {
    if (isCanceledHit(target.actor, target.key, hit.id)) return [];
    const wound = wounds.get(hit.id);
    const extreme = hasExtremeEffect(hit) && { level: hit.extremeRoll, location: hit.impact.location, damageType: target.damageType };
    return [["wounds", wound], ["extreme", extreme]].flatMap(([source, record]) => {
      const effect = record && getCriticalEffect(record);
      if (!effect) return [];
      const hitKey = encodeURIComponent(hit.id).replaceAll(".", "%2E");
      const key = `${target.key}:${hitKey}:${source}`;
      return [{ ...effect, source, key, hitId: hit.id, resolution: receipts?.[key] ?? null }];
    });
  });
}

async function rollAmount(amount) {
  return typeof amount === "number" ? amount : (await new Roll(amount).evaluate()).total;
}

async function prepareAutomaticEffects(automatic) {
  const statuses = [];
  let fatigue = 0;
  let bloodLoss = 0;
  for (const effect of automatic) {
    if (effect.fatigue != null) fatigue += await rollAmount(effect.fatigue);
    else if (effect.bloodLoss != null) bloodLoss += effect.bloodLoss;
    else statuses.push({ id: effect.id, ...(effect.rounds != null && { duration: await rollAmount(effect.rounds) }) });
  }
  return { statuses, fatigue, ...(bloodLoss && { bloodLoss }) };
}

export async function resolveCriticalEffect(message, targetId, key, { manual = false } = {}) {
  const target = (await getWoundTargets(message)).find(entry => entry.id === targetId);
  if (!target || typeof manual !== "boolean") fail("Unavailable");
  const { actor } = target;
  return updateWoundActor(actor, async () => {
    const applied = actor.getFlag(scope, "woundApplications")?.[target.key];
    const outcomes = getCriticalOutcomes(target, applied ?? null);
    const outcome = outcomes.find(entry => entry.key === key);
    const prior = typeof key === "string" && key.startsWith(`${target.key}:`) && actor.getFlag(scope, resolutionFlag)?.[key];
    if (prior?.mode) return prior;
    if (!outcome) fail("Unavailable");
    const path = `flags.doombc.${resolutionFlag}.${outcome.key}`;
    const receipt = outcome.resolution;
    if (receipt?.mode) return receipt;
    if (manual) {
      const result = { ...receipt, mode: "manual" };
      await actor.update({ [path]: result });
      return result;
    }
    if (getDivineProtection(actor)) {
      const result = { mode: "protected" };
      await actor.update({ [path]: result });
      return result;
    }
    const scheduled = actor.getFlag(scope, "scheduledDeath");
    if (!outcome.fatal && outcomes.some(entry => entry.hitId === outcome.hitId && entry.fatal &&
        (!entry.resolution?.mode || scheduled?.key === entry.key || isDeathPending(actor)))) {
      fail("FatalFirst");
    }

    const wound = applied.hits.find(hit => hit.hitId === outcome.hitId);
    const cause = { key: outcome.key, kind: "critical", combatant: target.combatant, woundKey: target.key,
      hitId: outcome.hitId, wounds: wound?.after };
    let fatalTest = receipt?.fatalTest;
    if (outcome.fatal === "toughness" && !fatalTest) {
      if (!Number.isSafeInteger(getCharacteristicValue(actor, "toughness"))) fail("FatalNeedsToughness");
      const { roll, target, success } = await rollBasicTest(actor, { characteristic: "toughness", context: "solo" });
      fatalTest = { roll, target, success };
      await actor.update({ [`${path}.fatalTest`]: fatalTest });
    }
    if (outcome.fatal === "immediate" || fatalTest?.success === false) {
      const death = await recordDeathLocked(actor, cause);
      const result = { mode: "fatal", deathId: death.id ?? null, ...(fatalTest && { fatalTest }) };
      await actor.update({ [path]: result });
      return result;
    }
    if (outcome.fatal === "endTurn") {
      if (!target.combatant?.parent?.started) fail("InactiveCombat");
      const { combatant, ...event } = cause;
      const result = { mode: "scheduled" };
      await actor.update({ [path]: result, "flags.doombc.scheduledDeath": {
        ...event, combatId: combatant.parent.id, combatantId: combatant.id
      } });
      return result;
    }
    if (!outcome.automatic.length && !fatalTest) fail("Unavailable");
    const combatant = target.combatant ?? { actor };
    const nextStatus = receipt?.nextStatus ?? 0;
    const needsCombat = receipt?.plan ? receipt.plan.statuses.slice(nextStatus).some(status => status.duration != null) :
      outcome.automatic.some(effect => effect.rounds != null);
    if (needsCombat && !combatant.parent?.started) fail("InactiveCombat");
    const plan = receipt?.plan ?? await prepareAutomaticEffects(outcome.automatic);
    if (!receipt?.plan) await actor.update({ [path]: { plan, nextStatus } });
    for (let index = nextStatus; index < plan.statuses.length; index++) {
      const { id, duration } = plan.statuses[index];
      await setCombatStatus(combatant, id, { criticalSource: `${outcome.key}:${index}`,
        ...(duration != null && { unit: "round", duration }) });
      await actor.update({ [`${path}.nextStatus`]: index + 1 });
    }
    if (plan.fatigue) await addCriticalFatigue(actor, plan.fatigue, outcome.key);
    if (plan.bloodLoss) await addCriticalBloodLoss(actor, plan.bloodLoss, outcome.key, target.combatant);
    const result = { plan, nextStatus: plan.statuses.length, mode: "applied", ...(fatalTest && { fatalTest }) };
    await actor.update({ [path]: result });
    return result;
  });
}

export async function finishScheduledDeath(combatant, { skipped = false } = {}) {
  const actor = combatant?.actor;
  if (!actor?.isOwner || skipped || !actor.getFlag("doombc", "scheduledDeath")) return;
  await updateWoundActor(actor, async () => {
    const event = actor.getFlag("doombc", "scheduledDeath");
    if (event?.combatId !== combatant.parent.id || event.combatantId !== combatant.id) return;
    if (!isCanceledHit(actor, event.woundKey, event.hitId)) {
      const death = await recordDeathLocked(actor, { ...event, combatant });
      if (death.phase === "pending" && death.id !== event.key) return;
    }
    await actor.update({ "flags.doombc.scheduledDeath": null });
  });
}
