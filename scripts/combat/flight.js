import { getFlyerRating } from "../character/flyer.js";
import { getHovererRating } from "../character/wild-psyker.js";
import { metresPerUnit } from "./scene-scale.js";

export const flightBands = Object.freeze(["ground", "near", "low", "high"]);
const markerHeights = { ground: 0, near: 1, low: 6, high: 15 };
const transitionCosts = ["free", "half", "full"];

export function getFlightState(combatant) {
  const token = combatant?.token;
  const saved = token ? token.getFlag?.("doombc", "flight") : combatant?.getFlag?.("doombc", "actionEconomy")?.flight;
  if (saved && flightBands.indexOf(saved.band) > 0) return { ...saved };
  return { band: "ground", mode: "ground", surfaceElevation: token?.elevation ?? 0 };
}

// DoomBC Core, pp. 30 and 32. Default marker elevations can be adjusted to the scene.
export function getAltitudeTransitions(combatant) {
  const actor = combatant.actor;
  if (!actor?.items) return [];
  const ratings = { flyer: getFlyerRating(actor), hoverer: getHovererRating(actor) };
  const { band, mode, surfaceElevation } = getFlightState(combatant);
  const index = flightBands.indexOf(band);
  const ceiling = flightBands.indexOf(combatant.token?.parent?.getFlag?.("doombc", "maxFlightBand"));
  const maxIndex = ceiling >= 0 ? ceiling : flightBands.length - 1;
  const scale = metresPerUnit(combatant.token);
  const transitions = [];
  for (const next of [index - 1, index + 1]) {
    if (next < 0 || next >= flightBands.length || (next > index && next > maxIndex)) continue;
    const to = flightBands[next];
    const requiresFlyer = Math.max(index, next) >= flightBands.indexOf("low");
    const available = requiresFlyer ? ["flyer"] : ["flyer", "hoverer"];
    const modes = next === 0 && available.includes(mode) && ratings[mode] !== null ? [mode] : available;
    for (const flightMode of modes) {
      if (ratings[flightMode] === null) continue;
      transitions.push({
        to, mode: flightMode, cost: transitionCosts[Math.min(index, next)],
        elevation: surfaceElevation + markerHeights[to] / scale
      });
    }
  }
  return transitions;
}

export function getFlightAttackEffect(attacker, target, type) {
  const from = getFlightState(attacker).band;
  const to = getFlightState(target).band;
  if ((from === "high" || to === "high") && from !== to) return { error: "FlightHighTarget" };
  if ((from === "ground" || from === "near") && to === "low") {
    if (type === "melee") return { error: "FlightLowMelee" };
    if (type === "ranged") return { modifier: -10 };
  }
  return { modifier: 0 };
}

export function renderFlightSceneConfig(app, element) {
  const scene = app.document;
  const basics = element.querySelector('.tab[data-tab="basics"]');
  const name = "flags.doombc.maxFlightBand";
  if (!game.user.isGM || !scene?.isOwner || !basics || basics.querySelector(`[name="${name}"]`)) return;

  const group = document.createElement("div");
  group.className = "form-group";
  const select = document.createElement("select");
  select.id = `${app.id}-doombc-flight-band`;
  select.name = name;
  for (const band of [...flightBands].reverse()) {
    select.add(new Option(game.i18n.localize(`DOOMBC.CombatActions.FlightBand.${band}`), band));
  }
  select.value = scene.getFlag("doombc", "maxFlightBand") ?? "high";
  const label = document.createElement("label");
  label.htmlFor = select.id;
  label.textContent = game.i18n.localize("DOOMBC.CombatActions.FlightCeiling");
  const fields = document.createElement("div");
  fields.className = "form-fields";
  fields.append(select);
  const hint = document.createElement("p");
  hint.className = "hint";
  hint.textContent = game.i18n.localize("DOOMBC.CombatActions.FlightCeilingHint");
  group.append(label, fields, hint);
  basics.append(group);
}
