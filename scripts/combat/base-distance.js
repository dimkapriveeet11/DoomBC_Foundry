import { getFootprintGap, getTokenFootprint } from "./token-base.js";
import { metresPerUnit } from "./scene-scale.js";

// DoomBC Core, p. 31. Measure the shortest gap between footprints. Return metres.
export function getBaseDistance(source, target) {
  const scene = source?.parent;
  const { grid } = scene ?? {};
  if (!scene || scene !== target?.parent || !(grid?.distance > 0) || !(grid.size > 0)) return null;
  const first = getTokenFootprint(source);
  const second = getTokenFootprint(target);
  if (!first || !second) return null;

  const horizontal = getFootprintGap(first, second) * grid.distance / grid.size;
  const vertical = (target.elevation ?? 0) - (source.elevation ?? 0);
  return Math.hypot(horizontal, vertical) * metresPerUnit(source);
}

export function formatBaseDistance(distance) {
  const number = new Intl.NumberFormat(game.i18n.lang, { maximumFractionDigits: 2, roundingMode: "ceil" }).format(distance);
  return game.i18n.format("DOOMBC.TokenBase.DistanceMetres", { distance: number });
}
