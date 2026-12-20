import { isValidDamageProfile } from "./damage-profile.js";

const scope = "doombc";
const flag = "shooting";
const pendingUpdates = new WeakMap();
const distanceTolerance = 0.000001;
export const fireModes = Object.freeze({
  single: { label: "SingleShot", modifier: 10 },
  short: { label: "ShortBurst", modifier: 0, rateKey: "shortRate", successesPerHit: 2 },
  long: { label: "LongBurst", modifier: -10, rateKey: "longRate", successesPerHit: 1 },
  wideShort: { label: "WideShortBurst", modifier: 0, rateKey: "shortRate", successesPerHit: 2, wide: true },
  wideLong: { label: "WideLongBurst", modifier: -10, rateKey: "longRate", successesPerHit: 1, wide: true }
});

function fail(key) {
  throw new Error(game.i18n.localize(`DOOMBC.Shooting.${key}`));
}

function validRange(range) {
  return Number.isFinite(range) && range > 0 && Number.isFinite(range * 3);
}

function validRate(rate) {
  return Number.isSafeInteger(rate) && rate >= 0;
}

// DoomBC Core, p. 35. A wide burst reduces the hit cap while spending the full rate.
export function getFireMode(mode, rate) {
  if (!Object.hasOwn(fireModes, mode)) fail("FireModeInvalid");
  const definition = fireModes[mode];
  if (mode === "single") return { ...definition, rounds: 1, hitCap: 1, successesPerHit: 1 };
  if (!validRate(rate) || rate === 0) fail("FireRateUnavailable");
  if (definition.wide && rate < 3) fail("WideBurstUnavailable");
  return { ...definition, rounds: rate, hitCap: rate - (definition.wide ? 2 : 0) };
}

// DoomBC Core, pp. 31 and 35. Shared endpoints belong to the nearer band.
export function getShootingRange(range, distance, { inMelee = false } = {}) {
  if (range != null && !validRange(range)) fail("RangeInvalid");
  if (distance != null && (!Number.isFinite(distance) || distance < 0)) fail("DistanceInvalid");
  if (inMelee === true) return { band: "pointBlank", modifier: 0 };
  if (range == null || distance == null) return null;
  const maximum = range * 3;
  if (distance > maximum + distanceTolerance) return { band: "outOfRange", maximum };
  if (distance <= 3 + distanceTolerance) return { band: "pointBlank", modifier: 30 };
  if (distance <= range / 2 + distanceTolerance) return { band: "short", modifier: 10 };
  if (distance <= range + distanceTolerance) return { band: "standard", modifier: 0 };
  if (distance <= 2 * range + distanceTolerance) return { band: "long", modifier: -10 };
  return { band: "extreme", modifier: -30 };
}

function isShootingWeapon(item) {
  if (item?.type !== "weapon") return false;
  const equipment = item.getFlag?.(scope, "equipment");
  return equipment?.melee !== true && !["grenade", "bomb"].includes(equipment?.category) &&
    (equipment?.melee === false || equipment?.pistol === true || equipment?.magazine > 0 || equipment?.usesAmmo === false);
}

export function getShootingWeapons(actor) {
  return Array.from(actor?.items ?? []).filter(isShootingWeapon);
}

export function getShootingWeapon(actor, id) {
  return getShootingWeapons(actor).find(weapon => weapon.id === id);
}

export function getShootingDetails(weapon) {
  const equipment = weapon.getFlag(scope, "equipment");
  const saved = weapon.getFlag(scope, flag);
  const capacity = equipment?.magazine ?? 0;
  const usesAmmo = equipment?.usesAmmo ?? capacity > 0;
  const range = saved?.range === undefined ? equipment?.range ?? null : saved.range;
  return {
    capacity, usesAmmo, range, singleFire: saved?.singleFire !== false, pistol: saved?.pistol ?? equipment?.pistol === true,
    shortRate: saved?.shortRate ?? equipment?.shortRate ?? 0,
    longRate: saved?.longRate ?? equipment?.longRate ?? 0,
    loadedRounds: usesAmmo ? saved?.loadedRounds ?? capacity : null
  };
}

export function isReadyPistol(weapon) {
  return isShootingWeapon(weapon) && getShootingDetails(weapon).pistol && weapon.getFlag(scope, "equipment")?.equipped !== false;
}

export function updateShootingWeapon(weapon, operation) {
  const previous = pendingUpdates.get(weapon) ?? Promise.resolve();
  const update = previous.catch(() => {}).then(operation);
  pendingUpdates.set(weapon, update);
  return update.finally(() => {
    if (pendingUpdates.get(weapon) === update) pendingUpdates.delete(weapon);
  });
}

function checkMagazine(capacity, loadedRounds) {
  if (!Number.isSafeInteger(capacity) || capacity < 1) fail("MagazineInvalid");
  if (!Number.isSafeInteger(loadedRounds) || loadedRounds < 0 || loadedRounds > capacity) fail("RoundsInvalid");
}

export async function setShootingProfile(weapon, { singleFire, loadedRounds, range, shortRate, longRate, pistol, damage } = {}) {
  if (!weapon?.isOwner || !isShootingWeapon(weapon)) fail("WeaponUnavailable");
  return updateShootingWeapon(weapon, async () => {
    if (!weapon.isOwner || !isShootingWeapon(weapon)) fail("WeaponUnavailable");
    if (typeof singleFire !== "boolean" || (pistol !== undefined && typeof pistol !== "boolean")) fail("ProfileInvalid");
    if (damage !== undefined && !isValidDamageProfile(damage)) fail("ProfileInvalid");
    if (range !== undefined && range !== null && !validRange(range)) fail("RangeInvalid");
    if ([shortRate, longRate].some(rate => rate !== undefined && !validRate(rate))) fail("FireRateInvalid");
    const details = getShootingDetails(weapon);
    if (details.usesAmmo) checkMagazine(details.capacity, loadedRounds);
    await weapon.setFlag(scope, flag, {
      singleFire, ...(details.usesAmmo && { loadedRounds }), ...(range !== undefined && { range }),
      ...(shortRate !== undefined && { shortRate }), ...(longRate !== undefined && { longRate }), ...(pistol !== undefined && { pistol }),
      ...(damage !== undefined && { damage })
    });
    return getShootingDetails(weapon);
  });
}

export function requireWeaponShot(weapon, mode) {
  if (!weapon?.isOwner || !isShootingWeapon(weapon)) fail("WeaponUnavailable");
  const details = getShootingDetails(weapon);
  if (mode === "single" && !details.singleFire) fail("SingleFireUnavailable");
  const fire = getFireMode(mode, details[fireModes[mode]?.rateKey]);
  if (details.usesAmmo) {
    checkMagazine(details.capacity, details.loadedRounds);
    if (details.loadedRounds === 0) fail("EmptyMagazine");
    if (details.loadedRounds < fire.rounds) fail("InsufficientRounds");
  }
  return { ...details, fire };
}

// Keep the magazine in sync with the AP payment even when the combatant update fails.
export async function spendWeaponShot(weapon, mode, details, saveAction) {
  const current = requireWeaponShot(weapon, mode);
  if (current.usesAmmo !== details.usesAmmo || current.capacity !== details.capacity || current.range !== details.range ||
      current.loadedRounds !== details.loadedRounds || current.fire.rounds !== details.fire.rounds) fail("WeaponChanged");
  if (!current.usesAmmo) {
    await saveAction();
    return { weaponName: weapon.name };
  }
  const previous = weapon.getFlag(scope, flag)?.loadedRounds ?? null;
  const roundsLeft = current.loadedRounds - current.fire.rounds;
  await weapon.setFlag(scope, flag, { loadedRounds: roundsLeft });
  try {
    await saveAction();
  } catch (error) {
    try {
      if (weapon.getFlag(scope, flag)?.loadedRounds !== roundsLeft) fail("WeaponChanged");
      await weapon.setFlag(scope, flag, { loadedRounds: previous });
    } catch (restoreError) {
      throw new AggregateError([error, restoreError], game.i18n.localize("DOOMBC.Shooting.RestoreFailed"));
    }
    throw error;
  }
  return { weaponName: weapon.name, roundsLeft, capacity: current.capacity };
}
