import { getCharacteristicValue } from "../character/talent-prerequisites.js";
import { getSpaceMarineFlag } from "../character/space-marine.js";
import { getRatedTrait } from "../character/traits.js";
import { combatStatuses, getFatigue } from "./status-rules.js";
import { logger } from "../core/logger.js";

const pending = new WeakMap();
const scope = "doombc";
const fail = key => { throw new Error(game.i18n.localize(`DOOMBC.Status.${key}`)); };
const last = (round, turn, id) => `${round}:${turn}:${id}`;

function updateActor(actor, operation) {
  const task = (pending.get(actor) ?? Promise.resolve()).catch(() => {}).then(operation);
  pending.set(actor, task);
  return task.finally(() => { if (pending.get(actor) === task) pending.delete(actor); });
}

export function registerCombatStatuses() {
  for (const [id, icon] of Object.entries(combatStatuses)) {
    if (!CONFIG.statusEffects.some(effect => effect.id === id)) CONFIG.statusEffects.push({
      id, img: `icons/svg/${icon}.svg`, name: `DOOMBC.Status.${id}`
    });
  }
}

export function getCombatStatuses(actor) {
  return [...(actor?.statuses ?? [])].filter(id => Object.hasOwn(combatStatuses, id)).map(id => {
    const timings = (actor.effects ?? []).filter(effect => !effect.disabled && effect.statuses?.has(id))
      .map(effect => effect.getFlag(scope, "statusTiming"));
    const first = timings[0];
    const comparable = first && timings.every(timing => timing?.unit === first.unit && timing.combatId === first.combatId &&
      timing.anchorId === first.anchorId && (timing.unit === "turn" || timing.affectedId === first.affectedId));
    const timing = comparable ? timings.reduce((longest, timing) => timing.remaining > longest.remaining ? timing : longest) : null;
    return { id, timing };
  });
}

export async function setCombatStatus(combatant, id, { active = true, unit, duration, anchorId, criticalSource, source = criticalSource } = {}) {
  const actor = combatant?.actor;
  if (!actor?.isOwner) fail("Permission");
  if (!Object.hasOwn(combatStatuses, id) || typeof active !== "boolean") fail("InvalidStatus");
  const combat = combatant.parent;
  if (unit != null && (!combat?.started || !["turn", "round"].includes(unit) || !Number.isSafeInteger(duration) || duration < 1)) fail("InvalidDuration");
  if (anchorId != null && (unit !== "turn" || !combat.combatants.has(anchorId))) fail("InvalidDuration");
  return updateActor(actor, async () => {
    const effects = actor.effects.filter(effect => effect.statuses?.has(id) && !effect.getFlag(scope, "fatigueCollapse") &&
      !effect.getFlag(scope, "bloodLossCollapse") && !effect.getFlag(scope, "deathManaged"));
    if (!active) {
      if (effects.length) await actor.deleteEmbeddedDocuments("ActiveEffect", effects.map(effect => effect.id));
      return;
    }
    const effectSource = effect => effect.getFlag(scope, "statusSource") ?? effect.getFlag(scope, "criticalSource");
    if (source && effects.some(effect => effectSource(effect) === source)) return;
    const tickId = anchorId ?? (unit === "round" ? combatant.id : undefined);
    const timing = unit ? { unit, remaining: duration, combatId: combat.id, affectedId: combatant.id,
      ...(anchorId != null && { anchorId }),
      ...(tickId != null && combat.combatant?.id === tickId && { lastTick: last(combat.round, combat.turn ?? 0, tickId) }) } : null;
    const existing = !source && effects.find(effect => !effectSource(effect));
    if (existing) {
      await existing.update({ disabled: false, "flags.doombc.statusTiming": timing });
      return;
    }
    await actor.createEmbeddedDocuments("ActiveEffect", [{ name: game.i18n.localize(`DOOMBC.Status.${id}`),
      img: `icons/svg/${combatStatuses[id]}.svg`, statuses: [id],
      flags: { doombc: { statusTiming: timing, ...(criticalSource ? { criticalSource } : source && { statusSource: source }) } } }]);
  });
}

export function getBleedingEffectIds(actor) {
  return (actor.effects ?? []).filter(effect => !effect.disabled && effect.statuses?.has("bleeding")).map(effect => effect.id);
}

async function clearStatusIds(actor, statuses, ids) {
  const updates = [];
  const remove = [];
  for (const effect of actor.effects) {
    if (effect.disabled || (ids && !ids.includes(effect.id))) continue;
    const remaining = [...effect.statuses].filter(id => !statuses.includes(id));
    if (remaining.length === effect.statuses.size) continue;
    if (remaining.length) updates.push({ _id: effect.id, statuses: remaining });
    else remove.push(effect.id);
  }
  if (updates.length) await actor.updateEmbeddedDocuments("ActiveEffect", updates);
  if (remove.length) await actor.deleteEmbeddedDocuments("ActiveEffect", remove);
  return updates.length + remove.length;
}

export function clearCombatStatuses(actor, statuses) {
  if (!actor?.isOwner) fail("Permission");
  return updateActor(actor, () => clearStatusIds(actor, statuses));
}

export function removeSourcedCombatStatuses(actor, sources) {
  if (!actor?.isOwner) fail("Permission");
  return updateActor(actor, async () => {
    const ids = actor.effects.filter(effect => sources.includes(effect.getFlag(scope, "statusSource"))).map(effect => effect.id);
    if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
  });
}

export function removeBleedingEffects(actor, ids) {
  if (!actor?.isOwner) fail("Permission");
  return updateActor(actor, () => clearStatusIds(actor, ["bleeding"], ids));
}

export function syncBloodLossCollapse(actor, active) {
  return updateActor(actor, async () => {
    const effects = (actor.effects ?? []).filter(effect => effect.getFlag(scope, "bloodLossCollapse"));
    if (active && !effects.some(effect => !effect.disabled)) {
      if (effects.length) await effects[0].update({ disabled: false });
      else await actor.createEmbeddedDocuments("ActiveEffect", [{ name: game.i18n.localize("DOOMBC.Bleeding.CollapseStatus"),
        img: "icons/svg/unconscious.svg", statuses: ["unconscious"], flags: { doombc: { bloodLossCollapse: true } } }]);
    } else if (!active && effects.length) await actor.deleteEmbeddedDocuments("ActiveEffect", effects.map(effect => effect.id));
  });
}

export async function tickCombatStatuses(combat, combatant, { round, turn, skipped = false } = {}) {
  if (skipped || !combatant || !Number.isSafeInteger(round)) return;
  const tick = last(round, turn ?? 0, combatant.id);
  const actors = new Set(Array.from(combat.combatants?.values() ?? [], combatant => combatant.actor).filter(Boolean));
  for (const actor of actors) {
    await updateActor(actor, async () => {
      const expired = [];
      const updates = [];
      for (const effect of actor.effects ?? []) {
        const timing = effect.getFlag(scope, "statusTiming");
        if (effect.disabled || timing?.combatId !== combat.id || timing.lastTick === tick) continue;
        const tickId = timing.unit === "round" ? timing.affectedId : timing.anchorId;
        if (tickId && tickId !== combatant.id && combat.combatants.has(tickId)) continue;
        if (timing.remaining <= 1) expired.push(effect.id);
        else updates.push({ _id: effect.id, "flags.doombc.statusTiming": { ...timing, remaining: timing.remaining - 1, lastTick: tick } });
      }
      if (expired.length) await actor.deleteEmbeddedDocuments("ActiveEffect", expired);
      if (updates.length) await actor.updateEmbeddedDocuments("ActiveEffect", updates);
    });
  }
}

export function getFatigueLimits(actor) {
  const bonus = key => Math.max(0, Math.floor((getCharacteristicValue(actor, key) ?? 0) / 10)) +
    (getRatedTrait(actor, key === "toughness" ? "unnaturalToughness" : "unnaturalWillpower") ?? 0);
  const toughness = bonus("toughness");
  const marine = actor.items?.some(item => item.type === "race" && getSpaceMarineFlag(item) === true);
  return { threshold: Math.max(1, toughness + bonus("willpower")), unconsciousSeconds: Math.max(1, 10 - toughness) * 60, sleepHours: marine ? 3 : 8 };
}

async function writeFatigue(actor, value, { awaken = false, applicationKey } = {}) {
  const { threshold, unconsciousSeconds } = getFatigueLimits(actor);
  const state = getFatigue(actor);
  const previous = actor.effects?.find(effect => effect.getFlag(scope, "fatigueCollapse"));
  const collapsed = !awaken && value >= threshold;
  const wakeAt = collapsed ? state.wakeAt ?? game.time.worldTime + unconsciousSeconds : null;
  const save = (next, applied) => applicationKey ? actor.update({
    "flags.doombc.fatigue": next, [`flags.doombc.criticalFatigue.${applicationKey}`]: applied
  }) : actor.setFlag(scope, "fatigue", next);
  await save({ value, wakeAt }, true);
  try {
    if (collapsed && !previous) {
      await actor.createEmbeddedDocuments("ActiveEffect", [{ name: game.i18n.localize("DOOMBC.Status.unconscious"),
        img: "icons/svg/unconscious.svg", statuses: ["unconscious"], flags: { doombc: { fatigueCollapse: true } } }]);
    }
    // A separate effect preserves unconsciousness caused by another source.
    if (!collapsed && previous) await actor.deleteEmbeddedDocuments("ActiveEffect", [previous.id]);
  } catch (error) {
    await save({ value: state.value, wakeAt: state.wakeAt ?? null }, false);
    throw error;
  }
  return getFatigue(actor);
}

export function addCriticalFatigue(actor, amount, applicationKey) {
  return updateActor(actor, () => {
    const { value } = getFatigue(actor);
    if (actor.getFlag(scope, "criticalFatigue")?.[applicationKey]) return writeFatigue(actor, value);
    if (!Number.isSafeInteger(value + amount)) fail("InvalidFatigue");
    return writeFatigue(actor, value + amount, { applicationKey });
  });
}

export function setFatigue(actor, value) {
  if (!actor?.isOwner) fail("Permission");
  if (!Number.isSafeInteger(value) || value < 0) fail("InvalidFatigue");
  return updateActor(actor, () => writeFatigue(actor, value));
}

export function restFatigue(actor, hours, { sleep = false } = {}) {
  if (!actor?.isOwner) fail("Permission");
  if (!Number.isFinite(hours) || hours <= 0 || typeof sleep !== "boolean") fail("InvalidRest");
  return updateActor(actor, () => {
    const state = getFatigue(actor);
    const minimum = actor.statuses?.has("gangrene") ? 1 : 0;
    const rested = sleep && hours >= getFatigueLimits(actor).sleepHours ? 0 : state.value - Math.floor(hours);
    const value = Math.max(Math.min(state.value, minimum), rested);
    return writeFatigue(actor, value);
  });
}

export function getWorldStatusActors() {
  const tokens = Array.from(game.scenes ?? []).flatMap(scene => Array.from(scene.tokens ?? []));
  return new Set([...(game.actors ?? []), ...tokens.map(token => token.actor)].filter(Boolean));
}

export async function recoverFatigueAt(worldTime) {
  if (!game.user.isActiveGM) return;
  for (const actor of getWorldStatusActors()) {
    if (!(getFatigue(actor).wakeAt <= worldTime)) continue;
    await updateActor(actor, async () => {
      if (getFatigue(actor).wakeAt <= worldTime) await writeFatigue(actor, getFatigueLimits(actor).threshold - 1, { awaken: true });
    }).catch(error => logger.warn("DoomBC fatigue recovery failed", error));
  }
}
