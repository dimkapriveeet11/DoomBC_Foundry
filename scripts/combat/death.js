import { getSpaceMarineFlag } from "../character/space-marine.js";
import { findTalent, getCharacteristicValue } from "../character/talent-prerequisites.js";
import { logger } from "../core/logger.js";
import { rollBasicTest } from "../rules/basic-test.js";
import { getToughnessBonus } from "./armor.js";
import { deathPath, getDeathSession, getDeathState, getDivineProtection } from "./death-state.js";
import { cancelDamageStun } from "./damage-stun.js";
import { setBloodLoss } from "./bleeding.js";
import { clearCombatStatuses, getWorldStatusActors } from "./status-effects.js";
import { combatStatuses } from "./status-rules.js";
import { cancelLethalWound, getWounds, updateWoundActor, writeRecoveredWounds } from "./wounds.js";

const scope = "doombc";
const hazards = ["bleeding", "burning", "suffocation", "poison", "gangrene"];
const gods = ["khorne", "nurgle", "slaanesh", "tzeentch"];
const causes = ["manual", "critical", "bleeding", "burning", "suffocation"];
const rolls = { miracle: { faces: 10, surcharge: 10 }, protection: { faces: 5, surcharge: 5 } };
const localize = key => game.i18n.localize(`DOOMBC.Death.${key}`);
const fail = key => { throw new Error(localize(key)); };
const receiptPath = key => `flags.doombc.deathReceipts.${key}`;

function canInvokeGods(actor) {
  return actor.type === "character" && actor.system.isChaosAligned !== false && !actor.system.isMinion && actor.system.infamy?.value > 0;
}

function canSuspend(actor, cause) {
  if (cause?.kind !== "critical" || !actor.items.some(item => item.type === "race" && getSpaceMarineFlag(item) === true) ||
      !Number.isSafeInteger(getCharacteristicValue(actor, "willpower"))) return false;
  const { initialized, value } = getWounds(actor);
  const limit = findTalent(actor, "herosSleep") ? 10 + getToughnessBonus(actor) : 15;
  return initialized && (cause.wounds ?? value) >= -limit;
}

export function getDeathChoices(actor) {
  const state = getDeathState(actor);
  if (!actor?.isOwner || state?.phase !== "pending") return [];
  const membrane = canSuspend(actor, state.cause) && !state.membrane;
  if (state.quote) return ["acceptCost", ...(membrane ? ["cancelCost"] : [])];
  if (state.tried.length && membrane) return ["membrane"];
  const choices = canInvokeGods(actor) ? Object.keys(rolls).filter(method => !state.tried.includes(method)) : [];
  if (membrane) choices.push("membrane");
  const canAcceptDeath = !state.required || state.appeal?.success || !choices.length;
  if (state.required && !state.appeal) choices.push("appeal");
  if (canAcceptDeath) choices.push("die");
  return choices;
}

async function syncDeathEffects(actor, state) {
  const protection = getDivineProtection(actor);
  const statuses = state.phase === "dead" ? ["dead"] : state.phase === "pending" ? ["dying"] :
    state.phase === "suspended" ? ["suspended", "unconscious"] : protection ?
      ["divineProtection", ...(protection.asleep ? ["unconscious"] : [])] : [];
  const managed = actor.effects.filter(effect => effect.getFlag(scope, "deathManaged"));
  const matching = managed.find(effect => !effect.disabled && effect.statuses.size === statuses.length &&
    statuses.every(id => effect.statuses.has(id)));
  if (statuses.length && !matching) {
    const [id] = statuses;
    await actor.createEmbeddedDocuments("ActiveEffect", [{
      name: game.i18n.localize(`DOOMBC.Status.${id}`), img: `icons/svg/${combatStatuses[id]}.svg`, statuses,
      flags: { doombc: { deathManaged: true }, ...(id === "dead" && { core: { overlay: true } }) }
    }]);
  }
  const obsolete = managed.filter(effect => effect !== matching).map(effect => effect.id);
  if (obsolete.length) await actor.deleteEmbeddedDocuments("ActiveEffect", obsolete);
}

async function reconcile(actor, state) {
  if (state.cleanupHit) {
    await cancelDamageStun(actor, state.cause.woundKey, state.cause.hitId);
    await actor.update({ [`${deathPath}.cleanupHit`]: false });
  }
  if (state.cleanup?.length) {
    await clearCombatStatuses(actor, state.cleanup);
    if (state.cleanup.includes("bleeding")) await setBloodLoss(actor, 0);
    await actor.update({ [`${deathPath}.cleanup`]: [] });
  }
  await syncDeathEffects(actor, state);
  return getDeathState(actor);
}

// Called by the wound and critical workflow while it holds the actor update queue.
export async function recordDeathLocked(actor, { key, kind = "manual", combatant, woundKey, hitId, wounds } = {}) {
  if (!causes.includes(kind) || (key != null && !/^[\w:%-]{1,600}$/.test(key))) fail("Unavailable");
  const previous = getDeathState(actor);
  if (key && actor.getFlag(scope, "deathReceipts")?.[key]) {
    if (previous?.id === key) await reconcile(actor, previous);
    return previous;
  }
  if (getDivineProtection(actor)) return { phase: "protected" };
  if (["pending", "dead", "suspended"].includes(previous?.phase) || actor.statuses?.has("dead")) return previous ?? { phase: "dead" };
  const session = getDeathSession();
  const cause = { kind, woundKey: woundKey ?? null, hitId: hitId ?? null, wounds: Number.isSafeInteger(wounds) ? wounds : null };
  const canSave = canInvokeGods(actor);
  const required = canSave && gods.includes(actor.system.patronage) && previous?.session !== session && actor.system.corruption < 95;
  const id = key ?? foundry.utils.randomID();
  const state = {
    id, cause, session, phase: canSave || canSuspend(actor, cause) ? "pending" : "dead", required,
    combatId: combatant?.parent?.id ?? null, quote: null, appeal: null, membrane: null, tried: [], outcome: null,
    protection: null, cleanup: [], cleanupHit: false
  };
  await actor.update({ [deathPath]: state, [receiptPath(id)]: true });
  return reconcile(actor, state);
}

export function recordDeath(actor, options) {
  return updateWoundActor(actor, () => recordDeathLocked(actor, options));
}

function checkedRoll({ target, roll, success }) {
  return { target, roll, success };
}

async function rollCost(actor, method) {
  const { faces, surcharge } = rolls[method];
  const infamyLoss = (await new Roll(`1d${faces}`).evaluate()).total + surcharge;
  const corruptionGain = (await new Roll(`1d${faces}`).evaluate()).total;
  return projectCost(actor, { method, infamyLoss, corruptionGain });
}

function projectCost(actor, cost) {
  return { ...cost, infamy: Math.max(0, actor.system.infamy.value - cost.infamyLoss),
    corruption: actor.system.corruption + cost.corruptionGain };
}

async function commitCost(actor, state, outcome) {
  const success = outcome.infamy > 0;
  const protection = success && outcome.method === "protection";
  const cleanupHit = success && outcome.method === "miracle" && Boolean(state.cause.woundKey);
  const next = { ...state, quote: null, phase: success ? "saved" : "dead", outcome: { ...outcome, success },
    cleanupHit,
    protection: protection ? { session: state.session, asleep: true, combatId: state.combatId } : null,
    cleanup: protection ? hazards : success && ["bleeding", "burning", "suffocation"].includes(state.cause.kind) ? [state.cause.kind] : [] };
  const changes = { [deathPath]: next, "system.infamy.value": outcome.infamy, "system.corruption": outcome.corruption };
  if (protection) changes["flags.doombc.scheduledDeath"] = null;
  const { value, initialized } = getWounds(actor);
  if (protection && initialized && value < 0) await writeRecoveredWounds(actor, 0, changes);
  else if (cleanupHit) {
    await cancelLethalWound(actor, state.cause.woundKey, state.cause.hitId, changes);
  } else await actor.update(changes);
  return reconcile(actor, next);
}

// DoomBC Core, pp. 7, 50 and 94. The membrane can precede either divine option.
export function resolveDeath(actor, id, method, { allyCanRevive = false } = {}) {
  return updateWoundActor(actor, async () => {
    const state = getDeathState(actor);
    if (!state || state.id !== id) fail("Unavailable");
    if (state.phase !== "pending") return reconcile(actor, state);
    if (!getDeathChoices(actor).includes(method)) fail("Unavailable");
    if (Object.hasOwn(rolls, method)) {
      const quote = await rollCost(actor, method);
      if ((!quote.infamy || quote.corruption >= 100) && canSuspend(actor, state.cause) && !state.membrane) {
        await actor.update({ [`${deathPath}.quote`]: quote });
        return getDeathState(actor);
      }
      return commitCost(actor, state, quote);
    }
    if (method === "acceptCost") {
      const current = projectCost(actor, state.quote);
      if (current.infamy === state.quote.infamy && current.corruption === state.quote.corruption) return commitCost(actor, state, current);
      await actor.update({ [`${deathPath}.quote`]: current });
      return getDeathState(actor);
    }
    if (method === "cancelCost") {
      await actor.update({ [`${deathPath}.quote`]: null, [`${deathPath}.tried`]: [...state.tried, state.quote.method] });
      return getDeathState(actor);
    }
    if (method === "appeal") {
      if (allyCanRevive !== true) fail("AllyRequired");
      const test = await rollBasicTest(actor, { characteristic: "infamy", modifiers: [30], context: "solo" });
      await actor.update({ [`${deathPath}.appeal`]: checkedRoll(test) });
      return getDeathState(actor);
    }
    if (method === "membrane") {
      const options = { characteristic: "willpower", modifiers: [30], context: "solo" };
      const first = await rollBasicTest(actor, options);
      const reroll = !first.success && findTalent(actor, "herosSleep") ? await rollBasicTest(actor, options) : null;
      const membrane = { ...checkedRoll(reroll ?? first), ...(reroll && { rerolledFrom: first.roll }) };
      const phase = membrane.success ? "suspended" : canInvokeGods(actor) ? "pending" : "dead";
      const next = { ...state, phase, membrane };
      await actor.update({ [deathPath]: next });
      return reconcile(actor, next);
    }
    const next = { ...state, phase: "dead" };
    await actor.update({ [deathPath]: next });
    return reconcile(actor, next);
  });
}

export function closeDeathScene(actor) {
  if (!game.user.isGM) fail("Permission");
  return updateWoundActor(actor, async () => {
    const protection = getDivineProtection(actor);
    if (!protection?.asleep) return;
    await actor.update({ [`${deathPath}.protection.asleep`]: false });
    return reconcile(actor, getDeathState(actor));
  });
}

export function endDeathProtection(actor) {
  if (!game.user.isGM) fail("Permission");
  return updateWoundActor(actor, async () => {
    if (!getDivineProtection(actor)) return;
    await actor.update({ [`${deathPath}.protection`]: null });
    return reconcile(actor, getDeathState(actor));
  });
}

export function releaseDeathStatus(actor) {
  if (!game.user.isGM) fail("Permission");
  return updateWoundActor(actor, async () => {
    const state = getDeathState(actor);
    if (!["dead", "suspended"].includes(state?.phase)) fail("Unavailable");
    const next = { ...state, phase: "released", cleanup: [] };
    await actor.update({ [deathPath]: next });
    return reconcile(actor, next);
  });
}

export async function reconcileWorldDeaths(closedCombat) {
  if (!game.user.isActiveGM) return;
  for (const actor of getWorldStatusActors()) {
    if (!getDeathState(actor)) continue;
    await updateWoundActor(actor, async () => {
      const protection = getDivineProtection(actor);
      if (protection?.asleep && protection.combatId &&
          (closedCombat?.id === protection.combatId || !game.combats?.get(protection.combatId)?.started)) {
        await actor.update({ [`${deathPath}.protection.asleep`]: false });
      }
      await reconcile(actor, getDeathState(actor));
    }).catch(error => logger.warn("Unable to synchronize DoomBC death state", error));
  }
}
