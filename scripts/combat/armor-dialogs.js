import { armorProperties, getArmorProfile, resolveHitProtection, setArmorProfile } from "./armor.js";
import { damageTypes, defaultDamageProfile, getWeaponDamageProfile } from "./damage-profile.js";
import { getHitLocationLabel, hitLocations } from "./hit-locations.js";

const localize = key => game.i18n.localize(`DOOMBC.Armor.${key}`);
const format = (key, values) => game.i18n.format(`DOOMBC.Armor.${key}`, values);
const render = (name, data) => foundry.applications.handlebars.renderTemplate(`systems/doombc/templates/combat/${name}.hbs`, data);
const dialog = settings => foundry.applications.api.DialogV2.wait(settings);

function damageFields(profile, options) {
  return render("penetration-fields", { ...profile, ...options,
    types: damageTypes.map(id => ({ id, selected: id === profile.damageType })) });
}

export function renderWeaponPenetration(weapon, profileKey) {
  return damageFields(getWeaponDamageProfile(weapon, profileKey) ?? defaultDamageProfile, { weaponProfile: true, ranged: profileKey === "shooting" });
}

export function readPenetrationFields(data) {
  return { pen: Number(data.get("pen")), damageType: data.get("damageType"), primitive: data.has("primitive"), razorSharp: data.has("razorSharp") };
}

export function readWeaponDamageFields(data) {
  const concussive = data.get("concussive");
  return { ...readPenetrationFields(data), formula: data.get("damageFormula")?.trim() || null,
    proven: Number(data.get("proven")), felling: Number(data.get("felling")),
    concussive: concussive == null || concussive === "" ? null : Number(concussive), shocking: data.has("shocking"),
    contained: data.has("contained"), accurate: data.has("accurate"), tearing: data.has("damageTearing") };
}

export async function openArmorProfile(actor) {
  const items = Array.from(actor.items ?? []).filter(item => item.type === "armor" && item.isOwner);
  if (!items.length) return;
  const content = await render("armor-profile", { items: items.map((item, index) => {
    const profile = getArmorProfile(item);
    return { id: item.id, name: item.name, inactive: index > 0, ...profile,
      locations: hitLocations.map(id => ({ id, label: getHitLocationLabel(id), ap: profile.points[id] })),
      properties: armorProperties.map(id => ({ id, label: localize(id), checked: profile.properties.includes(id) })) };
  }) });
  const choice = await dialog({
    window: { title: localize("Profile") }, position: { width: 430 }, modal: true, content,
    render: (_event, app) => {
      const select = app.element.querySelector("[name=armor]");
      select.addEventListener("change", () => {
        for (const profile of select.form.querySelectorAll("[data-doombc-armor-profile]")) {
          profile.hidden = profile.disabled = profile.dataset.doombcArmorProfile !== select.value;
        }
        app.setPosition({ height: "auto" });
      });
    },
    buttons: [
      { action: "save", label: game.i18n.localize("Save"), default: true, callback: (_event, button) => {
        const data = new FormData(button.form);
        const item = items.find(armor => armor.id === data.get("armor"));
        const profile = getArmorProfile(item);
        return { item, equipped: profile.locked ? profile.equipped : data.has("equipped"),
          points: Object.fromEntries(hitLocations.map(id => [id, Number(data.get(id))])), properties: data.getAll("property") };
      } },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (choice?.item) await setArmorProfile(choice.item, choice);
}

export async function openHitProtection(combatant, hit, impacts) {
  const actor = combatant.actor;
  const { damage = {}, type, area, attackSuccesses } = hit;
  const locations = impacts.length ? impacts : hitLocations.map(location => ({ location }));
  const content = await render("hit-protection", {
    impacts: locations.map((impact, index) => ({ index, label: getHitLocationLabel(impact.calledLocation ?? impact.location) })),
    penetrationFields: await damageFields({ ...defaultDamageProfile, ...damage })
  });
  await dialog({
    window: { title: localize("Protection") }, position: { width: 470 }, modal: true, content,
    render: (_event, app) => {
      const location = app.element.querySelector("[name=impact]");
      const form = location.form;
      const summary = form.querySelector("[data-doombc-protection-preview]");
      const result = form.querySelector("[data-doombc-protection-damage]");
      const update = () => {
        const data = new FormData(form);
        const impact = locations[Number(location.value)];
        const override = data.get("cover");
        const rawDamage = data.get("rawDamage");
        const cover = override === "" ? impact.targetCover : { armor: Number(override), armorAtLocation: Number(override), locations: [impact.location] };
        try {
          const protection = resolveHitProtection(actor, { ...impact, targetCover: cover }, {
            ...damage, ...readPenetrationFields(data), type, area, successes: attackSuccesses,
            blast: data.get("blast") || undefined, damage: rawDamage === "" ? undefined : Number(rawDamage)
          });
          summary.textContent = format("Summary", protection);
          result.textContent = protection.unabsorbed === undefined ? "" : `${format("DamageResult", protection)} ${localize(
            protection.armorBreached ? "Breached" : "NotBreached")}${protection.coverBreached ? ` ${localize("CoverBreached")}` : ""}`;
        } catch (error) {
          summary.textContent = error.message;
          result.textContent = "";
        }
      };
      form.addEventListener("input", update);
      form.addEventListener("change", update);
      update();
    },
    buttons: [{ action: "done", label: localize("Done"), default: true }]
  });
}
