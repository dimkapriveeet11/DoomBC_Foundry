import { getCriticalOutcomes, resolveCriticalEffect } from "./critical-effects.js";
import { getHitLocationLabel } from "./hit-locations.js";
import { addDeathButton } from "./death-ui.js";

const prefix = "DOOMBC.Critical.";
const localize = key => game.i18n.localize(`${prefix}${key}`);
const format = (key, values) => game.i18n.format(`${prefix}${key}`, values);

function renderEffects(detail, effects) {
  const list = document.createElement("ul");
  for (const effect of effects) {
    const item = document.createElement("li");
    const rounds = effect.duration ?? effect.rounds;
    const status = effect.id && game.i18n.localize(`DOOMBC.Status.${effect.id}`);
    item.textContent = effect.fatigue != null ? format("Fatigue", { amount: effect.fatigue }) :
      effect.bloodLoss != null ? format("BloodLoss", { amount: effect.bloodLoss }) :
        rounds == null ? status : format("Rounds", { status, rounds });
    list.append(item);
  }
  detail.append(list);
}

function renderResult(container, resolution, automatic, target) {
  container.replaceChildren();
  const text = document.createElement("p");
  const labels = { manual: "ManualRecorded", fatal: "FatalRecorded", scheduled: "FatalScheduled", protected: "Protected" };
  text.textContent = localize(labels[resolution.mode] ?? "Applied");
  container.append(text);
  if (resolution.fatalTest) {
    const { roll, target, success } = resolution.fatalTest;
    const test = document.createElement("p");
    test.textContent = format(success ? "FatalTestPassed" : "FatalTestFailed", { roll: roll ?? "—", target });
    container.append(test);
  }
  if (resolution.deathId) addDeathButton(container, target.actor, target.combatant, resolution.deathId);
  if (resolution.mode === "applied") {
    const { statuses, fatigue, bloodLoss } = resolution.plan;
    renderEffects(container, [...statuses, ...(fatigue ? [{ fatigue }] : []), ...(bloodLoss ? [{ bloodLoss }] : [])]);
  } else if (automatic.length) {
    renderEffects(container, automatic);
  }
}

function renderOutcome(row, message, target, outcome) {
  const detail = document.createElement("details");
  detail.dataset.doombcCriticalOutcome = outcome.source;
  const title = document.createElement("summary");
  title.textContent = format(outcome.source === "extreme" ? "Extreme" : "Wounds", {
    level: outcome.level, location: getHitLocationLabel(outcome.location), damageType: outcome.damageType
  });
  detail.append(title);
  const note = /^ru(?:-|$)/.test(game.i18n.lang) ? outcome.ru : outcome.en;
  if (note) {
    const text = document.createElement("p");
    text.textContent = note;
    detail.append(text);
  }
  const controls = document.createElement("div");
  controls.dataset.doombcCriticalResolution = outcome.key;
  detail.append(controls);
  row.append(detail);

  if (outcome.resolution?.mode) {
    renderResult(controls, outcome.resolution, outcome.automatic, target);
    return;
  }
  if (outcome.automatic.length) renderEffects(controls, outcome.automatic);
  const actions = document.createElement("div");
  actions.className = "flexcol";
  controls.append(actions);
  for (const manual of outcome.automatic.length || outcome.fatal ? [false, true] : [true]) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.doombcResolveCritical = manual ? "manual" : "automatic";
    button.textContent = localize(manual ? "MarkManual" : outcome.fatal ? "ResolveFatal" : "Apply");
    actions.append(button);
    button.addEventListener("click", async event => {
      event.stopPropagation();
      const buttons = Array.from(actions.querySelectorAll("button"));
      for (const entry of buttons) entry.disabled = true;
      try {
        const result = await resolveCriticalEffect(message, target.id, outcome.key, { manual });
        for (const copy of document.querySelectorAll("[data-doombc-critical-resolution]")) {
          if (copy.dataset.doombcCriticalResolution === outcome.key) renderResult(copy, result, outcome.automatic, target);
        }
      } catch (error) {
        ui.notifications.warn(error.message);
        for (const entry of buttons) entry.disabled = false;
      }
    });
  }
}

export function renderCriticalOutcomes(row, message, target, result) {
  for (const outcome of getCriticalOutcomes(target, result)) renderOutcome(row, message, target, outcome);
}
