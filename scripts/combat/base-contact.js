import { getFlightState } from "./flight.js";
import { getFootprintGap, getTokenFootprint, usesGridBaseContact } from "./token-base.js";

const prefix = "DOOMBC.TokenBase.";
// Foundry stores token positions in whole pixels, so a rounded diagonal may miss by less than a pixel.
const contactTolerance = 1;
const elevationTolerance = 0.000001;
const tokenVisibility = new WeakMap();

function getContactShape(token, useGrid) {
  const footprint = getTokenFootprint(token, useGrid);
  if (!footprint) return null;
  const flight = getFlightState({ token });
  const nearGround = flight.band === "near";
  const band = nearGround ? "ground" : flight.band;
  const elevation = (nearGround ? flight.surfaceElevation ?? token.elevation : token.elevation) ?? 0;
  return { ...footprint, band, elevation };
}

function checkContact(first, second, useGrid) {
  if (!first || !second || (!first.base && !second.base) || first.band !== second.band ||
      Math.abs(first.elevation - second.elevation) > elevationTolerance) return false;
  if (useGrid) {
    const width = Math.min(first.bounds.right, second.bounds.right) - Math.max(first.bounds.left, second.bounds.left);
    const height = Math.min(first.bounds.bottom, second.bounds.bottom) - Math.max(first.bounds.top, second.bounds.top);
    return width >= 0 && height >= 0 && (width > 0 || height > 0);
  }
  return getFootprintGap(first, second) <= contactTolerance;
}

// DoomBC Core, pp. 30–31. Touching a single grid corner is insufficient.
export function areBasesInContact(token, other) {
  if (!token?.parent || token.parent !== other?.parent || token === other || token.level !== other.level) return false;
  const useGrid = usesGridBaseContact(token.parent);
  return checkContact(getContactShape(token, useGrid), getContactShape(other, useGrid), useGrid);
}

export function tokenAtPosition(token, position) {
  return {
    ...position, parent: token.parent, actor: token.actor, rotation: position.rotation ?? token.rotation,
    getFlag: token.getFlag.bind(token), getCenterPoint: () => token.getCenterPoint(position),
    getSize: () => token.getSize(position)
  };
}

function closestPoint(token, opponent, start, end) {
  const origin = token.getCenterPoint(start);
  const destination = token.getCenterPoint(end);
  const center = opponent.getCenterPoint();
  const dx = destination.x - origin.x;
  const dy = destination.y - origin.y;
  const distance = dx * dx + dy * dy;
  if (!distance) return start;
  const fraction = Math.max(0, Math.min(1, ((center.x - origin.x) * dx + (center.y - origin.y) * dy) / distance));
  return { ...start, x: start.x + (end.x - start.x) * fraction, y: start.y + (end.y - start.y) * fraction };
}

export function getBaseContactOnSegment(token, opponent, start, end) {
  if (start.level !== end.level || start.elevation !== end.elevation) return null;
  const contact = point => areBasesInContact(opponent, tokenAtPosition(token, point));
  const nearest = closestPoint(token, opponent, start, end);
  if (contact(nearest)) return nearest;
  if (!usesGridBaseContact(token.parent)) return null;
  const step = token.parent.grid.size / 2;
  const count = Math.ceil(Math.hypot(end.x - start.x, end.y - start.y) / step);
  for (let index = 1; index < count; index++) {
    const point = { ...start, x: start.x + (end.x - start.x) * index / count, y: start.y + (end.y - start.y) * index / count };
    if (contact(point)) return point;
  }
  return null;
}

export function getBaseContacts(token) {
  const scene = token?.parent;
  if (!scene) return [];
  const useGrid = usesGridBaseContact(scene);
  const source = getContactShape(token, useGrid);
  if (!source) return [];
  return scene.tokens.filter(other => other !== token && other.level === token.level &&
    checkContact(source, getContactShape(other, useGrid), useGrid));
}

export function refreshBaseContactTracker(scene) {
  const combat = ui.combat?.viewed;
  if (scene && combat?.started && combat.combatants.some(combatant => combatant.token?.parent === scene)) ui.combat.render();
}

export function refreshBaseContactVisibility(token, flags) {
  if (game.user.isGM || !flags.refreshVisibility || !token.document.combatant) return;
  const previous = tokenVisibility.get(token);
  tokenVisibility.set(token, token.visible);
  if (previous !== undefined && previous !== token.visible) refreshBaseContactTracker(token.document.parent);
}

export function renderBaseContactSceneConfig(app, element) {
  const scene = app.document;
  const basics = element.querySelector('.tab[data-tab="basics"]');
  const name = "flags.doombc.baseContactMode";
  if (!game.user.isGM || !scene?.isOwner || !basics || basics.querySelector(`[name="${name}"]`)) return;

  const group = document.createElement("div");
  group.className = "form-group";
  const select = document.createElement("select");
  select.id = `${app.id}-doombc-base-contact`;
  select.name = name;
  select.add(new Option(game.i18n.localize(`${prefix}ContactCircles`), "circle"));
  select.add(new Option(game.i18n.localize(`${prefix}ContactGrid`), "grid"));
  select.value = scene.getFlag("doombc", "baseContactMode") === "grid" ? "grid" : "circle";
  const label = document.createElement("label");
  label.htmlFor = select.id;
  label.textContent = game.i18n.localize(`${prefix}ContactMode`);
  const fields = document.createElement("div");
  fields.className = "form-fields";
  fields.append(select);
  const hint = document.createElement("p");
  hint.className = "hint";
  hint.textContent = game.i18n.localize(`${prefix}ContactModeHint`);
  group.append(label, fields, hint);
  basics.append(group);
}
