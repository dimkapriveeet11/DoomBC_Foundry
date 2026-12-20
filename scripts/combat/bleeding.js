import { findTalent, getCharacteristicValue } from "../character/talent-prerequisites.js";
import { logger } from "../core/logger.js";
import { getBasicTestDetails, rollPreparedBasicTest } from "../rules/basic-test.js";
import { getBloodLoss, getBloodLossLimit } from "./bleeding-state.js";
import { addCriticalFatigue, getWorldStatusActors, syncBloodLossCollapse } from "./status-effects.js";
import { recordDeath } from "./death.js";
import { getDivineProtection, isDeathPending } from "./death-state.js";

const scope = "doombc";
const statePath = "flags.doombc.bleeding";
const pending = new WeakMap();
const recoverySeconds = 3600;
const checkSeconds = 60;
const checkTurns = 12;

const now = () => game.time.worldTime;
const localize = key => game.i18n.localize(`DOOMBC.Bleeding.${key}`);
const format = (key, values) => game.i18n.format(`DOOMBC.Bleeding.${key}`, values);
const validLoss = value => Number.isInteger(value) && value >= 0 && Number.isSafeInteger(value * 5);

function stateFor(actor) {
  const saved = actor.getFlag?.(scope, "bleeding");
  return { ...getBloodLoss(actor), recoveryAt: saved?.recoveryAt ?? null, checkAt: saved?.checkAt ?? null,
    remainingTurns: saved?.remainingTurns ?? null, checkedOn: saved?.checkedOn ?? null, finishedTurns: saved?.finishedTurns ?? {},
    pendingDeath: saved?.pendingDeath ?? null };
}

function queue(actor, operation) {
  const task = (pending.get(actor) ?? Promise.resolve()).catch(() => {}).then(operation);
  pending.set(actor, task);
  return task.finally(() => { if (pending.get(actor) === task) pending.delete(actor); });
}

function changeLoss(state, value, limit, time) {
  const overLimit = value > limit;
  return { ...state, value, recoveryAt: value ? state.recoveryAt ?? time + recoverySeconds : null,
    unconscious: overLimit && state.unconscious, checkAt: overLimit ? state.checkAt : null,
    remainingTurns: overLimit ? state.remainingTurns : null, checkedOn: overLimit ? state.checkedOn : null };
}

async function checkConsciousness(actor, state, time) {
  state.checkAt = time + checkSeconds;
  state.remainingTurns = checkTurns;
  if (state.unconscious) return null;
  if (!Number.isSafeInteger(getCharacteristicValue(actor, "willpower"))) return { manual: true };
  const details = getBasicTestDetails(actor, { characteristic: "willpower" });
  const test = await rollPreparedBasicTest(details);
  state.unconscious = !test.success;
  return { roll: test.roll, target: test.target, success: test.success };
}

async function saveState(actor, before, state, receipt) {
  await actor.update({ [statePath]: state, ...(receipt && { [`flags.doombc.criticalBloodLoss.${receipt}`]: true }) });
  if (before.unconscious !== state.unconscious || state.unconscious ||
      actor.effects?.some(effect => effect.getFlag(scope, "bloodLossCollapse"))) {
    await syncBloodLossCollapse(actor, state.unconscious);
  }
}

export async function publishBleedingCard(actor, { title, lines, combatant, hidden = !combatant || combatant.hidden, patient, flags = {} }) {
  const { documentClass: ChatMessage } = CONFIG.ChatMessage;
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/chat/bleeding.hbs", { title, lines });
  const whisper = hidden ? Array.from(game.users ?? []).filter(user => user.isGM ||
    actor.testUserPermission(user, "OWNER") || patient?.testUserPermission(user, "OWNER")).map(user => user.id) : [];
  return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content, flags: { doombc: flags },
    ...(whisper.length && { whisper }) });
}

function consciousnessLine(check) {
  if (!check) return null;
  return check.manual ? localize("CheckManual") : format(check.success ? "Conscious" : "Unconscious",
    { roll: check.roll ?? "—", target: check.target });
}

async function reportCheck(actor, check, combatant, lines = []) {
  const outcome = consciousnessLine(check);
  if (outcome) lines.push(outcome);
  if (!lines.length) return;
  try {
    await publishBleedingCard(actor, { title: format("Title", { name: combatant?.name ?? actor.name }), lines, combatant });
  } catch (error) {
    logger.warn("Unable to publish bleeding result", error);
  }
}

async function editLoss(actor, getValue, receipt, combatant) {
  if (!actor?.isOwner) throw new Error(localize("Permission"));
  const { state, check } = await queue(actor, async () => {
    const before = stateFor(actor);
    if (receipt && actor.getFlag(scope, "criticalBloodLoss")?.[receipt]) {
      await syncBloodLossCollapse(actor, before.unconscious);
      return { state: before };
    }
    const value = getValue(before.value);
    if (!validLoss(value)) throw new Error(localize("InvalidLoss"));
    const time = now();
    const limit = getBloodLossLimit(actor);
    const state = changeLoss(before, value, limit, time);
    const check = value > limit && !actor.statuses?.has("dead") && state.remainingTurns == null ?
      await checkConsciousness(actor, state, time) : null;
    const combat = combatant?.parent;
    if (check && combat?.started && combat.combatant?.id === combatant.id) {
      state.checkedOn = `${combat.id}:${combatant.id}:${combat.round}`;
    }
    await saveState(actor, before, state, receipt);
    return { state, check };
  });
  await reportCheck(actor, check, combatant);
  return { value: state.value, unconscious: state.unconscious };
}

export function setBloodLoss(actor, value, { combatant } = {}) {
  return editLoss(actor, () => value, null, combatant);
}

export function addCriticalBloodLoss(actor, value, receipt, combatant) {
  return editLoss(actor, current => current + value, receipt, combatant);
}

// DoomBC Core, p. 43. The current loss penalizes the d10 before either outcome is read.
export function resolveBleedingRoll(value, roll) {
  if (!validLoss(value) || !Number.isInteger(roll) || roll < 1 || roll > 10) throw new Error("Invalid bleeding roll");
  const adjusted = roll - value;
  return { roll, adjusted, died: adjusted <= 0, value: adjusted > 0 && adjusted <= 5 ? value + 1 : value };
}

export async function resumeBleedingDeath(actor, combatant) {
  const pending = stateFor(actor).pendingDeath;
  if (!pending) return;
  const target = combatant ?? game.combats?.get(pending.combatId)?.combatants.get(pending.combatantId);
  const result = pending.fatigueInstead ? await addCriticalFatigue(actor, 1, pending.key).then(() => ({ phase: "fatigue" })) :
    await recordDeath(actor, { key: pending.key, kind: "bleeding", combatant: target });
  await queue(actor, async () => {
    if (stateFor(actor).pendingDeath?.key === pending.key) await actor.update({ [`${statePath}.pendingDeath`]: null });
  });
  return result;
}

export async function finishBleedingTurn(combatant, { round, skipped = false } = {}) {
  const actor = combatant?.actor;
  if (!actor?.isOwner || skipped || !Number.isSafeInteger(round) || round < 1) return;
  if (stateFor(actor).pendingDeath) await resumeBleedingDeath(actor, combatant);
  if (isDeathPending(actor) || actor.statuses?.has("dead") || actor.statuses?.has("suspended") || getDivineProtection(actor)) return;
  const tick = `${combatant.parent.id}:${combatant.id}`;
  const result = await queue(actor, async () => {
    const before = stateFor(actor);
    const bleeding = actor.statuses?.has("bleeding");
    const limit = getBloodLossLimit(actor);
    if ((before.finishedTurns[tick] ?? 0) >= round || (!bleeding && before.value <= limit) || actor.statuses?.has("dead")) return null;
    const time = now();
    const loss = bleeding ? resolveBleedingRoll(before.value, (await new Roll("1d10").evaluate()).total) : null;
    const state = changeLoss(before, loss?.value ?? before.value, limit, time);
    state.finishedTurns = { ...before.finishedTurns, [tick]: round };
    let check = null;
    if (loss?.died) {
      state.pendingDeath = { key: `bleeding:${tick}:${round}`, combatId: combatant.parent.id, combatantId: combatant.id,
        fatigueInstead: Boolean(findTalent(actor, "letItFlow")) };
    }
    else if (state.value > limit) {
      if (state.remainingTurns != null && state.checkedOn !== `${tick}:${round}`) state.remainingTurns--;
      if (!state.remainingTurns) check = await checkConsciousness(actor, state, time);
    }
    await saveState(actor, before, state);
    return { check, loss, before: before.value, after: state.value };
  });
  if (!result) return;
  const { loss, check, before, after } = result;
  const lines = loss ? [format("TurnRoll", { ...loss, before, after })] : [];
  if (loss?.died) {
    const death = await resumeBleedingDeath(actor, combatant);
    lines.push(death?.phase === "pending" ? game.i18n.localize("DOOMBC.Death.Pending") :
      death?.phase === "fatigue" ? game.i18n.localize("DOOMBC.Death.LetItFlow") :
        death?.phase === "protected" ? game.i18n.localize("DOOMBC.Death.ProtectedHit") : localize("Died"));
    if (death?.phase === "pending") {
      await publishBleedingCard(actor, { title: format("Title", { name: combatant.name ?? actor.name }), lines, combatant,
        flags: { deathDecision: { actorUuid: actor.uuid, id: death.id } } });
      return result;
    }
  }
  await reportCheck(actor, check, combatant, lines);
  return result;
}

// Wake only from blood loss. The write of the original damage and the wake flag is shared.
export function writeUnabsorbedDamage(actor, apply, hasDamage) {
  return queue(actor, async () => {
    const { unconscious } = getBloodLoss(actor);
    const wake = hasDamage && unconscious;
    await apply(wake ? { [`${statePath}.unconscious`]: false } : {});
    if (wake || actor.effects?.some(effect => effect.getFlag(scope, "bloodLossCollapse"))) {
      await syncBloodLossCollapse(actor, !wake && unconscious);
    }
  });
}

export async function recoverBloodLossAt(worldTime) {
  if (!game.user.isActiveGM || !Number.isFinite(worldTime)) return;
  const activeBattles = Array.from(game.combats?.values() ?? []).filter(combat => combat.started && combat.active);
  const inCombat = new Set(activeBattles.flatMap(combat => Array.from(combat.combatants?.values() ?? [], entry => entry.actor)));
  for (const actor of getWorldStatusActors()) {
    const before = stateFor(actor);
    if (!before.value || actor.statuses?.has("dead")) continue;
    const limit = getBloodLossLimit(actor);
    const checkOutsideCombat = before.value > limit && !inCombat.has(actor);
    if (!(before.recoveryAt != null && before.recoveryAt <= worldTime) &&
        !(checkOutsideCombat && !before.unconscious && before.checkAt != null && before.checkAt <= worldTime)) continue;
    try {
      const lastCheck = await queue(actor, async () => {
        const current = stateFor(actor);
        let state = current;
        let last = null;
        while (state.value > 0) {
          const recoverAt = state.recoveryAt ?? Infinity;
          const checkAt = checkOutsideCombat && state.value > limit && !state.unconscious ? state.checkAt ?? Infinity : Infinity;
          if (Math.min(recoverAt, checkAt) > worldTime) break;
          if (recoverAt <= checkAt) {
            const until = Math.min(worldTime, checkAt);
            const recovered = Math.min(state.value, 1 + Math.floor((until - recoverAt) / recoverySeconds));
            state = changeLoss({ ...state, recoveryAt: recoverAt + recovered * recoverySeconds }, state.value - recovered, limit, recoverAt);
          } else {
            if (state === current) state = { ...current };
            last = await checkConsciousness(actor, state, checkAt);
            if (last?.manual && state.checkAt <= worldTime) state.checkAt = worldTime + checkSeconds;
          }
        }
        if (state !== current) await saveState(actor, current, state);
        return last;
      });
      await reportCheck(actor, lastCheck);
    } catch (error) {
      logger.warn("Unable to recover blood loss", error);
    }
  }
}
