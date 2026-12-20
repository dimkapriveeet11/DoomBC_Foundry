import { getRecoveryDetails, getRecoveryState, recoveryModes, setRecoveryMode } from "./healing.js";
import {
  applyHealingTreatment, canTreatPatient, getDowntimeTreatmentTargets, getFirstAidTargets,
  getTreatmentApplication, startCombatFirstAid, treatWounds
} from "./healing-treatment.js";
import { getWounds } from "./wounds.js";

const localize = key => game.i18n.localize(`DOOMBC.Healing.${key}`);
const format = (key, values) => game.i18n.format(`DOOMBC.Healing.${key}`, values);

export async function openHealing(actor, combatant) {
  const targets = combatant ? getFirstAidTargets(combatant) : getDowntimeTreatmentTargets(actor);
  const patients = targets.map(target => ({
    id: target.id, name: target.name || target.actor?.name, aid: Boolean(combatant || canTreatPatient(target, "firstAid")),
    selected: target === (combatant ?? actor)
  }));
  const state = getRecoveryState(actor);
  const wounds = getWounds(actor);
  const details = getRecoveryDetails(actor, wounds, state);
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/healing.hbs", {
    patients, recovery: !combatant && wounds.initialized, care: state.care,
    wounds, injury: localize(details.injury), effectiveMode: localize(details.mode), hours: details.interval / 3600,
    modes: recoveryModes.map(id => ({ id, selected: id === state.mode, label: localize(id) })),
    combatant: Boolean(combatant)
  });
  const readTreatment = action => (_event, button) => ({
    action, patientId: button.form.elements.patient.value, modifier: button.form.elements.modifier.valueAsNumber || 0
  });
  const buttons = [];
  if (patients.some(patient => patient.aid)) buttons.push({
    action: "firstAid", label: localize("FirstAid"), default: Boolean(combatant), callback: readTreatment("firstAid")
  });
  if (!combatant && patients.length) buttons.push({ action: "care", label: localize("Care"), callback: readTreatment("care") });
  if (!combatant && wounds.initialized) buttons.push({ action: "save", label: game.i18n.localize("Save"),
    callback: (_event, button) => ({
      action: "save", mode: button.form.elements.mode.value, endCare: Boolean(button.form.elements.endCare?.checked)
    }) });
  if (!buttons.length) return;
  buttons.push({ action: "cancel", label: game.i18n.localize("Cancel") });
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: format("Title", { name: actor.name }) }, content, buttons, modal: true,
    render: (_event, app) => {
      const patient = app.element.querySelector("[name=patient]");
      const button = app.element.querySelector('[data-action="firstAid"]');
      if (!patient || !button) return;
      const update = () => { button.disabled = !patients.find(entry => entry.id === patient.value)?.aid; };
      patient.addEventListener("change", update);
      update();
    }
  });
  if (choice?.action === "save") await setRecoveryMode(actor, choice.mode, { endCare: choice.endCare });
  else if (choice?.patientId) {
    if (combatant) await startCombatFirstAid(combatant, choice.patientId, { modifier: choice.modifier });
    else await treatWounds(actor, targets.find(target => target.id === choice.patientId), { kind: choice.action, modifier: choice.modifier });
  }
}

export function addActorHealingContext(directory, options) {
  const actorFor = li => directory.collection.get(li.dataset.entryId);
  options.push({ label: "DOOMBC.Healing.Menu", icon: "fa-solid fa-kit-medical",
    visible: li => actorFor(li)?.isOwner,
    onClick: (_event, li) => openHealing(actorFor(li)).catch(error => ui.notifications.warn(error.message)) });
}

export function renderHealingTreatment(message, element) {
  const card = element.querySelector("[data-doombc-healing-card]");
  if (!card || card.querySelector("[data-doombc-apply-healing]")) return;
  const application = getTreatmentApplication(message);
  if (!application) return;
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.doombcApplyHealing = message.id;
  const update = ({ available, result }) => {
    button.disabled = !available;
    button.textContent = localize(result ? "Recorded" : available ? "Apply" : "TreatmentUnavailable");
  };
  update(application);
  card.append(button);
  button.addEventListener("click", async event => {
    event.stopPropagation();
    button.disabled = true;
    try { update({ result: await applyHealingTreatment(message) }); }
    catch (error) {
      update(getTreatmentApplication(message) ?? {});
      ui.notifications.warn(error.message);
    }
  });
}
