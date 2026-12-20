import { getDefaultAdvancementMode } from "../core/settings.js";
import { ADVANCEMENT_MODES, validateAptitudes } from "../data/aptitudes.js";
import { getAdvancementMode } from "./advancement-costs.js";
import { getRepricedExperience } from "./advancement-repricing.js";
import { withAdvancementUpdate } from "./advancement-update.js";

export function getPostPatronageStep() {
  const mode = getDefaultAdvancementMode();
  return {
    "system.advancementMode": mode,
    "system.creation.step": mode === "patronage" ? "abilities" : "aptitudes"
  };
}

function assertCharacter(actor) {
  if (actor?.documentName !== "Actor" || actor.type !== "character") {
    throw new Error("DoomBC | Нужен Actor типа character.");
  }
}

export async function setAptitudes(actor, choices, { mode } = {}) {
  assertCharacter(actor);
  return withAdvancementUpdate(actor, async () => {
    const { step } = actor.system.creation;
    if (!["aptitudes", "abilities", "equipment", "complete"].includes(step)) {
      throw new Error(`DoomBC | Нельзя выбрать Склонности на этапе «${step}».`);
    }
    if (step !== "aptitudes" && globalThis.game?.user && !game.user.isGM) {
      throw new Error("DoomBC | Переход существующего персонажа на Склонности выполняет ГМ.");
    }
    if (actor.system.aptitudes?.length) throw new Error("DoomBC | Склонности уже выбраны.");
    const selected = validateAptitudes(choices);
    const pricing = mode ?? (step === "aptitudes" ? getAdvancementMode(actor) : "aptitudes");
    if (pricing === "patronage" || !Object.hasOwn(ADVANCEMENT_MODES, pricing) ||
        (step === "aptitudes" && pricing !== getAdvancementMode(actor))) {
      throw new Error("DoomBC | Выберите разрешённый режим со Склонностями.");
    }
    if (pricing === "combined" && !actor.system.creation.completed?.patronage) {
      throw new Error("DoomBC | Для смешанного режима завершите выбор Покровительства.");
    }
    const { spent, purchases } = getRepricedExperience(actor, { advancementMode: pricing, aptitudes: selected });
    const updates = {
      "system.experience.spent": spent,
      "system.experience.purchases": purchases,
      "system.advancementMode": pricing,
      "system.aptitudes": selected
    };
    if (step === "aptitudes") updates["system.creation.step"] = "abilities";
    await actor.update(updates);
    return actor;
  });
}

export async function changeAptitude(actor, from, to, storyId) {
  assertCharacter(actor);
  return withAdvancementUpdate(actor, async () => {
    if (actor.system.creation?.step !== "complete" || getAdvancementMode(actor) === "patronage") {
      throw new Error("DoomBC | Смена Склонности доступна после завершения создания персонажа.");
    }
    const story = typeof storyId === "string" ? storyId.trim().toLowerCase() : "";
    if (!story) throw new Error("DoomBC | Для смены Склонности укажите идентификатор истории.");
    const stories = Array.from(actor.system.aptitudeChangeStories ?? []);
    if (stories.includes(story)) throw new Error("DoomBC | Склонность уже менялась в этой истории.");
    const current = validateAptitudes(actor.system.aptitudes);
    if (!current.includes(from) || current.includes(to)) {
      throw new Error("DoomBC | Замените одну выбранную Склонность новой.");
    }
    const choices = validateAptitudes(current.map(key => key === from ? to : key));
    const { spent, purchases } = getRepricedExperience(actor, { aptitudes: choices });
    await actor.update({
      "system.experience.spent": spent,
      "system.experience.purchases": purchases,
      "system.aptitudes": choices,
      "system.aptitudeChangeStories": [...stories, story]
    });
    return actor;
  });
}
