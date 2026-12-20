import { findTalent, getCharacteristicValue } from "../character/talent-prerequisites.js";
import { getSpaceMarineFlag } from "../character/space-marine.js";
import { logger } from "../core/logger.js";
import { getBasicTestDetails, rollPreparedBasicTest } from "../rules/basic-test.js";
import { getToughnessBonus } from "./armor.js";
import { isDeathPending } from "./death-state.js";
import { getWorldStatusActors } from "./status-effects.js";
import { getWounds, updateWoundActor, writeRecoveredWounds } from "./wounds.js";

export const recoveryModes = Object.freeze(["passive", "rest", "bed"]);
export const recoveryPath = "flags.doombc.recovery";
const day = 24 * 3600;

export function getInjuryLevel(actor, value, max) {
  if (value >= max) return "healthy";
  if (findTalent(actor, "hardy")) return "light";
  if (value < 0) return "critical";
  return max - value <= 2 * getToughnessBonus(actor) ? "light" : "heavy";
}

export function getRecoveryState(actor) {
  const saved = actor.getFlag("doombc", "recovery");
  return {
    mode: recoveryModes.includes(saved?.mode) ? saved.mode : "passive",
    care: saved?.care === true,
    since: Number.isFinite(saved?.since) ? saved.since : null
  };
}

// DoomBC Core, p. 49. Re-evaluate the injury after each interval.
export function getRecoveryDetails(actor, { value, max } = getWounds(actor), state = getRecoveryState(actor)) {
  const injury = getInjuryLevel(actor, value, max);
  const astartes = actor.items.some(item => item.type === "race" && getSpaceMarineFlag(item) === true);
  const mode = astartes ? (state.mode === "passive" ? "rest" : "bed") : state.mode;
  const treated = state.care && injury === "critical" ? "heavy" : injury;
  const interval = state.care && injury !== "critical" ? day / 3 : day;
  const toughness = getToughnessBonus(actor);
  const rates = {
    passive: { light: 1, heavy: "test", critical: 0 },
    rest: { light: Math.floor(toughness / 2), heavy: 1, critical: "test" },
    bed: { light: toughness, heavy: Math.ceil(toughness / 2), critical: 1 }
  };
  return { injury, mode, interval, rate: rates[mode][treated] ?? 0 };
}

export function setRecoveryMode(actor, mode, { endCare = false } = {}) {
  if (!recoveryModes.includes(mode) || typeof endCare !== "boolean") {
    throw new Error(game.i18n.localize("DOOMBC.Healing.InvalidMode"));
  }
  return updateWoundActor(actor, async () => {
    const before = getRecoveryState(actor);
    if (before.mode === mode && (!endCare || !before.care) && before.since != null) return before;
    const state = { mode, care: before.care && !endCare, since: game.time.worldTime };
    await actor.update({ [recoveryPath]: state });
    return state;
  });
}

function needsRecovery(actor, time) {
  const { initialized, value, max } = getWounds(actor);
  if (!initialized || value >= max || isDeathPending(actor) || actor.statuses?.has("dead")) return false;
  const state = getRecoveryState(actor);
  const { interval } = getRecoveryDetails(actor, { value, max }, state);
  return state.since == null || time - state.since >= interval;
}

export async function recoverWoundsAt(time) {
  if (!game.user.isActiveGM || !Number.isFinite(time)) return;
  for (const actor of getWorldStatusActors()) {
    if (!needsRecovery(actor, time)) continue;
    await updateWoundActor(actor, async () => {
      if (game.time.worldTime !== time || !needsRecovery(actor, time)) return;
      const { value: before, max } = getWounds(actor);
      const state = getRecoveryState(actor);
      let value = before;
      let since = state.since ?? time;
      const canTest = Number.isSafeInteger(getCharacteristicValue(actor, "toughness"));
      while (value < max) {
        const { interval, rate } = getRecoveryDetails(actor, { value, max }, state);
        const due = Math.floor((time - since) / interval);
        if (due < 1) break;
        if (rate === 0 || (rate === "test" && !canTest)) {
          since += due * interval;
          break;
        }
        let amount = rate;
        if (rate === "test") {
          const test = getBasicTestDetails(actor, { characteristic: "toughness", context: "solo" });
          if (test.target <= 0) {
            since += due * interval;
            break;
          }
          amount = (await rollPreparedBasicTest(test)).success ? 1 : 0;
        }
        since += interval;
        value = Math.min(max, value + amount);
      }
      if (game.time.worldTime !== time) return;
      const changes = { [`${recoveryPath}.since`]: since };
      if (value === before) await actor.update(changes);
      else await writeRecoveredWounds(actor, value, changes);
    }).catch(error => logger.warn("Unable to recover DoomBC Wounds", error));
  }
}
