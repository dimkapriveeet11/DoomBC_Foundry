import { getActorSize, getRatedTrait } from "../character/traits.js";

const saved = combatant => combatant?.getFlag?.("doombc", "actionEconomy");
const incapacitating = ["stunned", "stun", "stupor", "helpless", "unconscious", "dead", "dying", "suspended"];

export function grappleControllerDisabled(combatant) {
  return combatant?.isDefeated || incapacitating.some(status => combatant?.actor?.statuses?.has(status));
}

export function getGrappleRecords(combat) {
  const records = new Map();
  for (const combatant of combat?.combatants?.values() ?? []) {
    for (const record of saved(combatant)?.grapples ?? []) {
      const current = records.get(record.id);
      if (!current || record.revision > current.revision || (record.revision === current.revision && record.ended)) {
        records.set(record.id, record);
      }
    }
  }
  return records;
}

export function getGrapple(combatant) {
  const combat = combatant?.parent;
  if (!combat?.started || !combatant.actor || combatant.isDefeated) return null;
  for (const record of getGrappleRecords(combat).values()) {
    if (record.ended || (record.controllerId !== combatant.id && record.subjectId !== combatant.id)) continue;
    const controller = combat.combatants.get(record.controllerId);
    const subject = combat.combatants.get(record.subjectId);
    if (controller?.actor && subject?.actor && !grappleControllerDisabled(controller) && !subject.isDefeated) {
      return { record, controller, subject, holding: controller === combatant, opponent: controller === combatant ? subject : controller };
    }
  }
  return null;
}

export function grappleChanges(combatant, record, changes = {}) {
  const previous = saved(combatant)?.grapples ?? [];
  return { grapples: [...previous.filter(entry => entry.id !== record.id), { ...record, ...changes }] };
}

export function getGrappleArms(combatant) {
  const base = combatant.actor.items?.find(item => item.flags?.doombc?.traitKey === "multipleArms" &&
    !item.flags.doombc.traitAdditive);
  return Math.max(0, (getRatedTrait(combatant.actor, "multipleArms") ?? 0) + (base ? 0 : 2));
}

export function getGrappleFreeHands(combatant, grapple = getGrapple(combatant)) {
  if (!grapple) return getGrappleArms(combatant);
  return Math.max(0, getGrappleArms(combatant) - grapple.record.hands * (grapple.holding ? 1 : 2));
}

export function getGrappleActionError(combatant, types, { grappleAllowed = false, dodge = false } = {}) {
  const grapple = getGrapple(combatant);
  if (!grapple || !types.includes("physical") || types.includes("grapple")) return null;
  if (dodge) return grapple.holding && grapple.record.canCarry &&
    getActorSize(combatant.actor) >= getActorSize(grapple.opponent.actor) ? null : "GrappleNoDodge";
  if (grapple.holding ? grappleAllowed : !types.includes("movement") && getGrappleFreeHands(combatant, grapple) > 0) return null;
  return "GrapplePhysicalAction";
}

export function getGrapplePressure(combatant) {
  const grapple = getGrapple(combatant);
  const squeeze = grapple?.record.squeeze;
  const combat = combatant?.parent;
  if (grapple?.holding === false && squeeze && combat.combatant === combatant &&
      saved(combatant)?.round === squeeze.targetRound + 1) return -10 * squeeze.points;
  return 0;
}

export function getGrappleDragAllowed(combatant, kind) {
  const grapple = getGrapple(combatant);
  return grapple?.holding === true && (kind === "grapple" || (["half", "full"].includes(kind) &&
    getActorSize(combatant.actor) > getActorSize(grapple.opponent.actor)));
}

export function getGrappleCover(attacker, target) {
  const grapple = getGrapple(target);
  if (!grapple || attacker === grapple.opponent || !attacker.token || !target.token || !grapple.opponent.token) return null;
  const center = target.token.getCenterPoint();
  const source = attacker.token.getCenterPoint();
  const partner = grapple.opponent.token.getCenterPoint();
  const ax = source.x - center.x, ay = source.y - center.y;
  const px = partner.x - center.x, py = partner.y - center.y;
  const lengths = Math.hypot(ax, ay) * Math.hypot(px, py);
  if (!lengths || (ax * px + ay * py) / lengths < Math.SQRT1_2 - Number.EPSILON) return null;
  return { partner: grapple.opponent, sizeDifference: getActorSize(target.actor) - getActorSize(grapple.opponent.actor) };
}
