import { getHitLocationLabel } from "./hit-locations.js";
import { damageTypes } from "./damage-profile.js";
import { canCauseExtremeDamage, rollAttackDamage } from "./damage.js";

const localize = key => game.i18n.localize(`DOOMBC.Damage.${key}`);
const format = (key, values) => game.i18n.format(`DOOMBC.Damage.${key}`, values);
const render = (name, data) => foundry.applications.handlebars.renderTemplate(`systems/doombc/templates/combat/${name}.hbs`, data);
const dialog = settings => foundry.applications.api.DialogV2.wait(settings);

async function chooseSubstitution({ choices, successes }) {
  const content = await render("damage-substitution", { successes,
    choices: choices.map(choice => ({ value: `${choice.hitIndex}:${choice.dieIndex}`, label: format("DieOption", {
      name: choice.name, location: getHitLocationLabel(choice.impact.calledLocation ?? choice.impact.location),
      hit: choice.hitIndex + 1, die: choice.dieIndex + 1, value: choice.value
    }) })) });
  const result = await dialog({
    window: { title: localize("Substitute") }, position: { width: 440 }, modal: true, content,
    buttons: [{ action: "confirm", label: localize("Resolve"), default: true,
      callback: (_event, button) => new FormData(button.form).get("die") }]
  });
  if (!result) return null;
  const [hitIndex, dieIndex] = result.split(":").map(Number);
  return { hitIndex, dieIndex };
}

export async function openDamageRoll(combatant, attack) {
  if (attack.recorded) return rollAttackDamage(combatant, attack.id);
  const profile = attack.damage ?? {};
  const content = await render("damage-roll", {
    formula: profile.formula, pen: profile.pen ?? 0, canExtreme: canCauseExtremeDamage(combatant.actor),
    mayChooseExtreme: game.user.isGM || canCauseExtremeDamage(combatant.actor),
    types: damageTypes.map(id => ({ id, selected: id === (profile.damageType ?? "I") }))
  });
  const options = await dialog({
    window: { title: localize("Roll") }, position: { width: 400 }, modal: true, content,
    buttons: [
      { action: "roll", label: localize("Roll"), default: true, callback: (_event, button) => {
        const data = new FormData(button.form);
        return { formula: data.get("formula"), modifier: Number(data.get("modifier")), pen: Number(data.get("pen")),
          damageType: data.get("damageType"), extreme: data.has("extreme") };
      } },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (options && options !== "cancel") await rollAttackDamage(combatant, attack.id, { ...options, substitute: chooseSubstitution });
}
