import { applyBleedingTreatment, getBleedingTreatmentApplication, getBleedingTreatmentTargets, treatBleeding,
  wasPatientActive } from "./bleeding-treatment.js";

const localize = key => game.i18n.localize(`DOOMBC.Bleeding.${key}`);

export async function openBleedingTreatment(combatant) {
  const targets = getBleedingTreatmentTargets(combatant);
  if (!targets.length) return;
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/bleeding-treatment.hbs", {
    targets: targets.map(entry => ({ id: entry.id, name: entry.name ?? entry.actor.name, selected: entry === combatant }))
  });
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: localize("Treat") }, modal: true, content,
    render: (_event, app) => {
      const target = app.element.querySelector("[name=patient]");
      const active = app.element.querySelector("[name=activePatient]");
      const update = () => {
        const patient = targets.find(entry => entry.id === target.value);
        const self = patient.actor === combatant.actor;
        active.checked = self || wasPatientActive(patient);
        active.disabled = self;
      };
      target.addEventListener("change", update);
      update();
    },
    buttons: [
      { action: "treat", label: localize("Treat"), default: true, callback: (_event, button) => ({
        targetId: button.form.elements.patient.value, activePatient: button.form.elements.activePatient.checked,
        tourniquet: button.form.elements.tourniquet.checked
      }) },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (choice?.targetId) await treatBleeding(combatant, choice.targetId, choice);
}

export function renderBleedingTreatment(message, element) {
  const card = element.querySelector("[data-doombc-bleeding-card]");
  if (!card || card.querySelector("[data-doombc-apply-bleeding-treatment]")) return;
  const application = getBleedingTreatmentApplication(message);
  if (!application) return;
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.doombcApplyBleedingTreatment = message.id;
  button.textContent = localize(application.ids.length ? "ApplyTreatment" : "TreatmentRecorded");
  button.disabled = !application.ids.length;
  card.append(button);
  button.addEventListener("click", async event => {
    event.stopPropagation();
    button.disabled = true;
    try {
      await applyBleedingTreatment(message);
      for (const copy of document.querySelectorAll("[data-doombc-apply-bleeding-treatment]")) {
        if (copy.dataset.doombcApplyBleedingTreatment !== message.id) continue;
        copy.disabled = true;
        copy.textContent = localize("TreatmentRecorded");
      }
    } catch (error) {
      button.disabled = false;
      ui.notifications.warn(error.message);
    }
  });
}
