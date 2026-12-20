import { logger } from "../core/logger.js";
import { getActorCoreSubrace } from "../data/core-subraces.js";
import { getCoreRacePatronage } from "../data/core-character-profiles.js";
import { getPostPatronageStep } from "./set-aptitudes.js";
import { getCultElitePatronageLock } from "./elite-archetype-benefits.js";

import {
  getPatronage,
  isValidPatronage
} from "../data/patronage-data.js";

export function getPatronageLock(actor) {
  const race = actor.items?.find(item => item.type === "race");
  const patronage = getCoreRacePatronage(race);
  if (patronage) return { name: race.name, patronage };
  const subrace = getActorCoreSubrace(actor);
  return subrace?.patronage ? subrace : getCultElitePatronageLock(actor);
}

export async function setPatronage(
  actor,
  patronageId
) {
  if (!actor || actor.documentName !== "Actor") {
    throw new Error(
      "DoomBC | setPatronage: Actor не найден."
    );
  }

  if (actor.type !== "character") {
    throw new Error(
      `DoomBC | Actor "${actor.name}" не является character.`
    );
  }

  if (actor.system.creation.step !== "patronage") {
    throw new Error(
      `DoomBC | Нельзя выбрать Покровительство на этапе "${actor.system.creation.step}".`
    );
  }

  if (actor.system.creation.completed.patronage) {
    throw new Error(
      "DoomBC | Покровительство уже подтверждено."
    );
  }

  const id =
    String(patronageId ?? "")
      .trim()
      .toLowerCase();

  if (!isValidPatronage(id)) {
    throw new Error(
      `DoomBC | Неизвестное Покровительство: ${patronageId}`
    );
  }

  const lock = getPatronageLock(actor);
  if (lock && id !== lock.patronage) {
    throw new Error(`DoomBC | Профиль «${lock.name}» требует Покровительство ${lock.patronage}.`);
  }

  const patronage =
    getPatronage(id);

  if (id === "undivided") {
    await actor.update({
      "system.patronage":
        patronage.id,

      "system.patronageStereotype":
        "",

      "system.creation.completed.patronage":
        true,

      ...getPostPatronageStep()
    });

    logger.info(
      `Patronage selected: ${patronage.name} -> ${actor.name}`
    );

    return actor;
  }

  await actor.update({
    "system.patronage":
      patronage.id,

    "system.patronageStereotype":
      "",

    "system.creation.completed.patronage":
      false,

    "system.creation.step":
      "patronage"
  });

  logger.info(
    `Patronage selected: ${patronage.name} -> ${actor.name}. Stereotype required.`
  );

  return actor;
}
