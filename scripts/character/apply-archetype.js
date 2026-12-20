import { logger } from "../core/logger.js";
import { getCoreArchetype, getCoreProfile, getCoreRaceKey, isCoreArchetypeAvailable } from "../data/core-character-profiles.js";
import { getActorCoreSubrace, isArchetypeAllowedForSubrace } from "../data/core-subraces.js";
import { startingCreditTypes } from "../data/starting-profile-fields.js";
import { getMentalDisorder } from "../data/mental-disorders.js";

const CHARACTERISTICS = [
  "weaponSkill",
  "ballisticSkill",
  "strength",
  "toughness",
  "agility",
  "intelligence",
  "perception",
  "willpower",
  "fellowship"
];
const applying = new WeakSet();

function normalize(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

export async function applyArchetype(
  actor,
  archetype,
  { characteristicBonuses } = {}
) {
  if (!actor || actor.documentName !== "Actor") {
    throw new Error(
      "DoomBC | applyArchetype: Actor не найден."
    );
  }

  if (applying.has(actor)) throw new Error("DoomBC | Дождитесь применения архетипа.");
  applying.add(actor);
  try {
    return await selectArchetype(actor, archetype, characteristicBonuses);
  } finally {
    applying.delete(actor);
  }
}

async function selectArchetype(actor, archetype, chosenBonuses) {
  if (actor.type !== "character") {
    throw new Error(
      `DoomBC | Actor "${actor.name}" не является character.`
    );
  }

  if (actor.system.creation.step !== "archetype") {
    throw new Error(
      `DoomBC | Нельзя выбрать архетип на этапе "${actor.system.creation.step}".`
    );
  }

  const profile = typeof archetype === "string" ? getCoreProfile("archetype", archetype) : null;
  if (!profile && (
    !archetype ||
    archetype.documentName !== "Item" ||
    archetype.type !== "archetype"
  )) {
    throw new Error(
      "DoomBC | Переданный Item не является архетипом."
    );
  }

  const race = actor.items.find(
    item => item.type === "race"
  );

  if (!race) {
    throw new Error(
      "DoomBC | У персонажа отсутствует Race Item."
    );
  }

  const existingArchetype = actor.items.find(
    item => item.type === "archetype"
  );

  if (existingArchetype) {
    throw new Error(
      `DoomBC | У персонажа уже выбран архетип "${existingArchetype.name}".`
    );
  }

  const selected = profile ?? archetype;
  const core = getCoreArchetype(selected);
  const allowedRaces =
    Array.from(selected.system.allowedRaces ?? [])
      .map(normalize);

  if (
    (core && !isCoreArchetypeAvailable(core.key, getCoreRaceKey(race))) ||
    (allowedRaces.length > 0 && !allowedRaces.includes(normalize(race.name)))
  ) {
    throw new Error(
      `DoomBC | Архетип "${selected.name}" недоступен для расы "${race.name}".`
    );
  }

  const subrace = getActorCoreSubrace(actor);
  if (!isArchetypeAllowedForSubrace(subrace, core?.key, selected.system)) {
    throw new Error(`DoomBC | Архетип "${selected.name}" недоступен для субрасы "${subrace.name}".`);
  }

  const bonusChoices = core?.characteristicBonusChoices;
  let bonuses = selected.system.characteristicBonuses;
  if (bonusChoices) {
    const entries = Object.entries(chosenBonuses ?? {});
    if (entries.length !== bonusChoices.amounts.length ||
        entries.some(([key]) => !bonusChoices.options.includes(key)) ||
        !bonusChoices.amounts.every(amount => entries.some(([, bonus]) => bonus === amount))) {
      throw new Error("DoomBC | Нумен должен выбрать две разные характеристики для бонусов +5 и +2.");
    }
    bonuses = Object.fromEntries(entries);
  } else if (chosenBonuses !== undefined) {
    throw new Error("DoomBC | Этот архетип не предлагает выбора бонусов характеристик.");
  }

  const updateData = {};
  const { startingCredits, psykerBinding, corruptionBonus = 0, corruptionFormula, randomStartingDisorder } = selected.system;
  for (const type of startingCreditTypes) {
    const granted = startingCredits?.[type] ?? 0;
    if (granted > 0) {
      const current = actor.system.experience?.startingCredits?.[type] ?? 0;
      updateData[`system.experience.startingCredits.${type}`] = current + granted;
    }
  }
  if (psykerBinding) updateData["system.psykerBinding"] = psykerBinding;

  const formula = corruptionFormula?.trim();
  const rolledCorruption = formula ? (await new Roll(formula).evaluate()).total : 0;
  const corruption = corruptionBonus + rolledCorruption;
  if (!Number.isSafeInteger(corruption) || corruption < 0) {
    throw new Error("DoomBC | Бонус Порчи архетипа должен быть целым неотрицательным числом.");
  }
  if (corruption > 0) updateData["system.corruption"] = (actor.system.corruption ?? 0) + corruption;

  if (randomStartingDisorder) {
    const roll = (await new Roll("1d100").evaluate()).total;
    updateData["flags.doombc.startingDisorder"] = {
      name: getMentalDisorder(roll), roll, severity: 0, minimumSeverity: -2, incurable: true
    };
  }

  for (const key of CHARACTERISTICS) {
    const bonus = Number(
      bonuses[key] ?? 0
    );

    if (bonus === 0) continue;

    const current =
      Number(actor.system.characteristics[key].modifier ?? 0);

    updateData[
      `system.characteristics.${key}.modifier`
    ] = current + bonus;
  }

  const woundsFormula =
    String(selected.system.woundsFormula ?? "")
      .trim();

  const raceWoundsBonus = race.system.woundsBonus ?? 0;
  if (woundsFormula || raceWoundsBonus) {
    const baseWounds = woundsFormula ? (await new Roll(woundsFormula).evaluate()).total : actor.system.wounds?.max;
    const wounds = Math.max(0, Number(baseWounds ?? 0) + raceWoundsBonus);
    updateData["system.wounds.max"] = wounds;
    updateData["system.wounds.value"] = wounds;
    logger.info(`Starting Wounds: ${wounds}`);
  }

  const itemSource = profile ?? archetype.toObject();
  if (bonusChoices) itemSource.system.characteristicBonuses = bonuses;
  const [created] = await actor.createEmbeddedDocuments("Item", [itemSource]);

  updateData[
    "system.creation.completed.archetype"
  ] = true;

  updateData[
    "system.creation.step"
  ] = "aspiration";

  try {
    await actor.update(updateData);
  } catch (error) {
    if (created?.id && actor.system.creation.step === "archetype") {
      await actor.deleteEmbeddedDocuments("Item", [created.id]);
    }
    throw error;
  }

  logger.info(
    `Archetype applied: ${selected.name} -> ${actor.name}`
  );

  return actor;
}
