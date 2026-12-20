import { getGrappleRecords, grappleChanges, grappleControllerDisabled } from "./grapple-state.js";
import { getDeepContact, getDeepContactLink } from "./deep-contact-state.js";
import { endDeepContact, startDeepContact } from "./deep-contact.js";
import { updateActionEconomy } from "./action-economy.js";
import { logger } from "../core/logger.js";

const pending = new WeakMap();

async function reconcile(combat, closed) {
  if (!game.user.isActiveGM) return;
  for (const record of getGrappleRecords(combat).values()) {
    const controller = combat.combatants.get(record.controllerId);
    const subject = combat.combatants.get(record.subjectId);
    const scene = controller?.token?.parent ?? subject?.token?.parent ?? combat.scene;
    const linked = scene?.tokens.find(token => getDeepContactLink(token)?.grappleId === record.id);
    const ended = record.ended || closed || !combat.started || !controller?.actor || !subject?.actor || subject.isDefeated ||
      grappleControllerDisabled(controller);
    if (linked && (ended || linked !== subject.token || getDeepContactLink(linked).controllerId !== controller.token?.id)) {
      if (getDeepContact(linked)) await endDeepContact(linked);
      else await linked.unsetFlag("doombc", "deepContact");
    }
    if (ended) {
      const owner = controller ?? subject;
      if (owner && !record.ended && !closed && combat.started) await updateActionEconomy(owner, async save => {
        const latest = getGrappleRecords(combat).get(record.id);
        if (latest?.revision === record.revision && !latest.ended) {
          await save(grappleChanges(owner, latest, { revision: latest.revision + 1, ended: true }));
        }
      });
      continue;
    }
    if (controller.token && subject.token && controller.token.parent === subject.token.parent &&
        !getDeepContact(controller.token) && !getDeepContact(subject.token)) {
      await startDeepContact(controller.token, subject.token, "grapple", { grappleId: record.id, align: !linked });
    }
    if (record.prone) {
      const target = combat.combatants.get(record.prone.targetId);
      const mark = `${record.id}:${record.prone.revision}`;
      if (target?.actor && target.getFlag("doombc", "grappleProne") !== mark) {
        await target.actor.toggleStatusEffect("prone", { active: true });
        await target.setFlag("doombc", "grappleProne", mark);
      }
    }
  }
}

export function syncGrapples(combat, closed = false) {
  if (!combat || !game.user.isActiveGM) return;
  const task = (pending.get(combat) ?? Promise.resolve()).then(() => reconcile(combat, closed)).catch(error => {
    logger.warn("DoomBC grapple synchronization failed.", error);
    globalThis.ui?.notifications?.warn(game.i18n.localize("DOOMBC.CombatActions.GrappleSyncFailed"));
  });
  pending.set(combat, task);
  return task.finally(() => { if (pending.get(combat) === task) pending.delete(combat); });
}

export function registerGrappleHooks() {
  Hooks.on("updateCombatant", (combatant, changes) => {
    if (changes.flags?.doombc?.actionEconomy?.grapples || "defeated" in changes || "tokenId" in changes) {
      syncGrapples(combatant.parent);
    }
  });
  Hooks.on("deleteCombatant", combatant => syncGrapples(combatant.parent));
  Hooks.on("deleteCombat", combat => syncGrapples(combat, true));
  Hooks.on("canvasReady", canvas => {
    for (const combat of game.combats) if (combat.scene === canvas.scene) syncGrapples(combat);
  });
  for (const hook of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) {
    Hooks.on(hook, effect => {
      const actor = effect.parent;
      for (const combat of game.combats) {
        if (combat.combatants.some(combatant => combatant.actor === actor)) syncGrapples(combat);
      }
    });
  }
}
