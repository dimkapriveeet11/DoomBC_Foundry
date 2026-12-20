import { logger } from "../core/logger.js";
import { getBasicTestDetails, rollPreparedBasicTest } from "../rules/basic-test.js";
import { combatActionLimits, getActionEconomy, getActionSpendError, requireActionSpend, updateActionEconomy } from "./action-economy.js";
import { publishBleedingCard } from "./bleeding.js";
import { getBleedingEffectIds, removeBleedingEffects } from "./status-effects.js";

const types = ["physical"];
const flag = "bleedingTreatment";
const localize = key => game.i18n.localize(`DOOMBC.Bleeding.${key}`);
const format = (key, values) => game.i18n.format(`DOOMBC.Bleeding.${key}`, values);
const unavailable = () => { throw new Error(localize("TreatmentUnavailable")); };

export function getBleedingTreatmentTargets(combatant) {
  const combat = combatant.parent;
  if (!combat?.started || combat.combatant?.id !== combatant.id || !combatant.actor || !combatant.isOwner ||
      getActionSpendError(combatant, "half", types)) return [];
  return Array.from(combat.combatants.values()).filter(target => target.visible !== false && target.actor &&
    target.actor.statuses?.has("bleeding") && !target.actor.statuses.has("dead") && getBleedingEffectIds(target.actor).length);
}

export function wasPatientActive(target) {
  const { round, actionPoints } = getActionEconomy(target);
  return round > 0 && actionPoints < combatActionLimits.actionPoints;
}

// DoomBC Core, p. 43. The GM can correct the activity default for actions outside the tracker.
export function getBleedingTreatmentModifier({ self = false, activePatient = false, tourniquet = false } = {}) {
  return (self || activePatient ? -30 : -10) + (tourniquet ? 40 : 0);
}

export async function treatBleeding(combatant, targetId, { tourniquet = false, activePatient, chat = true } = {}) {
  if (typeof tourniquet !== "boolean" || (activePatient != null && typeof activePatient !== "boolean") || typeof chat !== "boolean") unavailable();
  const combat = combatant.parent;
  const round = combat?.round;
  const cost = tourniquet ? "full" : "half";
  const [patient, test, effects] = await updateActionEconomy(combatant, async save => {
    requireActionSpend(combatant, cost, types);
    const target = getBleedingTreatmentTargets(combatant).find(entry => entry.id === targetId);
    if (!target || (!chat && !target.actor.isOwner)) unavailable();
    const ids = getBleedingEffectIds(target.actor);
    const self = target.actor === combatant.actor;
    const modifier = getBleedingTreatmentModifier({ self, tourniquet, activePatient: activePatient ?? wasPatientActive(target) });
    const details = getBasicTestDetails(combatant.actor, { skill: "medicae", modifiers: [modifier], combatant });
    const rolled = await rollPreparedBasicTest(details);
    if (combat.round !== round || !getBleedingTreatmentTargets(combatant).includes(target) ||
        !getBleedingEffectIds(target.actor).some(id => ids.includes(id))) unavailable();
    await save(requireActionSpend(combatant, cost, types));
    return [target, rolled, ids];
  });
  let removed = 0;
  if (test.success && patient.actor.isOwner) {
    try { removed = await removeBleedingEffects(patient.actor, effects); }
    catch (error) {
      if (!chat) throw error;
      logger.warn("Unable to apply bleeding treatment directly", error);
    }
  }
  const pending = test.success && getBleedingEffectIds(patient.actor).some(id => effects.includes(id));
  if (chat) {
    const lines = [format(test.success ? "TreatmentPassed" : "TreatmentFailed", { roll: test.roll ?? "—", target: test.target })];
    if (pending) lines.push(localize("ApplyHint"));
    else if (test.success) lines.push(localize("Stopped"));
    try {
      await publishBleedingCard(combatant.actor, { title: format("TreatmentTitle", { name: patient.name ?? patient.actor.name }), lines,
        combatant, hidden: combatant.hidden || patient.hidden, patient: patient.actor, flags: pending ? { [flag]: {
          combatId: combat.id, healerId: combatant.id, healerUuid: combatant.actor.uuid,
          patientId: patient.id, patientUuid: patient.actor.uuid, effects
        } } : {} });
    } catch (error) {
      logger.warn("Unable to publish bleeding treatment", error);
      if (pending) ui.notifications.warn(localize("PublishFailed"));
    }
  }
  return { ...test, targetId, removed, pending };
}

export function getBleedingTreatmentApplication(message) {
  if (!message?.isContentVisible || !message.author) return null;
  const treatment = message.getFlag("doombc", flag);
  if (!Array.isArray(treatment?.effects) || !treatment.effects.length || typeof treatment.healerUuid !== "string" ||
      typeof treatment.patientUuid !== "string") return null;
  const combat = game.combats.get(treatment.combatId);
  const healer = combat?.combatants.get(treatment.healerId)?.actor ?? globalThis.fromUuidSync?.(treatment.healerUuid);
  const patient = combat?.combatants.get(treatment.patientId)?.actor ?? globalThis.fromUuidSync?.(treatment.patientUuid);
  if (healer?.documentName !== "Actor" || healer.uuid !== treatment.healerUuid || !healer.testUserPermission(message.author, "OWNER") ||
      patient?.documentName !== "Actor" || !patient.isOwner || patient.uuid !== treatment.patientUuid) return null;
  return { actor: patient, ids: getBleedingEffectIds(patient).filter(id => treatment.effects.includes(id)) };
}

export function applyBleedingTreatment(message) {
  const application = getBleedingTreatmentApplication(message);
  if (!application) unavailable();
  return removeBleedingEffects(application.actor, application.ids);
}
