import { combatStatuses, getFatigue } from "./status-rules.js";
import { getCombatStatuses, getFatigueLimits, setCombatStatus, setFatigue } from "./status-effects.js";
import { getBloodLoss, getBloodLossLimit } from "./bleeding-state.js";
import { setBloodLoss } from "./bleeding.js";
import { getDeathState } from "./death-state.js";
import { openDeathDialog } from "./death-ui.js";

const prefix = "DOOMBC.Status.";
const localize = key => game.i18n.localize(`${prefix}${key}`);

export function getStatusLabel(actor) {
  const entries = getCombatStatuses(actor).map(({ id, timing }) =>
    `${localize(id)}${timing ? ` (${timing.remaining})` : ""}`);
  const { value } = getFatigue(actor);
  if (value) entries.push(game.i18n.format(`${prefix}FatigueAmount`, { value }));
  const bloodLoss = getBloodLoss(actor).value;
  if (bloodLoss) entries.push(game.i18n.format("DOOMBC.Bleeding.Amount", { value: bloodLoss }));
  return entries.join(", ") || localize("Title");
}

export async function openCombatStatuses(combatant) {
  const actor = combatant.actor;
  const { value } = getFatigue(actor);
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/statuses.hbs", {
    fatigue: value, threshold: getFatigueLimits(actor).threshold,
    bloodLoss: getBloodLoss(actor).value, bloodLossLimit: getBloodLossLimit(actor),
    statuses: Object.keys(combatStatuses).filter(id => !["dying", "divineProtection", "suspended"].includes(id))
      .map(id => ({ id, name: localize(id), active: actor.statuses?.has(id) }))
  });
  const read = action => (_event, button) => {
    const data = new FormData(button.form);
    const unit = data.get("unit") || undefined;
    return { action, id: data.get("status"), unit, duration: unit ? Number(data.get("duration")) : undefined,
      fatigue: button.form.elements.fatigue.valueAsNumber,
      bloodLoss: button.form.elements.bloodLoss.valueAsNumber };
  };
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.format(`${prefix}ActorTitle`, { name: actor.name }) }, position: { width: 490 }, modal: true, content,
    render: (_event, app) => {
      const unit = app.element.querySelector("[name=unit]");
      const toggleDuration = () => { unit.form.elements.duration.disabled = !unit.value; };
      unit.addEventListener("change", toggleDuration);
      toggleDuration();
    },
    buttons: [
      { action: "apply", label: localize("Apply"), default: true, callback: read("apply") },
      { action: "remove", label: localize("Remove"), callback: read("remove") },
      { action: "fatigue", label: localize("SaveFatigue"), callback: read("fatigue") },
      { action: "bloodLoss", label: game.i18n.localize("DOOMBC.Bleeding.Save"), callback: read("bloodLoss") },
      ...(game.user.isGM || getDeathState(actor) ? [{ action: "death", label: game.i18n.localize("DOOMBC.Death.Menu"),
        callback: () => ({ action: "death" }) }] : []),
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (choice?.action === "apply") await setCombatStatus(combatant, choice.id, choice);
  if (choice?.action === "remove") await setCombatStatus(combatant, choice.id, { active: false });
  if (choice?.action === "fatigue") await setFatigue(actor, choice.fatigue);
  if (choice?.action === "bloodLoss") await setBloodLoss(actor, choice.bloodLoss, { combatant });
  if (choice?.action === "death") await openDeathDialog(actor, combatant);
}

export function refreshStatusTracker(actor) {
  if (ui.combat?.viewed?.combatants.some(combatant => combatant.actor === actor)) ui.combat.render();
}
