import { getBaseContacts, areBasesInContact } from "./base-contact.js";
import { deepContactFlag, deepContactKinds, getDeepContact, getDeepContactLink } from "./deep-contact-state.js";
import { getTokenBase } from "./token-base.js";
import { logger } from "../core/logger.js";

const prefix = "DOOMBC.DeepContact.";
const sceneUpdates = new WeakMap();
const movementOptions = { animate: false, doombcDeepContact: true };

function fail(key) {
  throw new Error(game.i18n.localize(`${prefix}${key}`));
}

function updateContact(scene, work) {
  const previous = sceneUpdates.get(scene) ?? Promise.resolve();
  const update = previous.catch(() => {}).then(work);
  sceneUpdates.set(scene, update);
  return update;
}

function destination(controller, subject, link) {
  const center = controller.getCenterPoint();
  const subjectOffset = subject.getCenterPoint({ x: 0, y: 0 });
  return {
    x: Math.round(center.x + link.offsetX - subjectOffset.x),
    y: Math.round(center.y + link.offsetY - subjectOffset.y),
    elevation: controller.elevation + link.elevationOffset,
    level: controller.level
  };
}

function atPosition(token, point) {
  return token.x === point.x && token.y === point.y && Math.abs(token.elevation - point.elevation) < 0.000001 && token.level === point.level;
}

async function shiftSubject(controller, subject, link, { saveLink = false } = {}) {
  const point = destination(controller, subject, link);
  if (atPosition(subject, point)) {
    if (saveLink) await subject.setFlag("doombc", deepContactFlag, link);
  } else {
    await subject.move({
      ...point, action: "displace",
      ...(saveLink && { flags: { doombc: { [deepContactFlag]: link } } })
    }, movementOptions);
  }
  if (!atPosition(subject, point) || (saveLink && getDeepContactLink(subject)?.controllerId !== controller.id)) fail("ShiftFailed");
}

// DoomBC Core, p. 31. Use a displacement without measured movement for the controlled token.
export function startDeepContact(controller, subject, kind, { grappleId, align = true } = {}) {
  if (!game.user.isActiveGM) fail("Permission");
  const scene = controller?.parent;
  if (!scene || scene !== subject?.parent || !Object.hasOwn(deepContactKinds, kind)) fail("Unavailable");
  return updateContact(scene, async () => {
    if (scene.tokens.get(controller.id) !== controller || scene.tokens.get(subject.id) !== subject ||
        getDeepContact(controller) || getDeepContact(subject) || (!grappleId && !areBasesInContact(controller, subject))) fail("Unavailable");
    const source = getTokenBase(controller);
    const target = getTokenBase(subject);
    if (!source || !target) fail("Unavailable");
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const fraction = align ? Math.min(1, Math.min(source.radius, target.radius) / (2 * Math.hypot(dx, dy))) : 1;
    const link = { controllerId: controller.id, kind, offsetX: dx * fraction, offsetY: dy * fraction,
      elevationOffset: subject.elevation - controller.elevation, ...(grappleId && { grappleId }) };
    const origin = { x: subject.x, y: subject.y, elevation: subject.elevation, level: subject.level };

    try {
      await shiftSubject(controller, subject, link, { saveLink: true });
    } catch (error) {
      if (getDeepContactLink(subject)?.controllerId === controller.id) {
        await subject.unsetFlag("doombc", deepContactFlag);
        if (!atPosition(subject, origin)) await subject.move({ ...origin, action: "displace" }, movementOptions);
      }
      throw error;
    }
    return getDeepContact(controller);
  });
}

export function endDeepContact(token) {
  if (!game.user.isActiveGM) fail("Permission");
  if (!token?.parent) return;
  return updateContact(token.parent, async () => {
    const contact = getDeepContact(token);
    if (contact) await contact.subject.unsetFlag("doombc", deepContactFlag);
    return contact;
  });
}

export function checkDeepContactMovement(token, movement, operation) {
  if (operation.doombcDeepContact && game.user.isActiveGM) return;
  const contact = getDeepContact(token);
  if (!contact) return;
  const origin = movement.origin;
  const positionChanges = [...movement.passed.waypoints, ...movement.pending.waypoints]
    .some(point => point.x !== origin.x || point.y !== origin.y || point.elevation !== origin.elevation || point.level !== origin.level);
  if (!positionChanges) return;
  const problem = contact.subject === token ? "SubjectMovement" : !game.users.activeGM ? "Permission" : null;
  if (!problem) return;
  ui.notifications.warn(game.i18n.localize(`${prefix}${problem}`));
  return false;
}

async function followController(controller) {
  await updateContact(controller.parent, async () => {
    const contact = getDeepContact(controller);
    if (contact?.controller !== controller) return;
    await shiftSubject(controller, contact.subject, getDeepContactLink(contact.subject));
  });
}

export function followDeepContact(token, _movement, operation) {
  if (!game.user.isActiveGM || operation.doombcDeepContact || getDeepContact(token)?.controller !== token) return;
  return followController(token).catch(error => {
    logger.warn("DoomBC deep contact displacement failed.", error);
    ui.notifications.warn(game.i18n.localize(`${prefix}ShiftFailed`));
  });
}

export function restoreSceneDeepContacts(canvas) {
  if (!game.user.isActiveGM || !canvas.scene) return;
  for (const token of canvas.scene.tokens) followDeepContact(token, null, {});
}

export function clearDeletedDeepContact(token) {
  const scene = token.parent;
  if (!game.user.isActiveGM || !scene) return;
  const subjects = scene.tokens.filter(other => getDeepContactLink(other)?.controllerId === token.id);
  if (!subjects.length) return;
  return updateContact(scene, async () => {
    for (const subject of subjects) {
      if (scene.tokens.has(subject.id) && getDeepContactLink(subject)?.controllerId === token.id) {
        await subject.unsetFlag("doombc", deepContactFlag);
      }
    }
  }).catch(error => logger.warn("DoomBC deep contact cleanup failed.", error));
}

function availableSubjects(controller) {
  if (!getTokenBase(controller) || getDeepContact(controller)) return [];
  return getBaseContacts(controller).filter(token => getTokenBase(token) && !getDeepContact(token));
}

async function chooseDeepContact(controller) {
  const subjects = availableSubjects(controller);
  if (!subjects.length) fail("Unavailable");
  const kinds = Object.entries(deepContactKinds).map(([id, label]) => ({ id, label: game.i18n.localize(`${prefix}${label}`) }));
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/deep-contact-dialog.hbs", {
    subjects: subjects.map(({ id, name }) => ({ id, name })), kinds
  });
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize(`${prefix}Start`) }, position: { width: 380 }, modal: true, content,
    buttons: [
      { action: "start", label: game.i18n.localize(`${prefix}Start`), default: true,
        callback: (_event, button) => {
          const form = new FormData(button.form);
          return { id: form.get("subject"), kind: form.get("kind") };
        } },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (choice && choice !== "cancel") await startDeepContact(controller, controller.parent.tokens.get(choice.id), choice.kind);
}

export function renderDeepContactHUD(app, element) {
  const token = app.document;
  const column = element.querySelector(".col.right");
  if (!game.user.isActiveGM || !token || !column || column.querySelector("[data-doombc-deep-contact]")) return;
  const contact = getDeepContact(token);
  if (getDeepContactLink(contact?.subject)?.grappleId) return;
  if (!contact && !availableSubjects(token).length) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "control-icon";
  button.dataset.doombcDeepContact = contact ? "end" : "start";
  button.dataset.tooltip = "";
  button.setAttribute("aria-label", game.i18n.localize(`${prefix}${contact ? "End" : "Start"}`));
  const icon = document.createElement("i");
  icon.className = `fa-solid ${contact ? "fa-link-slash" : "fa-link"}`;
  icon.setAttribute("aria-hidden", "true");
  button.append(icon);
  button.addEventListener("click", async event => {
    event.stopPropagation();
    button.disabled = true;
    try {
      if (contact) await endDeepContact(token);
      else await chooseDeepContact(token);
      if (app.rendered && app.document === token) app.render();
    } catch (error) {
      ui.notifications.warn(error.message);
    } finally {
      button.disabled = false;
    }
  });
  column.append(button);
}
