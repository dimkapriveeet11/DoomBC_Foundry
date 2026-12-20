import { withAdvancementUpdate } from "./advancement-update.js";
import { hasTrait } from "./traits.js";

const vassalPath = "flags.doombc.monarchVassals";
const activePath = "flags.doombc.activeMonarchVassal";
const normalize = value => typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";

function assertMonarch(actor) {
  if (actor?.documentName !== "Actor" || actor.type !== "character") throw new Error("DoomBC | Нужен Actor типа character.");
  if (!hasTrait(actor, "coronaPolentia", ["corona polentia", "корона полентия"])) {
    throw new Error("DoomBC | Персонажу нужна Корона Полентия.");
  }
}

function readVassals(actor) {
  return actor.flags?.doombc?.monarchVassals ?? [];
}

function startingAllowance(actor) {
  if (actor.system.creation?.step !== "equipment") return null;
  return Math.max(0, Math.floor((actor.system.experience?.spent ?? 0) / 5000));
}

export function getMonarchVassalDetails(actor) {
  assertMonarch(actor);
  const vassals = readVassals(actor);
  const activeKey = actor.flags?.doombc?.activeMonarchVassal;
  return {
    vassals: structuredClone(vassals),
    active: structuredClone(vassals.find(vassal => vassal.key === activeKey) ?? null),
    startingAllowance: startingAllowance(actor)
  };
}

// Core, p. 138. The roster contributes to talent requirements, without changing personal PR.
export function getMonarchTalentRating(actor) {
  if (!hasTrait(actor, "coronaPolentia", ["corona polentia", "корона полентия"])) return null;
  const ratings = readVassals(actor).map(({ psyRating }) => psyRating)
    .filter(rating => Number.isSafeInteger(rating) && rating >= 0);
  return ratings.length ? Math.max(...ratings) : null;
}

export async function registerMonarchVassal(actor, vassal) {
  assertMonarch(actor);
  if (globalThis.game?.user && !game.user.isGM) throw new Error("DoomBC | Вассала Монарха регистрирует ГМ.");
  return withAdvancementUpdate(actor, async () => {
    if (!["equipment", "complete"].includes(actor.system.creation?.step)) {
      throw new Error("DoomBC | Вассала можно записать после подтверждения стартовых способностей.");
    }
    const name = normalize(vassal?.name);
    const key = normalize(vassal?.key ?? name).toLowerCase();
    const psyRating = vassal?.psyRating;
    const powers = Array.isArray(vassal?.powers) ? Array.from(vassal.powers, normalize) : null;
    if (!name || !key || !Number.isSafeInteger(psyRating) || psyRating < 0 ||
        !powers || powers.some(power => !power) || new Set(powers.map(power => power.toLowerCase())).size !== powers.length) {
      throw new Error("DoomBC | Укажите имя вассала, целый PR и список разных психосил.");
    }
    const previous = readVassals(actor);
    if (previous.some(vassal => vassal.key === key)) throw new Error("DoomBC | Такой вассал уже записан.");
    const allowance = startingAllowance(actor);
    if (allowance !== null && previous.length >= allowance) {
      throw new Error(`DoomBC | Достигнут лимит стартовых вассалов Монарха (${allowance}).`);
    }
    if (allowance !== null && (psyRating > 5 || powers.length > 5)) {
      throw new Error("DoomBC | Стартовый вассал может иметь не более PR 5 и пяти психосил.");
    }
    const entry = { key, name, psyRating, powers };
    await actor.update({ [vassalPath]: [...previous, entry] });
    return entry;
  });
}

export async function selectMonarchVassal(actor, key) {
  assertMonarch(actor);
  return withAdvancementUpdate(actor, async () => {
    const id = key === null ? null : normalize(key).toLowerCase();
    if (id !== null && !readVassals(actor).some(vassal => vassal.key === id)) {
      throw new Error("DoomBC | Выберите записанного вассала Монарха.");
    }
    await actor.update({ [activePath]: id });
    return actor;
  });
}
