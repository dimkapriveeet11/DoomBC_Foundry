import { getFlightState } from "./flight.js";
import { metresPerUnit } from "./scene-scale.js";

const flag = "difficultTerrain";
const prefix = "DOOMBC.Terrain.";
const epsilon = 0.000001;
const clearTerrain = Object.freeze({ distance: 0, modifier: null });

function terrainRegions(token) {
  const regions = [];
  for (const region of token?.parent?.regions ?? []) {
    const modifier = region.getFlag("doombc", flag);
    if (!region.hidden && Number.isSafeInteger(modifier) && typeof region.segmentizeMovementPath === "function") {
      regions.push({ region, modifier });
    }
  }
  return regions;
}

function usesGroundTerrain(token, action) {
  if (action?.traversal && action.traversal.stage !== "runUp") return false;
  return action?.mode !== "flyer" && action?.mode !== "hoverer" && getFlightState({ token }).band === "ground";
}

export function getDifficultTerrainAt(token, position) {
  if (!token || !usesGroundTerrain(token)) return null;
  const regions = terrainRegions(token);
  if (!regions.length) return null;
  const center = token.getCenterPoint(position);
  const level = position?.level ?? token.level;
  let worst = null;
  for (const { region, modifier } of regions) {
    if (region.includedInLevel(level) && region.testPoint(center) && (!worst || modifier < worst.modifier)) {
      worst = { id: region.id, name: region.name, modifier };
    }
  }
  return worst;
}

function mergedFraction(intervals) {
  intervals.sort((first, second) => first[0] - second[0]);
  let end = 0;
  let fraction = 0;
  for (const [low, high] of intervals) {
    if (high <= end) continue;
    fraction += high - Math.max(low, end);
    end = high;
  }
  return fraction;
}

// DoomBC Core, pp. 29–30. Only the part from center to center inside terrain costs double.
export function measureDifficultTerrain(token, waypoints, action) {
  if (!token || !(waypoints?.length > 1) || !usesGroundTerrain(token, action)) return clearTerrain;
  const regions = terrainRegions(token);
  if (!regions.length) return clearTerrain;
  const path = token.measureMovementPath(waypoints);
  const grid = token.parent.grid;
  const pixelsPerUnit = grid.size / grid.distance;
  let distance = 0;
  let modifier = null;
  for (let index = 1; index < waypoints.length; index++) {
    const end = waypoints[index];
    const segmentDistance = path.segments?.[index - 1]?.distance;
    if (!(segmentDistance > 0) || CONFIG.Token.movement.actions[end.action]?.teleport) continue;
    const start = waypoints[index - 1];
    const from = token.getCenterPoint(start);
    const to = token.getCenterPoint(end);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = (to.elevation - from.elevation) * pixelsPerUnit;
    const lengthSquared = dx * dx + dy * dy + dz * dz;
    if (!lengthSquared) continue;
    const fraction = point => Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy +
      (point.elevation - from.elevation) * pixelsPerUnit * dz) / lengthSquared));
    const intervals = [];
    for (const entry of regions) {
      if (!entry.region.includedInLevel(start.level ?? token.level)) continue;
      for (const span of entry.region.segmentizeMovementPath([from, to], [{ x: 0, y: 0 }])) {
        if (span.type !== CONST.REGION_MOVEMENT_SEGMENTS.MOVE) continue;
        const low = fraction(span.from);
        const high = fraction(span.to);
        if (high - low <= epsilon) continue;
        intervals.push([low, high]);
        modifier = modifier === null ? entry.modifier : Math.min(modifier, entry.modifier);
      }
    }
    distance += segmentDistance * mergedFraction(intervals);
  }
  return { distance: distance * metresPerUnit(token), modifier };
}

export function measureRecordedTerrain(token, action, history = token?.movementHistory ?? []) {
  if (!Number.isSafeInteger(action.startWaypointCount)) return clearTerrain;
  return measureDifficultTerrain(token, history.slice(Math.max(0, action.startWaypointCount - 1)), action);
}

export function renderDifficultTerrainConfig(app, element) {
  const region = app.document;
  const appearance = element.querySelector('.tab[data-tab="appearance"]');
  const name = `flags.doombc.${flag}`;
  if (!game.user.isGM || !region?.isOwner || !appearance || appearance.querySelector(`[name="${name}"]`)) return;
  const group = document.createElement("div");
  group.className = "form-group";
  const input = document.createElement("input");
  input.type = "number";
  input.step = "1";
  input.id = `${app.id}-doombc-terrain`;
  input.name = name;
  input.value = region.getFlag("doombc", flag) ?? "";
  const label = document.createElement("label");
  label.htmlFor = input.id;
  label.textContent = game.i18n.localize(`${prefix}Modifier`);
  const fields = document.createElement("div");
  fields.className = "form-fields";
  fields.append(input);
  const hint = document.createElement("p");
  hint.className = "hint";
  hint.textContent = game.i18n.localize(`${prefix}ModifierHint`);
  group.append(label, fields, hint);
  appearance.append(group);
}
