import { formatBaseDistance, getBaseDistance } from "./base-distance.js";
import { getTokenFootprint } from "./token-base.js";

const labels = new Map();
let refreshPending = false;

function removeLabel(token, label) {
  if (!label.destroyed) label.destroy();
  labels.delete(token);
}

export function clearBaseDistanceDisplay() {
  for (const [token, label] of labels) removeLabel(token, label);
}

function showLabel(token, distance) {
  let label = labels.get(token);
  if (label?.parent !== token) {
    const style = CONFIG.canvasTextStyle.clone();
    style.fontSize = 20;
    style.fill = 0xffdc9f;
    label = token.addChild(new PIXI.Text("", style));
    label.label = "doombc-base-distance";
    label.eventMode = "none";
    label.anchor.set(0.5, 0);
    label.scale.set(canvas.dimensions.uiScale);
    labels.set(token, label);
  }
  const footprint = getTokenFootprint(token.document);
  const bottom = footprint.bounds?.bottom ?? footprint.base.y + footprint.base.radius;
  const nameHeight = token.nameplate?.visible ? token.nameplate.height : 0;
  label.position.set(token.w / 2, Math.max(bottom - token.document.y, token.h + nameHeight) + 6);
  label.text = formatBaseDistance(distance);
}

function drawBaseDistanceDisplay() {
  const layer = globalThis.canvas?.ready ? canvas.tokens : null;
  const [source] = layer?.controlled ?? [];
  const wanted = new Map();
  if (layer?.controlled.length === 1 && source.visible && source.document.rendered) {
    for (const target of game.user.targets) {
      if (target === source || target.destroyed || !target.visible || !target.document.rendered ||
          (!game.user.isGM && (target.document.hidden || target.document.isSecret))) continue;
      const distance = getBaseDistance(source.document, target.document);
      if (distance !== null) wanted.set(target, distance);
    }
  }
  for (const [token, label] of labels) {
    if (!wanted.has(token) || label.destroyed) removeLabel(token, label);
  }
  for (const [token, distance] of wanted) showLabel(token, distance);
}

export function refreshBaseDistanceDisplay() {
  if (refreshPending) return;
  refreshPending = true;
  requestAnimationFrame(() => {
    refreshPending = false;
    drawBaseDistanceDisplay();
  });
}

export function refreshBaseDistanceForToken(token) {
  if (token?.controlled || game.user?.targets?.has(token) || labels.has(token)) refreshBaseDistanceDisplay();
}
