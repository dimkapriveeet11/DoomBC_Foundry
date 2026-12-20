import { hasEquippedTerminatorArmour } from "../character/elite-equipment.js";
import { hasTrait } from "../character/traits.js";
import { metresPerUnit } from "./scene-scale.js";
import { getDeepContactLink } from "./deep-contact-state.js";

const prefix = "DOOMBC.TokenBase.";
const rings = new WeakMap();
const epsilon = 0.000001;

// DoomBC Core, p. 31. Mechanical Size does not set the base radius.
function defaultRadius(actor) {
  if (!actor) return 0;
  const ogryn = actor.items?.some(item => item.type === "race" && item.flags?.doombc?.coreProfile === "ogryn") ||
    hasTrait(actor, "brutePhysiology", ["brute physiology"]);
  return ogryn || hasEquippedTerminatorArmour(actor) ? 1.5 : 1;
}

export function getTokenBaseRadius(token) {
  const radius = token?.getFlag?.("doombc", "baseRadius");
  return Number.isFinite(radius) && radius >= 0 ? radius : defaultRadius(token?.actor);
}

export function getTokenBase(token, position) {
  const { grid } = token?.parent ?? {};
  const radiusMetres = getTokenBaseRadius(token);
  if (!radiusMetres || !(grid?.distance > 0) || !(grid.size > 0)) return null;
  const center = token.getCenterPoint(position);
  return { ...center, radius: radiusMetres * grid.size / (grid.distance * metresPerUnit(token)), radiusMetres };
}

export function usesGridBaseContact(scene) {
  return scene?.grid?.isSquare === true && scene.getFlag("doombc", "baseContactMode") === "grid";
}

export function getBaseGridBounds(grid, { x, y }, width, height = width) {
  const { size } = grid;
  const columns = Math.max(1, Math.round(width / size));
  const rows = Math.max(1, Math.round(height / size));
  const left = Math.round(x / size - columns / 2) * size;
  const top = Math.round(y / size - rows / 2) * size;
  return { left, top, right: left + columns * size, bottom: top + rows * size };
}

export function getTokenFootprint(token, useGrid = usesGridBaseContact(token?.parent), position) {
  const base = getTokenBase(token, position);
  if (base) {
    const bounds = useGrid ? getBaseGridBounds(token.parent.grid, base, 2 * base.radius) : null;
    return { base, bounds };
  }
  if (token?.getFlag?.("doombc", "baseRadius") !== 0) return null;

  const { x = token.x, y = token.y } = position ?? {};
  const { width, height } = token.getSize(position);
  const bounds = useGrid ? getBaseGridBounds(token.parent.grid, { x: x + width / 2, y: y + height / 2 }, width, height) :
    { left: x, right: x + width, top: y, bottom: y + height };
  return { base: null, bounds };
}

export function getFootprintGap(first, second) {
  if (first.bounds && second.bounds) {
    const a = first.bounds;
    const b = second.bounds;
    return Math.hypot(Math.max(a.left - b.right, b.left - a.right, 0), Math.max(a.top - b.bottom, b.top - a.bottom, 0));
  }
  if (first.base && second.base) {
    const a = first.base;
    const b = second.base;
    return Math.max(0, Math.hypot(a.x - b.x, a.y - b.y) - a.radius - b.radius);
  }
  const { base } = first.bounds ? second : first;
  const { bounds } = first.bounds ? first : second;
  const dx = Math.max(bounds.left - base.x, base.x - bounds.right, 0);
  const dy = Math.max(bounds.top - base.y, base.y - bounds.bottom, 0);
  return Math.max(0, Math.hypot(dx, dy) - base.radius);
}

function crossesBase(start, end, opponent, radius) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (!lengthSquared || start.elevation !== opponent.elevation || end.elevation !== opponent.elevation) return false;

  const offsetX = opponent.x - start.x;
  const offsetY = opponent.y - start.y;
  const projection = (offsetX * dx + offsetY * dy) / lengthSquared;
  const limit = radius + opponent.radius - epsilon;
  if (offsetX * offsetX + offsetY * offsetY < limit * limit && projection <= 0) return false;
  const fraction = Math.max(0, Math.min(1, projection));
  const nearest = Math.hypot(offsetX - fraction * dx, offsetY - fraction * dy);
  return nearest < limit;
}

export function checkBaseMovement(token, movement, operation) {
  if (!token.combatant?.parent?.started || operation.isUndo) return;
  const { FRIENDLY, HOSTILE } = CONST.TOKEN_DISPOSITIONS;
  const opposing = token.disposition === FRIENDLY ? HOSTILE : token.disposition === HOSTILE ? FRIENDLY : null;
  if (opposing === null) return;
  const origin = getTokenBase(token, movement.origin);
  if (!origin) return;

  const obstacles = [];
  for (const other of token.parent.tokens) {
    if (other.disposition !== opposing || other.hidden || other.combatant?.isDefeated ||
        other.actor?.statuses?.has("dead") || other.actor?.statuses?.has("unconscious") ||
        (token.id && getDeepContactLink(other)?.controllerId === token.id) ||
        other.getFlag("doombc", "basePassable") === true) continue;
    const base = getTokenBase(other);
    if (base) obstacles.push({ ...base, level: other.level });
  }
  if (!obstacles.length) return;

  let start = origin;
  let level = movement.origin.level;
  for (const waypoint of [...movement.passed.waypoints, ...movement.pending.waypoints]) {
    const end = token.getCenterPoint(waypoint);
    if (!CONFIG.Token.movement.actions[waypoint.action]?.teleport &&
        obstacles.some(base => base.level === level && base.level === waypoint.level && crossesBase(start, end, base, origin.radius))) {
      ui.notifications.warn(game.i18n.localize(`${prefix}Blocked`));
      return false;
    }
    start = end;
    level = waypoint.level;
  }
}

export function drawTokenBase(token) {
  const document = token.document;
  const base = getTokenBase(document);
  const existing = rings.get(token);
  if (!base) {
    if (existing && !existing.graphic.destroyed) existing.graphic.destroy();
    rings.delete(token);
    return;
  }

  const graphic = existing?.graphic.parent === token ? existing.graphic : token.addChildAt(new PIXI.Graphics(), 0);
  graphic.eventMode = "none";
  graphic.label = "doombc-token-base";
  const { x, y } = document;
  const { radius } = base;
  const centerX = base.x - x;
  const centerY = base.y - y;
  const bounds = usesGridBaseContact(document.parent) ? getBaseGridBounds(document.parent.grid, base, 2 * radius) : null;
  const gridRect = bounds ? [bounds.left - x, bounds.top - y, bounds.right - bounds.left, bounds.bottom - bounds.top] : [];
  const geometry = [centerX, centerY, radius, ...gridRect].join(",");
  if (graphic === existing?.graphic && existing.geometry === geometry) return;
  graphic.clear().lineStyle(4, 0x190f08, 0.85).drawCircle(centerX, centerY, radius)
    .lineStyle(2, 0xe9bd79, 0.9).drawCircle(centerX, centerY, radius);
  if (bounds) graphic.lineStyle(2, 0xe9bd79, 0.65).drawRect(...gridRect);
  rings.set(token, { graphic, geometry });
}

export function refreshActorBases(item) {
  if (item.type !== "race" && item.type !== "trait" && item.type !== "armor") return;
  let refreshed = false;
  for (const token of globalThis.canvas?.tokens?.placeables ?? []) {
    if (token.actor !== item.actor || !token.document.rendered) continue;
    drawTokenBase(token);
    refreshed = true;
  }
  return refreshed;
}

export function renderTokenBaseConfig(app, element) {
  const token = app.token;
  const appearance = element.querySelector('.tab[data-tab="appearance"]');
  if (!game.user.isGM || !token || !appearance || appearance.querySelector('[name="flags.doombc.baseRadius"]')) return;

  const radius = document.createElement("input");
  radius.type = "number";
  radius.min = "0";
  radius.step = "any";
  radius.dataset.dtype = "Number";
  radius.value = token.getFlag("doombc", "baseRadius") ?? "";
  radius.placeholder = String(defaultRadius(token.actor));

  const passable = document.createElement("input");
  passable.type = "checkbox";
  passable.checked = token.getFlag("doombc", "basePassable") === true;

  for (const [field, input, labelKey] of [["baseRadius", radius, "Radius"], ["basePassable", passable, "Passable"]]) {
    input.id = `${app.id}-doombc-${field}`;
    input.name = `flags.doombc.${field}`;
    const group = document.createElement("div");
    group.className = "form-group";
    const label = document.createElement("label");
    label.htmlFor = input.id;
    label.textContent = game.i18n.localize(`${prefix}${labelKey}`);
    const fields = document.createElement("div");
    fields.className = "form-fields";
    fields.append(input);
    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = game.i18n.localize(`${prefix}${labelKey}Hint`);
    group.append(label, fields, hint);
    appearance.append(group);
  }
}
