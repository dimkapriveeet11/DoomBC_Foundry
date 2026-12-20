import { getSkillDefinition } from "./skill-catalog.js";
import { numenMutations } from "./numen-choices.js";

const characteristics = ["weaponSkill", "ballisticSkill", "strength", "toughness", "agility", "intelligence",
  "perception", "willpower", "fellowship"];
const trait = (key, name, value = 0, specialization = "") => ({ type: "trait", key, name, value, specialization });
const normalize = value => String(value ?? "").trim().replace(/\s+/g, " ");
export const foldSubraceChoice = value => normalize(value).toLowerCase().replace(/ё/g, "е");
const mutantNames = new Set(["Животный Гибрид", "Циклоп", "Глаза-Стебельки", "Панцирь", "Множественные Глаза",
  "Безголовый", "Странные Руки", "Величественные Рога", "Дополнительная Рука", "Хвост", "Щупальце", "Странный Язык"]);
const mutations = numenMutations.filter(({ name }) => mutantNames.has(name));

// DoomBC Core, pp. 5–6.
export const HUMAN_SUBRACES = {
  mutant: { name: "Мутант", xpCost: 500, corruption: 5, choices: { mutations, alliedSkill: ["deceive", "forbiddenLore"] } },
  blunted: { name: "Затупленный", xpCost: 500, blocksPsyker: true, choices: { rank: [1, 2, 3, 4] } },
  afriel: { name: "Африэль", xpCost: 750, choices: { characteristics, characteristicCount: 2, skillCount: 3 } },
  heir: {
    name: "Наследник", xpCost: 1000, grants: [trait("heir", "Heir"), trait("anointed", "Anointed (Демон-Принц)", 5, "Демон-Принц")]
  },
  pariah: { name: "Пария", xpCost: 1500, forbiddenArchetypes: ["witch", "fugitivePsyker"], grants: [trait("pariah", "Pariah")] },
  discordant: {
    name: "Дискордант", xpCost: 1500, forbiddenArchetypes: ["heretek", "skitarii"],
    grants: [trait("discordant", "Discordant"), ...["Adeptus Mechanicus", "Dark Mechanicum"].map(
      specialization => ({ type: "talent", key: "enemy", value: 1, specialization }))]
  }
};

function assertOptions(options, expected = []) {
  if (!options || typeof options !== "object" || Array.isArray(options) || Object.keys(options).some(key => !expected.includes(key))) {
    throw new Error("DoomBC | Укажите доступные параметры выбранной субрасы.");
  }
}

function readSkill(entry) {
  const key = typeof entry === "string" ? normalize(entry) : normalize(entry?.key);
  const specialization = normalize(entry?.specialization);
  const definition = getSkillDefinition(key);
  if (!definition?.key || Boolean(specialization) !== definition.group || specialization === "*") {
    throw new Error("DoomBC | Для Африэля укажите Навык и конкретную специализацию, если она нужна.");
  }
  return { key, specialization };
}

export function configureHumanSubrace(key, options) {
  const { xpCost, grants = [] } = HUMAN_SUBRACES[key];
  if (key === "mutant") {
    assertOptions(options, ["mutation", "submutation", "alliedSkill"]);
    const mutation = mutations.find(entry => foldSubraceChoice(entry.name) === foldSubraceChoice(options.mutation));
    if (!mutation || !HUMAN_SUBRACES.mutant.choices.alliedSkill.includes(options.alliedSkill)) {
      throw new Error("DoomBC | Выберите доступную мутацию Мутанта и дружественный Deceive или Forbidden Lore (Mutants).");
    }
    const { submutation } = options;
    if (mutation.requiresSubmutation ? !Number.isInteger(submutation) || submutation < 1 || submutation > 10 : submutation !== undefined) {
      throw new Error("DoomBC | Укажите результат от 1 до 10 для мутации с субмутацией.");
    }
    const name = submutation === undefined ? mutation.name : `${mutation.name} (субмутация ${submutation})`;
    return { xpCost, grants: [trait("mutation", name, 0, mutation.name)], selected: { ...options, mutation: mutation.name } };
  }
  if (key === "blunted") {
    assertOptions(options, ["rank"]);
    const rank = options.rank ?? 1;
    if (!HUMAN_SUBRACES.blunted.choices.rank.includes(rank)) throw new Error("DoomBC | Рейтинг Blunted должен быть от 1 до 4.");
    return { xpCost: xpCost + 250 * (rank - 1), grants: [trait("blunted", "Blunted", rank)], selected: { rank } };
  }
  if (key === "afriel") {
    assertOptions(options, ["characteristics", "skills"]);
    const { characteristics: chosen, skills } = options;
    if (!Array.isArray(chosen) || chosen.length !== 2 || new Set(chosen).size !== 2 ||
        Array.from(chosen).some(characteristic => !characteristics.includes(characteristic))) {
      throw new Error("DoomBC | Выберите две разные Характеристики Африэля.");
    }
    if (!Array.isArray(skills) || skills.length !== 3) throw new Error("DoomBC | Выберите три разных Навыка Африэля.");
    const selectedSkills = Array.from(skills, readSkill);
    if (new Set(selectedSkills.map(({ key, specialization }) => JSON.stringify([key, foldSubraceChoice(specialization)]))).size !== 3) {
      throw new Error("DoomBC | Выберите три разных Навыка Африэля.");
    }
    return { xpCost, grants: [trait("afriel", "Afriel")], selected: { characteristics: [...chosen], skills: selectedSkills } };
  }
  assertOptions(options);
  return { xpCost, grants, selected: {} };
}
