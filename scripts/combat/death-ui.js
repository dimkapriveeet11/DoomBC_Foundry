import { closeDeathScene, endDeathProtection, getDeathChoices, recordDeath, releaseDeathStatus, resolveDeath } from "./death.js";
import { getDeathState, getDivineProtection } from "./death-state.js";

const localize = key => game.i18n.localize(`DOOMBC.Death.${key}`);
const format = (key, values) => game.i18n.format(`DOOMBC.Death.${key}`, values);

function testLine(key, test) {
  if (!test) return null;
  return format(key, { ...test, roll: test.roll ?? "—", result: localize(test.success ? "Passed" : "Failed") });
}

function getDialogData(actor) {
  const state = getDeathState(actor);
  const protection = getDivineProtection(actor);
  const lines = state ? [localize(state.phase), localize(state.cause.kind)] : [];
  if (state?.required && !state.appeal?.success && state.phase === "pending") lines.push(localize("Required"));
  if (state?.quote) lines.push(format("Quote", state.quote));
  if (state?.outcome) {
    lines.push(format(state.outcome.success ? "SavedCost" : "FailedCost", state.outcome));
    if (state.outcome.success && state.outcome.method === "protection" && state.outcome.infamy >= 50) lines.push(localize("SafeBase"));
  }
  lines.push(testLine("AppealResult", state?.appeal), testLine("MembraneResult", state?.membrane));
  if (protection) lines.push(localize(protection.asleep ? "Asleep" : "Restricted"));
  const choices = getDeathChoices(actor);
  if (game.user.isGM) {
    if (protection?.asleep) choices.push("endScene");
    if (protection) choices.push("endProtection");
    if (["dead", "suspended"].includes(state?.phase)) choices.push("release");
    if (!protection && (!state || ["released", "saved"].includes(state.phase))) {
      choices.push("manual", "burning", "suffocation");
    }
  }
  return { lines: lines.filter(Boolean), choices: choices.map(id => ({ id, label: localize(`Choice.${id}`) })),
    canAppeal: choices.includes("appeal") };
}

export async function openDeathDialog(actor, combatant) {
  if (!actor?.isOwner) return;
  while (true) {
    const state = getDeathState(actor);
    const data = getDialogData(actor);
    const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/death.hbs", data);
    const buttons = [];
    if (data.choices.length) buttons.push({
      action: "resolve", label: localize("Confirm"), default: true,
      callback: (_event, button) => ({
        method: button.form.elements.method.value, allyCanRevive: button.form.elements.allyCanRevive?.checked === true
      })
    });
    buttons.push({ action: "cancel", label: game.i18n.localize("Close") });
    const choice = await foundry.applications.api.DialogV2.wait({
      window: { title: format("Title", { name: actor.name }) }, content, buttons, modal: true,
      render: (_event, app) => {
        const method = app.element.querySelector("[name=method]");
        const ally = app.element.querySelector("[data-death-ally]");
        if (!method || !ally) return;
        const toggle = () => { ally.hidden = method.value !== "appeal"; };
        method.addEventListener("change", toggle);
        toggle();
      }
    });
    if (!choice?.method) return;
    if (choice.method === "endScene") await closeDeathScene(actor);
    else if (choice.method === "endProtection") await endDeathProtection(actor);
    else if (choice.method === "release") await releaseDeathStatus(actor);
    else if (["manual", "burning", "suffocation"].includes(choice.method)) {
      await recordDeath(actor, { kind: choice.method, combatant });
    } else await resolveDeath(actor, state.id, choice.method, choice);
  }
}

export function addDeathButton(container, actor, combatant, id = getDeathState(actor)?.id) {
  if (!actor?.isOwner || !id || getDeathState(actor)?.id !== id) return;
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.doombcDeathDecision = id;
  button.textContent = localize("Menu");
  button.addEventListener("click", async event => {
    event.stopPropagation();
    button.disabled = true;
    try { await openDeathDialog(actor, combatant); }
    catch (error) { ui.notifications.warn(error.message); }
    finally { button.disabled = false; }
  });
  container.append(button);
}

export function renderDeathDecision(message, element) {
  if (!message?.isContentVisible) return;
  const receipt = message.getFlag("doombc", "deathDecision");
  const card = element.querySelector("[data-doombc-bleeding-card]");
  if (!receipt || !card || card.querySelector("[data-doombc-death-decision]")) return;
  const actor = globalThis.fromUuidSync?.(receipt.actorUuid);
  if (actor?.documentName !== "Actor") return;
  addDeathButton(card, actor, undefined, receipt.id);
}

export function addActorDeathContext(directory, options) {
  const actorFor = li => directory.collection.get(li.dataset.entryId);
  options.push({ label: "DOOMBC.Death.Menu", icon: "fa-solid fa-skull",
    visible: li => actorFor(li)?.isOwner && (game.user.isGM || Boolean(getDeathState(actorFor(li)))),
    onClick: (_event, li) => openDeathDialog(actorFor(li)).catch(error => ui.notifications.warn(error.message)) });
}
