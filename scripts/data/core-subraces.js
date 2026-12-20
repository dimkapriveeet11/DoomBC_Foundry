import { configureHumanSubrace, HUMAN_SUBRACES } from "./human-subraces.js";

const beastmanCost = 750;
const trait = (key, name, value) => ({ type: "trait", key, name, value });

// DoomBC Core, p. 10.
const profiles = {
  slaangor: {
    name: "Слаангор", patronage: "slaanesh", bonuses: { agility: 5, perception: 5 },
    grants: [trait("digitigrade", "Digitigrade", 3)]
  },
  pestigor: {
    name: "Пестигор", patronage: "nurgle", bonuses: { toughness: 5, intelligence: 5 },
    grants: [trait("toxic", "Toxic", 1)]
  },
  khorngor: {
    name: "Кхорнгор", patronage: "khorne", bonuses: { weaponSkill: 5, strength: 5 },
    grants: [trait("brutalCharge", "Brutal Charge", 2), { type: "talent", key: "frenzy" }]
  },
  tzaangor: {
    name: "Тзаангор", patronage: "tzeentch", bonuses: { intelligence: 5, fellowship: 5 }, grants: [],
    removedTraits: [
      { key: "naturalWeapons", specialization: "рога" }, { key: "naturalWeapons", specialization: "когти" },
      { key: "aversionToOrder" }, { key: "stepchildrenOfTheGods" }
    ]
  }
};

export function listCoreSubraces(raceKey = "beastman") {
  const keys = raceKey === "beastman" ? Object.keys(profiles) : raceKey === "human" ? Object.keys(HUMAN_SUBRACES) : [];
  return keys.map(key => {
    const { name, race, xpCost, patronage, choices } = getCoreSubraceDefinition(key);
    return { key, name, race, xpCost, ...(patronage && { patronage }), ...(choices && { choices: structuredClone(choices) }) };
  });
}

export function getCoreSubraceDefinition(key) {
  if (Object.hasOwn(profiles, key)) {
    return { key, race: "beastman", parentRace: "Зверолюд", xpCost: beastmanCost, ...profiles[key] };
  }
  if (Object.hasOwn(HUMAN_SUBRACES, key)) {
    return { key, race: "human", parentRace: "Человек", ...HUMAN_SUBRACES[key] };
  }
  return null;
}

export function getCoreSubrace(item) {
  if (item?.type !== "subrace") return null;
  const flags = item.flags?.doombc;
  const profile = getCoreSubraceDefinition(flags?.coreProfile);
  return profile && { ...profile, selected: flags.subraceChoices ?? {} };
}

export function getActorCoreSubrace(actor) {
  return getCoreSubrace(actor.items?.find(item => item.type === "subrace"));
}

export function getCoreSubraceSource(key, options = {}) {
  const profile = getCoreSubraceDefinition(key);
  if (!profile) throw new Error(`DoomBC | Профиль субрасы Core «${key}» не найден.`);
  if (profile.race === "beastman" && Object.keys(options).length) throw new Error("DoomBC | Субраса не предлагает дополнительных параметров.");
  const { xpCost, grants, selected } = profile.race === "human" ? configureHumanSubrace(key, options) : profile;
  return {
    type: "subrace", name: profile.name,
    system: { parentRace: profile.parentRace, xpCost, corruption: profile.corruption ?? 0, startingAbilities: structuredClone(grants) },
    flags: { doombc: { coreProfile: key, ...(selected && { subraceChoices: selected }) } }
  };
}

export function isArchetypeAllowedForSubrace(subrace, key, system) {
  return !subrace?.forbiddenArchetypes?.includes(key) && (!subrace?.blocksPsyker ||
    !(system?.psykerBinding || system?.startingAbilities?.some(grant => grant.type === "trait" && grant.key === "psyker")));
}

export function removesSubraceTrait(subrace, key, specialization = "") {
  return subrace?.removedTraits?.some(removed => removed.key === key &&
    (removed.specialization === undefined || removed.specialization === String(specialization).trim().toLowerCase())) ?? false;
}

function subraceTalent(key, name, subrace, detail, description) {
  const { name: subraceName, patronage } = profiles[subrace];
  return {
    key, name, patronage, tier: 3, specialization: "", repeatable: false,
    prerequisites: [subraceName, "Cor 30", "Inf 30", detail?.label].filter(Boolean).join(", "),
    requirements: [
      { type: "subrace", key: subrace, value: 0, specialization: subraceName },
      { type: "resource", key: "corruption", value: 30, specialization: "" },
      { type: "resource", key: "infamy", value: 30, specialization: "" },
      ...(detail ? [detail.requirement] : [])
    ],
    description
  };
}

export const BEASTMAN_SUBRACE_TALENTS = {
  slaangorFiendblood: subraceTalent("slaangorFiendblood", "Slaangor Fiendblood", "slaangor", null,
    "Даёт одну дополнительную рукопашную атаку с той же базой после завершения атаки. Доступно один раз за бой или сцену."),
  pestigorMourner: subraceTalent("pestigorMourner", "Pestigor Mourner", "pestigor", null,
    "Один раз за бой или сцену сокращает полученный непоглощённый урон до 1 и удваивает бонус Стойкости для поглощения на один раунд."),
  khorngorButcher: subraceTalent("khorngorButcher", "Khorngor Butcher", "khorngor", {
    label: "Hatred", requirement: { type: "talent", key: "hatred", value: 0, specialization: "*" }
  }, "Даёт один кубик за каждый Hatred второго уровня и один за каждые два Hatred первого уровня. После броска урона атаки с бонусом Силы и до щитов можно потратить до половины бонуса Воли с округлением вверх. Каждый потраченный кубик добавляется к урону и может дать экстремальный урон. Запас восстанавливается после боя."),
  tzaangorEnlightened: subraceTalent("tzaangorEnlightened", "Tzaangor Enlightened", "tzaangor", {
    label: "Forbidden Lore (Daemons) +0", requirement: { type: "skill", key: "forbiddenLore", value: 0, specialization: "Daemons" }
  }, "Позволяет призвать управляемый Диск Тзинча часовым ритуалом. При призыве персонаж получает 3d10 урона по Воле.")
};
