import { logger } from "../core/logger.js";
import { getCoreRaceKey } from "../data/core-character-profiles.js";
import { getCoreSubrace, getCoreSubraceSource } from "../data/core-subraces.js";
import { applyAbilityGrants } from "./starting-abilities.js";
import { withAdvancementUpdate } from "./advancement-update.js";
import { startingResourceUpdate } from "./starting-resources.js";

export async function applySubrace(actor, subrace, options) {
  if (!actor || actor.documentName !== "Actor") throw new Error("DoomBC | applySubrace: Actor не найден.");
  if (actor.type !== "character") throw new Error(`DoomBC | Actor "${actor.name}" не является character.`);
  return withAdvancementUpdate(actor, () => selectSubrace(actor, subrace, options));
}

async function finishMutation(actor, core) {
  await applyAbilityGrants(actor, core.grants, core);
  await actor.update({ "flags.doombc.pendingCoreSubrace": null });
  return actor;
}

async function selectSubrace(actor, subrace, options) {
  const { step } = actor.system.creation;
  const creating = step === "subrace";
  const fromKey = typeof subrace === "string";
  const selected = fromKey ? getCoreSubraceSource(subrace, options) : subrace;
  const core = getCoreSubrace(selected);
  if (!creating && !(core?.patronage && step === "complete")) {
    throw new Error(`DoomBC | Нельзя выбрать субрасу на этапе "${step}".`);
  }
  if (!core && (selected?.documentName !== "Item" || selected.type !== "subrace")) {
    throw new Error("DoomBC | Переданный Item не является субрасой.");
  }

  const race = actor.items.find(item => item.type === "race");
  if (!race) throw new Error("DoomBC | У персонажа отсутствует Race Item.");

  const existing = actor.items.find(item => item.type === "subrace");
  if (existing) {
    if (!creating && getCoreSubrace(existing)?.key === core.key && actor.flags?.doombc?.pendingCoreSubrace === core.key) {
      return finishMutation(actor, core);
    }
    throw new Error(`DoomBC | У персонажа уже выбрана субраса "${existing.name}".`);
  }

  const source = fromKey ? selected : core ? getCoreSubraceSource(core.key, options ?? core.selected) : selected.toObject();
  const { parentRace, xpCost = 0, corruption = 0 } = source.system;
  const requiredRace = String(parentRace ?? "").trim().toLowerCase();
  const actorRace = String(race.name ?? "").trim().toLowerCase();
  if (core ? getCoreRaceKey(race) !== core.race : requiredRace && requiredRace !== actorRace) {
    throw new Error(`DoomBC | Субраса "${source.name}" требует расу "${parentRace}".`);
  }
  if (!creating && (actor.system.patronage !== core.patronage || !actor.system.creation.completed?.patronage)) {
    throw new Error(`DoomBC | Субраса "${source.name}" требует подтверждённое Покровительство ${core.patronage}.`);
  }

  const totalXP = Number(actor.system.experience.total ?? 0);
  const spentXP = Number(actor.system.experience.spent ?? 0);
  const cost = Number(xpCost);
  const availableXP = totalXP - spentXP;
  if (cost > availableXP) {
    throw new Error(`DoomBC | Недостаточно опыта для "${source.name}". Нужно ${cost} XP, доступно ${availableXP} XP.`);
  }

  const currentCorruption = Number(actor.system.corruption ?? 0);
  const corruptionBonus = Number(corruption);
  const updateData = {
    "system.experience.spent": spentXP + cost,
    ...(creating ? startingResourceUpdate(actor, { corruptionChange: corruptionBonus, pariah: core?.key === "pariah" }) :
      { "system.corruption": currentCorruption + corruptionBonus })
  };
  if (core?.key === "pariah") {
    updateData["system.corruption"] = 0;
    updateData["system.infamy.points"] = 0;
  }
  if (creating) {
    updateData["system.creation.completed.subrace"] = true;
    updateData["system.creation.step"] = "archetype";
  } else {
    // Record the XP charge and the pending grants in the same Actor update for safe retries.
    updateData["flags.doombc.pendingCoreSubrace"] = core.key;
  }
  if (core) {
    for (const [key, bonus] of Object.entries(core.bonuses ?? {})) {
      updateData[`system.characteristics.${key}.modifier`] = (actor.system.characteristics[key].modifier ?? 0) + bonus;
    }
    if (creating && core.patronage) {
      updateData["system.patronage"] = core.patronage;
      updateData["system.patronageStereotype"] = "";
    }
  }

  const [created] = await actor.createEmbeddedDocuments("Item", [source]);
  try {
    await actor.update(updateData);
  } catch (error) {
    const charged = creating ? actor.system.creation.completed?.subrace : actor.flags?.doombc?.pendingCoreSubrace === core.key;
    if (created?.id && !charged) await actor.deleteEmbeddedDocuments("Item", [created.id]);
    throw error;
  }

  logger.info(`Subrace applied: ${source.name} -> ${actor.name}`);
  logger.info(`XP spent: +${cost}; total spent ${spentXP + cost}/${totalXP}`);
  if (currentCorruption !== actor.system.corruption) logger.info(`Corruption changed: ${currentCorruption} -> ${actor.system.corruption}`);
  return creating ? actor : finishMutation(actor, core);
}
