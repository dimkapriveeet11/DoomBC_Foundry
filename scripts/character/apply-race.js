import { logger } from "../core/logger.js";
import { getCoreProfile } from "../data/core-character-profiles.js";
import { configureSpliceRace } from "../data/splice-adaptations.js";
import { withAdvancementUpdate } from "./advancement-update.js";
import { startingResourceUpdate } from "./starting-resources.js";

const CHARACTERISTIC_KEYS = [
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

export async function applyRace(actor, race, { adaptations } = {}) {
  if (!actor || actor.documentName !== "Actor") {
    throw new Error(
      "DoomBC | applyRace: Actor не найден."
    );
  }

  if (actor.type !== "character") {
    throw new Error(
      `DoomBC | applyRace: Actor "${actor.name}" не является character.`
    );
  }

  return withAdvancementUpdate(actor, () => selectRace(actor, race, adaptations));
}

async function selectRace(actor, race, adaptations) {
  const profile = typeof race === "string" ? getCoreProfile("race", race) : null;
  if (!profile && (
    !race ||
    race.documentName !== "Item" ||
    race.type !== "race"
  )) {
    throw new Error(
      "DoomBC | applyRace: Race Item не найден."
    );
  }

  if (race === "splice") {
    configureSpliceRace(profile, adaptations);
  } else if (adaptations !== undefined) {
    throw new Error("DoomBC | Адаптации выбираются у профиля Сплайса.");
  }

  const raceData = profile?.system ?? race.system.toObject();
  const updateData = {};

  if (race === "replicant" && actor.flags?.doombc?.replicantLifespan == null) {
    updateData["flags.doombc.replicantLifespan"] = (await new Roll("15+1d5").evaluate()).total;
  }

  for (const key of CHARACTERISTIC_KEYS) {
    updateData[
      `system.characteristics.${key}.base`
    ] = raceData.characteristics[key] ?? 0;
  }

  Object.assign(updateData, startingResourceUpdate(actor, {
    race: profile ?? race, infamy: raceData.infamy ?? 0, corruption: raceData.corruption ?? 0
  }));

  // Character Builder
  updateData["system.creation.completed.race"] = true;
  updateData["system.creation.step"] =
    "characteristics";

  await actor.update(updateData);

  // У Actor может быть только одна выбранная раса.
  const oldRaceItems = actor.items.filter(
    item => item.type === "race"
  );

  if (oldRaceItems.length > 0) {
    await actor.deleteEmbeddedDocuments(
      "Item",
      oldRaceItems.map(item => item.id)
    );
  }

  // Добавляем выбранную Race Item внутрь Actor.
  const embeddedRaceData = profile ?? race.toObject();

  delete embeddedRaceData._id;
  delete embeddedRaceData.folder;
  delete embeddedRaceData.sort;
  delete embeddedRaceData.ownership;

  embeddedRaceData.flags ??= {};
  embeddedRaceData.flags.doombc ??= {};
  if (!profile) embeddedRaceData.flags.doombc.sourceUuid = race.uuid;

  await actor.createEmbeddedDocuments(
    "Item",
    [embeddedRaceData]
  );

  logger.info(
    `Race applied: ${embeddedRaceData.name} → ${actor.name}`
  );

  logger.debug(
    `Character Builder: race complete, next step = characteristics`
  );

  return actor;
}
