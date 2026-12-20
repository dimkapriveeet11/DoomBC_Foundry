import { getDashCover } from "./action-economy.js";
import { footprintTouchesRegion, regionInLineOfFire } from "./cover-geometry.js";
import { getTokenFootprint } from "./token-base.js";
import { hitLocations } from "./hit-locations.js";

const armorKey = "coverArmor";
const locationsKey = "coverLocations";
const prefix = "DOOMBC.CombatActions.";
const coverPrefix = "DOOMBC.Cover.";
const wearUpdates = new WeakMap();
export const coverLocations = hitLocations;

export function listCoverAt(token, position) {
  const covers = [];
  const footprint = token ? getTokenFootprint(token, undefined, position) : null;
  for (const region of token?.parent?.regions ?? []) {
    const armor = region.getFlag("doombc", armorKey);
    if (!Number.isSafeInteger(armor) || armor <= 0) continue;
    if (footprintTouchesRegion(token, position, footprint, region)) covers.push({ id: region.id, name: region.name, armor });
  }
  return covers.sort((first, second) => second.armor - first.armor);
}

export function getCoverAt(token, position) {
  return listCoverAt(token, position)[0] ?? null;
}

export function getCoveredLocations(token, coverId) {
  const saved = token?.getFlag?.("doombc", locationsKey)?.[coverId];
  return Array.isArray(saved) ? coverLocations.filter(location => saved.includes(location)) : [];
}

// DoomBC Core, p. 36. Apply armor only to a protected hit location.
export function getCoverArmor(cover, location, blast) {
  if (!cover?.locations?.includes(location)) return 0;
  const multiplier = { standard: 2, explosive: 3, fragmentation: 4 };
  return cover.armor * (Object.hasOwn(multiplier, blast) ? multiplier[blast] : 1);
}

export function getAttackCover(target, source, { location } = {}) {
  const token = target?.token;
  const dash = target ? getDashCover(target) : null;
  let covers;
  if (dash) covers = [dash];
  else {
    if (!token?.parent || token.parent !== source?.parent || token === source) return null;
    const from = source.getCenterPoint();
    const to = token.getCenterPoint();
    covers = listCoverAt(token).filter(cover => {
      const region = token.parent.regions.get(cover.id);
      return region?.segmentizeMovementPath && regionInLineOfFire(region, from, to);
    });
  }

  const needed = coverLocations.includes(location);
  const available = covers.map(cover => {
    const locations = getCoveredLocations(token, cover.id);
    const result = { ...cover, ...(locations.length && { locations }) };
    return needed ? { ...result, armorAtLocation: getCoverArmor(result, location) } : result;
  });
  if (needed) available.sort((first, second) => second.armorAtLocation - first.armorAtLocation);
  return available[0] ?? null;
}

function coverChoices(token) {
  const dash = token.combatant && getDashCover(token.combatant);
  return dash ? [dash] : listCoverAt(token);
}

export async function setCoveredLocations(token, coverId, locations) {
  if (!token?.isOwner) throw new Error(game.i18n.localize(`${coverPrefix}Permission`));
  if (!Array.isArray(locations) || locations.some(location => !coverLocations.includes(location)) ||
      !coverChoices(token).some(cover => cover.id === coverId)) {
    throw new Error(game.i18n.localize(`${coverPrefix}Unavailable`));
  }
  const selected = coverLocations.filter(location => locations.includes(location));
  await token.update({ [`flags.doombc.${locationsKey}.${coverId}`]: selected });
  return selected;
}

export function damageCover(region, amount = 1) {
  if (!game.user.isActiveGM || !region?.isOwner) throw new Error(game.i18n.localize(`${coverPrefix}Permission`));
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error(game.i18n.localize(`${coverPrefix}InvalidWear`));
  const previous = wearUpdates.get(region) ?? Promise.resolve();
  const update = previous.catch(() => {}).then(async () => {
    const armor = region.getFlag("doombc", armorKey);
    if (!Number.isSafeInteger(armor) || armor < 0) throw new Error(game.i18n.localize(`${coverPrefix}Unavailable`));
    const remaining = Math.max(0, armor - amount);
    if (remaining !== armor) await region.setFlag("doombc", armorKey, remaining);
    return remaining;
  });
  wearUpdates.set(region, update);
  return update;
}

export function renderCoverRegionConfig(app, element) {
  const region = app.document;
  const appearance = element.querySelector('.tab[data-tab="appearance"]');
  const name = `flags.doombc.${armorKey}`;
  if (!game.user.isGM || !region?.isOwner || !appearance || appearance.querySelector(`[name="${name}"]`)) return;

  const group = document.createElement("div");
  group.className = "form-group";
  const input = document.createElement("input");
  input.type = "number";
  input.min = "0";
  input.step = "1";
  input.id = `${app.id}-doombc-cover-armor`;
  input.name = name;
  input.dataset.dtype = "Number";
  input.value = region.getFlag("doombc", armorKey) ?? "";
  const label = document.createElement("label");
  label.htmlFor = input.id;
  label.textContent = game.i18n.localize(`${prefix}CoverArmor`);
  const fields = document.createElement("div");
  fields.className = "form-fields";
  fields.append(input);
  if (game.user.isActiveGM && region.id && Number.isSafeInteger(region.getFlag("doombc", armorKey))) {
    const hit = document.createElement("button");
    hit.type = "button";
    hit.dataset.doombcCoverHit = "";
    hit.textContent = game.i18n.localize(`${coverPrefix}PenetratingHit`);
    hit.disabled = Number(input.value) <= 0;
    hit.addEventListener("click", async event => {
      event.stopPropagation();
      hit.disabled = true;
      try {
        input.value = await damageCover(region);
      } catch (error) {
        ui.notifications.warn(error.message);
      } finally {
        hit.disabled = Number(input.value) <= 0;
      }
    });
    fields.append(hit);
  }
  const hint = document.createElement("p");
  hint.className = "hint";
  hint.textContent = game.i18n.localize(`${prefix}CoverArmorHint`);
  group.append(label, fields, hint);
  appearance.append(group);
}

export function refreshCoverTracker(document) {
  const combat = ui.combat?.viewed;
  if (combat?.started && combat.combatants.some(combatant => combatant.token?.parent === document.parent)) ui.combat.render();
}

async function chooseCoveredLocations(token) {
  const covers = coverChoices(token);
  if (!covers.length) throw new Error(game.i18n.localize(`${coverPrefix}Unavailable`));
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/cover-dialog.hbs", {
    covers, locations: coverLocations.map(id => ({ id, label: game.i18n.localize(`${coverPrefix}Location.${id}`) }))
  });
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize(`${coverPrefix}ChooseLocations`) }, position: { width: 400 }, modal: true, content,
    render: (_event, dialog) => {
      const select = dialog.element.querySelector('[name="region"]');
      const fields = [...select.form.querySelectorAll('[name="location"]')];
      const update = () => {
        const selected = getCoveredLocations(token, select.value);
        for (const field of fields) field.checked = selected.includes(field.value);
      };
      select.addEventListener("change", update);
      update();
    },
    buttons: [
      { action: "save", label: game.i18n.localize("Save"), default: true,
        callback: (_event, button) => {
          const form = new FormData(button.form);
          return { region: form.get("region"), locations: form.getAll("location") };
        } },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (choice && choice !== "cancel") await setCoveredLocations(token, choice.region, choice.locations);
}

export function renderCoverHUD(app, element) {
  const token = app.document;
  const column = element.querySelector(".col.right");
  if (!token?.isOwner || !column || column.querySelector("[data-doombc-cover]") || !coverChoices(token).length) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "control-icon";
  button.dataset.doombcCover = "";
  button.dataset.tooltip = "";
  button.setAttribute("aria-label", game.i18n.localize(`${coverPrefix}ChooseLocations`));
  const icon = document.createElement("i");
  icon.className = "fa-solid fa-shield-halved";
  icon.setAttribute("aria-hidden", "true");
  button.append(icon);
  button.addEventListener("click", async event => {
    event.stopPropagation();
    button.disabled = true;
    try {
      await chooseCoveredLocations(token);
    } catch (error) {
      ui.notifications.warn(error.message);
    } finally {
      button.disabled = false;
    }
  });
  column.append(button);
}
