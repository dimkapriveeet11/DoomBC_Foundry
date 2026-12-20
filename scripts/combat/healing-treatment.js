import { getCharacteristicValue } from "../character/talent-prerequisites.js";
import { getUnnaturalCharacteristicRating } from "../character/traits.js";
import { logger } from "../core/logger.js";
import { rollBasicTest } from "../rules/basic-test.js";
import { getActionSpendError } from "./action-economy.js";
import { isDeathPending } from "./death-state.js";
import { getInjuryLevel, getRecoveryState, recoveryPath } from "./healing.js";
import { canStartOngoingAction, getOngoingAction, recordOngoingActionTest, startOngoingAction } from "./ongoing-actions.js";
import { getStatusActionError } from "./status-rules.js";
import { getFirstAidState, getWounds, updateWoundActor, writeRecoveredWounds } from "./wounds.js";

const scope = "doombc";
const flag = "healingTreatment";
const receiptFlag = "healingApplications";
const types = ["physical"];
const firstAidModifiers = { light: 10, heavy: 0, critical: -10 };
const localize = key => game.i18n.localize(`DOOMBC.Healing.${key}`);
const format = (key, values) => game.i18n.format(`DOOMBC.Healing.${key}`, values);
const unavailable = () => { throw new Error(localize("TreatmentUnavailable")); };

function isInCombat(actor) {
  return Array.from(game.combats?.values() ?? []).some(combat => combat.started && combat.active &&
    Array.from(combat.combatants.values()).some(combatant => combatant.actor === actor));
}

export function canTreatPatient(patient, kind) {
  if (!patient || isDeathPending(patient) || patient.statuses?.has("dead")) return false;
  const wounds = getWounds(patient);
  return wounds.initialized && wounds.value < wounds.max && (kind === "care" || getFirstAidState(patient, wounds).damage > 0);
}

export function getDowntimeTreatmentTargets(healer) {
  if (!healer?.isOwner || isInCombat(healer) || getStatusActionError(healer, types)) return [];
  return Array.from(game.actors).filter(patient => patient.visible !== false && !isInCombat(patient) && canTreatPatient(patient, "care"));
}

function getHealerBonus(actor) {
  return Math.max(0, Math.floor((getCharacteristicValue(actor, "intelligence") ?? 0) / 10)) +
    getUnnaturalCharacteristicRating(actor, "unnaturalIntelligence");
}

async function rollTreatment(healer, patient, request) {
  return updateWoundActor(patient, async () => {
    const previous = patient.getFlag(scope, receiptFlag)?.[request.id];
    if (previous) return { result: previous, repeated: true };
    const { value, max } = getWounds(patient);
    if (!canTreatPatient(patient, request.kind)) unavailable();
    const injury = getInjuryLevel(patient, value, max);
    const firstAid = getFirstAidState(patient);
    const isAid = request.kind === "firstAid";
    if (isAid && request.version !== firstAid.version) unavailable();
    const modifier = isAid ? firstAidModifiers[injury] : injury === "critical" ? -10 : 0;
    const { roll, target, success } = await rollBasicTest(healer, { skill: "medicae", modifiers: [modifier, request.modifier] });
    const healing = injury === "light" ? getHealerBonus(healer) : injury === "heavy" ? 2 : 1;
    const restored = isAid && success ? Math.min(max - value, firstAid.damage, healing) : 0;
    const result = { kind: request.kind, injury, roll, target, success, before: value, after: value + restored, restored };
    const changes = { [`flags.doombc.${receiptFlag}.${request.id}`]: result };
    if (isAid) {
      changes["flags.doombc.firstAid"] = { damage: 0, version: firstAid.version + 1 };
    } else if (success && !getRecoveryState(patient).care) {
      changes[`${recoveryPath}.care`] = true;
      changes[`${recoveryPath}.since`] = game.time.worldTime;
    }
    if (restored) await writeRecoveredWounds(patient, result.after, changes);
    else await patient.update(changes);
    return { result, repeated: false };
  });
}

function treatmentLines(result) {
  const lines = [format(result.success ? "Passed" : "Failed", { ...result, roll: result.roll ?? "—" })];
  if (result.kind === "firstAid" && result.success) lines.push(format("Restored", result));
  if (result.kind === "care" && result.success) lines.push(localize("CareStarted"));
  return lines;
}

async function publishTreatment(healer, patient, request, { result, hidden } = {}) {
  const { documentClass: Message } = CONFIG.ChatMessage;
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/chat/healing.hbs", {
    title: format(request.kind === "firstAid" ? "AidTitle" : "CareTitle", { name: patient.name }),
    lines: result ? treatmentLines(result) : [localize("Pending")]
  });
  const whisper = hidden ? Array.from(game.users).filter(user => user.isGM ||
    healer.testUserPermission(user, "OWNER") || patient.testUserPermission(user, "OWNER")).map(user => user.id) : [];
  return Message.create({ content, speaker: Message.getSpeaker({ actor: healer }), ...(whisper.length && { whisper }),
    ...(result ? {} : { flags: { doombc: { [flag]: request } } }) });
}

function prepareTreatment(healer, patient, kind, modifier, id = foundry.utils.randomID()) {
  if (!healer?.isOwner || !patient || !["firstAid", "care"].includes(kind) || !Number.isSafeInteger(modifier) ||
      getStatusActionError(healer, types) || !canTreatPatient(patient, kind)) unavailable();
  return { id, kind, modifier, healerUuid: healer.uuid, patientUuid: patient.uuid,
    ...(kind === "firstAid" && { version: getFirstAidState(patient).version }) };
}

async function administer(healer, patient, request, { chat, hidden }) {
  if (!patient.isOwner) {
    if (!chat) unavailable();
    const posted = game.messages.find(message => message.getFlag(scope, flag)?.id === request.id);
    if (!posted) {
      if (!canTreatPatient(patient, request.kind) ||
          (request.kind === "firstAid" && request.version !== getFirstAidState(patient).version)) unavailable();
      await publishTreatment(healer, patient, request, { hidden });
    }
    return { pending: true };
  }
  const { result, repeated } = await rollTreatment(healer, patient, request);
  if (chat && !repeated) await publishTreatment(healer, patient, request, { result, hidden })
    .catch(error => logger.warn("Unable to publish DoomBC healing result", error));
  return result;
}

export function treatWounds(healer, patient, { kind = "firstAid", modifier = 0, chat = true } = {}) {
  if (typeof chat !== "boolean" || isInCombat(healer) || isInCombat(patient)) unavailable();
  const request = prepareTreatment(healer, patient, kind, modifier);
  return administer(healer, patient, request, { chat, hidden: true });
}

export function getFirstAidTargets(combatant) {
  const combat = combatant.parent;
  if (!combatant.actor || !canStartOngoingAction(combatant) || getActionSpendError(combatant, "full", types)) return [];
  return Array.from(combat.combatants.values()).filter(target => target.visible !== false && canTreatPatient(target.actor, "firstAid"));
}

export function startCombatFirstAid(combatant, targetId, { modifier = 0 } = {}) {
  const target = getFirstAidTargets(combatant).find(entry => entry.id === targetId);
  if (!target) unavailable();
  const request = prepareTreatment(combatant.actor, target.actor, "firstAid", modifier);
  return startOngoingAction(combatant, {
    kind: "long", name: format("AidTitle", { name: target.name || target.actor.name }), turns: 5, requiresTest: true, types,
    treatment: { ...request, targetId }
  });
}

export function finishCombatFirstAid(combatant, id) {
  const action = getOngoingAction(combatant);
  if (!action?.treatment || action.id !== id) unavailable();
  return recordOngoingActionTest(combatant, id, { resolveTreatment: async request => {
    const target = combatant.parent.combatants.get(request.targetId);
    if (target?.actor?.uuid !== request.patientUuid || getStatusActionError(combatant.actor, types)) unavailable();
    await administer(combatant.actor, target.actor, request, { chat: true, hidden: combatant.hidden || target.hidden });
  } });
}

export function getTreatmentApplication(message) {
  if (!message?.isContentVisible || !message.author) return null;
  const request = message.getFlag(scope, flag);
  if (!/^[\w-]{1,80}$/.test(request?.id ?? "") || !["firstAid", "care"].includes(request.kind) ||
      !Number.isSafeInteger(request.modifier) || typeof request.healerUuid !== "string" ||
      typeof request.patientUuid !== "string" || (request.kind === "firstAid" && !Number.isSafeInteger(request.version))) return null;
  const healer = globalThis.fromUuidSync?.(request.healerUuid);
  const patient = globalThis.fromUuidSync?.(request.patientUuid);
  if (healer?.documentName !== "Actor" || !healer.testUserPermission(message.author, "OWNER") ||
      patient?.documentName !== "Actor" || !patient.isOwner) return null;
  const result = patient.getFlag(scope, receiptFlag)?.[request.id];
  const available = Boolean(!result && canTreatPatient(patient, request.kind) &&
    (request.kind !== "firstAid" || request.version === getFirstAidState(patient).version));
  return { request, healer, patient, result, available };
}

export async function applyHealingTreatment(message) {
  const application = getTreatmentApplication(message);
  if (!application) unavailable();
  const { request, healer, patient } = application;
  const { result, repeated } = await rollTreatment(healer, patient, request);
  if (!repeated) await publishTreatment(healer, patient, request, { result, hidden: message.whisper?.length > 0 || message.blind })
    .catch(error => logger.warn("Unable to publish DoomBC healing result", error));
  return result;
}
