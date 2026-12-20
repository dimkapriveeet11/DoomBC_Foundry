import { ADVANCEMENT_MODES } from "../data/aptitudes.js";

export function getDefaultAdvancementMode() {
  return globalThis.game?.settings?.get?.("doombc", "advancementMode") ?? "patronage";
}

export function registerSettings() {
  game.settings.register("doombc", "advancementMode", {
    name: "Стоимость продвижений",
    hint: "Определяет способ расчёта XP для новых персонажей.",
    scope: "world",
    config: true,
    type: String,
    choices: ADVANCEMENT_MODES,
    default: "patronage"
  });

  game.settings.register("doombc", "debugMode", {
    name: "Debug Mode",
    hint: "Показывать подробные отладочные сообщения DoomBC в консоли.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register("doombc", "schemaVersion", {
    name: "DoomBC Schema Version",
    scope: "world",
    config: false,
    type: Number,
    default: 0
  });

  game.settings.register("doombc", "deathSession", {
    name: "DOOMBC.Death.Session",
    hint: "DOOMBC.Death.SessionHint",
    scope: "world",
    config: true,
    type: Number,
    default: 1,
    onChange: () => Hooks.callAll("doombcDeathSessionChanged")
  });
}
