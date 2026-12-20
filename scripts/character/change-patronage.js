import { getPatronage, getPatronageStereotype, isValidPatronage } from "../data/patronage-data.js";
import { getRepricedExperience } from "./advancement-repricing.js";
import { withAdvancementUpdate } from "./advancement-update.js";
import { getPatronageLock } from "./set-patronage.js";

function assertCharacter(actor) {
  if (actor?.documentName !== "Actor" || actor.type !== "character") {
    throw new Error("DoomBC | Нужен Actor типа character.");
  }
}

function planPatronageChange(actor, patronageId, stereotypeId) {
  if (actor.system.creation?.step !== "complete") {
    throw new Error("DoomBC | Смена Покровительства доступна после создания персонажа.");
  }
  if (!isValidPatronage(patronageId)) throw new Error(`DoomBC | Неизвестное Покровительство: ${patronageId}.`);
  const patronage = getPatronage(patronageId).id;
  const lock = getPatronageLock(actor);
  if (lock && lock.patronage !== patronage) {
    throw new Error(`DoomBC | Профиль «${lock.name}» требует Покровительство ${lock.patronage}.`);
  }
  const previous = getPatronage(actor.system.patronage)?.id ?? "undivided";
  if (previous === patronage) throw new Error("DoomBC | Это Покровительство уже действует.");

  let patronageStereotype = "";
  const selected = String(stereotypeId ?? "").trim();
  if (patronage === "undivided") {
    if (selected) throw new Error("DoomBC | Неделимый персонаж не выбирает стереотип Покровительства.");
  } else {
    const stereotype = getPatronageStereotype(selected);
    if (!stereotype?.id) throw new Error("DoomBC | Укажите стереотип нового Покровительства.");
    if (stereotype.patronage !== patronage) {
      throw new Error(`DoomBC | Стереотип «${stereotype.name}» не относится к новому Покровительству.`);
    }
    patronageStereotype = stereotype.id;
  }

  const { spent, purchases } = getRepricedExperience(actor, { patronage, patronageStereotype });
  const { total, spent: spentBefore } = actor.system.experience;
  return {
    details: {
      previousPatronage: previous,
      patronage, patronageStereotype,
      spentBefore, spentAfter: spent,
      availableBefore: total - spentBefore,
      availableAfter: total - spent
    },
    purchases
  };
}

export function getPatronageChangeDetails(actor, patronageId, stereotypeId) {
  assertCharacter(actor);
  return planPatronageChange(actor, patronageId, stereotypeId).details;
}

export async function changePatronage(actor, patronageId, stereotypeId) {
  assertCharacter(actor);
  if (globalThis.game?.user && !game.user.isGM) {
    throw new Error("DoomBC | Смену Покровительства проводит ГМ.");
  }
  return withAdvancementUpdate(actor, async () => {
    const { details, purchases } = planPatronageChange(actor, patronageId, stereotypeId);
    await actor.update({
      "system.patronage": details.patronage,
      "system.patronageStereotype": details.patronageStereotype,
      "system.creation.completed.patronage": true,
      "system.experience.spent": details.spentAfter,
      "system.experience.purchases": purchases
    });
    return actor;
  });
}
