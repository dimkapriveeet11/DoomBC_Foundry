import { getCoreRaceKey, getCoreRacePatronage } from "../data/core-character-profiles.js";
import { applyAbilityGrants } from "./starting-abilities.js";

const thresholds = [30, 60, 90];
const choices = ["arms", "infamyPoints"];
const choosing = new WeakSet();

function getNagaRace(actor) {
  if (actor?.documentName !== "Actor" || actor.type !== "character") return null;
  const race = actor.items.find(item => item.type === "race");
  return race && getCoreRaceKey(race) === "naga" ? race : null;
}

function getEarnedRewards(actor, infamy) {
  const rewards = { ...actor.flags?.doombc?.nagaInfamyRewards };
  for (const threshold of thresholds) {
    if (infamy >= threshold && !Object.hasOwn(rewards, threshold)) rewards[threshold] = { reached: true };
  }
  return rewards;
}

function getArmsRating(actor) {
  const arms = actor.items.find(item => item.type === "trait" && item.flags?.doombc?.traitKey === "multipleArms");
  return arms?.flags.doombc.traitRating ?? 0;
}

// Core, p. 11. Record crossing in the same update as Infamy, even when the choice is deferred.
export function preUpdateNaga(actor, changes) {
  const race = getNagaRace(actor);
  if (!race) return;
  const patronage = Object.hasOwn(changes, "system.patronage") ? changes["system.patronage"] : changes.system?.patronage;
  if (patronage !== undefined && patronage !== getCoreRacePatronage(race)) {
    globalThis.ui?.notifications?.warn("DoomBC | Нага сохраняет Покровительство Слаанеш.");
    return false;
  }

  const infamy = changes["system.infamy.value"] ?? changes.system?.infamy?.value;
  if (infamy == null || !Number.isFinite(Number(infamy))) return;
  const reached = Math.max(Number(infamy), actor.system.infamy.value);
  const saved = actor.flags?.doombc?.nagaInfamyRewards ?? {};
  const newThresholds = thresholds.filter(threshold => reached >= threshold && !Object.hasOwn(saved, threshold));
  if (!newThresholds.length) return;

  const flags = changes.flags ??= {};
  const doombc = flags.doombc ??= {};
  const updates = doombc.nagaInfamyRewards ??= {};
  for (const threshold of newThresholds) (updates[threshold] ??= {}).reached = true;
}

export function getNagaInfamyRewards(actor) {
  if (!getNagaRace(actor)) return null;
  const infamy = actor.system.infamy.value;
  const earned = getEarnedRewards(actor, infamy);
  const armsRating = getArmsRating(actor);
  const pointsBonus = 2 * thresholds.filter(threshold => earned[threshold]?.choice === "infamyPoints").length;
  return {
    maxInfamyPoints: Math.floor(infamy / 10) + pointsBonus,
    rewards: thresholds.map(threshold => ({
      threshold,
      reached: Object.hasOwn(earned, threshold),
      choice: earned[threshold]?.choice ?? null,
      pendingApplication: (earned[threshold]?.armsRating ?? 0) > armsRating
    }))
  };
}

export async function selectNagaInfamyReward(actor, threshold, choice) {
  if (!getNagaRace(actor) || !actor.system.creation.completed?.abilities) {
    throw new Error("DoomBC | Сначала подтвердите стартовые способности Наги.");
  }
  if (!thresholds.includes(threshold) || !choices.includes(choice)) {
    throw new Error("DoomBC | Укажите порог 30, 60 или 90 и награду arms либо infamyPoints.");
  }
  if (choosing.has(actor)) throw new Error("DoomBC | Дождитесь применения награды Бесчестия.");

  choosing.add(actor);
  try {
    const rewards = getEarnedRewards(actor, actor.system.infamy.value);
    const reward = rewards[threshold];
    if (!reward) throw new Error(`DoomBC | Нага ещё не достигла Inf ${threshold}.`);
    if (reward.choice && reward.choice !== choice) throw new Error(`DoomBC | Награда за Inf ${threshold} уже выбрана.`);

    const armsRating = reward.armsRating ?? (choice === "arms" ?
      Math.max(4, getArmsRating(actor), ...Object.values(rewards).map(entry => entry.armsRating ?? 0)) + 2 : 0);
    if (!reward.choice) {
      await actor.update({
        [`flags.doombc.nagaInfamyRewards.${threshold}`]: { reached: true, choice, ...(armsRating && { armsRating }) }
      });
    }
    if (choice === "arms") {
      await applyAbilityGrants(actor, [{ type: "trait", key: "multipleArms", name: "Multiple Arms", value: armsRating }]);
    }
    return actor;
  } finally {
    choosing.delete(actor);
  }
}
