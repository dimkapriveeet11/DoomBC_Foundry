import { getTokenBase } from "./token-base.js";
import { metresPerUnit } from "./scene-scale.js";

const prefix = "DOOMBC.Passage.";
const epsilon = 0.000001;

function getOpening(wall) {
  const [x, y, endX, endY] = wall?.c ?? [];
  const width = Math.hypot(endX - x, endY - y);
  if (!Number.isFinite(width) || width <= epsilon) return null;
  return { wall, x, y, width, dx: (endX - x) / width, dy: (endY - y) / width };
}

function metresPerPixel(wall) {
  const grid = wall.parent?.grid;
  return grid?.distance > 0 && grid.size > 0 ? grid.distance * metresPerUnit(wall) / grid.size : null;
}

export function getPassageWidth(wall) {
  const opening = getOpening(wall);
  const scale = opening && metresPerPixel(wall);
  return scale ? opening.width * scale : null;
}

function* openPassages(scene) {
  for (const wall of scene?.walls ?? []) {
    const open = wall.isDoor ? wall.isOpen :
      wall.move === CONST.EDGE_SENSE_TYPES.NONE && wall.getFlag("doombc", "passage") === true;
    if (!open) continue;
    const opening = getOpening(wall);
    if (opening) yield opening;
  }
}

function relativePosition({ x, y, dx, dy }, point) {
  const offsetX = point.x - x;
  const offsetY = point.y - y;
  return { along: offsetX * dx + offsetY * dy, side: dy * offsetX - dx * offsetY };
}

function crossesOpening(opening, from, to) {
  const start = relativePosition(opening, from);
  const end = relativePosition(opening, to);
  // Allow a token already on the threshold to leave it.
  if (Math.abs(start.side) <= epsilon ||
      (Math.abs(end.side) > epsilon && Math.sign(start.side) === Math.sign(end.side))) return false;
  const fraction = Math.min(1, start.side / (start.side - end.side));
  const crossing = start.along + (end.along - start.along) * fraction;
  return crossing >= -epsilon && crossing <= opening.width + epsilon;
}

// DoomBC Core, p. 31. Foundry checks blocking walls at the token's center.
// An open doorway must also be at least half the diameter of the character's base.
export function checkPassageMovement(token, movement, operation) {
  if (!token.parent?.walls?.size || operation.isUndo ||
      (game.user?.isGM && movement.constrainOptions?.ignoreWalls)) return;
  const origin = getTokenBase(token, movement.origin);
  if (!origin) return;
  const narrow = [...openPassages(token.parent)].filter(opening => opening.width + epsilon < origin.radius);
  if (!narrow.length) return;

  let from = origin;
  let level = movement.origin.level ?? token.level;
  for (const waypoint of [...movement.passed.waypoints, ...movement.pending.waypoints]) {
    const to = token.getCenterPoint(waypoint);
    if (!CONFIG.Token.movement.actions[waypoint.action]?.teleport &&
        narrow.some(opening => opening.wall.includedInLevel(level) && crossesOpening(opening, from, to))) {
      ui.notifications.warn(game.i18n.localize(`${prefix}TooNarrow`));
      return false;
    }
    from = to;
    level = waypoint.level ?? level;
  }
}

export function getTightPassage(token, position) {
  if (!token?.parent?.walls?.size) return null;
  const base = getTokenBase(token, position);
  if (!base) return null;
  const level = position?.level ?? token.level;
  const scale = metresPerPixel(token);
  let closest = null;
  for (const opening of openPassages(token.parent)) {
    if (opening.width + epsilon < base.radius || opening.width >= 2 * base.radius - epsilon ||
        !opening.wall.includedInLevel(level)) continue;
    const { along, side } = relativePosition(opening, base);
    if (along < -epsilon || along > opening.width + epsilon || Math.abs(side) > base.radius / 2 + epsilon ||
        (closest && opening.width * scale >= closest.width)) continue;
    const penalty = opening.wall.getFlag("doombc", "tightTestPenalty");
    const threshold = opening.wall.getFlag("doombc", "tightMeleeThreshold");
    closest = {
      id: opening.wall.id, width: opening.width * scale,
      testPenalty: Number.isSafeInteger(penalty) && penalty > 0 ? penalty : 0,
      meleeThreshold: Number.isInteger(threshold) && threshold >= 2 && threshold <= 5 ? threshold : null
    };
  }
  return closest;
}

export function renderPassageWallConfig(app, element) {
  const wall = app.document;
  const body = element.querySelector(".standard-form.scrollable");
  if (!game.user.isGM || !wall?.isOwner || !body || body.querySelector("[data-doombc-passage-config]")) return;
  const sections = document.createElement("fieldset");
  sections.dataset.doombcPassageConfig = "";
  const title = document.createElement("legend");
  title.textContent = game.i18n.localize(`${prefix}Settings`);
  sections.append(title);

  function addField(key, labelKey, input) {
    input.id = `${app.id}-doombc-${key}`;
    input.name = `flags.doombc.${key}`;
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
    sections.append(group);
    return group;
  }

  const passage = document.createElement("input");
  passage.type = "checkbox";
  passage.checked = wall.getFlag("doombc", "passage") === true;
  const passageGroup = addField("passage", "Mark", passage);
  const door = element.querySelector('select[name="door"]');
  const toggle = () => { passageGroup.hidden = Number(door?.value ?? wall.door) > CONST.WALL_DOOR_TYPES.NONE; };
  door?.addEventListener("change", toggle);
  toggle();

  const testPenalty = document.createElement("input");
  testPenalty.type = "number";
  testPenalty.min = "0";
  testPenalty.step = "1";
  testPenalty.value = wall.getFlag("doombc", "tightTestPenalty") ?? "";
  addField("tightTestPenalty", "TestPenalty", testPenalty);

  const meleeThreshold = document.createElement("input");
  meleeThreshold.type = "number";
  meleeThreshold.min = "2";
  meleeThreshold.max = "5";
  meleeThreshold.step = "1";
  meleeThreshold.value = wall.getFlag("doombc", "tightMeleeThreshold") ?? "";
  addField("tightMeleeThreshold", "MeleeThreshold", meleeThreshold);
  body.append(sections);
}
