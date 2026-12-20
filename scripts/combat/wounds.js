import { damageTypes } from "./damage-profile.js";
import { applyDamageStun, hasDamageStun, prepareDamageStun } from "./damage-stun.js";
import { hitLocations } from "./hit-locations.js";
import { writeUnabsorbedDamage } from "./bleeding.js";
import { getDeathState, getDivineProtection, isDeathPending } from "./death-state.js";

const pending = new WeakMap();
const scope = "doombc";
const applicationsKey = "woundApplications";
const unsigned = value => Number.isSafeInteger(value) && value >= 0;
const validId = value => typeof value === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
const validCounts = counts => Number.isSafeInteger(counts?.value) && unsigned(counts?.max);

function fail(key) {
  throw new Error(game.i18n.localize(`DOOMBC.Wounds.${key}`));
}

function storage(actor) {
  const system = actor.system?.wounds;
  if (actor.type === "character" || validCounts(system)) return { path: "system.wounds", counts: system };
  return { path: "flags.doombc.wounds", counts: actor.getFlag(scope, "wounds") };
}

export function getWounds(actor) {
  const { counts } = storage(actor);
  const initialized = Boolean(counts && validCounts(counts));
  const { value = 0, max = 0 } = initialized ? counts : {};
  const saved = actor.getFlag(scope, "ablativeWounds");
  const pools = Array.isArray(saved) ? saved.filter(pool => validId(pool?.id) && typeof pool.name === "string" && unsigned(pool.value))
    .map(({ id, name, value }) => ({ id, name, value })) : [];
  return { value, max, initialized, pools, ablative: pools.reduce((sum, pool) => sum + pool.value, 0), negative: Math.max(0, -value) };
}

export function getFirstAidState(actor, wounds = getWounds(actor)) {
  const saved = actor.getFlag(scope, "firstAid");
  return {
    damage: unsigned(saved?.damage) ? saved.damage : Math.max(0, wounds.max - wounds.value),
    version: unsigned(saved?.version) ? saved.version : 0
  };
}

function recordWoundLoss(actor, current, value) {
  if (value >= current.value) return {};
  const { damage, version } = getFirstAidState(actor, current);
  const time = game.time?.worldTime;
  return {
    "flags.doombc.firstAid": { damage: damage + current.value - value, version },
    ...(current.value >= current.max && Number.isFinite(time) && { "flags.doombc.recovery.since": time })
  };
}

// Keep recovery and its receipt in the same actor update. Callers hold updateWoundActor.
export function writeRecoveredWounds(actor, value, changes) {
  const { path, counts } = storage(actor);
  return actor.update({ ...changes, [`${path}.value`]: value,
    ...(value >= counts.max && actor.getFlag(scope, "recovery")?.care && { "flags.doombc.recovery.care": false }) });
}

// Undo only the recorded hit. The application remains readable and cannot be applied again.
export function cancelLethalWound(actor, applicationKey, hitId, changes) {
  const application = actor.getFlag(scope, applicationsKey)?.[applicationKey];
  if (!application) return actor.update(changes);
  const canceled = application.canceledHits ?? [];
  if (canceled.includes(hitId)) return actor.update(changes);
  const hit = application.hits.find(entry => entry.hitId === hitId);
  const current = getWounds(actor);
  const restored = hit && current.initialized ? hit.before - hit.after : 0;
  const path = `flags.doombc.${applicationsKey}.${applicationKey}.canceledHits`;
  const updates = { ...changes, [path]: [...canceled, hitId] };
  if (hit?.ablative.length) {
    updates["flags.doombc.ablativeWounds"] = current.pools.map(pool => ({
      ...pool, value: pool.value + (hit.ablative.find(entry => entry.id === pool.id)?.spent ?? 0)
    }));
  }
  if (!restored) return actor.update(updates);
  const aid = getFirstAidState(actor, current);
  updates["flags.doombc.firstAid"] = { ...aid, damage: Math.max(0, aid.damage - restored) };
  return writeRecoveredWounds(actor, Math.min(current.max, current.value + restored), updates);
}

export function updateWoundActor(actor, operation) {
  if (actor?.documentName !== "Actor" || !actor.isOwner) fail("Permission");
  const current = (pending.get(actor) ?? Promise.resolve()).catch(() => {}).then(operation);
  pending.set(actor, current);
  return current.finally(() => { if (pending.get(actor) === current) pending.delete(actor); });
}

export function setWounds(actor, { value, max, pools, expected } = {}) {
  return updateWoundActor(actor, async () => {
    const current = getWounds(actor);
    if (expected && (expected.value !== current.value || expected.max !== current.max || expected.initialized !== current.initialized ||
        JSON.stringify(expected.pools) !== JSON.stringify(current.pools))) fail("Changed");
    const next = { value: value ?? current.value, max: max ?? current.max };
    if (!validCounts(next) || next.value > next.max) fail("InvalidCounts");
    let updatedPools;
    if (pools !== undefined) {
      if (!Array.isArray(pools) || pools.some(pool => typeof pool?.name !== "string" || !pool.name.trim() ||
          pool.name.length > 120 || !unsigned(pool.value) || (pool.id != null && !validId(pool.id))) ||
          !Number.isSafeInteger(pools.reduce((sum, pool) => sum + pool.value, 0))) fail("InvalidPools");
      updatedPools = pools.map(pool => ({ id: pool.id ?? foundry.utils.randomID(), name: pool.name.trim(), value: pool.value }));
      if (new Set(updatedPools.map(pool => pool.id)).size !== updatedPools.length) fail("InvalidPools");
    }
    const { path } = storage(actor);
    await actor.update({ [`${path}.value`]: next.value, [`${path}.max`]: next.max,
      ...(current.initialized && current.max === next.max && recordWoundLoss(actor, current, next.value)),
      ...(next.value >= next.max && actor.getFlag(scope, "recovery")?.care && { "flags.doombc.recovery.care": false }),
      ...(updatedPools && { "flags.doombc.ablativeWounds": updatedPools }) });
    return getWounds(actor);
  });
}

function damageSource(message) {
  if (!message?.isContentVisible || !message.author) return null;
  const damage = message.getFlag(scope, "damageResult");
  if (!validId(damage?.attackId) || !Array.isArray(damage.hits) || !damageTypes.includes(damage.damageType)) return null;
  const source = damage.sourceMessageId ? game.messages.get(damage.sourceMessageId) :
    game.messages.find(entry => entry.getFlag(scope, "attackHit")?.id === damage.attackId);
  if (!source?.isContentVisible || !source.author) return null;
  const attack = source.getFlag(scope, "attackHit");
  if (attack?.id !== damage.attackId || !validId(attack.combatId) || damage.combatId && damage.combatId !== attack.combatId ||
      damage.attackerId && damage.attackerId !== attack.attackerId) return null;
  const combat = game.combats.get(attack.combatId);
  const attacker = combat?.combatants.get(attack.attackerId);
  if (message.author.id !== source.author.id && !message.author.isGM && !attacker?.testUserPermission(message.author, "OWNER")) return null;
  const secondary = source.getFlag(scope, "secondaryAttackHits");
  const attackHits = [attack, ...(Array.isArray(secondary) ? secondary : [])];
  return { combat, attack, damage, attackHits };
}

export function hasExtremeEffect(hit) {
  return Number.isSafeInteger(hit?.extremeRoll) && hit.extremeRoll >= 1 && hit.extremeRoll <= 5;
}

export async function getWoundTargets(message) {
  const context = damageSource(message);
  if (!context) return [];
  const { combat, attack, damage, attackHits } = context;
  const targets = [];
  const targetIds = new Set(damage.hits.filter(hit => validId(hit?.targetId) &&
    (hit.woundDamage > 0 || hasExtremeEffect(hit) || hasDamageStun(hit))).map(hit => hit.targetId));
  for (const id of targetIds) {
    const hits = damage.hits.filter(hit => hit?.targetId === id);
    const actorUuid = hits[0].targetActorUuid;
    if (hits.some(hit => !unsigned(hit.woundDamage) || !hitLocations.includes(hit.impact?.location) ||
        typeof hit.id !== "string" || hit.targetActorUuid !== actorUuid ||
        !attackHits.some(source => source?.targetId === id && hit.id.startsWith(`${source.id}:`))) ||
        new Set(hits.map(hit => hit.id)).size !== hits.length) continue;
    const combatant = combat?.combatants.get(id);
    const actor = combatant?.actor ?? (actorUuid && await fromUuid(actorUuid));
    if (actor?.documentName !== "Actor" || !actor.isOwner || (actorUuid && actor.uuid !== actorUuid)) continue;
    const key = `${attack.combatId}:${attack.id}:${id}`;
    const applied = actor.getFlag(scope, applicationsKey)?.[key] ?? null;
    const hasWoundDamage = hits.some(hit => hit.woundDamage > 0);
    const hasStun = Boolean(combat?.started && combatant && hits.some(hasDamageStun));
    if (!hasWoundDamage && !hasStun && !hits.some(hasExtremeEffect) && !applied) continue;
    targets.push({ id, key, actor, combatant, name: combatant?.name ?? actor.name, hits, damageType: damage.damageType,
      attackerId: attack.attackerId, hasWoundDamage, hasStun, applied });
  }
  return targets;
}

// DoomBC Core, p. 42. Each separately landed hit uses the final negative total for its critical effects.
function subtractWounds({ value, pools }, hits, damageType) {
  const spent = pools.map(pool => ({ ...pool }));
  const results = [];
  for (const hit of hits) {
    if (!hit.woundDamage) continue;
    let remaining = hit.woundDamage;
    const ablative = [];
    for (const pool of spent) {
      const amount = Math.min(remaining, pool.value);
      if (!amount) continue;
      pool.value -= amount;
      remaining -= amount;
      ablative.push({ id: pool.id, name: pool.name, spent: amount });
    }
    const before = value;
    value -= remaining;
    if (!Number.isSafeInteger(value)) fail("InvalidCounts");
    const critical = remaining > 0 && value < 0 ? {
      level: -value, location: hit.impact.location, damageType
    } : null;
    results.push({ hitId: hit.id, damage: hit.woundDamage, ablative, before, after: value, ...(critical && { critical }) });
  }
  return { value, pools: spent, hits: results };
}

export async function applyDamageWounds(message, targetId) {
  const target = (await getWoundTargets(message)).find(entry => entry.id === targetId);
  if (!target) fail("DamageUnavailable");
  const { actor, key } = target;
  return updateWoundActor(actor, async () => {
    const receiptPath = `flags.doombc.${applicationsKey}.${key}`;
    const previous = actor.getFlag(scope, applicationsKey)?.[key];
    if (previous?.protected) return previous;
    if (!previous && getDivineProtection(actor)) {
      const { value, ablative } = getWounds(actor);
      const result = { targetId, before: value, after: value, ablativeBefore: ablative, ablativeAfter: ablative, hits: [], protected: true };
      await actor.update({ [receiptPath]: result });
      return result;
    }
    if (!previous && (isDeathPending(actor) || getDeathState(actor)?.phase === "dead" || actor.statuses?.has("dead"))) fail("DamageUnavailable");
    let result = previous;
    if (!result) {
      const current = getWounds(actor);
      if (target.hasWoundDamage && !current.initialized) fail("Uninitialized");
      const next = subtractWounds(current, target.hits, target.damageType);
      const stun = target.hasStun ? await prepareDamageStun(target) : null;
      result = { targetId, before: current.value, after: next.value,
        ablativeBefore: current.ablative, ablativeAfter: next.pools.reduce((sum, pool) => sum + pool.value, 0), hits: next.hits,
        ...(stun && { stun }) };
      const { path } = storage(actor);
      await writeUnabsorbedDamage(actor, wake => actor.update({ ...wake,
        ...(target.hasWoundDamage && { [`${path}.value`]: next.value, "flags.doombc.ablativeWounds": next.pools }),
        ...recordWoundLoss(actor, current, next.value),
        [receiptPath]: result }), target.hasWoundDamage);
    } else {
      await writeUnabsorbedDamage(actor, () => {}, false);
    }
    if (target.hasStun && !result.stun?.applied) {
      if (!result.stun) {
        result = { ...result, stun: await prepareDamageStun(target) };
        await actor.update({ [receiptPath]: result });
      }
      await applyDamageStun(target, result.stun);
      result = { ...result, stun: { ...result.stun, applied: true } };
      await actor.update({ [`${receiptPath}.stun.applied`]: true });
    }
    return result;
  });
}
