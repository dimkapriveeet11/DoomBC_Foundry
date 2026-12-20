import { renderCriticalOutcomes } from "./critical-ui.js";
import { openHealing } from "./healing-ui.js";
import { applyDamageWounds, getWounds, getWoundTargets, setWounds } from "./wounds.js";
import { logger } from "../core/logger.js";

const prefix = "DOOMBC.Wounds.";
const localize = key => game.i18n.localize(`${prefix}${key}`);
const format = (key, values) => game.i18n.format(`${prefix}${key}`, values);

export async function openWounds(actor) {
  const current = getWounds(actor);
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/wounds.hbs", current);
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: format("EditTitle", { name: actor.name }) }, position: { width: 470 }, modal: true, content,
    render: (_event, app) => {
      const pools = app.element.querySelector("[data-doombc-wound-pools]");
      const template = app.element.querySelector("[data-doombc-wound-pool-template]");
      const addPool = (pool = { name: "", value: 0 }) => {
        const row = template.firstElementChild.cloneNode(true);
        if (pool.id) row.dataset.poolId = pool.id;
        row.querySelector("[name=poolName]").value = pool.name;
        row.querySelector("[name=poolValue]").value = pool.value;
        pools.append(row);
      };
      for (const pool of current.pools) addPool(pool);
      app.element.querySelector("[data-doombc-add-pool]").addEventListener("click", () => {
        addPool();
        pools.lastElementChild.querySelector("[name=poolName]").focus();
        app.setPosition({ height: "auto" });
      });
      pools.addEventListener("click", event => {
        const button = event.target.closest("[data-doombc-pool-action]");
        if (!button) return;
        const row = button.closest("[data-doombc-wound-pool]");
        if (button.dataset.doombcPoolAction === "remove") row.remove();
        if (button.dataset.doombcPoolAction === "up" && row.previousElementSibling) pools.insertBefore(row, row.previousElementSibling);
        if (button.dataset.doombcPoolAction === "down" && row.nextElementSibling) pools.insertBefore(row.nextElementSibling, row);
        app.setPosition({ height: "auto" });
      });
    },
    buttons: [
      { action: "save", label: game.i18n.localize("Save"), default: true, callback: (_event, button) => ({
        value: button.form.elements.woundsValue.valueAsNumber,
        max: button.form.elements.woundsMax.valueAsNumber,
        pools: Array.from(button.form.querySelectorAll("[data-doombc-wound-pools] [data-doombc-wound-pool]")).map(row => ({
          id: row.dataset.poolId, name: row.querySelector("[name=poolName]").value,
          value: row.querySelector("[name=poolValue]").valueAsNumber
        }))
      }) },
      { action: "healing", label: game.i18n.localize("DOOMBC.Healing.Menu"), callback: () => "healing" },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (choice === "healing") await openHealing(actor);
  else if (choice && choice !== "cancel") await setWounds(actor, { ...choice, expected: current });
}

export function woundTrackerLabel(actor) {
  const state = getWounds(actor);
  return state.initialized ? format(state.ablative ? "TrackerWithAblative" : "Tracker", state) : localize("SetUp");
}

function showWoundApplication(row, message, target, result) {
  row.replaceChildren();
  const summary = document.createElement("p");
  summary.textContent = result.protected ? game.i18n.localize("DOOMBC.Death.ProtectedHit") : target.hasWoundDamage ? format("Applied", {
    name: target.name, before: result.before, after: result.after, ablativeSpent: result.ablativeBefore - result.ablativeAfter
  }) : target.name;
  row.append(summary);
  if (result.canceledHits?.length) {
    const note = document.createElement("p");
    note.textContent = game.i18n.localize("DOOMBC.Death.CanceledHit");
    row.append(note);
  }
  if (result.stun?.applied) {
    for (const { test, shockTest, turns, rounds, prone, manual } of result.stun.outcomes) {
      const details = [];
      if (test) details.push(format(test.roll == null ? "ConcussiveAutomatic" : "ConcussiveRoll", {
        target: test.target, roll: test.rolls?.join(" / ") ?? test.roll, failures: test.failures
      }));
      if (shockTest) details.push(format(shockTest.roll == null ? "ShockingAutomatic" : "ShockingRoll", shockTest));
      if (manual) details.push(localize("ConcussiveMissingToughness"));
      if (turns) details.push(game.i18n.format("DOOMBC.Damage.Stun", { turns }));
      if (rounds) details.push(format("StunRounds", { rounds }));
      if (prone) details.push(localize("KnockedProne"));
      const effects = document.createElement("p");
      effects.textContent = details.join(" ");
      row.append(effects);
    }
  }
  renderCriticalOutcomes(row, message, target, result);
}

export function renderWoundApplication(message, element) {
  const card = element.querySelector('.doombc-test-card[data-test-kind="damage"]');
  if (!card || card.querySelector("[data-doombc-wound-applications]")) return;
  const controls = document.createElement("div");
  controls.className = "doombc-test-card__section";
  controls.dataset.doombcWoundApplications = "";
  getWoundTargets(message).then(targets => {
    if (targets.length) card.append(controls);
    for (const target of targets) {
      const row = document.createElement("div");
      row.className = "doombc-test-card__part-outcome";
      controls.append(row);
      if (target.applied && (target.applied.protected || !target.hasStun || target.applied.stun?.applied)) {
        showWoundApplication(row, message, target, target.applied);
        continue;
      }
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.doombcApplyWounds = target.id;
      button.textContent = format(target.hasStun ? "ApplyWithStun" : target.hasWoundDamage ? "Apply" : "RecordExtreme", { name: target.name });
      row.append(button);
      button.addEventListener("click", async event => {
        event.stopPropagation();
        button.disabled = true;
        try {
          const result = await applyDamageWounds(message, target.id);
          showWoundApplication(row, message, target, result);
          for (const copy of document.querySelectorAll("[data-doombc-apply-wounds]")) {
            if (copy === button || copy.dataset.doombcWoundKey !== target.key) continue;
            showWoundApplication(copy.parentElement, message, target, result);
          }
        } catch (error) {
          ui.notifications.warn(error.message);
          button.disabled = false;
        }
      });
      button.dataset.doombcWoundKey = target.key;
    }
  }).catch(error => logger.warn("Unable to render wound controls", error));
}

export function refreshWoundTracker(actor, changes) {
  const affected = changes.system?.wounds || changes.flags?.doombc?.wounds || changes.flags?.doombc?.ablativeWounds ||
    Object.keys(changes).some(key => /^(?:system\.wounds|flags\.doombc\.(?:wounds|ablativeWounds))\b/.test(key));
  if (affected && ui.combat?.viewed?.combatants.some(combatant => combatant.actor === actor)) ui.combat.render();
}
