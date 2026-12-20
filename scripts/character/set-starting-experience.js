import { logger } from "../core/logger.js";
import { getStartingAbilities } from "./starting-abilities.js";
import { withAdvancementUpdate } from "./advancement-update.js";
import { isCreatingCharacter, startingResourceUpdate } from "./starting-resources.js";

export async function setStartingExperience(actor, amount, { applyFastLearner = false } = {}) {
  if (!actor || actor.documentName !== "Actor") {
    throw new Error(
      "DoomBC | setStartingExperience: Actor не найден."
    );
  }

  if (actor.type !== "character") {
    throw new Error(
      `DoomBC | Actor "${actor.name}" не является character.`
    );
  }

  return withAdvancementUpdate(actor, () => applyStartingExperience(actor, amount, applyFastLearner));
}

async function applyStartingExperience(actor, amount, applyFastLearner) {
  const baseXP = Number(amount);

  if (!Number.isSafeInteger(baseXP) || baseXP < 0) {
    throw new Error(
      `DoomBC | Недопустимое количество стартового XP: ${amount}`
    );
  }

  const fastLearner = applyFastLearner && getStartingAbilities(actor).grants.find(
    grant => grant.type === "trait" && grant.key === "fastLearner"
  );
  const xp = baseXP + Math.round(baseXP * (fastLearner?.value ?? 0) / 100);
  if (!Number.isSafeInteger(xp)) throw new Error("DoomBC | Стартовый XP выходит за допустимые числовые границы.");

  const spent = Number(
    actor.system.experience.spent ?? 0
  );

  if (xp < spent) {
    throw new Error(
      `DoomBC | Нельзя установить ${xp} XP: уже потрачено ${spent} XP.`
    );
  }

  await actor.update({
    "system.experience.total": xp,
    ...(isCreatingCharacter(actor) && startingResourceUpdate(actor, { baseXP }))
  });

  logger.info(
    `Starting XP set for ${actor.name}: ${xp}`
  );

  return actor;
}
