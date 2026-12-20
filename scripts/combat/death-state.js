export const deathPath = "flags.doombc.death";

export function getDeathState(actor) {
  return actor?.getFlag?.("doombc", "death") ?? null;
}

export function getDeathSession() {
  const session = globalThis.game?.settings?.get?.("doombc", "deathSession");
  return Number.isSafeInteger(session) && session > 0 ? session : 1;
}

export function getDivineProtection(actor) {
  const protection = getDeathState(actor)?.protection;
  return protection && protection.session === getDeathSession() ? protection : null;
}

export function isDeathPending(actor) {
  return getDeathState(actor)?.phase === "pending";
}

export function isCanceledHit(actor, applicationKey, hitId) {
  return actor.getFlag("doombc", "woundApplications")?.[applicationKey]?.canceledHits?.includes(hitId) === true;
}
