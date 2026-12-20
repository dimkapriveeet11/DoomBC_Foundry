import { MINION_VARIANTS } from "./minion-variants.js";
import { PSYKANA_TALENTS } from "./psykana-talents.js";
import { MECHANICUM_TALENTS, TECHNOMYSTIC_TALENTS } from "./mechanicum-talents.js";
import { GENERAL_TALENTS } from "./general-talents.js";
import { BEASTMAN_SUBRACE_TALENTS } from "./core-subraces.js";

// Core, стр. 79. Это ограничение действует для всех 36 Талантов «Стрелка».
const SHOOTER_LIMIT = " Для орудий техники действует при стрельбе из люка или из рук шагохода. Отдельное исключение для выбранного шасси даёт Tank Ace (стр. 88).";

const SPACE_MARINE_REQUIREMENT = { type: "race", key: "spaceMarine", value: 0, specialization: "" };
const SKITARII_WAR_PLATE_REQUIREMENT = { type: "skitariiWarPlate", key: "skitariiWarPlate", value: 0, specialization: "" };

// Core p. 88 names Aeronautica explicitly for Dive and leaves other Operate requirements open.
function pilotOperateRequirement(value) {
  return {
    type: "anyOf", key: "", value: 0, specialization: "",
    anyOf: ["operateSurface", "operateAeronautica", "operateVoidship"].map(key => ({
      type: "skill", key, value, specialization: ""
    }))
  };
}

export const TALENTS = {
  ...BEASTMAN_SUBRACE_TALENTS,
  ...GENERAL_TALENTS,
  ...TECHNOMYSTIC_TALENTS,
  ...MECHANICUM_TALENTS,
  // Скитарии — Core, стр. 102.
  boonOfOmnissiah: {
    key: "boonOfOmnissiah", name: "Boon of Omnissiah", tier: 1, patronage: "undivided",
    prerequisites: "Боевые Латы Скитарии, Trade (Chymist) +0, Trade (Weaponsmith) +0",
    requirements: [
      SKITARII_WAR_PLATE_REQUIREMENT,
      { type: "skill", key: "trade", value: 0, specialization: "Chymist" },
      { type: "skill", key: "trade", value: 0, specialization: "Weaponsmith" }
    ],
    specialization: "", repeatable: false,
    description: "Автофабрикаторы Лат позволяют за смену изготовить или пополнить один магазин для оружия Механикум или SP. Нужны питание и сырьё, а инструменты и тесты не требуются."
  },
  deliveranceOfArkhan: {
    key: "deliveranceOfArkhan", name: "Deliverance of Arkhan", tier: 1, patronage: "undivided",
    prerequisites: "Боевые Латы Скитарии, Tech-Use +10",
    requirements: [
      SKITARII_WAR_PLATE_REQUIREMENT,
      { type: "skill", key: "techUse", value: 10, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "При попадании в поле Haywire интенсивностью 7+ персонаж может получить 1 Усталость или израсходовать 1 заряд Актуаторных Банков. Бионические конечности продолжают работать, а персонаж получает Оглушение без Беспомощности."
  },
  cyberdeacon: {
    key: "cyberdeacon", name: "Cyberdeacon", tier: 2, patronage: "undivided",
    prerequisites: "Боевые Латы Скитарии, I 40, Forbidden Lore (Mechanicum) +10",
    requirements: [
      SKITARII_WAR_PLATE_REQUIREMENT,
      { type: "characteristic", key: "intelligence", value: 40, specialization: "" },
      { type: "skill", key: "forbiddenLore", value: 10, specialization: "Mechanicum" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет накапливать Когницию как с Имплантами Механикум, восстанавливая на 1 меньше за Ход. Персонаж может создавать Ноосферу в Пустошах и Ксеноосфере и приобретать таланты «Механикум» и «Техномистик». Изучение Техночудес остаётся недоступным. Кибернетика Механикум, кроме Энергосистем и Фреймов, устанавливается как Модули Скитарии и учитывается в их лимитах."
  },
  skitariiAlpha: {
    key: "skitariiAlpha", name: "Skitarii Alpha", tier: 2, patronage: "undivided",
    prerequisites: "Боевые Латы Скитарии, T 40, Forbidden Lore (Mechanicum) +0",
    requirements: [
      SKITARII_WAR_PLATE_REQUIREMENT,
      { type: "characteristic", key: "toughness", value: 40, specialization: "" },
      { type: "skill", key: "forbiddenLore", value: 0, specialization: "Mechanicum" }
    ],
    specialization: "", repeatable: false,
    description: "Увеличивает лимит установленных Модулей и лимит активных Модулей на 1."
  },
  shiftingMantle: {
    key: "shiftingMantle", name: "Shifting Mantle", tier: 3, patronage: "undivided",
    prerequisites: "Боевые Латы Скитарии, I 40, Forbidden Lore (Mechanicum) +10",
    requirements: [
      SKITARII_WAR_PLATE_REQUIREMENT,
      { type: "characteristic", key: "intelligence", value: 40, specialization: "" },
      { type: "skill", key: "forbiddenLore", value: 10, specialization: "Mechanicum" }
    ],
    specialization: "", repeatable: false,
    description: "Раз в Ход за свободное Ментальное действие можно отключить один Модуль и включить другой либо выполнить только одно из этих действий. Отключённый Модуль не влияет на действия. При включении Модуля с дополнительными Ранами увеличивается только их максимум. Можно установить до двух запасных Модулей сверх обычного лимита, сохраняя прежний лимит активных."
  },
  // Крафт — Core, стр. 101.
  journeyman: {
    key: "journeyman", name: "Journeyman", tier: 1, patronage: "undivided",
    prerequisites: "P 35, F 35",
    requirements: [
      { type: "characteristic", key: "perception", value: 35, specialization: "" },
      { type: "characteristic", key: "fellowship", value: 35, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Когда персонаж ассистирует в Крафте, мастер получает Преимущество на тест."
  },
  safetyPrecautions: {
    key: "safetyPrecautions", name: "Safety Precautions", tier: 1, patronage: "undivided",
    prerequisites: "P 40, Tech-Use +10",
    requirements: [
      { type: "characteristic", key: "perception", value: 40, specialization: "" },
      { type: "skill", key: "techUse", value: 10, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Критический Провал в тесте Крафта сохраняет банк Успехов персонажа. Если он ассистирует другому мастеру, тот теряет только 1 Успех при Критическом Провале."
  },
  slowShift: {
    key: "slowShift", name: "Slow Shift", tier: 1, patronage: "undivided",
    prerequisites: "Logic +0",
    requirements: [
      { type: "skill", key: "logic", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Можно удлинить смену Крафта на 4 часа, чтобы получить +30 и Преимущество на тест."
  },
  stableBuild: {
    key: "stableBuild", name: "Stable Build", tier: 1, patronage: "undivided",
    prerequisites: "Logic +0",
    requirements: [
      { type: "skill", key: "logic", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "За половину смены без теста можно снять обычные штрафы за использование предмета в процессе Улучшения до возобновления работ."
  },
  workaholic: {
    key: "workaholic", name: "Workaholic", tier: 1, patronage: "undivided",
    prerequisites: "W 35",
    requirements: [
      { type: "characteristic", key: "willpower", value: 35, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет заниматься одним и тем же Крафтом несколько смен подряд без штрафов за монотонную работу."
  },
  hecatoncheires: {
    key: "hecatoncheires", name: "Hecatoncheires", tier: 2, patronage: "undivided",
    prerequisites: "I 40",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Каждый утилитарный мехадендрит или дополнительная рука сокращает стандартную восьмичасовую смену Крафта, ремонта или обслуживания на 30 минут. Минимальная смена длится 2 часа."
  },
  juryRigging: {
    key: "juryRigging", name: "Jury Rigging", tier: 2, patronage: "undivided",
    prerequisites: "Tech-Use +10",
    requirements: [
      { type: "skill", key: "techUse", value: 10, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "За Полное действие можно устранить поломку, которая обычно требует до половины смены. Качество предмета или машины падает на 1. При Критическом Провале использования устройство снова ломается. Полноценный ремонт снимает последствия временной починки."
  },
  fabricator: {
    key: "fabricator", name: "Fabricator", tier: 3, patronage: "undivided",
    prerequisites: "Mastery (Tech-Use), Mastery (Trade (Weaponsmith)) или Mastery (Trade (Armourer))",
    requirements: [
      {
        type: "anyOf", key: "", value: 0, specialization: "",
        anyOf: ["Tech-Use", "Trade (Weaponsmith)", "Trade (Armourer)"].map(specialization => ({
          type: "talent", key: "mastery", value: 0, specialization
        }))
      }
    ],
    specialization: "", repeatable: false,
    description: "Удваивает бонусы инструментов к тестам Крафта и ремонта."
  },
  locum: {
    key: "locum", name: "Locum", tier: 3, patronage: "undivided",
    prerequisites: "I 50",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 50, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "В личной мастерской, где персонаж проработал хотя бы месяц, он может за одну смену пройти два теста Крафта или ремонта и сложить Успехи. Там же он может перебрасывать тесты Командования, Ритуалов и Awareness."
  },
  prototyping: {
    key: "prototyping", name: "Prototyping", tier: 3, patronage: "undivided",
    prerequisites: "Logic +20",
    requirements: [
      { type: "skill", key: "logic", value: 20, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "При повторном изготовлении предмета того же Качества можно перебрасывать тесты Крафта. Если персонаж уже создавал предмет хотя бы на одну ступень ниже по Качеству, множитель банка Успехов от Качества уменьшается вдвое. Обычный штраф –20 к Улучшению снимается для предметов, которые персонаж создал сам или помог создать."
  },
  // Пси-Стойкость — Core, стр. 99–100. Strong Minded уже в каталоге.
  divineProtection: {
    key: "divineProtection", name: "Divine Protection", tier: 1, patronage: "nurgle",
    prerequisites: "Forbidden Lore (Heresy) +10 или знание о потустороннем покровителе",
    requirements: [
      { type: "patronLore", key: "forbiddenLore", value: 10, specialization: "Heresy" }
    ],
    specialization: "", repeatable: false,
    description: "Раз в Раунд при получении Варп-эффекта можно бросить 1d10. На 10 персонаж игнорирует этот эффект на один Раунд. Источник эффекта продолжает действовать."
  },
  dontTrustYourEyes: {
    key: "dontTrustYourEyes", name: "Don’t Trust Your Eyes", tier: 1, patronage: "undivided",
    prerequisites: "Forbidden Lore (Psykers) +10",
    requirements: [
      { type: "skill", key: "forbiddenLore", value: 10, specialization: "Psykers" }
    ],
    specialization: "", repeatable: false,
    description: "ГМ тайно бросает Awareness –10 за персонажа, когда психосила или технология искажает его чувства. Успех выявляет изменённые ощущения. Если иллюзия что-то скрывает, персонаж также получает примерное направление и расстояние."
  },
  forsaken: {
    key: "forsaken", name: "Forsaken", tier: 1, patronage: "undivided",
    prerequisites: "Cor 60",
    requirements: [
      { type: "resource", key: "corruption", value: 60, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Связанные и несвязанные псайкеры получают –10 к психотестам, действующим только на персонажа. Сам персонаж получает –10 к встречным тестам против психосил демонических псайкеров и атак Одержимостью."
  },
  gazeIntoAbyss: {
    key: "gazeIntoAbyss", name: "Gaze Into Abyss", tier: 1, patronage: "nurgle",
    prerequisites: "W 40, менее половины W.b покупок с округлением вниз",
    requirements: [
      { type: "characteristic", key: "willpower", value: 40, specialization: "" },
      { type: "willpowerTalentLimit", key: "gazeIntoAbyss", value: 2, specialization: "" }
    ],
    specialization: "", repeatable: true,
    description: "Каждая покупка уменьшает получаемую Порчу на 1 от Феноменов, Прорывов, Варп-Шока, Отвращения Варпа, психосил и атак Одержимостью."
  },
  infernalFamiliarity: {
    key: "infernalFamiliarity", name: "Infernal Familiarity", tier: 1, patronage: "undivided",
    prerequisites: "Forbidden Lore (Daemons) +10",
    requirements: [
      { type: "skill", key: "forbiddenLore", value: 10, specialization: "Daemons" }
    ],
    specialization: "", repeatable: false,
    description: "Для персонажа рейтинг Страха любого демона на 1 ниже, а штраф к W от Daemonic Presence меньше на 5."
  },
  orthoproxy: {
    key: "orthoproxy", name: "Orthoproxy", tier: 1, patronage: "undivided",
    prerequisites: "", requirements: [],
    specialization: "", repeatable: false,
    description: "Даёт +20 на тесты сопротивления контролю разума и допросу."
  },
  aetherCocoon: {
    key: "aetherCocoon", name: "Aether Cocoon", tier: 2, patronage: "undivided",
    prerequisites: "Forbidden Lore (Warp) +20",
    requirements: [
      { type: "skill", key: "forbiddenLore", value: 20, specialization: "Warp" }
    ],
    specialization: "", repeatable: false,
    description: "Каждое действующее на персонажа Вливание, Изменение, Аура или Призыв с зоной влияния уменьшает штраф к W от Daemonic Presence на 2, даёт +2 к встречным тестам W против прямых психосил, демонических даров и Одержимости и даёт +1 AP против варп-оружия."
  },
  defiance: {
    key: "defiance", name: "Defiance", tier: 2, patronage: "khorne",
    prerequisites: "Hatred",
    requirements: [
      { type: "talent", key: "hatred", value: 0, specialization: "*" }
    ],
    specialization: "", repeatable: false,
    description: "Даёт Преимущество на встречные тесты против прямых психосил, выжигания души, Одержимости и других Варп-эффектов от Ненавистных врагов."
  },
  neuralTriggers: {
    key: "neuralTriggers", name: "Neural Triggers", tier: 2, patronage: "undivided",
    prerequisites: "", requirements: [],
    specialization: "", repeatable: false,
    description: "Когда внешний контроль принуждает персонажа действовать против воли, он может парализовать себя на 1 Раунд и стать Беспомощным."
  },
  witchfinder: {
    key: "witchfinder", name: "Witchfinder", tier: 2, patronage: "khorne",
    prerequisites: "P 40, Forbidden Lore (Psykers) +20",
    requirements: [
      { type: "characteristic", key: "perception", value: 40, specialization: "" },
      { type: "skill", key: "forbiddenLore", value: 20, specialization: "Psykers" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет перебрасывать проваленные тесты Awareness на обнаружение проявления психосилы и Forbidden Lore (Psykers) на её распознавание. Успешное распознавание раскрывает столько же деталей, сколько Псичутьё."
  },
  bastionOfIronWill: {
    key: "bastionOfIronWill", name: "Bastion of Iron Will", tier: 3, patronage: "tzeentch",
    prerequisites: "W 40, PR 3, Strong Minded",
    requirements: [
      { type: "characteristic", key: "willpower", value: 40, specialization: "" },
      { type: "resource", key: "psyRating", value: 3, specialization: "" },
      { type: "talent", key: "strongMinded", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Даёт бонус тPR ×5 ко всем встречным тестам против психосил."
  },
  psychicCollapse: {
    key: "psychicCollapse", name: "Psychic Collapse", tier: 3, patronage: "tzeentch",
    prerequisites: "PR 7, Forbidden Lore (Warp) +30",
    requirements: [
      { type: "resource", key: "psyRating", value: 7, specialization: "" },
      { type: "skill", key: "forbiddenLore", value: 30, specialization: "Warp" }
    ],
    specialization: "", repeatable: false,
    description: "За Полудействие персонаж снимает поддерживаемую психосилу на себе или своём оружии, если она снижает тPR. Это развеивает чужую силу на персонаже либо даёт автоматический успех в текущем встречном тесте против Одержимости. Применение сразу вызывает Феномен."
  },
  shieldOfContempt: {
    key: "shieldOfContempt", name: "Shield of Contempt", tier: 3, patronage: "khorne",
    prerequisites: "W 40, Frenzy, Hatred (Psykers)",
    requirements: [
      { type: "characteristic", key: "willpower", value: 40, specialization: "" },
      { type: "talent", key: "frenzy", value: 0, specialization: "" },
      { type: "talent", key: "hatred", value: 0, specialization: "Psykers" }
    ],
    specialization: "", repeatable: false,
    description: "За 5 минут и 1 Очко Бесчестия активирует щит до сна, потери сознания или добровольной отмены. Против любой прямой психосилы, нацеленной на персонажа, он проходит W +0 до встречных тестов, даже если не знает о силе. Успех игнорирует эффект и заставляет псайкера пройти W +0 либо развеять силу. При провале персонаж впадает в Ярость после применения эффекта, если на него действительно подействовала сила."
  },
  solipsism: {
    key: "solipsism", name: "Solipsism", tier: 3, patronage: "slaanesh",
    prerequisites: "W 40, F 40",
    requirements: [
      { type: "characteristic", key: "willpower", value: 40, specialization: "" },
      { type: "characteristic", key: "fellowship", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет перебрасывать встречные тесты против прямых психосил, Одержимости и выжигания души. Унижение или проигрыш в социальном взаимодействии, кроме обмана, отключает защиту до победы в подобном взаимодействии, впечатляющего поступка или конца боя либо сцены, смотря что наступит раньше."
  },
  // Оккультист — Core, стр. 98.
  gloriousPurpose: {
    key: "gloriousPurpose", name: "Glorious Purpose", tier: 1, patronage: "khorne",
    prerequisites: "Inf 30",
    requirements: [
      { type: "resource", key: "infamy", value: 30, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "При использовании демонического оружия позволяет применять Infamy вместо W или F в тестах против демона в этом оружии."
  },
  eruditeInfernal: {
    key: "eruditeInfernal", name: "Erudite-Infernal", tier: 1, patronage: "tzeentch",
    prerequisites: "Forbidden Lore (Daemons) +10",
    requirements: [
      { type: "skill", key: "forbiddenLore", value: 10, specialization: "Daemons" }
    ],
    specialization: "", repeatable: false,
    description: "При расчёте модификаторов Призыва позволяет игнорировать штраф за недостаточное знание призываемого или покоряемого демона."
  },
  infernalMaster: {
    key: "infernalMaster", name: "Infernal Master", tier: 1, patronage: "undivided",
    prerequisites: "Forbidden Lore (Daemons) +10",
    requirements: [
      { type: "skill", key: "forbiddenLore", value: 10, specialization: "Daemons" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет использовать Forbidden Lore (Daemons) с W вместо Command для командования демонами, демонхостами, демоническими машинами и Одержимыми, которыми управляет демон. Миньоны-демоны получают +10 к Лояльности."
  },
  instructor: {
    key: "instructor", name: "Instructor", tier: 1, patronage: "undivided",
    prerequisites: "F 40, Trade (Instructor) +0",
    requirements: [
      { type: "characteristic", key: "fellowship", value: 40, specialization: "" },
      { type: "skill", key: "trade", value: 0, specialization: "Instructor" }
    ],
    specialization: "", repeatable: false,
    description: "Восемь часов подготовки снижают все требования к Навыкам ассистентов на одну ступень. Требования на +0 снимаются. Подготовку проводят перед каждым исполнением ритуала."
  },
  brainwashing: {
    key: "brainwashing", name: "Brainwashing", tier: 2, patronage: "tzeentch",
    prerequisites: "Interrogate +20",
    requirements: [
      { type: "skill", key: "interrogate", value: 20, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "За одну рабочую смену успешный встречный тест Interrogate +0 против W +0 принуждает цель участвовать в одном ритуале в роли жертвы или ассистента."
  },
  divineMask: {
    key: "divineMask", name: "Divine Mask", tier: 2, patronage: "tzeentch",
    prerequisites: "Forbidden Lore (Heresy) +20",
    requirements: [
      { type: "skill", key: "forbiddenLore", value: 20, specialization: "Heresy" }
    ],
    specialization: "", repeatable: false,
    description: "За 15 минут и 1 Очко Бесчестия персонаж выбирает Покровительство для расчёта ритуалов и Демонического Владычества. Эффект длится Cor.b часов или до добровольной отмены. Если выбран враждебный Бог, как успех, так и провал ритуала добавляет 1d5 Порчи от провала."
  },
  dominator: {
    key: "dominator", name: "Dominator", tier: 2, patronage: "undivided",
    prerequisites: "W 50",
    requirements: [
      { type: "characteristic", key: "willpower", value: 50, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Даёт Преимущество на тесты Демонического Владычества."
  },
  ritePuzzler: {
    key: "ritePuzzler", name: "Rite Puzzler", tier: 2, patronage: "tzeentch",
    prerequisites: "I 50",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 50, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "При добыче ритуалов, требующих Записи, считай их Редкость на 1 ниже. Ритуал можно изучить по оставшимся следам, пройдя тест I –20 или I +0, если персонаж присутствовал при его проведении. Стартовые ритуалы Ересиарха остаются прежними."
  },
  scapegoat: {
    key: "scapegoat", name: "Scapegoat", tier: 2, patronage: "tzeentch",
    prerequisites: "Forbidden Lore (Warp) +10",
    requirements: [
      { type: "skill", key: "forbiddenLore", value: 10, specialization: "Warp" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет за одну рабочую смену подготовить разумную жертву для выбранного ритуала. При успехе на неё переносится цена или цена ошибки, которая пришлась бы на ритуалиста. ГМ может назначить особые требования к жертве для сложных ритуалов."
  },
  fallbacks: {
    key: "fallbacks", name: "Fallbacks", tier: 3, patronage: "tzeentch",
    prerequisites: "Logic +30",
    requirements: [
      { type: "skill", key: "logic", value: 30, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "В ритуале может участвовать до половины I.b запасных ассистентов с округлением вверх. Они заменяют выбывших основных ассистентов, а до замены не дают бонусов к тестам. При срыве или провале закрепления ведущий может пожертвовать запасным ассистентом, чтобы проигнорировать срыв или повторить тест в следующий Ход. Повторный тест не считается перебросом."
  },
  warprod: {
    key: "warprod", name: "Warprod", tier: 3, patronage: "tzeentch",
    prerequisites: "Forbidden Lore (Warp) +20",
    requirements: [
      { type: "skill", key: "forbiddenLore", value: 20, specialization: "Warp" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет бросать цену ритуала и цену ошибки дважды и выбирать по одному результату. Если персонаж ассистирует, ведущий может перенести на него цену ритуала или провала только с его согласия."
  },
  ...PSYKANA_TALENTS,
  // Геносемя — Core, стр. 94.
  letItFlow: {
    key: "letItFlow", name: "Let It Flow", tier: 1, patronage: "khorne",
    prerequisites: "Космодесантник, T 50",
    requirements: [
      SPACE_MARINE_REQUIREMENT,
      { type: "characteristic", key: "toughness", value: 50, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Вместо смерти от Кровотечения персонаж получает 1 Усталость. В начале своего Хода он может отказаться от остановки Кровотечения Органом Ларрамана."
  },
  tasteTheSoul: {
    key: "tasteTheSoul", name: "Taste the Soul", tier: 1, patronage: "tzeentch",
    prerequisites: "Космодесантник, Meditation",
    requirements: [
      SPACE_MARINE_REQUIREMENT,
      { type: "talent", key: "meditation", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Даёт бонус в половину P с округлением вверх к тестам Омофагеи."
  },
  temperedCocoon: {
    key: "temperedCocoon", name: "Tempered Cocoon", tier: 1, patronage: "nurgle",
    prerequisites: "Космодесантник, T 50",
    requirements: [
      SPACE_MARINE_REQUIREMENT,
      { type: "characteristic", key: "toughness", value: 50, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Даёт ещё +10 ко всем тестам против жара, холода и вакуума. На этих тестах Преимущество заменяет переброс от Мукраноида."
  },
  blackMantle: {
    key: "blackMantle", name: "Black Mantle", tier: 2, patronage: "nurgle",
    prerequisites: "Космодесантник, P 45, Awareness +20",
    requirements: [
      SPACE_MARINE_REQUIREMENT,
      { type: "characteristic", key: "perception", value: 45, specialization: "" },
      { type: "skill", key: "awareness", value: 20, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет чувствовать примерный радиационный фон. За Полудействие включает или выключает усиленный режим Меланохрома. В этом режиме радиационная защита равна –2 вместо –1, а урон в T от радиации уменьшается на 1, до минимума 1. Цвет кожи можно менять сознательно в обычных пределах."
  },
  herosSleep: {
    key: "herosSleep", name: "Hero’s Sleep", tier: 2, patronage: "nurgle",
    prerequisites: "Космодесантник",
    requirements: [SPACE_MARINE_REQUIREMENT],
    specialization: "", repeatable: false,
    description: "Позволяет перебрасывать проваленные тесты активации Сус-ан мембраны. Порог активации составляет –(10 + T.b) Ран вместо –15."
  },
  memoryThief: {
    key: "memoryThief", name: "Memory Thief", tier: 3, patronage: "tzeentch",
    prerequisites: "Космодесантник, I 50",
    requirements: [
      SPACE_MARINE_REQUIREMENT,
      { type: "characteristic", key: "intelligence", value: 50, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "При успешной Омофагее персонаж может получить один Навык жертвы с её уровнем продвижения на I.b суток. Одновременно можно сохранять до половины I.b таких Навыков с округлением вверх. При превышении лимита нужно отказаться от одного из них."
  },
  // Псайкана — Core, стр. 95. Требуется для Taste the Soul.
  meditation: {
    key: "meditation", name: "Meditation", tier: 1, patronage: "tzeentch",
    prerequisites: "P 30",
    requirements: [
      { type: "characteristic", key: "perception", value: 30, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Пять минут медитации дают +30 к Псичутью или возможность применить Путь Силы «Медитация». Десять минут снимают 1 Усталость, двадцать минут восстанавливают 1 пункт урона Характеристики."
  },
  // Мудрец — Core, стр. 94.
  totalRecall: {
    key: "totalRecall", name: "Total Recall", tier: 1, patronage: "tzeentch",
    alwaysAlliedForSpaceMarines: true,
    prerequisites: "I 30",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 30, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет вспоминать подробности прошедших событий без теста и запоминать большие объёмы информации с первого взгляда. Для космодесантников цена покупки всегда союзная."
  },
  foresight: {
    key: "foresight", name: "Foresight", tier: 2, patronage: "tzeentch",
    prerequisites: "I 30",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 30, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Если персонаж потратил пять минут на обдумывание задачи, он получает +10 к следующему тесту I по этой задаче, если сам тест требует не больше часа работы."
  },
  wisdomOfTheAncients: {
    key: "wisdomOfTheAncients", name: "Wisdom of the Ancients", tier: 2, patronage: "tzeentch",
    prerequisites: "I 40",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "За 1 Очко Бесчестия персонаж может попросить ГМа о подсказке к текущей ситуации. Ответ должен быть как можно правдивее в пределах того, что персонаж способен понять."
  },
  infusedKnowledge: {
    key: "infusedKnowledge", name: "Infused Knowledge", tier: 3, patronage: "tzeentch",
    prerequisites: "I 40",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет использовать все специализации Common Lore и Scholastic Lore на +0. Для покупки Таланта с таким требованием или повышения Навыка до +10 и выше соответствующую специализацию нужно изучить обычным способом."
  },
  // Смелость — Core, стр. 93.
  fireman: {
    key: "fireman", name: "Fireman", tier: 1, patronage: "undivided",
    prerequisites: "", requirements: [],
    specialization: "", repeatable: false,
    description: "Персонаж сохраняет самообладание при Горении и получает +30 к тестам тушения себя или других."
  },
  jaded: {
    key: "jaded", name: "Jaded", tier: 1, patronage: "nurgle",
    prerequisites: "W 40",
    requirements: [
      { type: "characteristic", key: "willpower", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Автоматически проходит тесты Страха, вызванные обыденными ужасами. Сверхъестественные причины Страха действуют как обычно."
  },
  idolater: {
    key: "idolater", name: "Idolater", tier: 2, patronage: "slaanesh",
    prerequisites: "", requirements: [],
    specialization: "", repeatable: false,
    description: "Рядом со своим кумиром персонаж автоматически проходит тесты Морали и получает –30 к встречным тестам против его Команд и социальных действий. Оба эффекта прекращаются до конца сцены, если персонаж видит, как кумир лишается Командования из-за провала теста Морали."
  },
  mindKiller: {
    key: "mindKiller", name: "Mind Killer", tier: 2, patronage: "tzeentch",
    prerequisites: "I 40, W 35",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 40, specialization: "" },
      { type: "characteristic", key: "willpower", value: 35, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Из результата броска на Шок вычитается половина I с округлением вниз. При Подавлении или Панике из-за Горения либо Удушья успешный тест I –10 позволяет действовать в свой Ход как обычно."
  },
  nervesOfSteel: {
    key: "nervesOfSteel", name: "Nerves of Steel", tier: 2, patronage: "nurgle",
    prerequisites: "", requirements: [],
    specialization: "", repeatable: false,
    description: "Позволяет перебрасывать тесты Подавления."
  },
  unshakeableWill: {
    key: "unshakeableWill", name: "Unshakeable Will", tier: 2, patronage: "nurgle",
    prerequisites: "W 35",
    requirements: [
      { type: "characteristic", key: "willpower", value: 35, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет перебрасывать тесты Морали."
  },
  fearless: {
    key: "fearless", name: "Fearless", tier: 3, patronage: "nurgle",
    prerequisites: "Nerves of Steel",
    requirements: [
      { type: "talent", key: "nervesOfSteel", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Автоматически проходит тесты Морали. Чтобы выйти из боя или отказаться от драки, персонажу нужно успешно пройти тест W +0."
  },
  // Миньоны — Core, стр. 93, 111–113.
  belovedLeader: {
    key: "belovedLeader", name: "Beloved Leader", tier: 1, patronage: "slaanesh",
    prerequisites: "F 40, Charm +0",
    requirements: [
      { type: "characteristic", key: "fellowship", value: 40, specialization: "" },
      { type: "skill", key: "charm", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Даёт миньонам персонажа +10 к Лояльности."
  },
  cannonFodder: {
    key: "cannonFodder", name: "Cannon Fodder", tier: 1, patronage: "undivided",
    prerequisites: "Inf 50, выбранный собственный миньон",
    requirements: [
      { type: "resource", key: "infamy", value: 50, specialization: "" },
      { type: "minionTarget", key: "minionOfChaos", value: 0, specialization: "" }
    ],
    customSpecialization: true, specialization: "", repeatable: false,
    description: "Выбранный миньон теряет 20 Лояльности. После его смерти хозяин может найти ему замену даже в ходе сессии, если это позволяет сюжет."
  },
  betrayer: {
    key: "betrayer", name: "Betrayer", tier: 2, patronage: "khorne",
    prerequisites: "Cold Hearted, Intimidate +0",
    requirements: [
      { type: "talent", key: "coldHearted", value: 0, specialization: "" },
      { type: "skill", key: "intimidate", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Раз за сессию хозяин может пожертвовать своим миньоном, чтобы восстановить 1 Очко Бесчестия или получить +20 к следующему тесту Infamy. Легко заменимый миньон даёт +10 вместо +20."
  },
  tyrant: {
    key: "tyrant", name: "Tyrant", tier: 2, patronage: "undivided",
    prerequisites: "Inf 35",
    requirements: [
      { type: "resource", key: "infamy", value: 35, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Для базовой Лояльности своих миньонов хозяин может использовать Infamy."
  },
  unholyDevotion: {
    key: "unholyDevotion", name: "Unholy Devotion", tier: 3, patronage: "undivided",
    prerequisites: "F 35",
    requirements: [
      { type: "characteristic", key: "fellowship", value: 35, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Когда хозяин получает попадание, миньон в пределах своего Полудвижения может принять его на себя, пройдя тест A +0. В пределах 2 м тест получает +30. У каждого миньона одна попытка за Раунд."
  },
  lordOfChaos: {
    key: "lordOfChaos", name: "Lord of Chaos", tier: 3, patronage: "undivided",
    prerequisites: "F 40, Inf 60, Air of Authority",
    requirements: [
      { type: "characteristic", key: "fellowship", value: 40, specialization: "" },
      { type: "resource", key: "infamy", value: 60, specialization: "" },
      { type: "talent", key: "airOfAuthority", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Увеличивает максимум миньонов на 50%, с округлением вниз."
  },
  minionOfChaos: {
    key: "minionOfChaos", name: "Minion of Chaos", tiers: [1, 2, 3], patronage: "undivided",
    prerequisites: "По виду и силе миньона", requirements: [],
    specializations: MINION_VARIANTS.map(variant => variant.name),
    specialization: "", repeatable: true,
    description: "Каждая покупка даёт одного миньона. Сила и природа определяют уровень таланта, требования и предел свиты. Миньоны не могут приобретать этот талант."
  },
  // Социальные — Core, стр. 91–92. Peer, Unremarkable и Disturbing Voice уже в каталоге.
  cluesFromTheCrowds: {
    key: "cluesFromTheCrowds", name: "Clues from the Crowds", tier: 1, patronage: "slaanesh",
    prerequisites: "F 30, Человек",
    requirements: [
      { type: "characteristic", key: "fellowship", value: 30, specialization: "" },
      { type: "race", key: "human", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Даёт +10 к Inquiry при целенаправленном сборе информации в толпе в течение суток."
  },
  coldHearted: {
    key: "coldHearted", name: "Cold Hearted", tier: 1, patronage: "undivided",
    prerequisites: "", requirements: [],
    specialization: "", repeatable: false,
    description: "Попытки соблазнить персонажа автоматически проваливаются. Даёт +20 к встречным тестам W против Charm."
  },
  coverUp: {
    key: "coverUp", name: "Cover Up", tier: 1, patronage: "tzeentch",
    prerequisites: "I 35",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 35, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет создать планетарную ячейку агентов, потратив характеристику Infamy. Цена 1/2/3/4 Inf даёт средние характеристики агентов 25/30/35/40 и уровень Реквизиции 0/1/1/2 соответственно."
  },
  enemy: {
    key: "enemy", name: "Enemy", tiers: [1, 2, 3], patronage: "undivided", gmAward: true,
    prerequisites: "", requirements: [],
    customSpecialization: true, specialization: "", repeatable: false,
    description: "Назначается ГМ или даётся Элитным Архетипом. Для выбранной организации даёт –10 к социальным взаимодействиям за каждый уровень таланта. При максимальной вражде организация может начать охоту."
  },
  mimic: {
    key: "mimic", name: "Mimic", tier: 1, patronage: "slaanesh",
    prerequisites: "", requirements: [],
    specialization: "", repeatable: false,
    description: "После часа изучения голоса персонаж может имитировать его. Для обмана требуется встречный Deceive +0 против Scrutiny –10. При изучении по записи или через вокс применяется Scrutiny +0. Для голосов других рас может потребоваться специальное оснащение."
  },
  polyglot: {
    key: "polyglot", name: "Polyglot", tier: 1, patronage: "tzeentch",
    prerequisites: "I 40, F 30, Trade (Linguist) +0",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 40, specialization: "" },
      { type: "characteristic", key: "fellowship", value: 30, specialization: "" },
      { type: "skill", key: "trade", value: 0, specialization: "Linguist" }
    ],
    specialization: "", repeatable: false,
    description: "Успешный Trade (Linguist) на I –10 позволяет понимать незнакомый язык и вести на нём простую беседу."
  },
  ventriloquist: {
    key: "ventriloquist", name: "Ventriloquist", tier: 1, patronage: "tzeentch",
    prerequisites: "F 40",
    requirements: [
      { type: "characteristic", key: "fellowship", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет говорить с закрытым ртом и имитировать источник голоса в любой точке в пределах 2 м."
  },
  contactNetwork: {
    key: "contactNetwork", name: "Contact Network", tier: 2, patronage: "tzeentch",
    prerequisites: "Cover Up, минимум 5 ячеек",
    requirements: [
      { type: "talent", key: "coverUp", value: 0, specialization: "" },
      { type: "resource", key: "coverUpCells", value: 5, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет применять F вместо Inf для Реквизиции. На каждом мире с ячейкой делается отдельный бросок, а вся серия считается одним тестом Реквизиции."
  },
  balefulDirge: {
    key: "balefulDirge", name: "Baleful Dirge", tier: 2, patronage: "nurgle",
    prerequisites: "Disturbing Voice, Intimidate +0",
    requirements: [
      { type: "talent", key: "disturbingVoice", value: 0, specialization: "" },
      { type: "skill", key: "intimidate", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Свободное Физическое и Ментальное действие. Слышащие песнь существа в радиусе 30 м проходят W +0 в начале своего Хода до начала следующего Хода певца. При провале получают –10 на все тесты, кроме T, пока не пройдут тест или песнь не закончится. Певец не может говорить, в том числе телепатически или через ноосферу."
  },
  faceInACrowd: {
    key: "faceInACrowd", name: "Face in a Crowd", tier: 2, patronage: "tzeentch",
    prerequisites: "Clues from the Crowds, F 35",
    requirements: [
      { type: "talent", key: "cluesFromTheCrowds", value: 0, specialization: "" },
      { type: "characteristic", key: "fellowship", value: 35, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет использовать F вместо A для тестов Stealth в людных местах."
  },
  goodReputation: {
    key: "goodReputation", name: "Good Reputation", tier: 2, patronage: "undivided",
    prerequisites: "Peer (та же организация)",
    requirements: [
      { type: "matchingTalentSpecialization", key: "peer", value: 0, specialization: "" }
    ],
    customSpecialization: true, specialization: "", repeatable: false,
    description: "Даёт ещё +10 к тестам при взаимодействии с выбранной организацией, в сумме +20 вместе с Peer."
  },
  inspireWrath: {
    key: "inspireWrath", name: "Inspire Wrath", tier: 2, patronage: "slaanesh",
    prerequisites: "Air of Authority",
    requirements: [
      { type: "talent", key: "airOfAuthority", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "За Полное действие можно пройти Charm +0, чтобы дать слушателям Hatred к выбранной группе. Охватывает до F.b×10 слушателей или F.b×100 с Demagogue."
  },
  pityTheWeak: {
    key: "pityTheWeak", name: "Pity the Weak", tier: 2, patronage: "khorne",
    prerequisites: "S 35, W 35",
    requirements: [
      { type: "characteristic", key: "strength", value: 35, specialization: "" },
      { type: "characteristic", key: "willpower", value: 35, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Против целей, которые в этой ситуации слабее персонажа, даёт +10 к Command, Commerce, Deceive и Intimidate и –10 к Charm и Logic."
  },
  demagogue: {
    key: "demagogue", name: "Demagogue", tier: 3, patronage: "slaanesh",
    prerequisites: "Inspire Wrath",
    requirements: [
      { type: "talent", key: "inspireWrath", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет охватить речью до F.b×100 слушателей одновременно."
  },
  warCry: {
    key: "warCry", name: "War Cry", tier: 3, patronage: "nurgle",
    prerequisites: "S 50, W 50, Disturbing Voice",
    requirements: [
      { type: "characteristic", key: "strength", value: 50, specialization: "" },
      { type: "characteristic", key: "willpower", value: 50, specialization: "" },
      { type: "talent", key: "disturbingVoice", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "В начале Хода за Свободное действие даёт Страх 1 или повышает имеющийся Страх на 1 до начала следующего Хода. Клич стоит 1 Усталость и обнаруживается Псичутьём."
  },
  // Лидерство — Core, стр. 89–90.
  airOfAuthority: {
    key: "airOfAuthority", name: "Air of Authority", tier: 1, patronage: "slaanesh",
    prerequisites: "F 30",
    requirements: [
      { type: "characteristic", key: "fellowship", value: 30, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Command и применение Intimidate к подчинённым могут одновременно охватывать до F.b×20 целей. Миньоны-люди получают +10 к Лояльности."
  },
  battleSigns: {
    key: "battleSigns", name: "Battle Signs", tier: 1, patronage: "undivided",
    prerequisites: "I 35, Trade (Linguist) +0",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 35, specialization: "" },
      { type: "skill", key: "trade", value: 0, specialization: "Linguist" }
    ],
    specialization: "", repeatable: false,
    description: "Отряд может обмениваться простыми сообщениями жестами при прямой видимости. Командир может так отдать одну Короткую Команду за Раунд. Обычно нужна свободная рука. С Trade (Linguist) +10 можно разработать жесты и для других подвижных конечностей."
  },
  fieldExecution: {
    key: "fieldExecution", name: "Field Execution", tier: 1, patronage: "khorne",
    prerequisites: "Intimidate +10",
    requirements: [
      { type: "skill", key: "intimidate", value: 10, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Против подчинённого в Шоке, Подавлении, под действием запугивания или при отступлении допускается встречный тест Intimidate(W)+0 против W+0. Успех позволяет атаковать его как Беспомощного. Если результатом стали гибель или Отрицательные Раны, остальные подчинённые снимают Шок, Подавление, запугивание и панику и прекращают отступать."
  },
  radiantPresence: {
    key: "radiantPresence", name: "Radiant Presence", tier: 1, patronage: "slaanesh",
    prerequisites: "F 45",
    requirements: [
      { type: "characteristic", key: "fellowship", value: 45, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Союзники, которые видят или слышат персонажа, получают +10 на тесты Морали, кроме вызванных им самим."
  },
  rally: {
    key: "rally", name: "Rally", tier: 1, patronage: "khorne",
    prerequisites: "W 40, Command +0",
    requirements: [
      { type: "characteristic", key: "willpower", value: 40, specialization: "" },
      { type: "skill", key: "command", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Когда отряд теряет Слаженность, Лидер с Риском 3+ может потратить Реакцию на Command(W)+0. Успех отменяет эту потерю."
  },
  rancor: {
    key: "rancor", name: "Rancor", tier: 1, patronage: "khorne",
    prerequisites: "I 40, Command +0, Hatred",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 40, specialization: "" },
      { type: "skill", key: "command", value: 0, specialization: "" },
      { type: "talent", key: "hatred", value: 0, specialization: "*" }
    ],
    specialization: "", repeatable: false,
    description: "Команда против Ненавистных врагов или для защиты от них получает +10 к тесту и +1 к пределу Успехов от Риска."
  },
  warChant: {
    key: "warChant", name: "War Chant", tier: 1, patronage: "undivided",
    prerequisites: "F 30, W 40",
    requirements: [
      { type: "characteristic", key: "fellowship", value: 30, specialization: "" },
      { type: "characteristic", key: "willpower", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "С начала своего Хода поющий Лидер даёт все три эффекта Командного Присутствия слышащим его подчинённым (до W.b×2 или W.b×20 с Air of Authority) и может перебрасывать Мораль. Подпевающий получатель также может перебрасывать Мораль, а успешные тесты Command против него получают +1 Успех сверх предела Риска. Каждый подпевающий даёт Лидеру +3 к Intimidate против слышащих песнь врагов. Поющие не могут разговаривать или отдавать устные Команды."
  },
  backToBack: {
    key: "backToBack", name: "Back to Back", tier: 2, patronage: "khorne",
    prerequisites: "Command +10",
    requirements: [
      { type: "skill", key: "command", value: 10, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Успешная Команда позволяет дать Fanatic командиру и числу подчинённых до половины F.b с округлением вверх. Эффект длится до конца боя или следующего применения. В базовом контакте с целью атаки получатель может использовать Fanatic без траты Реакции раз в Раунд."
  },
  bravado: {
    key: "bravado", name: "Bravado", tier: 2, patronage: "tzeentch",
    prerequisites: "Command +10, Deceive +20",
    requirements: [
      { type: "skill", key: "command", value: 10, specialization: "" },
      { type: "skill", key: "deceive", value: 20, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Эффективный Риск командира увеличивается на 1, если его фактический Риск отличается от 1."
  },
  camaraderie: {
    key: "camaraderie", name: "Camaraderie", tier: 2, patronage: "slaanesh",
    prerequisites: "F 40, Charm +20, Scrutiny +10",
    requirements: [
      { type: "characteristic", key: "fellowship", value: 40, specialization: "" },
      { type: "skill", key: "charm", value: 20, specialization: "" },
      { type: "skill", key: "scrutiny", value: 10, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "В начале миссии доводит Слаженность отряда минимум до +20, в том числе при первом знакомстве, плохой репутации командира или внутренних конфликтах."
  },
  dutyAboveAll: {
    key: "dutyAboveAll", name: "Duty Above All", tier: 2, patronage: "nurgle",
    prerequisites: "W 45, Intimidate +10",
    requirements: [
      { type: "characteristic", key: "willpower", value: 45, specialization: "" },
      { type: "skill", key: "intimidate", value: 10, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Если персонаж возглавляет отряд, конфликты между его членами не снижают ни постоянную Слаженность, ни Слаженность миссии."
  },
  eloquence: {
    key: "eloquence", name: "Eloquence", tier: 2, patronage: "slaanesh",
    prerequisites: "Command +10, Linguistics (Любая) +10",
    requirements: [
      { type: "skill", key: "command", value: 10, specialization: "" },
      { type: "skill", key: "linguistics", value: 10, specialization: "*" }
    ],
    specialization: "", repeatable: false,
    description: "Команда на языке, которым персонаж владеет хотя бы на +10, получает +5 за каждую ступень Linguistics выше +0. На +30 также увеличивает на 1 предел Успехов от Риска."
  },
  ironDiscipline: {
    key: "ironDiscipline", name: "Iron Discipline", tier: 2, patronage: "slaanesh",
    prerequisites: "F 30",
    requirements: [
      { type: "characteristic", key: "fellowship", value: 30, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Подчинённые могут перебрасывать проваленные тесты Морали даже в отсутствие командира. Исключены тесты, вызванные самим командиром."
  },
  livingLegend: {
    key: "livingLegend", name: "Living Legend", tier: 2, patronage: "undivided",
    prerequisites: "Inf 50",
    requirements: [
      { type: "resource", key: "infamy", value: 50, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет использовать Inf вместо F для командования и лидерства, кроме случаев, когда Inf цели не ниже Inf персонажа минус 10."
  },
  protege: {
    key: "protege", name: "Protege", tier: 2, patronage: "slaanesh",
    prerequisites: "F 35, Linguistics (Battle Cant) +0",
    requirements: [
      { type: "characteristic", key: "fellowship", value: 35, specialization: "" },
      { type: "skill", key: "linguistics", value: 0, specialization: "Battle Cant" }
    ],
    specialization: "", repeatable: false,
    description: "Раз в Ход можно свободным действием отдать Личную Команду выбранному подчинённому или Миньону. После этого Команды другим подчинённым получают –30 до конца боя. Для смены протеже нужны хотя бы сутки вместе с новым кандидатом."
  },
  adjutant: {
    key: "adjutant", name: "Adjutant", tier: 3, patronage: "undivided",
    prerequisites: "I 35, Logic +10",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 35, specialization: "" },
      { type: "skill", key: "logic", value: 10, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Командир получает до половины I.b адъютанта (округление вверх) перебросов тестов Командования за бой. Раз в Раунд доступен переброс Lore для распознавания событий боя, если продвижение адъютанта в этом Навыке как минимум на одну ступень ниже, чем у командира. Для нескольких адъютантов берётся наибольший I.b, а список подходящих Lore расширяется."
  },
  bringItDown: {
    key: "bringItDown", name: "Bring It Down!", tier: 3, patronage: "undivided",
    prerequisites: "Common Lore (War) +10",
    requirements: [
      { type: "skill", key: "commonLore", value: 10, specialization: "War" }
    ],
    specialization: "", repeatable: false,
    description: "В Короткой Команде против цели Размера 2+ каждые 20 пунктов предоставляемого бонуса к попаданию можно обменять на +1d10 Dmg по этой цели."
  },
  frontlineCommander: {
    key: "frontlineCommander", name: "Frontline Commander", tier: 3, patronage: "khorne",
    prerequisites: "Command +10",
    requirements: [
      { type: "skill", key: "command", value: 10, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Командир может перебрасывать Command, если до ближайшего врага ему не дальше, чем любому его подчинённому. В рукопашной может отдать одну Короткую Команду свободным действием или одну Детальную за полудействие."
  },
  fanOut: {
    key: "fanOut", name: "Fan Out!", tier: 3, patronage: "slaanesh",
    prerequisites: "Command +20, Reposition",
    requirements: [
      { type: "skill", key: "command", value: 20, specialization: "" },
      { type: "talent", key: "reposition", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Сразу после бросков Инициативы успешный Command(P)+0 с обычными бонусами Слаженности даёт Reposition на этот бой числу членов отряда до количества Успехов."
  },
  intoTheJawsOfHell: {
    key: "intoTheJawsOfHell", name: "Into the Jaws of Hell", tier: 3, patronage: "slaanesh",
    prerequisites: "F 50, Iron Discipline",
    requirements: [
      { type: "characteristic", key: "fellowship", value: 50, specialization: "" },
      { type: "talent", key: "ironDiscipline", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Пока персонаж сражается рядом с подчинёнными, они автоматически проходят тесты Морали, кроме вызванных им самим."
  },
  voiceOfGod: {
    key: "voiceOfGod", name: "Voice of God", tier: 3, patronage: "khorne",
    prerequisites: "Inf 60, Cor 60, Command +30",
    requirements: [
      { type: "resource", key: "infamy", value: 60, specialization: "" },
      { type: "resource", key: "corruption", value: 60, specialization: "" },
      { type: "skill", key: "command", value: 30, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "При Риске 4+ успешная Личная Команда может дать получателю 1 ОБ исключительно на Переброс, Усиление или Успех при её выполнении. Неиспользованное очко исчезает с окончанием Команды. Лимит применений за бой равен половине Inf.b с округлением вверх."
  },
  // Пилот — Core, стр. 88.
  pedalToMetal: {
    key: "pedalToMetal", name: "Pedal to Metal", tier: 1, patronage: "slaanesh",
    prerequisites: "P 40, Operate +0",
    requirements: [
      { type: "characteristic", key: "perception", value: 40, specialization: "" },
      pilotOperateRequirement(0)
    ],
    specialization: "", repeatable: false,
    description: "До конца Хода можно увеличить SPD машины на P.b водителя. В этот Ход машина не поворачивает, а до начала следующего Хода водителя ей недоступны Виражи и Уклонения."
  },
  pushTheLimit: {
    key: "pushTheLimit", name: "Push the Limit", tier: 1, patronage: "undivided",
    prerequisites: "Operate +0, Technical Knock",
    requirements: [
      pilotOperateRequirement(0),
      { type: "talent", key: "technicalKnock", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Раз в Раунд водитель может получить +10 к тесту Operate на манёвр. При неудаче каждый Провал наносит Шасси 1 непоглощаемого урона."
  },
  putThatOut: {
    key: "putThatOut", name: "Put That Out!", tier: 1, patronage: "nurgle",
    prerequisites: "A 35",
    requirements: [
      { type: "characteristic", key: "agility", value: 35, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "За полное действие персонаж тушит Пожар в машине и получает 1 Усталости и 1d10 E(Fl) Dmg с игнорированием брони."
  },
  screechingSteel: {
    key: "screechingSteel", name: "Screeching Steel", tier: 1, patronage: "nurgle",
    prerequisites: "S 45",
    requirements: [
      { type: "characteristic", key: "strength", value: 45, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет совершить выстрел с поломкой «Орудие Заклинило» ценой 1 Усталости за выстрел. Для этого нужно управлять орудием напрямую. Применяется в машинах Гвардии и Орков, а также для орудий в люке."
  },
  aceOperator: {
    key: "aceOperator", name: "Ace Operator", tier: 2, patronage: "slaanesh",
    prerequisites: "Operate +10",
    requirements: [
      pilotOperateRequirement(10)
    ],
    specialization: "", repeatable: false,
    description: "За 1 Очко Бесчестия уменьшает число Провалов теста вождения на A.b. Так провал можно превратить максимум в 1 Успех."
  },
  dive: {
    key: "dive", name: "Dive", tier: 2, patronage: "slaanesh",
    prerequisites: "Operate (Aeronautica) +10",
    requirements: [
      { type: "skill", key: "operateAeronautica", value: 10, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "На Высокой высоте вместо Виража пилот может перейти на Приземную высоту и избежать всех направленных по нему атак. Затем самолёт входит в Штопор."
  },
  hotshotPilot: {
    key: "hotshotPilot", name: "Hotshot Pilot", tier: 2, patronage: "undivided",
    prerequisites: "A 40",
    requirements: [
      { type: "characteristic", key: "agility", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет без обучения водить технику ксеносов и незнакомые модели техники со штрафом –10."
  },
  jink: {
    key: "jink", name: "Jink", tier: 2, patronage: "slaanesh",
    prerequisites: "Operate +20",
    requirements: [
      pilotOperateRequirement(20)
    ],
    specialization: "", repeatable: false,
    description: "При расходе Очка Бесчестия на переброс Виража или Уклонения шагохода второй бросок игнорирует штрафы за Размер машины и отрицательную Маневренность."
  },
  rollWithIt: {
    key: "rollWithIt", name: "Roll With It", tier: 2, patronage: "undivided",
    prerequisites: "Dodge +10, Operate +10",
    requirements: [
      { type: "skill", key: "dodge", value: 10, specialization: "" },
      pilotOperateRequirement(10)
    ],
    specialization: "", repeatable: false,
    description: "Позволяет Уклоняться от действующих на экипаж эффектов аварии, как от атаки. При успешном Уклонении от взрыва боекомплекта персонаж всё равно получает урон, рассчитанный как для находящегося снаружи."
  },
  senseOfBalance: {
    key: "senseOfBalance", name: "Sense of Balance", tier: 2, patronage: "nurgle",
    prerequisites: "P 40",
    requirements: [
      { type: "characteristic", key: "perception", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "При Опрокидывании шагохода успешный тест Operate(P)–10 отменяет этот эффект."
  },
  holdHarder: {
    key: "holdHarder", name: "Hold Harder!", tier: 3, patronage: "undivided",
    prerequisites: "Operate +20",
    requirements: [
      pilotOperateRequirement(20)
    ],
    specialization: "", repeatable: false,
    description: "Раз в Раунд можно прибавить +20 к тесту Operate на манёвр. При провале машина получает Критический Эффект 1d5 в Шасси."
  },
  tankAce: {
    key: "tankAce", name: "Tank Ace", tier: 3, patronage: "tzeentch",
    prerequisites: "I 40, Command +0, Operate +30",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 40, specialization: "" },
      { type: "skill", key: "command", value: 0, specialization: "" },
      pilotOperateRequirement(30)
    ],
    customSpecialization: true,
    specialization: "", repeatable: false,
    description: "Выберите группу техники на одном шасси. На такой машине пилот может применять Таланты «Стрелка» к орудию, которым управляет лично. Командир может передать экипажу под своим Командным Присутствием до половины I.b (округление вверх) собственных Талантов «Стрелка» для применения с орудиями техники."
  },
  tankCommander: {
    key: "tankCommander", name: "Tank Commander", tier: 3, patronage: "undivided",
    prerequisites: "Command +10",
    requirements: [
      { type: "skill", key: "command", value: 10, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "На станции командира позволяет всему экипажу действовать по его Инициативе. Раз в Ход командир может свободным действием дать экипажу Короткую Команду. Бонус к стрельбе главным орудием от команды заряжающему может получить сам командир."
  },
  // Всадник (Core, стр. 87). Байки относятся к Operate (Surface), стр. 60.
  defensiveRider: {
    key: "defensiveRider", name: "Defensive Rider", tier: 1, patronage: "nurgle",
    prerequisites: "",
    requirements: [],
    specialization: "", repeatable: false,
    description: "Верхом можно принять на себя все неизбирательные попадания атаки вместо распределения между персонажем и скакуном или байком. Это возможно только для атак, от которых персонаж мог бы Избегать."
  },
  saddleJump: {
    key: "saddleJump", name: "Saddle Jump", tier: 1, patronage: "undivided",
    prerequisites: "",
    requirements: [],
    specialization: "", repeatable: false,
    description: "Оседлать скакуна или байк либо Спешиться можно свободным действием."
  },
  skilledRider: {
    key: "skilledRider", name: "Skilled Rider", tier: 1, patronage: "undivided",
    prerequisites: "Survival +10 или Operate (Surface) +10",
    requirements: [
      { type: "anyOf", key: "", value: 0, specialization: "", anyOf: [
          { type: "skill", key: "survival", value: 10, specialization: "" },
          { type: "skill", key: "operateSurface", value: 10, specialization: "" }
        ] }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет перебрасывать тесты, чтобы удержаться в седле. При гибели или падении скакуна либо байка успешный тест Survival(A)+10 или Operate(A)+10 соответственно позволяет приземлиться на ноги без урона от падения независимо от скорости."
  },
  trot: {
    key: "trot", name: "Trot", tier: 1, patronage: "nurgle",
    prerequisites: "Survival +0 или Operate (Surface) +0",
    requirements: [
      { type: "anyOf", key: "", value: 0, specialization: "", anyOf: [
          { type: "skill", key: "survival", value: 0, specialization: "" },
          { type: "skill", key: "operateSurface", value: 0, specialization: "" }
        ] }
    ],
    specialization: "", repeatable: false,
    description: "При движении не более SPD за Ход скакун или байк игнорирует Трудный Ландшафт. Действия всадника и пассажира не получают штрафов за движение."
  },
  ironMount: {
    key: "ironMount", name: "Iron Mount", tier: 2, patronage: "slaanesh",
    prerequisites: "P 30",
    requirements: [
      { type: "characteristic", key: "perception", value: 30, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "После Избеганий успешный тест Survival–10 или соответствующего Operate–10 переносит все попадания замеченной атаки на скакуна или байк. При 3+ Успехах его AP против этой атаки увеличивается на число Успехов минус 2. Лимит применений за Раунд равен половине P.b с округлением вверх."
  },
  hussar: {
    key: "hussar", name: "Hussar", tier: 2, patronage: "khorne",
    prerequisites: "WS 40",
    requirements: [
      { type: "characteristic", key: "weaponSkill", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "При Верховой Атаке бонусное верховое полудействие даёт ещё одну Верховую Атаку по другой цели на пути. Обе атаки можно направить в одну Орду, при этом обе получают Devastating (2)."
  },
  mountSense: {
    key: "mountSense", name: "Mount Sense", tier: 2, patronage: "slaanesh",
    prerequisites: "Survival +10",
    requirements: [
      { type: "skill", key: "survival", value: 10, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Когда всадник приспосабливается к ходу скакуна, оба действуют по Инициативе всадника. Скакун получает бонус к тестам Трудного Ландшафта, равный продвижению Survival всадника."
  },
  squire: {
    key: "squire", name: "Squire", tier: 2, patronage: "undivided",
    prerequisites: "A 40, Command +0",
    requirements: [
      { type: "characteristic", key: "agility", value: 40, specialization: "" },
      { type: "skill", key: "command", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Снимает штраф –10 к маневрированию с пассажиром. Штрафы пассажира к физическим действиям верхом уменьшаются на 10. Раз в Ход всадник может свободным действием дать пассажиру Короткую Команду."
  },
  unstoppableCharge: {
    key: "unstoppableCharge", name: "Unstoppable Charge", tier: 2, patronage: "khorne",
    prerequisites: "WS 40",
    requirements: [
      { type: "characteristic", key: "weaponSkill", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "При Натиске верхом или на байке рукопашные атаки самого всадника получают Felling с рейтингом в половину WS.b с округлением вверх. Эффект не распространяется на атаки скакуна и лезвий байка."
  },
  dragonKnight: {
    key: "dragonKnight", name: "Dragon Knight", tier: 3, patronage: "undivided",
    prerequisites: "Survival +20",
    requirements: [
      { type: "skill", key: "survival", value: 20, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Если хищный ксенозверь или демонический скакун и всадник действуют в одну Инициативу, за полудействие можно пройти Survival–10. До броска выбирают Атаки или Избегания скакуна. При успехе выбранные тесты получают +3 за каждый Успех до начала следующего общего Хода."
  },
  roadkill: {
    key: "roadkill", name: "Roadkill", tier: 3, patronage: "khorne",
    prerequisites: "Operate (Surface) +20, Trade (Engineer) +0",
    requirements: [
      { type: "skill", key: "operateSurface", value: 20, specialization: "" },
      { type: "skill", key: "trade", value: 0, specialization: "Engineer" }
    ],
    specialization: "", repeatable: false,
    description: "На личном байке, подготовленном не менее четверти смены, успешный Напролом сбивает цель с ног. Урон заменяется на 2d10+A.b R Dmg с Pen P.b и свойством Tearing."
  },
  // Арсенал (Core, стр. 86) и социальная зависимость Peer (стр. 91).
  ancientWarrior: {
    key: "ancientWarrior", name: "Ancient Warrior", tier: 1, patronage: "undivided",
    prerequisites: "W 35, F 35, Возраст 501+",
    requirements: [
      { type: "characteristic", key: "willpower", value: 35, specialization: "" },
      { type: "characteristic", key: "fellowship", value: 35, specialization: "" },
      { type: "resource", key: "ageYears", value: 501, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Снижает Редкость снаряжения Легиона на 1. Даёт +10 к социальным взаимодействиям с другими обладателями Таланта и Космодесантниками Хаоса, а также +10 к Лояльности Миньонов-Космодесантников."
  },
  cursedHeirloom: {
    key: "cursedHeirloom", name: "Cursed Heirloom", tier: 1, patronage: "undivided",
    prerequisites: "",
    requirements: [],
    specialization: "", repeatable: false,
    description: "Даёт одно неразрушимое оружие с Редкостью до 4, которое возвращается к владельцу даже после утраты. Проклятие определяется броском d5. 1 — после первого за сессию убийства этим оружием следующая атака приходится по трупу. 2 — переброс первого успешного теста F за сессию. 3 — Критический Промах оружия превращает первую атаку каждого персонажа в радиусе 10 м до начала следующего Хода владельца в Критический Промах. 4 — при трате ОБ результат 1 на d10 расходует очко без эффекта. 5 — переброс первого успешного теста T за сессию."
  },
  excessiveWealth: {
    key: "excessiveWealth", name: "Excessive Wealth", tier: 1, patronage: "undivided",
    prerequisites: "Inf 40",
    requirements: [
      { type: "resource", key: "infamy", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Показ богатства при переговорах даёт +10 к тестам Inf на получение снаряжения и к Commerce. ГМ может увеличить бонус за впечатляющую демонстрацию или учесть общеизвестное состояние без неё."
  },
  meleeTraining: {
    key: "meleeTraining", name: "Melee Training", tier: 1, patronage: "undivided",
    prerequisites: "",
    requirements: [],
    specializations: ["Glaive", "Flail", "Whip", "Spear", "Sword", "Hammer", "Knife", "Staff", "Axe", "Bayonet"],
    specialization: "", repeatable: false,
    description: "Открывает приёмы, стойки и хваты для выбранного типа оружия. Без тренировки доступны Обычная Атака, Стандартная Стойка и Базовый Хват. Булавы, когти, крюки, кулаки и щиты тренировки не требуют."
  },
  armourTraining: {
    key: "armourTraining", name: "Armour Training", tier: 2, patronage: "undivided",
    prerequisites: "A 40",
    requirements: [
      { type: "characteristic", key: "agility", value: 40, specialization: "" }
    ],
    specializations: ["Primitive", "Flak", "Carapace", "Power"],
    specialization: "", repeatable: false,
    description: "Для выбранной брони Max.A увеличивается на 10, а её штраф к A уменьшается на 5, если он есть. Для экзотической брони выберите конкретный вид в формате Exotic (название)."
  },
  armsMaster: {
    key: "armsMaster", name: "Arms Master", tier: 3, patronage: "undivided",
    prerequisites: "WS 40, BS 40",
    requirements: [
      { type: "characteristic", key: "weaponSkill", value: 40, specialization: "" },
      { type: "characteristic", key: "ballisticSkill", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Снижает штраф за незнакомое неэкзотическое оружие до –10. Даёт владение всеми специализациями Melee Training."
  },
  giantsArms: {
    key: "giantsArms", name: "Giant’s Arms", tier: 3, patronage: "undivided",
    prerequisites: "Armour Training (Power), Человек",
    requirements: [
      { type: "talent", key: "armourTraining", value: 0, specialization: "Power" },
      { type: "race", key: "human", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "В силовой броне персонаж может пользоваться оружием и снаряжением Легиона без обычных штрафов за их использование."
  },
  lordOfWar: {
    key: "lordOfWar", name: "Lord of War", tier: 3, patronage: "undivided",
    prerequisites: "Inf 60, Peer (Dark Mechanicum)",
    requirements: [
      { type: "resource", key: "infamy", value: 60, specialization: "" },
      { type: "talent", key: "peer", value: 0, specialization: "Dark Mechanicum" }
    ],
    specialization: "", repeatable: false,
    description: "Снижает Редкость экзотического снаряжения и кибернетики на 1. При закупке от 1001 единицы с Редкостью 0 или ниже даёт +20 к тестам Inf на получение снаряжения и к Commerce."
  },
  peer: {
    key: "peer", name: "Peer", tier: 1, patronage: "undivided",
    prerequisites: "F 30",
    requirements: [
      { type: "characteristic", key: "fellowship", value: 30, specialization: "" }
    ],
    customSpecialization: true, specializations: ["Dark Mechanicum"],
    specialization: "", repeatable: false,
    description: "Даёт +10 к социальным взаимодействиям с выбранной организацией."
  },
  // Два Оружия — Core, стр. 85. Ambidextrous и Two Weapon Wielder уже есть в каталоге.
  maineGauche: {
    key: "maineGauche", name: "Maine-Gauche", tier: 1, patronage: "undivided",
    prerequisites: "WS 35, Two Weapon Wielder (Melee)",
    requirements: [
      { type: "characteristic", key: "weaponSkill", value: 35, specialization: "" },
      { type: "talent", key: "twoWeaponWielder", value: 0, specialization: "Melee" }
    ],
    specialization: "", repeatable: false,
    description: "При парном вооружении можно перебрасывать тесты Парирования ножом, если в предыдущий Ход персонаж не атаковал этим ножом."
  },
  allGunsBlazing: {
    key: "allGunsBlazing", name: "All Guns Blazing", tier: 2, patronage: "nurgle",
    prerequisites: "BS 35, Two Weapon Wielder (Ranged)",
    requirements: [
      { type: "characteristic", key: "ballisticSkill", value: 35, specialization: "" },
      { type: "talent", key: "twoWeaponWielder", value: 0, specialization: "Ranged" }
    ],
    specialization: "", repeatable: false,
    description: "Если обе атаки очередями направлены в одну цель, она проходит тест Подавления +0. Если обе очереди Длинные, модификатор теста равен –20."
  },
  brawler: {
    key: "brawler", name: "Brawler", tier: 2, patronage: "undivided",
    prerequisites: "Unarmed Warrior, Two Weapon Wielder (Melee)",
    requirements: [
      { type: "talent", key: "unarmedWarrior", value: 0, specialization: "" },
      { type: "talent", key: "twoWeaponWielder", value: 0, specialization: "Melee" }
    ],
    specialization: "", repeatable: false,
    description: "Уменьшает на 10 штраф за парное оружие при атаках кулаками."
  },
  crossblock: {
    key: "crossblock", name: "Crossblock", tier: 2, patronage: "nurgle",
    prerequisites: "WS 40, Two Weapon Wielder (Melee)",
    requirements: [
      { type: "characteristic", key: "weaponSkill", value: 40, specialization: "" },
      { type: "talent", key: "twoWeaponWielder", value: 0, specialization: "Melee" }
    ],
    specialization: "", repeatable: false,
    description: "При двух рукопашных оружиях с Балансом не ниже 0 позволяет Парировать атаки существ на один Размер крупнее обычного и складывать бонусы Парирования от свойств, Качества и модификаций обоих оружий. При Парировании обоими оружиями недоступны Counter Attack и Riposte."
  },
  fanOfKnives: {
    key: "fanOfKnives", name: "Fan of Knives", tier: 2, patronage: "slaanesh",
    prerequisites: "BS 40, Two Weapon Wielder (Ranged)",
    requirements: [
      { type: "characteristic", key: "ballisticSkill", value: 40, specialization: "" },
      { type: "talent", key: "twoWeaponWielder", value: 0, specialization: "Ranged" }
    ],
    specialization: "", repeatable: false,
    description: "Уменьшает на 10 штраф за парное метательное оружие."
  },
  gunGuard: {
    key: "gunGuard", name: "Gun Guard", tier: 2, patronage: "undivided",
    prerequisites: "A 40, Two Weapon Wielder (Melee), Two Weapon Wielder (Ranged)",
    requirements: [
      { type: "characteristic", key: "agility", value: 40, specialization: "" },
      { type: "talent", key: "twoWeaponWielder", value: 0, specialization: "Melee" },
      { type: "talent", key: "twoWeaponWielder", value: 0, specialization: "Ranged" }
    ],
    specialization: "", repeatable: false,
    description: "При сочетании винтовки с рукопашным оружием с Балансом не ниже –1 цель не получает обычные +30 к Избеганию выстрелов из этой винтовки в рукопашной."
  },
  independentTargeting: {
    key: "independentTargeting", name: "Independent Targeting", tier: 2, patronage: "undivided",
    prerequisites: "BS 40, Two Weapon Wielder (Ranged)",
    requirements: [
      { type: "characteristic", key: "ballisticSkill", value: 40, specialization: "" },
      { type: "talent", key: "twoWeaponWielder", value: 0, specialization: "Ranged" }
    ],
    specialization: "", repeatable: false,
    description: "При стрельбе с двух оружий можно выбирать цели, удалённые друг от друга более чем на 10 м."
  },
  pounder: {
    key: "pounder", name: "Pounder", tier: 2, patronage: "khorne",
    prerequisites: "S 40, Two Weapon Wielder (Melee)",
    requirements: [
      { type: "characteristic", key: "strength", value: 40, specialization: "" },
      { type: "talent", key: "twoWeaponWielder", value: 0, specialization: "Melee" }
    ],
    specialization: "", repeatable: false,
    description: "Действует для пары топоров, булав или молотов в любой комбинации. Успешно Парировав попадания одного оружия, противник теряет неиспользованные Успехи. Для второго оружия нужен отдельный тест Парирования и оставшаяся Реакция."
  },
  sideblade: {
    key: "sideblade", name: "Sideblade", tier: 2, patronage: "undivided",
    prerequisites: "WS 35, Two Weapon Wielder (Melee)",
    requirements: [
      { type: "characteristic", key: "weaponSkill", value: 35, specialization: "" },
      { type: "talent", key: "twoWeaponWielder", value: 0, specialization: "Melee" }
    ],
    specialization: "", repeatable: false,
    description: "Уменьшает на 10 штраф за парное оружие, если одно из оружий — нож."
  },
  bladeDancer: {
    key: "bladeDancer", name: "Blade Dancer", tier: 3, patronage: "undivided",
    prerequisites: "WS 40, Two Weapon Wielder (Melee)",
    requirements: [
      { type: "characteristic", key: "weaponSkill", value: 40, specialization: "" },
      { type: "talent", key: "twoWeaponWielder", value: 0, specialization: "Melee" }
    ],
    specialization: "", repeatable: false,
    description: "Уменьшает на 10 штраф за парные мечи."
  },
  gunslinger: {
    key: "gunslinger", name: "Gunslinger", tier: 3, patronage: "undivided",
    prerequisites: "BS 40, Two Weapon Wielder (Ranged)",
    requirements: [
      { type: "characteristic", key: "ballisticSkill", value: 40, specialization: "" },
      { type: "talent", key: "twoWeaponWielder", value: 0, specialization: "Ranged" }
    ],
    specialization: "", repeatable: false,
    description: "Уменьшает на 10 штраф за парные пистолеты."
  },
  savage: {
    key: "savage", name: "Savage", tier: 3, patronage: "undivided",
    prerequisites: "WS 40, Two Weapon Wielder (Melee)",
    requirements: [
      { type: "characteristic", key: "weaponSkill", value: 40, specialization: "" },
      { type: "talent", key: "twoWeaponWielder", value: 0, specialization: "Melee" }
    ],
    specialization: "", repeatable: false,
    description: "При парных когтях можно перебросить одну неудачную атаку когтями за Ход. Успешная атака когтями получает ещё 2 Успеха."
  },
  sidearm: {
    key: "sidearm", name: "Sidearm", tier: 3, patronage: "undivided",
    prerequisites: "WS 40, BS 40, Two Weapon Wielder (Melee), Two Weapon Wielder (Ranged)",
    requirements: [
      { type: "characteristic", key: "weaponSkill", value: 40, specialization: "" },
      { type: "characteristic", key: "ballisticSkill", value: 40, specialization: "" },
      { type: "talent", key: "twoWeaponWielder", value: 0, specialization: "Melee" },
      { type: "talent", key: "twoWeaponWielder", value: 0, specialization: "Ranged" }
    ],
    specialization: "", repeatable: false,
    description: "Уменьшает на 10 штраф за парное оружие, когда одно из оружий — пистолет, а другое — рукопашное."
  },
  // Оружейник (Core, стр. 83–84) и Exotic Weapon Training (стр. 86).
  fanning: {
    key: "fanning", name: "Fanning", tier: 1, patronage: "undivided",
    prerequisites: "BS 40, A 40",
    requirements: [
      { type: "characteristic", key: "ballisticSkill", value: 40, specialization: "" },
      { type: "characteristic", key: "agility", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "При свободной второй руке револьвер получает режим Длинной очереди с модификатором +0 и выбранным RoF от 2 до BS.b. Прицеливание не даёт бонуса этой атаке."
  },
  galvanicResonance: {
    key: "galvanicResonance", name: "Galvanic Resonance", tier: 1, patronage: "tzeentch",
    prerequisites: "P 45, Exotic Weapon Training (Galvanic)",
    requirements: [
      { type: "characteristic", key: "perception", value: 45, specialization: "" },
      { type: "talent", key: "exoticWeaponTraining", value: 0, specialization: "Galvanic" }
    ],
    specialization: "", repeatable: false,
    description: "Попадание из гальванического оружия после Прицеливания открывает эффективные T.b и AP цели против E(El) Dmg в поражённой зоне. Если попадание пришлось в щит, его AP определяется отдельно."
  },
  irradiate: {
    key: "irradiate", name: "Irradiate", tier: 1, patronage: "nurgle",
    prerequisites: "BS 40, Exotic Weapon Training (Rad)",
    requirements: [
      { type: "characteristic", key: "ballisticSkill", value: 40, specialization: "" },
      { type: "talent", key: "exoticWeaponTraining", value: 0, specialization: "Rad" }
    ],
    specialization: "", repeatable: false,
    description: "Перед броском атаки с Rad выберите двойной рейтинг Felling или расчёт пробития для свойства Rad без удвоения AP цели."
  },
  litanyOfCleaning: {
    key: "litanyOfCleaning", name: "Litany of Cleaning", tier: 1, patronage: "tzeentch",
    prerequisites: "Tech-Use +0",
    requirements: [
      { type: "skill", key: "techUse", value: 0, specialization: "" }
    ],
    specializations: ["Bolt", "Flame", "Grav", "Las", "Launcher", "Melta", "Solid Projectile"],
    specialization: "", repeatable: false,
    description: "После ежедневного ухода длительностью не менее 30 минут оружие выбранной группы получает +1 к Надёжности в руках персонажа. Для экзотической специализации укажите конкретный тип, например Exotic (Rad)."
  },
  meltdown: {
    key: "meltdown", name: "Meltdown", tier: 1, patronage: "tzeentch",
    prerequisites: "Tech-Use +0, Weapon Training (Las)",
    requirements: [
      { type: "skill", key: "techUse", value: 0, specialization: "" },
      { type: "talent", key: "weaponTraining", value: 0, specialization: "Las" }
    ],
    specialization: "", repeatable: false,
    description: "Для лаз-оружия с Power Setting при наличии металлического ножа полудействие и тест Tech-Use+10 разрешают эффект перегрузки. Успех даёт 3d10+10 Dmg, Pen 14, Blast (3) через 1d5 Раундов в начале Хода. При 1–4 Успехах срок бросает ГМ втайне, при 5+ — игрок. Провал выводит оружие из строя на смену ремонта, Критический Провал вызывает немедленное срабатывание. Эффект уничтожает оружие, батарею и нож. До срабатывания применяется правило магнитного крепления из Core."
  },
  needlestorm: {
    key: "needlestorm", name: "Needlestorm", tier: 1, patronage: "undivided",
    prerequisites: "BS 40, Exotic Weapon Training (Flechette или Needle)",
    requirements: [
      { type: "characteristic", key: "ballisticSkill", value: 40, specialization: "" },
      { type: "anyOf", key: "", value: 0, specialization: "", anyOf: [
          { type: "talent", key: "exoticWeaponTraining", value: 0, specialization: "Flechette" },
          { type: "talent", key: "exoticWeaponTraining", value: 0, specialization: "Needle" }
        ] }
    ],
    specialization: "", repeatable: false,
    description: "Стрельба на Подавление из флешетного или иглового оружия занимает полудействие."
  },
  plasmaExpertise: {
    key: "plasmaExpertise", name: "Plasma Expertise", tier: 1, patronage: "undivided",
    prerequisites: "I 40, Weapon Training (Plasma)",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 40, specialization: "" },
      { type: "talent", key: "weaponTraining", value: 0, specialization: "Plasma" }
    ],
    specialization: "", repeatable: false,
    description: "Плазменное оружие со свойством Overheats получает +1 к Надёжности в руках персонажа."
  },
  shocker: {
    key: "shocker", name: "Shocker", tier: 1, patronage: "tzeentch",
    prerequisites: "BS 40, Exotic Weapon Training (Galvanic)",
    requirements: [
      { type: "characteristic", key: "ballisticSkill", value: 40, specialization: "" },
      { type: "talent", key: "exoticWeaponTraining", value: 0, specialization: "Galvanic" }
    ],
    specialization: "", repeatable: false,
    description: "Избирательное попадание гальванического оружия в голову получает Shocking. Выстрелы в глаза или сочленения шеи исключены."
  },
  sparks: {
    key: "sparks", name: "Sparks", tier: 1, patronage: "tzeentch",
    prerequisites: "I 40, Exotic Weapon Training (Arc)",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 40, specialization: "" },
      { type: "talent", key: "exoticWeaponTraining", value: 0, specialization: "Arc" }
    ],
    specialization: "", repeatable: false,
    description: "При попадании дугового оружия бросьте 2d10. Большим результатом можно заменить кубик урона или Haywire одного из попаданий атаки. Дубль позволяет заменить один или оба кубика."
  },
  wallop: {
    key: "wallop", name: "Wallop", tier: 1, patronage: "tzeentch",
    prerequisites: "BS 40, Weapon Training (Solid Projectile)",
    requirements: [
      { type: "characteristic", key: "ballisticSkill", value: 40, specialization: "" },
      { type: "talent", key: "weaponTraining", value: 0, specialization: "Solid Projectile" }
    ],
    specialization: "", repeatable: false,
    description: "При Избирательном выстреле со Scatter с короткой дистанции или ближе первое попадание после Избеганий получает Concussive. Рейтинг равен 0 для головы, –1 для ноги или торса, –2 для руки."
  },
  weaponTech: {
    key: "weaponTech", name: "Weapon-Tech", tier: 1, patronage: "undivided",
    prerequisites: "I 40, Tech-Use +10",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 40, specialization: "" },
      { type: "skill", key: "techUse", value: 10, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Пять минут подготовки дают одному выстрелу плазменного, мельта- или экзотического стрелкового оружия +I.b к Dmg и Pen. Для следующего усиленного выстрела из этого оружия требуется новая подготовка."
  },
  welder: {
    key: "welder", name: "Welder", tier: 1, patronage: "tzeentch",
    prerequisites: "BS 40, Weapon Training (Melta)",
    requirements: [
      { type: "characteristic", key: "ballisticSkill", value: 40, specialization: "" },
      { type: "talent", key: "weaponTraining", value: 0, specialization: "Melta" }
    ],
    specialization: "", repeatable: false,
    description: "Избирательное попадание с Melta по технике при непоглощённом уроне также наносит Критический Эффект 1d5+1 в выбранную часть машины."
  },
  fieldAssembly: {
    key: "fieldAssembly", name: "Field Assembly", tier: 2, patronage: "undivided",
    prerequisites: "Trade (Weaponsmith) +0, Rapid Reload",
    requirements: [
      { type: "skill", key: "trade", value: 0, specialization: "Weaponsmith" },
      { type: "talent", key: "rapidReload", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Полное действие позволяет на подготовленном пистолете, винтовке или длинной винтовке сменить штык, прицел либо комби-подствольник. Перезарядка комби-подствольника также занимает полное действие."
  },
  igniter: {
    key: "igniter", name: "Igniter", tier: 2, patronage: "tzeentch",
    prerequisites: "BS 40, Exotic Weapon Training (Phosphor)",
    requirements: [
      { type: "characteristic", key: "ballisticSkill", value: 40, specialization: "" },
      { type: "talent", key: "exoticWeaponTraining", value: 0, specialization: "Phosphor" }
    ],
    specialization: "", repeatable: false,
    description: "У Избирательного фосфорного попадания эффект зависит от зоны. Голова — Blinding игнорирует визоры и авточувства. Торс — переброс успешной проверки A против Горения. При Горении руки провал W+0 заставляет выпустить удерживаемый предмет, при Горении ноги — упасть."
  },
  lensTuning: {
    key: "lensTuning", name: "Lens Tuning", tier: 2, patronage: "tzeentch",
    prerequisites: "I 40, Weapon Training (Las)",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 40, specialization: "" },
      { type: "talent", key: "weaponTraining", value: 0, specialization: "Las" }
    ],
    specialization: "", repeatable: false,
    description: "Пять минут настройки дают лаз-оружию I.b зарядов. Расход одного заряда добавляет Felling (I.b) и Precise на одну атаку."
  },
  plasmaMastery: {
    key: "plasmaMastery", name: "Plasma Mastery", tier: 2, patronage: "undivided",
    prerequisites: "I 45, Plasma Expertise",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 45, specialization: "" },
      { type: "talent", key: "plasmaExpertise", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "В режиме Maximal плазма получает +2 Dmg и +2 Pen. Можно увеличить радиус Blast на 2. Если у оружия не было Blast, можно дать ему Blast (2), который больше не увеличивается этим Талантом или Maximal."
  },
  tandem: {
    key: "tandem", name: "Tandem", tier: 2, patronage: "undivided",
    prerequisites: "Trade (Weaponsmith) +10",
    requirements: [
      { type: "skill", key: "trade", value: 10, specialization: "Weaponsmith" }
    ],
    specialization: "", repeatable: false,
    description: "За четверть смены персонаж может объединить игровой профиль тяжёлого оружия с профилем винтовки или пистолета и выбирать профиль при атаке. Дополнительный профиль удваивает Rld и считается тяжёлым для стрельбы и применения в рукопашной. В чужих руках без Tandem установка получает –2 к Надёжности."
  },
  bolterDrill: {
    key: "bolterDrill", name: "Bolter Drill", tier: 3, patronage: "nurgle",
    prerequisites: "Weapon Training (Bolt)",
    requirements: [
      { type: "talent", key: "weaponTraining", value: 0, specialization: "Bolt" }
    ],
    specialization: "", repeatable: false,
    description: "Успешный стрелковый тест с Bolt получает дополнительный Успех."
  },
  batpackDump: {
    key: "batpackDump", name: "Batpack Dump", tier: 3, patronage: "nurgle",
    prerequisites: "Tech-Use +0, Weapon Training (Las)",
    requirements: [
      { type: "skill", key: "techUse", value: 0, specialization: "" },
      { type: "talent", key: "weaponTraining", value: 0, specialization: "Las" }
    ],
    specialization: "", repeatable: false,
    description: "Лаз-оружие с Power Setting получает одну Длинную очередь с RoF 10, +1d10 Dmg и Storm (2). Модификатор атаки –30, кроме дистанции в упор и рукопашной. Расход от 20 зарядов с учётом множителей оружия. После атаки ремонт занимает смену."
  },
  exoticWeaponTraining: {
    key: "exoticWeaponTraining", name: "Exotic Weapon Training", tier: 2, patronage: "undivided",
    prerequisites: "",
    requirements: [],
    customSpecialization: true, specializations: ["Galvanic", "Rad", "Flechette", "Needle", "Arc", "Phosphor"],
    specialization: "", repeatable: false,
    description: "Снимает штраф –20 к WS или BS при использовании выбранного экзотического оружия или группы с соответствующей пометкой Ex. Каждая специализация приобретается отдельно."
  },
  // Огнемётчик и Метание (Core, стр. 82), зависимости из Арсенала (стр. 86).
  weaponTraining: {
    key: "weaponTraining", name: "Weapon Training", tier: 1, patronage: "undivided",
    prerequisites: "",
    requirements: [],
    specializations: ["Bolt", "Bow", "Chain", "Flame", "Grav", "Las", "Launcher", "Melta", "Plasma", "Power", "Primary", "Shock", "Solid Projectile"],
    specialization: "", repeatable: false,
    description: "Владение выбранным классом оружия снимает штраф –20 к его тестам WS и BS. Для гранат тренировка не требуется."
  },
  legionWeaponTraining: {
    key: "legionWeaponTraining", name: "Legion Weapon Training", tier: 1, patronage: "undivided",
    prerequisites: "Космодесантник",
    requirements: [
      { type: "race", key: "spaceMarine", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Персонаж считается имеющим все специализации Weapon Training и Melee Training."
  },
  fireDance: {
    key: "fireDance", name: "Fire Dance", tier: 1, patronage: "tzeentch",
    prerequisites: "A 40, Weapon Training (Flame)",
    requirements: [
      { type: "characteristic", key: "agility", value: 40, specialization: "" },
      { type: "talent", key: "weaponTraining", value: 0, specialization: "Flame" }
    ],
    specialization: "", repeatable: false,
    description: "После тестов A против попадания шаблоном, но до Избеганий, выберите одну цель. Она получает –20 к тесту A против Горения и –40 к первому тесту паники от Горения."
  },
  fireMaze: {
    key: "fireMaze", name: "Fire Maze", tier: 1, patronage: "tzeentch",
    prerequisites: "I 35, Weapon Training (Flame)",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 35, specialization: "" },
      { type: "talent", key: "weaponTraining", value: 0, specialization: "Flame" }
    ],
    specialization: "", repeatable: false,
    description: "При определении Linger огнемёта бросьте дважды и выберите один результат."
  },
  friendlyFire: {
    key: "friendlyFire", name: "Friendly Fire", tier: 1, patronage: "undivided",
    prerequisites: "P 40",
    requirements: [
      { type: "characteristic", key: "perception", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "При использовании Spray выбранные цели в пределах дальности получают +30 к тесту A против попадания."
  },
  pyromaniac: {
    key: "pyromaniac", name: "Pyromaniac", tier: 2, patronage: "khorne",
    prerequisites: "Weapon Training (Flame)",
    requirements: [
      { type: "talent", key: "weaponTraining", value: 0, specialization: "Flame" }
    ],
    specialization: "", repeatable: false,
    description: "Цели атак со Spray и Flame перебрасывают успешные тесты против Горения. Цели в укрытии получают –20 к этим тестам. Укрытия под шаблоном горят 1d5+1 Раундов. Завершивший Ход в таком укрытии загорается автоматически."
  },
  sprayer: {
    key: "sprayer", name: "Sprayer", tier: 2, patronage: "undivided",
    prerequisites: "",
    requirements: [],
    specialization: "", repeatable: false,
    description: "Цели под шаблоном Spray получают –20 к тесту A против попадания. Обычные тесты Избегания проходят отдельно."
  },
  torrent: {
    key: "torrent", name: "Torrent", tier: 3, patronage: "tzeentch",
    prerequisites: "Tech-Use +0, Weapon Training (Flame)",
    requirements: [
      { type: "skill", key: "techUse", value: 0, specialization: "" },
      { type: "talent", key: "weaponTraining", value: 0, specialization: "Flame" }
    ],
    specialization: "", repeatable: false,
    description: "После одной смены работы над своим огнемётом персонаж может удвоить расход боеприпасов и заменить каплю на Blast(Rng/5+1) в прямой видимости в пределах двойной дальности. Для попадания действуют правила Spray."
  },
  clobber: {
    key: "clobber", name: "Clobber", tier: 1, patronage: "khorne",
    prerequisites: "Athletics +0",
    requirements: [
      { type: "skill", key: "athletics", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Попадание метательным предметом весом от ¼ веса цели требует от неё теста S+0 против падения. От ½ веса цели тест получает –10, при весе больше веса цели — –20."
  },
  grenadeCooking: {
    key: "grenadeCooking", name: "Grenade Cooking", tier: 1, patronage: "nurgle",
    prerequisites: "Logic +0",
    requirements: [
      { type: "skill", key: "logic", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "До броска гранаты можно пройти Logic(I)+0. При успехе штраф к Уклонению равен –5 за Успех. При провале граната получает Very Unreliable, и персонаж обязан завершить бросок."
  },
  volleyThrow: {
    key: "volleyThrow", name: "Volley Throw", tier: 1, patronage: "slaanesh",
    prerequisites: "BS 40, A 40, Quick Draw",
    requirements: [
      { type: "characteristic", key: "ballisticSkill", value: 40, specialization: "" },
      { type: "characteristic", key: "agility", value: 40, specialization: "" },
      { type: "talent", key: "quickDraw", value: 0, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Для метательных ножей, флешетов и сходного оружия доступна Длинная очередь с модификатором +0. Выберите RoF от 2 до 4, для руки с иным числом пальцев верхняя граница равна числу пальцев минус один. Бонус Прицеливания не применяется."
  },
  grenadier: {
    key: "grenadier", name: "Grenadier", tier: 2, patronage: "nurgle",
    prerequisites: "BS 35",
    requirements: [
      { type: "characteristic", key: "ballisticSkill", value: 35, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "При промахе гранатой можно сократить смещение на BS.b. Если шаблон затем не задевает врагов или задевает союзника, можно перебросить направление смещения. Бросок рикошетом не получает штрафа к попаданию."
  },
  balearic: {
    key: "balearic", name: "Balearic", tier: 3, patronage: "undivided",
    prerequisites: "A 50, Athletics +10",
    requirements: [
      { type: "characteristic", key: "agility", value: 50, specialization: "" },
      { type: "skill", key: "athletics", value: 10, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "При расчёте дальности и урона метательного и примитивного стрелкового оружия прибавьте к S.b половину A.b с округлением вверх."
  },
  runningThrow: {
    key: "runningThrow", name: "Running Throw", tier: 3, patronage: "slaanesh",
    prerequisites: "A 40, Acrobatics +20",
    requirements: [
      { type: "characteristic", key: "agility", value: 40, specialization: "" },
      { type: "skill", key: "acrobatics", value: 20, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Раз в Ход при Движении успешный тест Acrobatics–10 даёт дополнительную атаку метательным оружием или гранатой, кроме бомб. Она проводится свободным действием с дальностью S.b×2 м и не расходует атаку Хода."
  },
  // Стрелок — Core, стр. 79–81. Deadeye Shot, Sharpshooter и Trick Shooter уже есть ниже.
  aimFocus: {
    key: "aimFocus", name: "Aim Focus", tier: 1, patronage: "undivided",
    prerequisites: "BS 35, P 35",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 35, specialization: ""},
      {type: "characteristic", key: "perception", value: 35, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Любое Прицеливание за 1 Реакцию даёт свой бонус ко всем стрелковым атакам до конца следующего Хода или до следующего Прицеливания, если оно наступит раньше." + SHOOTER_LIMIT
  },
  chamberIn: {
    key: "chamberIn", name: "Chamber In", tier: 1, patronage: "undivided",
    prerequisites: "Rapid Reload",
    requirements: [
      {type: "talent", key: "rapidReload", value: 0, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Раз в Ход свободным действием заряжает один патрон с бандольера или пояса. Требуется винтовка либо длинная винтовка в двух руках или пистолет и свободная рука. Применяется только к оружию с отдельными патронами." + SHOOTER_LIMIT
  },
  controlledBurst: {
    key: "controlledBurst", name: "Controlled Burst", tier: 1, patronage: "nurgle",
    prerequisites: "BS 35, P 35",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 35, specialization: ""},
      {type: "characteristic", key: "perception", value: 35, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "После Короткой или Длинной очереди можно снизить расчётный RoF до половины обычного (округление вверх). Минимум — число попаданий без бонусных попаданий оружия плюс один. Не применяется к Широкой очереди и Подавлению." + SHOOTER_LIMIT
  },
  doubleGrip: {
    key: "doubleGrip", name: "Double Grip", tier: 1, patronage: "tzeentch",
    prerequisites: "BS 35",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 35, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Для пистолета в двух руках бонус Полуприцеливания равен +15, Полного Прицеливания +30. Короткая очередь получает +5, Длинная +10." + SHOOTER_LIMIT
  },
  doubleTap: {
    key: "doubleTap", name: "Double Tap", tier: 1, patronage: "nurgle",
    prerequisites: "BS 35",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 35, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "При неизбирательной очереди можно назначить первое попадание после Избеганий в торс, второе в голову. Все дальнейшие попадания этой очереди становятся промахами." + SHOOTER_LIMIT
  },
  fireThreat: {
    key: "fireThreat", name: "Fire Threat", tier: 1, patronage: "nurgle",
    prerequisites: "BS 35, Intimidate +0",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 35, specialization: ""},
      {type: "skill", key: "intimidate", value: 0, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Позволяет использовать BS вместо WS при Давлении со стрелковым оружием, кроме длинной винтовки и тяжёлого оружия. При успехе стрелок остаётся на месте, когда цель отступает." + SHOOTER_LIMIT
  },
  vigilance: {
    key: "vigilance", name: "Vigilance", tier: 1, patronage: "tzeentch",
    prerequisites: "P 40",
    requirements: [
      {type: "characteristic", key: "perception", value: 40, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Для определения очерёдности одновременных действий, включая Караул и Задержку, можно использовать P вместо A, если действие персонажа — стрельба." + SHOOTER_LIMIT
  },
  bulgingBiceps: {
    key: "bulgingBiceps", name: "Bulging Biceps", tier: 2, patronage: "nurgle",
    prerequisites: "S 45",
    requirements: [
      {type: "characteristic", key: "strength", value: 45, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Снимает штрафы за стрельбу из тяжёлого оружия без Закрепления." + SHOOTER_LIMIT
  },
  commando: {
    key: "commando", name: "Commando", tier: 2, patronage: "undivided",
    prerequisites: "BS 45, S 40",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 45, specialization: ""},
      {type: "characteristic", key: "strength", value: 40, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Для игровых механик винтовки со свойством Carbine считаются пистолетами. Исключение — стрельба в рукопашной." + SHOOTER_LIMIT
  },
  coveringFire: {
    key: "coveringFire", name: "Covering Fire", tier: 2, patronage: "nurgle",
    prerequisites: "BS 40, P 40",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 40, specialization: ""},
      {type: "characteristic", key: "perception", value: 40, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "В конце Выхода из Боя позволяет свободным действием дать Короткую или Длинную очередь с –20 из пистолета или обычной винтовки по бывшим противникам в рукопашной. Для Натиска на стрелка в свой следующий Ход им нужен тест Подавления +10 для Короткой очереди или +0 для Длинной." + SHOOTER_LIMIT
  },
  crackShot: {
    key: "crackShot", name: "Crack Shot", tier: 2, patronage: "tzeentch",
    prerequisites: "BS 50",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 50, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Стрелковая атака получает +2 Dmg, когда наносит Отрицательные Раны." + SHOOTER_LIMIT
  },
  dragoon: {
    key: "dragoon", name: "Dragoon", tier: 2, patronage: "undivided",
    prerequisites: "BS 45",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 45, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "На 10 уменьшает штраф за нестабильную платформу при стрельбе из пистолетов, винтовок и длинных винтовок." + SHOOTER_LIMIT
  },
  fullFire: {
    key: "fullFire", name: "Full Fire", tier: 2, patronage: "nurgle",
    prerequisites: "BS 40",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 40, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "За Реакцию позволяет одновременно атаковать одной парой оружия. Допустимые пары — винтовка и её комби-подствольник, оружие в руке и на её запястье, тяжёлое оружие и встроенное через Tandem. Все эти атаки получают –10." + SHOOTER_LIMIT
  },
  hairTrigger: {
    key: "hairTrigger", name: "Hair Trigger", tier: 2, patronage: "tzeentch",
    prerequisites: "BS 50, A 40, P 40",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 50, specialization: ""},
      {type: "characteristic", key: "agility", value: 40, specialization: ""},
      {type: "characteristic", key: "perception", value: 40, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Раз в Раунд до броска на попадание из Караула можно провести встречный тест Awareness(P)+0. Победа даёт стрелку первенство и свойство Незримое для выстрела. Не применяется к метательному оружию, спреям и видимым дозвуковым снарядам." + SHOOTER_LIMIT
  },
  hipShooting: {
    key: "hipShooting", name: "Hip Shooting", tier: 2, patronage: "undivided",
    prerequisites: "BS 40, A 40",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 40, specialization: ""},
      {type: "characteristic", key: "agility", value: 40, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "За одно полное действие сочетает Полное Движение и неизбирательный Одиночный Выстрел в любом порядке. Исключены длинные винтовки и тяжёлое оружие." + SHOOTER_LIMIT
  },
  marksman: {
    key: "marksman", name: "Marksman", tier: 2, patronage: "tzeentch",
    prerequisites: "BS 35, I 35",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 35, specialization: ""},
      {type: "characteristic", key: "intelligence", value: 35, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Снимает штрафы к стрельбе за дальнюю и экстремальную дистанцию." + SHOOTER_LIMIT
  },
  onThisMark: {
    key: "onThisMark", name: "On This Mark", tier: 2, patronage: "undivided",
    prerequisites: "P 40, Logic +10",
    requirements: [
      {type: "characteristic", key: "perception", value: 40, specialization: ""},
      {type: "skill", key: "logic", value: 10, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Позволяет стрелять без штрафа за невидимую цель по её координатам или изображению от союзника. Такой выстрел не получает бонуса Прицеливания и не может быть Избирательным." + SHOOTER_LIMIT
  },
  saturationFire: {
    key: "saturationFire", name: "Saturation Fire", tier: 2, patronage: "nurgle",
    prerequisites: "BS 35",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 35, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Половина промахов очереди (округление вверх) попадает в укрытие цели или в другое укрытие не далее 2 м от неё. ГМ может разрешить более далёкое укрытие при малом угловом расстоянии. При Подавлении каждый промах повреждает выбранное укрытие в области." + SHOOTER_LIMIT
  },
  scanningAdvance: {
    key: "scanningAdvance", name: "Scanning Advance", tier: 2, patronage: "nurgle",
    prerequisites: "BS 40, P 50",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 40, specialization: ""},
      {type: "characteristic", key: "perception", value: 50, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Полудвижение и Караул можно объединить в полное действие. Сектор Караула расширяется до 90°." + SHOOTER_LIMIT
  },
  stormOfLead: {
    key: "stormOfLead", name: "Storm of Lead", tier: 2, patronage: "nurgle",
    prerequisites: "BS 40",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 40, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "По Ордам Короткая или Длинная очередь, а также оружие с Blast или Spray наносят дополнительно половину BS.b (округление вверх) урона в Магнитуду." + SHOOTER_LIMIT
  },
  tankHunter: {
    key: "tankHunter", name: "Tank Hunter", tier: 2, patronage: "tzeentch",
    prerequisites: "I 40, Common Lore (War) +20",
    requirements: [
      {type: "characteristic", key: "intelligence", value: 40, specialization: ""},
      {type: "skill", key: "commonLore", value: 20, specialization: "War"}
    ],
    specialization: "", repeatable: false,
    description: "Раз в Ход свободным действием тест Common Lore (War)–10 даёт +2×I.b к Pen против выбранной модели техники до конца боя. При 1–3 Провалах можно повторить тест в следующий Ход, при 4+ повтор для этой модели в текущем бою невозможен." + SHOOTER_LIMIT
  },
  terrorSniper: {
    key: "terrorSniper", name: "Terror Sniper", tier: 2, patronage: "tzeentch",
    prerequisites: "Intimidate +10, Trick Shooter",
    requirements: [
      {type: "skill", key: "intimidate", value: 10, specialization: ""},
      {type: "talent", key: "trickShooter", value: 0, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "После попадания Избирательной атакой с Accurate и любым Прицеливанием позволяет пройти Intimidate(BS)+0. При успехе враги, видевшие попадание в радиусе числа Успехов в метрах от него, тестируют Подавление +0 (–20, если не знают позиции стрелка)." + SHOOTER_LIMIT
  },
  trackingAim: {
    key: "trackingAim", name: "Tracking Aim", tier: 2, patronage: "tzeentch",
    prerequisites: "BS 50, P 50",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 50, specialization: ""},
      {type: "characteristic", key: "perception", value: 50, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "При Прицеливании успешный P+0 позволяет в следующем выстреле игнорировать штрафы за скорость, высоту и Таланты, затрудняющие стрельбу по целям при Беге или Натиске." + SHOOTER_LIMIT
  },
  appliedPhysics: {
    key: "appliedPhysics", name: "Applied Physics", tier: 3, patronage: "undivided",
    prerequisites: "BS 50, I 40, Logic +20",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 50, specialization: ""},
      {type: "characteristic", key: "intelligence", value: 40, specialization: ""},
      {type: "skill", key: "logic", value: 20, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "После Избеганий от попадания с Blast позволяет сместить шаблон на расстояние до половины BS.b в метрах (округление вверх). Уже уклонившаяся цель может продолжить Уклонение при достаточном SPD." + SHOOTER_LIMIT
  },
  cageFiring: {
    key: "cageFiring", name: "Cage Firing", tier: 3, patronage: "nurgle",
    prerequisites: "BS 50",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 50, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "При Широкой Длинной очереди по одной цели позволяет дополнительно снизить эффективный RoF на 3. Цели требуется вдвое больше Успехов на Уклонение." + SHOOTER_LIMIT
  },
  drawFire: {
    key: "drawFire", name: "Draw Fire", tier: 3, patronage: "undivided",
    prerequisites: "BS 50, A 50, Quick Draw",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 50, specialization: ""},
      {type: "characteristic", key: "agility", value: 50, specialization: ""},
      {type: "talent", key: "quickDraw", value: 0, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Раз в Раунд при снятии пистолета с удобной разгрузки можно свободным действием сделать неизбирательный Одиночный Выстрел. Он не учитывается при подсчёте других атак в этот Ход." + SHOOTER_LIMIT
  },
  eyeOfVengeance: {
    key: "eyeOfVengeance", name: "Eye of Vengeance", tier: 3, patronage: "tzeentch",
    prerequisites: "BS 50, Inf 30",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 50, specialization: ""},
      {type: "resource", key: "infamy", value: 30, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "За 1 Очко Бесчестия одно стрелковое оружие получает +Inf.b к Dmg и Pen до конца Хода. Пси-Чутьё обнаруживает этот эффект при 3+ Успехах." + SHOOTER_LIMIT
  },
  masterDragoon: {
    key: "masterDragoon", name: "Master Dragoon", tier: 3, patronage: "undivided",
    prerequisites: "BS 50, Dragoon",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 50, specialization: ""},
      {type: "talent", key: "dragoon", value: 0, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Убирает все штрафы за нестабильную платформу при стрельбе из пистолетов, винтовок и длинных винтовок." + SHOOTER_LIMIT
  },
  mightyShot: {
    key: "mightyShot", name: "Mighty Shot", tier: 3, patronage: "nurgle",
    prerequisites: "BS 40",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 40, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Добавляет половину BS.b (округление вверх) к стрелковому урону. Урон по площади от Blast и Spray не получает бонуса, но прямое попадание в цель в центре Blast получает." + SHOOTER_LIMIT
  },
  runAndGun: {
    key: "runAndGun", name: "Run and Gun", tier: 3, patronage: "undivided",
    prerequisites: "BS 40, Quick Store",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 40, specialization: ""},
      {type: "talent", key: "quickStore", value: 0, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Во время Натиска можно в любой точке пути свободным действием сделать неизбирательный выстрел из нетяжёлого оружия, сложить его и достать рукопашное. Если стрелковое оружие осталось в руках, в этот Ход из него нельзя стрелять в рукопашной, включая Bayonet Charge." + SHOOTER_LIMIT
  },
  sniperAssassin: {
    key: "sniperAssassin", name: "Sniper Assassin", tier: 3, patronage: "tzeentch",
    prerequisites: "BS 50",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 50, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Одиночный Выстрел с Accurate после Полного Прицеливания получает свойство Незримое. На 3, 5, 7 и 9 Успехах попадания можно получить до четырёх дополнительных кубиков урона." + SHOOTER_LIMIT
  },
  sureShot: {
    key: "sureShot", name: "Sure Shot", tier: 3, patronage: "tzeentch",
    prerequisites: "BS 50",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 50, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "После успешного Одиночного Выстрела за 1 ОБ цель получает –10 ко всем броскам Избегания против выстрела за каждый Успех попадания." + SHOOTER_LIMIT
  },
  targetSelection: {
    key: "targetSelection", name: "Target Selection", tier: 3, patronage: "undivided",
    prerequisites: "BS 50",
    requirements: [
      {type: "characteristic", key: "ballisticSkill", value: 50, specialization: ""}
    ],
    specialization: "", repeatable: false,
    description: "Убирает штраф за стрельбу по цели, связанной рукопашной. Промах может задеть другого врага, но не союзника." + SHOOTER_LIMIT
  },
  // Берсерк — Core, стр. 77–78. Hatred: Tier 2 или Tier 1 для узкой специализации.
  berserkCharge: {
    "key": "berserkCharge",
    "name": "Berserk Charge",
    "tier": 1,
    "patronage": "khorne",
    "prerequisites": "",
    "requirements": [],
    "specialization": "",
    "repeatable": false,
    "description": "Даёт ещё +10 на рукопашные приёмы при Натиске."
  },
  coldFury: {
    "key": "coldFury",
    "name": "Cold Fury",
    "tier": 1,
    "patronage": "undivided",
    "prerequisites": "W 50, Frenzy",
    "requirements": [
      {
        "type": "characteristic",
        "key": "willpower",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "talent",
        "key": "frenzy",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "В Ярости позволяет говорить и убирает штраф к F; переброс неудачных попыток выхода и сопротивления нападению на союзника. Псайкер может манифестировать и поддерживать силы, но психотесты через W получают –10."
  },
  fireInBlood: {
    "key": "fireInBlood",
    "name": "Fire in Blood",
    "tier": 1,
    "patronage": "khorne",
    "prerequisites": "Frenzy",
    "requirements": [
      {
        "type": "talent",
        "key": "frenzy",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет войти в Ярость за полудействие."
  },
  focusedWrath: {
    "key": "focusedWrath",
    "name": "Focused Wrath",
    "tier": 1,
    "patronage": "khorne",
    "prerequisites": "Hatred",
    "requirements": [
      {
        "type": "talent",
        "key": "hatred",
        "value": 0,
        "specialization": "*"
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При трате ОБ на рукопашную атаку по Ненавистной цели: Усиление даёт +20 вместо +10; Переброс также даёт Преимущество; Успех даёт ещё +1 Успех; Атака Ненависти даёт Inf.b Успехов вместо 1 (минимум 1)."
  },
  frenzy: {
    "key": "frenzy",
    "name": "Frenzy",
    "tier": 1,
    "patronage": "khorne",
    "prerequisites": "",
    "requirements": [],
    "specialization": "",
    "repeatable": false,
    "description": "Вход в Ярость за полное действие: +10 WS, S, W; –20 к тестам BS, I, F; игнорирует штраф –10 от Усталости, Оглушение и автоматически проходит Мораль. Обязан двигаться к ближайшему видимому врагу и атаковать врукопашную, кроме очевидно суицидальных действий; не может Избегать, говорить связно и проходит социальные тесты только на Запугивание. Псайкер не манифестирует силы и каждый Ход тестирует W+0 для сохранения поддерживаемых сил. Выход: W+0 не чаще раза в Ход либо потеря сознания. После боя +10 за каждый Ход; провал заставляет атаковать сначала сдавшихся/беспомощных/обезоруженных врагов, затем союзников. Атаки союзников/пленников снимают бонус выхода, их Избегания — нет. Повторный вход до конца боя возможен только через наркотики или психосилы."
  },
  battleRage: {
    "key": "battleRage",
    "name": "Battle Rage",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "Frenzy",
    "requirements": [
      {
        "type": "talent",
        "key": "frenzy",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет Парировать в Ярости. С разрешения ГМа даёт +30 на выход из Ярости, если она ведёт к почти верной гибели."
  },
  furiousAssault: {
    "key": "furiousAssault",
    "name": "Furious Assault",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "WS 35",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 35,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "После успешной атаки с базой Полная Атака, даже отменённой Избеганием, можно потратить Реакцию на ещё одну атаку с той же базой и приёмом за свободное действие."
  },
  hatred: {
    "key": "hatred",
    "name": "Hatred",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "",
    "requirements": [],
    "specialization": "",
    "repeatable": false,
    "description": "Выберите конкретную расу или организацию: +10 на рукопашные атаки по Ненавистным целям; переброс тестов Подавления, Страха, Шока, Паники и встречных социальных тестов против них. Отступление или милосердие требуют W+0. Обычная специализация — Tier 2; узкая (например, демоны одного Бога или отдельный орден Астартес) — Tier 1. Область специализации определяется за игровым столом.",
    "customSpecialization": true,
    "specializations": [
      "Arbites",
      "Astartes (Loyalist)",
      "Astartes (Chaos)",
      "Daemons",
      "Heretics",
      "Imperial Guard",
      "Imperial Navy",
      "Inquisition",
      "Mechanicus (Loyalist)",
      "Mechanicus (Chaos)",
      "Mutants",
      "Pirates",
      "Psykers",
      "Sisters of Battle",
      "Ecclesiarchy"
    ]
  },
  mentalRage: {
    "key": "mentalRage",
    "name": "Mental Rage",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "Frenzy",
    "requirements": [
      {
        "type": "talent",
        "key": "frenzy",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "В Ярости игнорирует воздействие псайкера или демона на свой разум; воздействующий получает Ступор на 1 Раунд."
  },
  oneWillGoDown: {
    "key": "oneWillGoDown",
    "name": "One Will Go Down",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "Hatred",
    "requirements": [
      {
        "type": "talent",
        "key": "hatred",
        "value": 0,
        "specialization": "*"
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Полная Атака по Ненавистной цели может удвоить Dmg до Поглощения. Убийство или выведение цели из строя даёт 1 Усталости; иначе, включая промах, получает T.b+W.b Усталости и немедленно теряет сознание. В любом случае получает 1d5 непоглощаемого R Dmg в атакующую руку."
  },
  recklessCharge: {
    "key": "recklessCharge",
    "name": "Reckless Charge",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "",
    "requirements": [],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет совместить Натиск с Полной Атакой: применяются бонусы и штрафы Полной Атаки вместо бонусов Натиска. Для приёмов и Талантов действие считается обоими."
  },
  reprise: {
    "key": "reprise",
    "name": "Reprise",
    "tier": 2,
    "patronage": "slaanesh",
    "prerequisites": "A 50, Furious Assault",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "talent",
        "key": "furiousAssault",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "После успешной дополнительной атаки Furious Assault, даже отменённой Избеганием, позволяет тратить оставшиеся Реакции на Парирование."
  },
  ridingTheBeast: {
    "key": "ridingTheBeast",
    "name": "Riding the Beast",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "W 40, Frenzy",
    "requirements": [
      {
        "type": "characteristic",
        "key": "willpower",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "talent",
        "key": "frenzy",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "В Ярости тест W+0 позволяет атаковать выбранную цель вместо ближайшего видимого врага."
  },
  killingStrike: {
    "key": "killingStrike",
    "name": "Killing Strike",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "WS 50",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 50,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Раз в Ход при Полной Атаке можно потратить ОБ: все тесты Избегания от этой атаки автоматически проваливаются."
  },
  vengeance: {
    "key": "vengeance",
    "name": "Vengeance",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "Inf 40, Hatred",
    "requirements": [
      {
        "type": "resource",
        "key": "infamy",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "talent",
        "key": "hatred",
        "value": 0,
        "specialization": "*"
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Убийство лидера или чемпиона Ненавистных врагов в рукопашной восстанавливает 1 ОБ; если это лорд сравнимого или большего могущества — 1d5 ОБ."
  },
  woundedBeast: {
    "key": "woundedBeast",
    "name": "Wounded Beast",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "Frenzy",
    "requirements": [
      {
        "type": "talent",
        "key": "frenzy",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При лёгком ранении увеличивает бонусы Ярости к WS и S до +15, при тяжёлом или критическом — до +20."
  },
  hammerBlow: {
    "key": "hammerBlow",
    "name": "Hammer Blow",
    "tier": 3,
    "patronage": "khorne",
    "prerequisites": "S 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "strength",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При Полной Атаке рукопашное оружие получает +½WS.b (округление вверх) Pen и Concussive (2)."
  },
  overpower: {
    "key": "overpower",
    "name": "Overpower",
    "tier": 3,
    "patronage": "khorne",
    "prerequisites": "S 50",
    "requirements": [
      {
        "type": "characteristic",
        "key": "strength",
        "value": 50,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "После успешного Парирования врагом его Полной Атаки встречный тест S+0 vs S+0 позволяет проигнорировать Парирование и нанести попадание."
  },
  // Пугилист — Core, стр. 75–76.
  headcracker: {
    "key": "headcracker",
    "name": "Headcracker",
    "tier": 1,
    "patronage": "undivided",
    "prerequisites": "WS 35",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 35,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Безоружный удар головой (не рогами): уменьшает штраф Избирательной атаки в голову на 20 и не считает её ментальной; попадание в голову получает Concussive (0). При 5+ Успехах попадания восстанавливает потраченную на удар Реакцию, даже если цель Избежала."
  },
  rollingWithPunches: {
    "key": "rollingWithPunches",
    "name": "Rolling With Punches",
    "tier": 1,
    "patronage": "slaanesh",
    "prerequisites": "A 40, Unarmed Warrior",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "talent",
        "key": "unarmedWarrior",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Получает +½A.b поглощения против безоружных атак, если не Оглушён, не Беспомощен и атака не Незримая. При этом против Concussive от безоружного попадания в голову делает два теста: через T и через A; достаточно успеха любого."
  },
  roundhouseKick: {
    "key": "roundhouseKick",
    "name": "Roundhouse Kick",
    "tier": 1,
    "patronage": "undivided",
    "prerequisites": "S 40, Athletics +0",
    "requirements": [
      {
        "type": "characteristic",
        "key": "strength",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "athletics",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "После попадания пинком с Натиска по цели не больше себя (включая Парирование, но не Уклонение) тест Athletics(S)+10 vs Athletics(S)+0 отбрасывает её на ½ м за Успех, максимум ½S.b м. Если отброшена дальше ¼ её A.b, цель Сбивается с ног. При достаточной дистанции можно продолжить Натиск вслед за ней."
  },
  unarmedWarrior: {
    "key": "unarmedWarrior",
    "name": "Unarmed Warrior",
    "tier": 1,
    "patronage": "khorne",
    "prerequisites": "WS 35, A 35",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 35,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "agility",
        "value": 35,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Улучшает профили безоружных атак (Core, стр. 40), заменяет все d5 в уроне Кулаков на d10. Вооружённый противник не получает бонуса к Парированию его безоружных атак и не наносит урон успешным Парированием."
  },
  whack: {
    "key": "whack",
    "name": "Whack",
    "tier": 1,
    "patronage": "khorne",
    "prerequisites": "WS 30",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 30,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Может атаковать безоружно рукой с одноручным рукопашным оружием, кроме Хвата П+Л. Противники, ещё не видевшие этот приём в текущем бою, получают –30 к Избеганию такой атаки; ГМ может потребовать Awareness от наблюдателей."
  },
  chokehold: {
    "key": "chokehold",
    "name": "Chokehold",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "S 40, WS 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "strength",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Против живых существ, нуждающихся в кислороде: Сжать наносит 1 Усталости; Заломить — по 1 за Успех победы либо 1 даже при проигрыше. Победа во встречном Athletics Захвата на 5+ Успехов наносит по 1 Усталости за каждые полные 5 Успехов победы."
  },
  goadingStrike: {
    "key": "goadingStrike",
    "name": "Goading Strike",
    "tier": 2,
    "patronage": "tzeentch",
    "prerequisites": "WS 45",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 45,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Может дать атаке кулаком –20, чтобы при Успехе немедленно провести Давление по цели свободным действием, даже если цель Избежала попадания."
  },
  haymaker: {
    "key": "haymaker",
    "name": "Haymaker",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "S 40, T 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "strength",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "toughness",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "До броска атаки кулаком может отказаться от атаки ещё одной рукой в этот Ход ради +½T.b Dmg. Получившая попадание цель проходит встречный S+0 vs S+0 или Сбивается с ног."
  },
  pounce: {
    "key": "pounce",
    "name": "Pounce",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "Athletics +10",
    "requirements": [
      {
        "type": "skill",
        "key": "athletics",
        "value": 10,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Успешный Захват с базой Натиск и победа во встречном Athletics на 3+ Успеха позволяют свободным действием провести Повалить. Победа в нём на 5+ Успехов позволяет схватить цель минимум двумя руками, упасть вместе с ней и свободными действиями провести Сжать, затем Заломить."
  },
  slam: {
    "key": "slam",
    "name": "Slam",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "S 50, Athletics +20",
    "requirements": [
      {
        "type": "characteristic",
        "key": "strength",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "athletics",
        "value": 20,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При взятии цели в Захват, победе во встречном Athletics на 5+ Успехов и достаточном весе подъёма может немедленно свободным действием метнуть цель или использовать её как импровизированное оружие."
  },
  thunderCharge: {
    "key": "thunderCharge",
    "name": "Thunder Charge",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "S 50",
    "requirements": [
      {
        "type": "characteristic",
        "key": "strength",
        "value": 50,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При Напролом проигравшие встречный тест противники всегда Сбиваются с ног и получают урон, как при проигрыше на 5+ Провалов."
  },
  unarmedMaster: {
    "key": "unarmedMaster",
    "name": "Unarmed Master",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "WS 45, A 40, Unarmed Warrior",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 45,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "agility",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "talent",
        "key": "unarmedWarrior",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Безоружные атаки теряют Primitive; считается вооружённым при Парировании голыми руками. Его Захват нельзя Парировать; оружие-кулаки с Балансом ниже 0 получает +1 к Балансу."
  },
  wrestler: {
    "key": "wrestler",
    "name": "Wrestler",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "S 40, Athletics +20",
    "requirements": [
      {
        "type": "characteristic",
        "key": "strength",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "athletics",
        "value": 20,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Раз в Ход может перебросить тест на Борьбу, приём Захвата или Уклонение от чужого Захвата. Противники перебрасывают успешные Уклонения от его Захвата."
  },
  flyingKick: {
    "key": "flyingKick",
    "name": "Flying Kick",
    "tier": 3,
    "patronage": "undivided",
    "prerequisites": "WS 30, Operate (Aeronautica) +20",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 30,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "operateAeronautica",
        "value": 20,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "В Раунд Натиска в полёте или боя в воздухе с летающим противником получает Multiple Arms (+2), отражающий удары ногами. Бонус меняется согласно числу ног персонажа."
  },
  jockey: {
    "key": "jockey",
    "name": "Jockey",
    "tier": 3,
    "patronage": "slaanesh",
    "prerequisites": "A 50, Acrobatics +10",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "acrobatics",
        "value": 10,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Может Захватывать более крупную цель через Acrobatics(A) вместо Athletics(S), игнорируя штрафы разницы Размеров, вплоть до +2 Размера. При победе взбирается на цель: та не может его атаковать как в Захвате, но иначе свободно действует; бонус атак по ней от Борьбы половинный. Раз в Раунд при её физическом действии победа в Acrobatics(A)+30 vs Athletics(S)+0, игнорируя Unnatural S цели, заменяет действие Полудвижением под контролем персонажа. Атаки по нему не получают +20 за Борьбу; цель можно использовать как укрытие."
  },
  kneeStrike: {
    "key": "kneeStrike",
    "name": "Knee Strike",
    "tier": 3,
    "patronage": "khorne",
    "prerequisites": "S 35, Athletics +10",
    "requirements": [
      {
        "type": "characteristic",
        "key": "strength",
        "value": 35,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "athletics",
        "value": 10,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "После успешного Захвата минимум двумя руками немедленно наносит автоматическое попадание в торс ногой, ещё не атаковавшей в этот Ход, профилем безоружного пинка независимо от другого оружия на ноге. Победа в Athletics на 5+ Успехов позволяет вместо этого ударить в голову с Concussive (0)."
  },
  pinDown: {
    "key": "pinDown",
    "name": "Pin Down",
    "tier": 3,
    "patronage": "khorne",
    "prerequisites": "Athletics +20",
    "requirements": [
      {
        "type": "skill",
        "key": "athletics",
        "value": 20,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Удерживая врага в Борьбе минимум двумя руками, раз в Ход свободным действием проводит Сжать. До следующего Хода цель получает штраф ко всем физическим действиям: ((T.b + Размер×3 персонажа) − (T.b + Размер×3 цели))×5, минимум 0. Атаки по персонажу не получают обычный бонус +20 за Борьбу."
  },

  // Разбойник — Core, стр. 74; Ambidextrous — стр. 85.
  backstab: {
    "key": "backstab",
    "name": "Backstab",
    "tier": 1,
    "patronage": "tzeentch",
    "prerequisites": "Stealth +0",
    "requirements": [
      {
        "type": "skill",
        "key": "stealth",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При попадании незримой Избирательной атакой ножом удваивает базовые кубики урона этой атаки. Дополнительные кубики от других Талантов, например Raptor, не удваиваются."
  },
  closeQuarters: {
    "key": "closeQuarters",
    "name": "Close Quarters",
    "tier": 1,
    "patronage": "slaanesh",
    "prerequisites": "A 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Если вооружён ножом, кулаками, когтями и/или пистолетом, противники, начавшие свой Ход в рукопашной с ним, не получают против него бонусов за более длинное оружие и получают –10 на попадание оружием с Rng более 2."
  },
  coupDeGrace: {
    "key": "coupDeGrace",
    "name": "Coup de Grace",
    "tier": 1,
    "patronage": "undivided",
    "prerequisites": "Precise Blow",
    "requirements": [
      {
        "type": "talent",
        "key": "preciseBlow",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При попадании по сочленениям или глазам Оглушённой либо Лежащей цели удваивает урон, как против Беспомощной. Требуется нож в любом хвате либо меч или копьё в Ближнем Хвате."
  },
  streetFighting: {
    "key": "streetFighting",
    "name": "Street Fighting",
    "tier": 1,
    "patronage": "slaanesh",
    "prerequisites": "WS 30",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 30,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Увеличивает Критический Эффект от ножей или кулаков на половину WS.b с округлением вверх, максимум +5; действует и при Отрицательных Ранах, и при Экстремальном Уроне."
  },
  bladeJuggler: {
    "key": "bladeJuggler",
    "name": "Blade Juggler",
    "tier": 2,
    "patronage": "slaanesh",
    "prerequisites": "WS 40, Deceive +0, Ambidextrous",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "deceive",
        "value": 0,
        "specialization": ""
      },
      {
        "type": "talent",
        "key": "ambidextrous",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "С ножом и пустой рукой раз в Ход ментальным свободным действием проходит Deceive(WS)+0 vs Awareness(P)+0. При победе цель получает штраф Успехи×5 к Избеганиям от следующей атаки ножом в этот Ход. Независимо от результата свободная рука занята и не может атаковать в этот Ход."
  },
  knifeFighter: {
    "key": "knifeFighter",
    "name": "Knife Fighter",
    "tier": 2,
    "patronage": "undivided",
    "prerequisites": "WS 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Может перебрасывать урон ножей; ножи с d10 урона получают Extreme (9)."
  },
  ridingTheMomentum: {
    "key": "ridingTheMomentum",
    "name": "Riding the Momentum",
    "tier": 2,
    "patronage": "slaanesh",
    "prerequisites": "A 45",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 45,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Может совершать Уклонение со штрафом –10 после Полной Атаки кулаками или ножами в любой комбинации. Парирование не разрешается этим Талантом."
  },
  sabotage: {
    "key": "sabotage",
    "name": "Sabotage",
    "tier": 2,
    "patronage": "tzeentch",
    "prerequisites": "P 35, Tech-Use +0",
    "requirements": [
      {
        "type": "characteristic",
        "key": "perception",
        "value": 35,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "techUse",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Избирательной атакой ножом по оружию Клинит стрелковое (без Перегрева) или отключает высокотехнологичное рукопашное; восстановление через Расклин. Обычные штрафы: –10 тяжёлое, –20 винтовки и рукопашное с Хватом Л+П, –30 пистолеты и рукопашное, –40 ножи и компактные пистолеты. В комбинированном оружии выбирает все рукопашные профили либо один стрелковый. Оставленный нож запрещает Расклин до извлечения полудействием. Против питания проводами, лентами или шлангами получает +20; после Расклина нужна Перезарядка/подключение. От атаки можно Избегать."
  },
  blindside: {
    "key": "blindside",
    "name": "Blindside",
    "tier": 3,
    "patronage": "tzeentch",
    "prerequisites": "A 40, Stealth +20",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "stealth",
        "value": 20,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Раз в Ход при численном преимуществе ментальным свободным действием проходит Stealth(A)+0 vs Awareness(P)+0. При победе, если следующим действием атакует эту цель ножом, атака считается Незримой. Другому существу для отмены атаки Реакцией или принятия её на себя нужно победить Успехи персонажа тестом Awareness(P)+0."
  },
  razorsEdge: {
    "key": "razorsEdge",
    "name": "Razor's Edge",
    "tier": 3,
    "patronage": "slaanesh",
    "prerequisites": "WS 40, A 50",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "agility",
        "value": 50,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Если Инициатива выше, чем у цели, добавляет разницу к урону ножей, максимум +10; бонус не учитывается для пробития брони. При Избегании одиночного удара его ножом более медленная цель должна перебить все Успехи попадания, как если бы получила столько попаданий."
  },
  ambidextrous: {
    "key": "ambidextrous",
    "name": "Ambidextrous",
    "tier": 1,
    "patronage": "undivided",
    "prerequisites": "A 30",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 30,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Не получает штраф –20 за оружие в неосновной руке и уменьшает штраф за парное оружие на 10."
  },

  // Рукопашные — Core, стр. 71–73; Two Weapon Wielder — стр. 85.
  doubleTeam: {
    "key": "doubleTeam",
    "name": "Double Team",
    "tier": 1,
    "patronage": "undivided",
    "prerequisites": "",
    "requirements": [],
    "specialization": "",
    "repeatable": false,
    "description": "Ещё +10 на попадание в ближнем бою при численном превосходстве 2 к 1 или выше."
  },
  everythingAWeapon: {
    "key": "everythingAWeapon",
    "name": "Everything a Weapon",
    "tier": 1,
    "patronage": "khorne",
    "prerequisites": "WS 45, P 45",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 45,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "perception",
        "value": 45,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Нет штрафа на попадание импровизированным оружием, включая стрелковое в рукопашной. При Избирательной атаке не в торс такое оружие теряет Primitive."
  },
  fleshRender: {
    "key": "fleshRender",
    "name": "Flesh Render",
    "tier": 1,
    "patronage": "khorne",
    "prerequisites": "",
    "requirements": [],
    "specialization": "",
    "repeatable": false,
    "description": "Для рукопашного оружия с Tearing бросает два дополнительных кубика урона вместо одного и отбрасывает два наименьших."
  },
  raptor: {
    "key": "raptor",
    "name": "Raptor",
    "tier": 1,
    "patronage": "undivided",
    "prerequisites": "Operate (Aeronautica) +0",
    "requirements": [
      {
        "type": "skill",
        "key": "operateAeronautica",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При Натиске в полёте наносит +1d10 Dmg при 2+ Успехах попадания и ещё +1d10 при 4+ Успехах."
  },
  reaper: {
    "key": "reaper",
    "name": "Reaper",
    "tier": 1,
    "patronage": "undivided",
    "prerequisites": "A 50",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 50,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "После убийства цели Натиском, если остались атаки, может продолжить движение к следующей цели и атаковать. Пределы: полная дистанция Натиска и не более Полудвижения (SPD) от первой цели."
  },
  savior: {
    "key": "savior",
    "name": "Savior",
    "tier": 1,
    "patronage": "undivided",
    "prerequisites": "WS 40, A 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "agility",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "В базовом контакте одновременно с союзником и врагом может потратить Реакцию и немедленно провести Давление против врага без траты действий, даже посреди другого действия."
  },
  steadyFootwork: {
    "key": "steadyFootwork",
    "name": "Steady Footwork",
    "tier": 1,
    "patronage": "nurgle",
    "prerequisites": "WS 35",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 35,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Не получает штрафов к WS от Трудного ландшафта."
  },
  stockGrip: {
    "key": "stockGrip",
    "name": "Stock Grip",
    "tier": 1,
    "patronage": "nurgle",
    "prerequisites": "",
    "requirements": [],
    "specialization": "",
    "repeatable": false,
    "description": "Может использовать штыки одноручным хватом со штрафом –10 на все тесты WS с ними вместо обычного –5."
  },
  sureStrike: {
    "key": "sureStrike",
    "name": "Sure Strike",
    "tier": 1,
    "patronage": "slaanesh",
    "prerequisites": "WS 30",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 30,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Уменьшает на 10 штрафы рукопашных атак за Избирательную атаку или Размер цели ниже 0."
  },
  takedown: {
    "key": "takedown",
    "name": "Takedown",
    "tier": 1,
    "patronage": "undivided",
    "prerequisites": "",
    "requirements": [],
    "specialization": "",
    "repeatable": false,
    "description": "Может выполнять приём Оглушить любым оружием и не-Избирательной атакой. При успешном Оглушении может также сбить цель с ног."
  },
  bayonetCharge: {
    "key": "bayonetCharge",
    "name": "Bayonet Charge",
    "tier": 2,
    "patronage": "nurgle",
    "prerequisites": "WS 35",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 35,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Приём для штыка, база любая: рукопашная атака с –10; при попадании свободным действием выстрел из оружия по тому же противнику с +30 за выстрел в упор, несмотря на ближний бой."
  },
  bladeBinding: {
    "key": "bladeBinding",
    "name": "Blade Binding",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "WS 50, S 50",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "strength",
        "value": 50,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Когда противник парирует атаку персонажа, победа в S+0 vs S+0 сцепляет их оружия. Ими нельзя атаковать или парировать до начала следующего Хода персонажа либо выхода из рукопашной. Не действует против парирования щитом."
  },
  cleave: {
    "key": "cleave",
    "name": "Cleave",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "WS 45, S 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 45,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "strength",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Если рукопашная атака нанесла 16+ непоглощённого урона и вывела цель из строя, может свободным действием провести базовую атаку с –10 по другому персонажу рядом с первой целью. Эта атака не порождает новые атаки Cleave."
  },
  counterAttack: {
    "key": "counterAttack",
    "name": "Counter Attack",
    "tier": 2,
    "patronage": "undivided",
    "prerequisites": "WS 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Раз в Раунд после успешного Парирования может немедленно провести базовую атаку тем же оружием с –10 по противнику без траты Реакций или действий."
  },
  cripplingStrike: {
    "key": "cripplingStrike",
    "name": "Crippling Strike",
    "tier": 2,
    "patronage": "slaanesh",
    "prerequisites": "WS 50",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 50,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Когда рукопашная атака наносит Отрицательные Раны, она получает +2 Dmg."
  },
  falseAdvance: {
    "key": "falseAdvance",
    "name": "False Advance",
    "tier": 2,
    "patronage": "tzeentch",
    "prerequisites": "WS 50, A 50",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "agility",
        "value": 50,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Завершив Полудвижение или Полное движение в контакте с врагом, может провести один Финт или Давление против него свободным действием."
  },
  gatekeeper: {
    "key": "gatekeeper",
    "name": "Gatekeeper",
    "tier": 2,
    "patronage": "undivided",
    "prerequisites": "WS 40, P 35, A 35",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "perception",
        "value": 35,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "agility",
        "value": 35,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Может совершать до WS.b свободных атак в Раунд вместо одной."
  },
  grind: {
    "key": "grind",
    "name": "Grind",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "Athletics +10",
    "requirements": [
      {
        "type": "skill",
        "key": "athletics",
        "value": 10,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Приём Пила против противника, удерживаемого в Борьбе, использует полный S.b для урона вместо половины."
  },
  preciseBlow: {
    "key": "preciseBlow",
    "name": "Precise Blow",
    "tier": 2,
    "patronage": "slaanesh",
    "prerequisites": "WS 40, Sure Strike",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "talent",
        "key": "sureStrike",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Уменьшает на 10 штрафы рукопашных атак за Избирательную атаку или Размер цели ниже 0."
  },
  riposte: {
    "key": "riposte",
    "name": "Riposte",
    "tier": 2,
    "patronage": "slaanesh",
    "prerequisites": "Counter Attack, Two Weapon Wielder (Melee)",
    "requirements": [
      {
        "type": "talent",
        "key": "counterAttack",
        "value": 0,
        "specialization": ""
      },
      {
        "type": "talent",
        "key": "twoWeaponWielder",
        "value": 0,
        "specialization": "Melee"
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Раз в Раунд при двух оружиях после успешного Парирования может без действий и Реакций провести базовую контратаку другим оружием с +0, если его Баланс не ниже 0; Избегание этой атаки получает –20. Two Weapon Wielder (Ranged) позволяет использовать для рипоста пистолеты, но не винтовки."
  },
  strangeTechnique: {
    "key": "strangeTechnique",
    "name": "Strange Technique",
    "tier": 2,
    "patronage": "undivided",
    "prerequisites": "A 40, I 35",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "intelligence",
        "value": 35,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Дополнительная Реакция только для атак: например, хвостом, мехадендритами или бонусных приёмов Повалить от крюка/посоха. Нельзя тратить на бонусные атаки Furious Assault."
  },
  swiftAttack: {
    "key": "swiftAttack",
    "name": "Swift Attack",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "WS 30",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 30,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Приём на базе Стандартной или Осторожной Атаки оружием с Балансом не ниже –1: атака с –10, одно попадание за каждый нечётный Успех до WS.b. При нескольких рукопашных оружиях применяется только одним в Ход. Не активирует Cleave и Whirlwind of Death."
  },
  tenacity: {
    "key": "tenacity",
    "name": "Tenacity",
    "tier": 2,
    "patronage": "nurgle",
    "prerequisites": "P 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "perception",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Если единственная одиночная рукопашная атака в Ход не нанесла урона по любой причине, может немедленно повторить её по той же цели с той же базой и приёмом."
  },
  whirlwindOfDeath: {
    "key": "whirlwindOfDeath",
    "name": "Whirlwind of Death",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "WS 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Рукопашные атаки по Ордам наносят дополнительно половину WS.b (округление вверх) урона в Магнитуду."
  },
  assassinStrike: {
    "key": "assassinStrike",
    "name": "Assassin Strike",
    "tier": 3,
    "patronage": "slaanesh",
    "prerequisites": "A 40, Acrobatics +0",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "acrobatics",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Раз в Раунд после любой рукопашной атаки тест Acrobatics+0 позволяет совершить Полудвижение свободным действием, не вызывая свободные атаки при выходе из рукопашной."
  },
  blademaster: {
    "key": "blademaster",
    "name": "Blademaster",
    "tier": 3,
    "patronage": "khorne",
    "prerequisites": "WS 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Раз в Раунд может перебросить один неудачный тест атаки клинковым рукопашным оружием."
  },
  crushingBlow: {
    "key": "crushingBlow",
    "name": "Crushing Blow",
    "tier": 3,
    "patronage": "khorne",
    "prerequisites": "WS 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Добавляет половину WS.b (округление вверх) ко всему своему рукопашному урону."
  },
  hamstring: {
    "key": "hamstring",
    "name": "Hamstring",
    "tier": 3,
    "patronage": "slaanesh",
    "prerequisites": "WS 50, A 50",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "agility",
        "value": 50,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Раз в Ход после непоглощённого урона Избирательной рукопашной атакой в ногу может через A+0 vs A+0 сбить цель с ног; победа на 5+ Успехов также лишает её полудействия в следующий Ход. Не работает с приёмами Swift Attack и Lightning Attack."
  },
  lightningAttack: {
    "key": "lightningAttack",
    "name": "Lightning Attack",
    "tier": 3,
    "patronage": "khorne",
    "prerequisites": "Swift Attack",
    "requirements": [
      {
        "type": "talent",
        "key": "swiftAttack",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Приём на базе Стандартной или Осторожной Атаки оружием с Балансом не ниже 0: атака с –20, одно попадание за каждый Успех до WS.b. При нескольких оружиях этот приём или Swift Attack применяется только одним в Ход. Не активирует Cleave и Whirlwind of Death."
  },
  reverseStrike: {
    "key": "reverseStrike",
    "name": "Reverse Strike",
    "tier": 3,
    "patronage": "slaanesh",
    "prerequisites": "WS 45",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 45,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Приём на базе Стандартной, Осторожной Атаки или Натиска оружием с профилем посоха в хвате обеими руками. Атака с +0 любым профилем, затем ещё одна с теми же модификаторами профилем посоха; вторая получает Concussive (0), если нет более высокого рейтинга."
  },
  showOff: {
    "key": "showOff",
    "name": "Show-Off",
    "tier": 3,
    "patronage": "slaanesh",
    "prerequisites": "WS 50, F 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "fellowship",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Полудействие: один бросок WS+0 vs WS+0 против до F.b целей в базовом контакте. Побеждённые теряют преимущества Командования и не получают новых до следующего Хода персонажа. По каждой цели, побеждённой на 5+ Успехов, немедленно проводит одну базовую рукопашную атаку. Действие не считается атакой, оставляя второе полудействие для атакующего приёма."
  },
  twoWeaponWielder: {
    "key": "twoWeaponWielder",
    "name": "Two Weapon Wielder",
    "tier": 2,
    "patronage": "undivided",
    "prerequisites": "",
    "requirements": [],
    "specialization": "",
    "repeatable": false,
    "description": "Специализации Melee и Ranged. Позволяет атаковать обеими руками как одну атаку длительностью наибольшего из двух действий, со штрафом –20. Для сочетания стрелкового и рукопашного оружия нужны обе специализации. Разные цели должны быть не дальше 10 м друг от друга.",
    "specializations": [
      "Melee",
      "Ranged"
    ]
  },

  // Медик — Core, стр. 69–70. Placebo follows p. 70 by user choice.
  butAScratch: {
    "key": "butAScratch",
    "name": "But a Scratch",
    "tier": 1,
    "patronage": "nurgle",
    "prerequisites": "Medicae +10",
    "requirements": [
      {
        "type": "skill",
        "key": "medicae",
        "value": 10,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Автоматически проходит тесты Первой Помощи легко раненным персонажам."
  },
  butcher: {
    "key": "butcher",
    "name": "Butcher",
    "tier": 1,
    "patronage": "nurgle",
    "prerequisites": "Medicae +0, WS 35",
    "requirements": [
      {
        "type": "skill",
        "key": "medicae",
        "value": 0,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 35,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Автоматически проходит тесты лечения бесполезных конечностей и ампутации Нартецием. Его Нартеций получает Extreme (9) и Precise; непоглощённый урон в сочленения вызывает Кровотечение."
  },
  deepDetox: {
    "key": "deepDetox",
    "name": "Deep Detox",
    "tier": 1,
    "patronage": "slaanesh",
    "prerequisites": "Trade (Chymist) +0",
    "requirements": [
      {
        "type": "skill",
        "key": "trade",
        "value": 0,
        "specialization": "Chymist"
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Из 2 доз Детокса и 1 дозы Стимма тестом Trade (Chymist)+0 готовит дозу против пост-эффекта определённого наркотика. Инъекция прекращает пост-эффект и Оглушает на 1d5+1 минус Успехи создания дозы минут."
  },
  fieldSurgeon: {
    "key": "fieldSurgeon",
    "name": "Field Surgeon",
    "tier": 1,
    "patronage": "nurgle",
    "prerequisites": "Medicae +10",
    "requirements": [
      {
        "type": "skill",
        "key": "medicae",
        "value": 10,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет проводить в поле тесты Medicae, обычно требующие полноценной госпитализации, со штрафом –20."
  },
  tolerance: {
    "key": "tolerance",
    "name": "Tolerance",
    "tier": 1,
    "patronage": "slaanesh",
    "prerequisites": "P 40, Trade (Chymist) +0",
    "requirements": [
      {
        "type": "characteristic",
        "key": "perception",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "trade",
        "value": 0,
        "specialization": "Chymist"
      }
    ],
    "specialization": "",
    "repeatable": true,
    "description": "Каждая покупка увеличивает на 1 минимальное опасное количество применений наркотиков в неделю. Можно приобрести до P.b раз."
  },
  antivenom: {
    "key": "antivenom",
    "name": "Antivenom",
    "tier": 2,
    "patronage": "nurgle",
    "prerequisites": "Scholastic Lore (Chymistry) +10",
    "requirements": [
      {
        "type": "skill",
        "key": "scholasticLore",
        "value": 10,
        "specialization": "Chymistry"
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "За полудействие, 3 дозы Детокса и 1 Очко Бесчестия тестом Scholastic Lore (Chymistry)(I)+0 создаёт Успехи доз противоядия от известного яда. Для неизвестного нужен образец либо обследование пострадавшего за полное действие тестом Medicae(P)–20. Инъекция прекращает действие яда и даёт иммунитет к нему на 24 часа."
  },
  cook: {
    "key": "cook",
    "name": "Cook",
    "tier": 2,
    "patronage": "slaanesh",
    "prerequisites": "Medicae +20, Trade (Chymist) +0",
    "requirements": [
      {
        "type": "skill",
        "key": "medicae",
        "value": 20,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "trade",
        "value": 0,
        "specialization": "Chymist"
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Имея разнообразные химикаты, за 5 минут и 1 Очко Бесчестия готовит I.b смесей, утоляющих зависимость как приём определённого наркотика."
  },
  fastStitches: {
    "key": "fastStitches",
    "name": "Fast Stitches",
    "tier": 2,
    "patronage": "nurgle",
    "prerequisites": "A 40, Medicae +20",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "medicae",
        "value": 20,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Оказывает Первую Помощь за полное действие, считая I.b вдвое ниже с округлением вверх. Нартеций при применении на десантнике сокращает время до полудействия."
  },
  frontlineMedic: {
    "key": "frontlineMedic",
    "name": "Frontline Medic",
    "tier": 2,
    "patronage": "nurgle",
    "prerequisites": "Athletics +10, Medicae +10",
    "requirements": [
      {
        "type": "skill",
        "key": "athletics",
        "value": 10,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "medicae",
        "value": 10,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "За полное действие перемещается к союзнику на дистанцию Натиска и оказывает одну помощь: остановить Кровотечение (Medicae–10 либо без теста с Good.Q аптечкой/Нартецием); снять Crippling/Piercing (Medicae+0, Нартеций); потушить цель (A+20); ввести Химию (инъектор/Нартеций); применить Fast Stitches (нужны этот Талант и Нартеций); либо нести Оглушённую/Беспомощную цель при свободной руке и достаточном весе подъёма, убрав бонусы атак по ней от этих состояний и Избегая за неё, пока она не может защититься. После прекращения состояния может автоматически поставить цель на ноги."
  },
  hookUp: {
    "key": "hookUp",
    "name": "Hook Up",
    "tier": 2,
    "patronage": "slaanesh",
    "prerequisites": "I 45, Trade (Chymist) +20",
    "requirements": [
      {
        "type": "characteristic",
        "key": "intelligence",
        "value": 45,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "trade",
        "value": 20,
        "specialization": "Chymist"
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При штрафе –30 к крафту наркотика вдвое уменьшает его минимальное опасное количество применений в неделю (округление вниз) и заставляет перебрасывать вызванные им тесты на зависимость."
  },
  poisoner: {
    "key": "poisoner",
    "name": "Poisoner",
    "tier": 2,
    "patronage": "nurgle",
    "prerequisites": "Medicae +10, Trade (Chymist) +20",
    "requirements": [
      {
        "type": "skill",
        "key": "medicae",
        "value": 10,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "trade",
        "value": 20,
        "specialization": "Chymist"
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При Избирательном попадании оружием с Toxic или другим ядом цель перебрасывает успешные тесты против яда; урон от яда можно бросить дважды и выбрать лучший."
  },
  placebo: {
    "key": "placebo",
    "name": "Placebo",
    "tier": 2,
    "patronage": "tzeentch",
    "prerequisites": "Deceive +10, Medicae +20",
    "requirements": [
      {
        "type": "skill",
        "key": "deceive",
        "value": 10,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "medicae",
        "value": 20,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "За полудействие имитирует лечение другого персонажа и проходит комбинированный тест Deceive(I)+0 и Medicae(I)–10. При успехе цель игнорирует эффекты Усталости, урона Характеристикам и уже полученных Критических Эффектов на Успехи Раундов, не более раза за сцену или бой на каждую цель."
  },
  radicalTreatment: {
    "key": "radicalTreatment",
    "name": "Radical Treatment",
    "tier": 2,
    "patronage": "undivided",
    "prerequisites": "I 40, Medicae +10",
    "requirements": [
      {
        "type": "characteristic",
        "key": "intelligence",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "medicae",
        "value": 10,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Может дать тесту Первой Помощи дополнительный штраф –10/–20/–30, чтобы при успехе восстановить дополнительно 1/2/3 Раны соответственно."
  },
  restitching: {
    "key": "restitching",
    "name": "Restitching",
    "tier": 2,
    "patronage": "nurgle",
    "prerequisites": "Awareness +10, Medicae +20",
    "requirements": [
      {
        "type": "skill",
        "key": "awareness",
        "value": 10,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "medicae",
        "value": 20,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Может повторить неудачную Первую Помощь, если с прошлой попытки прошло не более I.b минут; предыдущую попытку мог проводить другой персонаж."
  },
  torturer: {
    "key": "torturer",
    "name": "Torturer",
    "tier": 2,
    "patronage": "slaanesh",
    "prerequisites": "Medicae +20",
    "requirements": [
      {
        "type": "skill",
        "key": "medicae",
        "value": 20,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При проведении пыток или помощи в них тестом Medicae–10 даёт жертве штраф –3×Успехи на встречные тесты. Неудачный тест пыток при этом не наносит жертве урон и не делает её непригодной для дальнейших пыток."
  },
  triage: {
    "key": "triage",
    "name": "Triage",
    "tier": 2,
    "patronage": "nurgle",
    "prerequisites": "I 35, Medicae +10",
    "requirements": [
      {
        "type": "characteristic",
        "key": "intelligence",
        "value": 35,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "medicae",
        "value": 10,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Может оказывать медицинский уход до 10×I.b пациентам за 8-часовую смену."
  },
  councilium: {
    "key": "councilium",
    "name": "Councilium",
    "tier": 3,
    "patronage": "undivided",
    "prerequisites": "Logic +20, Medicae +20",
    "requirements": [
      {
        "type": "skill",
        "key": "logic",
        "value": 20,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "medicae",
        "value": 20,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Удваивает максимум ассистентов для тестов лечения (до 4 для Первой Помощи). Пациенты восстанавливают дополнительно 2 Раны за каждого ассистента от Первой Помощи и любого другого лечения."
  },
  masterChirurgeon: {
    "key": "masterChirurgeon",
    "name": "Master Chirurgeon",
    "tier": 3,
    "patronage": "nurgle",
    "prerequisites": "I 40, Medicae +20",
    "requirements": [
      {
        "type": "characteristic",
        "key": "intelligence",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "medicae",
        "value": 20,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Получает +10 на тесты Medicae для лечения; пациенты восстанавливают дополнительно 2 Раны от его Первой Помощи и любого другого лечения."
  },
  reanimate: {
    "key": "reanimate",
    "name": "Reanimate",
    "tier": 3,
    "patronage": "nurgle",
    "prerequisites": "Cor 30, Medicae +30",
    "requirements": [
      {
        "type": "resource",
        "key": "corruption",
        "value": 30,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "medicae",
        "value": 30,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Раз за сцену или бой за полное действие и 1 Очко Бесчестия возвращает к жизни труп на расстоянии касания: Раны становятся 0, Оглушение на 1 Раунд. Смерть должна наступить не более Cor.b персонажа Раундов назад. Не действует при полностью уничтоженной голове, смерти от варп-оружия или Выжигания Души."
  },
  surgicalPrecision: {
    "key": "surgicalPrecision",
    "name": "Surgical Precision",
    "tier": 3,
    "patronage": "tzeentch",
    "prerequisites": "P 45, Medicae +10",
    "requirements": [
      {
        "type": "characteristic",
        "key": "perception",
        "value": 45,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "medicae",
        "value": 10,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Перед уроном одиночной Избирательной атаки по биологической цели тест Medicae–10 даёт +1 Dmg за каждый нечётный Успех. Вместо убийства можно парализовать цель. Против Астартес требуется комбинированный тест с Forbidden Lore (Astartes Implants)–10, против ксеносов — Forbidden Lore (Xenobiology)–10, против зверей — Scholastic Lore (Beasts)–10."
  },

  soundConstitution: {
    key: "soundConstitution",
    name: "Sound Constitution",
    // Special advancement: no standard Tier or patronage cost table.
    tier: 0,
    patronage: "undivided",
    prerequisites: "",
    requirements: [],
    specialization: "",
    repeatable: true,
    description: "Крепкое Телосложение. +1 Рана. Цена: 100 XP или 70 XP при Покровительстве Нургла. Можно приобрести до T.b раз, ещё +2 раза для не-Космодесантников. Эффект +1 Рана пока применяется вручную."
  },

  // =========================================================
  // Проверенные ранее таланты
  // =========================================================

  unremarkable: {
    key: "unremarkable",
    name: "Unremarkable",
    tier: 1,
    patronage: "tzeentch",

    prerequisites: "",
    requirements: [],

    specialization: "",
    repeatable: false,

    description:
      "Попытки опознать персонажа, описать или вспомнить его внешность получают штраф –20 к тестам."
  },

  disturbingVoice: {
    key: "disturbingVoice",
    name: "Disturbing Voice",
    tier: 1,
    patronage: "nurgle",

    prerequisites: "",
    requirements: [],

    specialization: "",
    repeatable: false,

    description:
      "Даёт +10 к Intimidate и –10 к прочим социальным взаимодействиям с пугливыми персонажами."
  },

  deadeyeShot: {
    key: "deadeyeShot",
    name: "Deadeye Shot",
    tier: 1,
    patronage: "tzeentch",

    prerequisites:
      "BS 30",

    requirements: [
      {
        type: "characteristic",
        key: "ballisticSkill",
        value: 30,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "На 10 уменьшает штраф за Избирательную стрелковую атаку или Размер цели ниже 0." + SHOOTER_LIMIT
  },

  sharpshooter: {
    key: "sharpshooter",
    name: "Sharpshooter",
    tier: 2,
    patronage: "tzeentch",

    prerequisites:
      "BS 40, Deadeye Shot",

    requirements: [
      {
        type: "characteristic",
        key: "ballisticSkill",
        value: 40,
        specialization: ""
      },

      {
        type: "talent",
        key: "deadeyeShot",
        value: 0,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Ещё на 10 уменьшает штраф за Избирательную стрелковую атаку или Размер цели ниже 0." + SHOOTER_LIMIT
  },

  calmWinds: {
    key: "calmWinds",
    name: "Calm Winds",
    tier: 1,
    patronage: "tzeentch",

    prerequisites:
      "Psyniscience +10",

    requirements: [
      {
        type: "skill",
        key: "psyniscience",
        value: 10,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Позволяет лучше контролировать последствия Усмирения Варпа."
  },

  blasphemousIncantation: {
    key: "blasphemousIncantation",
    name: "Blasphemous Incantation",
    tier: 3,
    patronage: "tzeentch",

    prerequisites:
      "I 30, Scholastic Lore (Occult) +0",

    requirements: [
      {
        type: "characteristic",
        key: "intelligence",
        value: 30,
        specialization: ""
      },

      {
        type: "skill",
        key: "scholasticLore",
        value: 0,
        specialization: "Occult"
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Позволяет усиливать психосилы с помощью опасных ритуальных инкантаций."
  },

  // =========================================================
  // СКОРОСТЬ
  // =========================================================

  leapUp: {
    key: "leapUp",
    name: "Leap Up",
    tier: 1,
    patronage: "slaanesh",

    prerequisites:
      "A 30",

    requirements: [
      {
        type: "characteristic",
        key: "agility",
        value: 30,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Позволяет Встать за свободное действие."
  },

  quickDraw: {
    key: "quickDraw",
    name: "Quick Draw",
    tier: 1,
    patronage: "undivided",

    prerequisites: "",
    requirements: [],

    specialization: "",
    repeatable: false,

    description:
      "Позволяет быстро взять подходящее одноручное оружие или инструмент."
  },

  rapidReload: {
    key: "rapidReload",
    name: "Rapid Reload",
    tier: 1,
    patronage: "slaanesh",

    prerequisites: "",
    requirements: [],

    specialization: "",
    repeatable: false,

    description:
      "Сокращает время перезарядки оружия вдвое."
  },

  technicalKnock: {
    key: "technicalKnock",
    name: "Technical Knock",
    tier: 1,
    patronage: "undivided",

    prerequisites:
      "I 30",

    requirements: [
      {
        type: "characteristic",
        key: "intelligence",
        value: 30,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Позволяет проводить Расклин за полудействие."
  },

  breacher: {
    key: "breacher",
    name: "Breacher",
    tier: 2,
    patronage: "nurgle",

    prerequisites:
      "P 40",

    requirements: [
      {
        type: "characteristic",
        key: "perception",
        value: 40,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Позволяет эффективнее двигаться и атаковать в защитной стойке со щитом."
  },

  halfStep: {
    key: "halfStep",
    name: "Half-Step",
    tier: 2,
    patronage: "undivided",

    prerequisites:
      "A 35, P 35",

    requirements: [
      {
        type: "characteristic",
        key: "agility",
        value: 35,
        specialization: ""
      },

      {
        type: "characteristic",
        key: "perception",
        value: 35,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Даёт ограниченное дополнительное перемещение за свободное действие."
  },

  jumper: {
    key: "jumper",
    name: "Jumper",
    tier: 2,
    patronage: "slaanesh",

    prerequisites:
      "Acrobatics +10",

    requirements: [
      {
        type: "skill",
        key: "acrobatics",
        value: 10,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Позволяет выполнять Прыжки быстрее и совмещать их с Натиском."
  },

  reposition: {
    key: "reposition",
    name: "Reposition",
    tier: 2,
    patronage: "slaanesh",

    prerequisites:
      "A 35, P 45",

    requirements: [
      {
        type: "characteristic",
        key: "agility",
        value: 35,
        specialization: ""
      },

      {
        type: "characteristic",
        key: "perception",
        value: 45,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Позволяет совершить Полудвижение в начале боя после определения Инициативы."
  },

  preternaturalSpeed: {
    key: "preternaturalSpeed",
    name: "Preternatural Speed",
    tier: 3,
    patronage: "slaanesh",

    prerequisites:
      "WS 40, A 50",

    requirements: [
      {
        type: "characteristic",
        key: "weaponSkill",
        value: 40,
        specialization: ""
      },

      {
        type: "characteristic",
        key: "agility",
        value: 50,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Позволяет совершать Натиск на дистанцию Бега."
  },

  quickStore: {
    key: "quickStore",
    name: "Quick Store",
    tier: 3,
    patronage: "slaanesh",

    prerequisites:
      "A 50, Quick Draw",

    requirements: [
      {
        type: "characteristic",
        key: "agility",
        value: 50,
        specialization: ""
      },

      {
        type: "talent",
        key: "quickDraw",
        value: 0,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Позволяет быстро сложить подходящее оружие или инструмент."
  },

  sprint: {
    key: "sprint",
    name: "Sprint",
    tier: 3,
    patronage: "slaanesh",

    prerequisites: "",
    requirements: [],

    specialization: "",
    repeatable: false,

    description:
      "Значительно увеличивает дистанцию Полного Движения и Бега."
  },

  // =========================================================
  // ВНИМАТЕЛЬНОСТЬ
  // =========================================================

  analyticalEye: {
    key: "analyticalEye",
    name: "Analytical Eye",
    tier: 1,
    patronage: "undivided",

    prerequisites:
      "I 40, P 30",

    requirements: [
      {
        type: "characteristic",
        key: "intelligence",
        value: 40,
        specialization: ""
      },

      {
        type: "characteristic",
        key: "perception",
        value: 30,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Позволяет использовать Intelligence вместо Perception для части тестов Awareness."
  },

  blindFighting: {
    key: "blindFighting",
    name: "Blind Fighting",
    tier: 1,
    patronage: "tzeentch",

    prerequisites:
      "P 30",

    requirements: [
      {
        type: "characteristic",
        key: "perception",
        value: 30,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Уменьшает штрафы от слепоты, темноты и плохой видимости в ближнем бою."
  },

  heightenedSenses: {
    key: "heightenedSenses",
    name: "Heightened Senses",
    tier: 1,
    patronage: "slaanesh",

    prerequisites: "",
    requirements: [],

    specialization: "",
    grantSpecializations: ["All"],

    specializations: [
      "Sight",
      "Hearing",
      "Smell",
      "Taste",
      "Touch"
    ],

    repeatable: false,

    description:
      "Даёт +10 к тестам, связанным с выбранным чувством."
  },

  lightSleeper: {
    key: "lightSleeper",
    name: "Light Sleeper",
    tier: 1,
    patronage: "tzeentch",

    prerequisites:
      "P 30",

    requirements: [
      {
        type: "characteristic",
        key: "perception",
        value: 30,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Позволяет сохранять полную внимательность даже во сне."
  },

  lipReading: {
    key: "lipReading",
    name: "Lip Reading",
    tier: 1,
    patronage: "tzeentch",

    prerequisites:
      "Awareness +10",

    requirements: [
      {
        type: "skill",
        key: "awareness",
        value: 10,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Позволяет понимать чужую речь по движениям губ."
  },

  taster: {
    key: "taster",
    name: "Taster",
    tier: 1,
    patronage: "tzeentch",

    prerequisites:
      "Trade (Cook) OR Trade (Chymist)",

    requirements: [
      {
        type: "anyOf",
        key: "",
        value: 0,
        specialization: "",

        anyOf: [
          {
            type: "skill",
            key: "trade",
            value: 0,
            specialization: "Cook"
          },

          {
            type: "skill",
            key: "trade",
            value: 0,
            specialization: "Chymist"
          }
        ]
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Помогает распознавать яды по запаху и вкусу и анализировать пищу и напитки."
  },

  sentry: {
    key: "sentry",
    name: "Sentry",
    tier: 2,
    patronage: "tzeentch",

    prerequisites:
      "P 40",

    requirements: [
      {
        type: "characteristic",
        key: "perception",
        value: 40,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Даёт Преимущество на пассивные тесты Awareness."
  },

  sixthSense: {
    key: "sixthSense",
    name: "Sixth Sense",
    tier: 2,
    patronage: "undivided",

    prerequisites:
      "Awareness +30",

    requirements: [
      {
        type: "skill",
        key: "awareness",
        value: 30,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Позволяет тратить Очко Бесчестия, чтобы получить шанс Избежать от Незримой атаки."
  },

  thiefcatcher: {
    key: "thiefcatcher",
    name: "Thiefcatcher",
    tier: 2,
    patronage: "tzeentch",

    prerequisites:
      "P 45",

    requirements: [
      {
        type: "characteristic",
        key: "perception",
        value: 45,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Улучшает способность замечать маскировку, воров, шпионов и скрытые движения."
  },

  blindsight: {
    key: "blindsight",
    name: "Blindsight",
    tier: 3,
    patronage: "slaanesh",

    prerequisites:
      "P 50, Awareness +30",

    requirements: [
      {
        type: "characteristic",
        key: "perception",
        value: 50,
        specialization: ""
      },

      {
        type: "skill",
        key: "awareness",
        value: 30,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Позволяет воспринимать окружение с помощью чрезвычайно развитых чувств даже без зрения."
  },

  securityDetail: {
    key: "securityDetail",
    name: "Security Detail",
    tier: 3,
    patronage: "tzeentch",

    prerequisites:
      "Awareness +20, Security +0",

    requirements: [
      {
        type: "skill",
        key: "awareness",
        value: 20,
        specialization: ""
      },

      {
        type: "skill",
        key: "security",
        value: 0,
        specialization: ""
      }
    ],

    specialization: "",
    repeatable: false,

    description:
      "Повышает эффективность Awareness при поиске скрытых угроз."
  },

  // ИЗБЕГАНИЕ — DoomBC Core, стр. 65–66. Эффекты пока не автоматизированы.
  bodyguard: {
    "key": "bodyguard",
    "name": "Bodyguard",
    "tier": 1,
    "patronage": "nurgle",
    "prerequisites": "WS 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет парировать атаки по союзнику при соблюдении дистанции удара."
  },

  catfall: {
    "key": "catfall",
    "name": "Catfall",
    "tier": 1,
    "patronage": "slaanesh",
    "prerequisites": "A 30",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 30,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Уменьшает высоту падения для расчёта урона на A.b, даёт +20 на Группирование и позволяет приземляться на ноги."
  },

  chomper: {
    "key": "chomper",
    "name": "Chomper",
    "tier": 1,
    "patronage": "khorne",
    "prerequisites": "WS 35, Parry +0, Disarm",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 35,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "parry",
        "value": 0,
        "specialization": ""
      },
      {
        "type": "talent",
        "key": "disarm",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет парировать имеющейся атакой укусом с Балансом 0 и сразу обезоруживать атакующего; неотменённые неизбирательные попадания приходятся в голову."
  },

  escapeArtist: {
    "key": "escapeArtist",
    "name": "Escape Artist",
    "tier": 1,
    "patronage": "slaanesh",
    "prerequisites": "A 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Уменьшает штрафы на тесты А против Snare и для выхода из Борьбы на A.b×5, удваивает конечные Успехи; при исходном штрафе ниже A.b×3 разрешает переброс."
  },

  flip: {
    "key": "flip",
    "name": "Flip",
    "tier": 1,
    "patronage": "slaanesh",
    "prerequisites": "A 45, Acrobatics +10",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 45,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "acrobatics",
        "value": 10,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При сбивании с ног позволяет тестом Acrobatics +0 сразу встать; после падения на Трудном Ландшафте позволяет продолжить движение."
  },

  flourishDance: {
    "key": "flourishDance",
    "name": "Flourish Dance",
    "tier": 1,
    "patronage": "slaanesh",
    "prerequisites": "A 40, Trade (Dancer) +0",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "trade",
        "value": 0,
        "specialization": "Dancer"
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет танцем с плащом в свободной руке наложить штраф на атаки одного противника через встречный тест Dancer (A) против Awareness (P)."
  },

  highGuard: {
    "key": "highGuard",
    "name": "High Guard",
    "tier": 1,
    "patronage": "khorne",
    "prerequisites": "Parry +10",
    "requirements": [
      {
        "type": "skill",
        "key": "parry",
        "value": 10,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет проводить Вольт через Parry (WS) вместо Acrobatics (A), учитывая модификаторы баланса рукопашного оружия."
  },

  pirouette: {
    "key": "pirouette",
    "name": "Pirouette",
    "tier": 1,
    "patronage": "slaanesh",
    "prerequisites": "A 40, Acrobatics +0",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "acrobatics",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет тестом Acrobatics +0 без траты Реакции отскочить с пути Напролом или Тарана."
  },

  bladeReader: {
    "key": "bladeReader",
    "name": "Blade Reader",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "WS 40, Scrutiny +0",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "scrutiny",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет перебрасывать встречные тесты против Финта через Scrutiny (WS); для экзотического оружия требуется владение им или Arms Master."
  },

  caution: {
    "key": "caution",
    "name": "Caution",
    "tier": 2,
    "patronage": "undivided",
    "prerequisites": "P 40, Awareness +0",
    "requirements": [
      {
        "type": "characteristic",
        "key": "perception",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "awareness",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Раз в Ход позволяет получить 1 Реакцию за ментальное полудействие Концентрации."
  },

  combatMaster: {
    "key": "combatMaster",
    "name": "Combat Master",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "WS 30",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 30,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Противники не получают бонус за численное превосходство при рукопашных атаках по персонажу."
  },

  counterfeint: {
    "key": "counterfeint",
    "name": "Counterfeint",
    "tier": 2,
    "patronage": "tzeentch",
    "prerequisites": "P 50, Awareness +20",
    "requirements": [
      {
        "type": "characteristic",
        "key": "perception",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "awareness",
        "value": 20,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет использовать Awareness (P) вместо WS против Финтов, без бонусов от оружия."
  },

  deflectShot: {
    "key": "deflectShot",
    "name": "Deflect Shot",
    "tier": 2,
    "patronage": "slaanesh",
    "prerequisites": "A 50, Parry +10",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "parry",
        "value": 10,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет оружием с Балансом 1+ парировать дозвуковые снаряды и метательное оружие; при 5+ Успехах можно отбить гранату обратно."
  },

  hardTarget: {
    "key": "hardTarget",
    "name": "Hard Target",
    "tier": 2,
    "patronage": "slaanesh",
    "prerequisites": "A 50",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 50,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "После Верховой Атаки, Натиска или Бега стрельба по персонажу получает −10 до начала его следующего Хода."
  },

  meatShield: {
    "key": "meatShield",
    "name": "Meat Shield",
    "tier": 2,
    "patronage": "khorne",
    "prerequisites": "WS 30, Athletics +20",
    "requirements": [
      {
        "type": "characteristic",
        "key": "weaponSkill",
        "value": 30,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "athletics",
        "value": 20,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Перенаправляет попадания по персонажу с арки 180° со стороны удерживаемой в Захвате жертвы в эту жертву."
  },

  salto: {
    "key": "salto",
    "name": "Salto",
    "tier": 2,
    "patronage": "slaanesh",
    "prerequisites": "P 40, Acrobatics +10",
    "requirements": [
      {
        "type": "characteristic",
        "key": "perception",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "acrobatics",
        "value": 10,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Увеличивает дистанцию отскока в Раунд на P.b м; раз в Ход позволяет без Реакции уклониться от пересекаемого шаблона Linger."
  },

  slipAway: {
    "key": "slipAway",
    "name": "Slip Away",
    "tier": 2,
    "patronage": "slaanesh",
    "prerequisites": "A 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Раз в Раунд даёт +30 до броска или переброс для Уклонения от Захвата либо теста А в Борьбе; позволяет игнорировать авто-ничью от Unnatural Characteristic в соответствующих встречных тестах А."
  },

  speedAwareness: {
    "key": "speedAwareness",
    "name": "Speed Awareness",
    "tier": 2,
    "patronage": "slaanesh",
    "prerequisites": "Acrobatics +20, Awareness +20",
    "requirements": [
      {
        "type": "skill",
        "key": "acrobatics",
        "value": 20,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "awareness",
        "value": 20,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Разрешает Избегания после Бега со штрафом −5 за каждые полные P.b пробежанных метров."
  },

  adrenalineRush: {
    "key": "adrenalineRush",
    "name": "Adrenaline Rush",
    "tier": 3,
    "patronage": "undivided",
    "prerequisites": "T 40, A 40, P 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "toughness",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "agility",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "perception",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Раз за бой или сцену позволяет потратить Очко Бесчестия, чтобы восстановить потраченные Реакции и дистанцию отскока."
  },

  bladeShield: {
    "key": "bladeShield",
    "name": "Blade Shield",
    "tier": 3,
    "patronage": "slaanesh",
    "prerequisites": "P 50, Parry +20, Deflect Shot",
    "requirements": [
      {
        "type": "characteristic",
        "key": "perception",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "parry",
        "value": 20,
        "specialization": ""
      },
      {
        "type": "talent",
        "key": "deflectShot",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет парировать стрельбу оружием с Балансом 1+, отменяя одно попадание; при Pen 6+ стрелковое оружие считается имеющим Power Field для парирования."
  },

  bulwark: {
    "key": "bulwark",
    "name": "Bulwark",
    "tier": 3,
    "patronage": "undivided",
    "prerequisites": "S 50, Parry +20",
    "requirements": [
      {
        "type": "characteristic",
        "key": "strength",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "parry",
        "value": 20,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Разрешает переброс Парирования щитом, считает его Баланс равным 1 для других Талантов и облегчает движение с каплевидными и башенными щитами."
  },

  snapshot: {
    "key": "snapshot",
    "name": "Snapshot",
    "tier": 3,
    "patronage": "tzeentch",
    "prerequisites": "BS 50, P 50, Trick Shooter",
    "requirements": [
      {
        "type": "characteristic",
        "key": "ballisticSkill",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "perception",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "talent",
        "key": "trickShooter",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При движении не дальше полудвижения даёт в конце Хода 1 ОД как Задержкой только для выстрела по брошенному предмету, игнорируя обычное ограничение атак Задержкой."
  },

  stepAside: {
    "key": "stepAside",
    "name": "Step Aside",
    "tier": 3,
    "patronage": "undivided",
    "prerequisites": "A 40, Dodge +0, Parry +0",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "dodge",
        "value": 0,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "parry",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Даёт 1 дополнительную Реакцию, которую можно потратить только на Избегание."
  },

  // Зависимости: Disarm — Core, стр. 71; Trick Shooter — стр. 80.
  disarm: {
    "key": "disarm",
    "name": "Disarm",
    "tier": 1,
    "patronage": "undivided",
    "prerequisites": "A 30",
    "requirements": [
      {
        "type": "characteristic",
        "key": "agility",
        "value": 30,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Открывает приём Обезоружить: встречный тест WS позволяет выбить оружие, а при 5+ Успехах — выбить второе или забрать первое; интегрированное оружие не выбивается."
  },

  trickShooter: {
    "key": "trickShooter",
    "name": "Trick Shooter",
    "tier": 1,
    "patronage": "tzeentch",
    "prerequisites": "BS 45",
    "requirements": [
      {
        "type": "characteristic",
        "key": "ballisticSkill",
        "value": 45,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Уменьшает на 30 штрафы за атаки по необычным целям, которые не наносят прямого урона персонажам, например по летящей гранате." + SHOOTER_LIMIT
  },

  // СТОЙКОСТЬ — Core, стр. 67–68. Данные/покупка; эффекты не автоматизированы.
  decadence: {
    "key": "decadence",
    "name": "Decadence",
    "tier": 1,
    "patronage": "slaanesh",
    "prerequisites": "T 30",
    "requirements": [
      {
        "type": "characteristic",
        "key": "toughness",
        "value": 30,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Удваивает пределы накопленных провалов от алкоголя и даёт +10 против негативных эффектов и пост-эффектов наркотиков и Зависимости."
  },

  dieHard: {
    "key": "dieHard",
    "name": "Die Hard",
    "tier": 1,
    "patronage": "nurgle",
    "prerequisites": "W 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "willpower",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет перебрасывать тесты на Кровотечение и смерть от шока."
  },

  dropAndRoll: {
    "key": "dropAndRoll",
    "name": "Drop and Roll",
    "tier": 1,
    "patronage": "nurgle",
    "prerequisites": "",
    "requirements": [],
    "specialization": "",
    "repeatable": false,
    "description": "За полудействие автоматически тушит себя или согласного либо паникующего персонажа в касании, сбивая потушенного с ног."
  },

  headGuard: {
    "key": "headGuard",
    "name": "Head Guard",
    "tier": 1,
    "patronage": "slaanesh",
    "prerequisites": "P 45, Awareness +10",
    "requirements": [
      {
        "type": "characteristic",
        "key": "perception",
        "value": 45,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "awareness",
        "value": 10,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Раз в Раунд позволяет перенести попадание в голову на выбранную руку, кроме Избирательного попадания в глаз или сочленения шеи."
  },

  ironJaw: {
    "key": "ironJaw",
    "name": "Iron Jaw",
    "tier": 1,
    "patronage": "nurgle",
    "prerequisites": "T 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "toughness",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет тестом T +0 проигнорировать получаемое Оглушение."
  },

  snakeEater: {
    "key": "snakeEater",
    "name": "Snake Eater",
    "tier": 1,
    "patronage": "nurgle",
    "prerequisites": "T 40, Medicae +0",
    "requirements": [
      {
        "type": "characteristic",
        "key": "toughness",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "medicae",
        "value": 0,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Уменьшает вдвое урон от ядов и длительность Отравления, эффектов ядов и пост-эффектов стимуляторов с округлением вверх."
  },

  resistance: {
    "key": "resistance",
    "name": "Resistance",
    "tier": 1,
    "patronage": "nurgle",
    "prerequisites": "",
    "requirements": [],
    "specialization": "",
    "grantSpecializations": ["Interrogate"],
    "repeatable": false,
    "description": "Даёт +10 на тесты сопротивления угрозам выбранной специализации.",
    "specializations": [
      "Cold",
      "Blindness",
      "Deafness",
      "Disease",
      "Fear",
      "Heat",
      "Poison",
      "Psychic Powers",
      "Stun"
    ]
  },

  thumper: {
    "key": "thumper",
    "name": "Thumper",
    "tier": 1,
    "patronage": "nurgle",
    "prerequisites": "",
    "requirements": [],
    "specialization": "",
    "repeatable": false,
    "description": "Даёт Преимущество на тесты T против Оглушения ударными волнами, уменьшает вдвое штрафы инфразвука с округлением вверх и на 20 — штраф слышимости речи сквозь шум."
  },

  armourMonger: {
    "key": "armourMonger",
    "name": "Armour-Monger",
    "tier": 2,
    "patronage": "undivided",
    "prerequisites": "I 35, Tech-Use +0, Trade (Armourer) +0",
    "requirements": [
      {
        "type": "characteristic",
        "key": "intelligence",
        "value": 35,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "techUse",
        "value": 0,
        "specialization": ""
      },
      {
        "type": "skill",
        "key": "trade",
        "value": 0,
        "specialization": "Armourer"
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Увеличивает AP личной брони на 2 на всех участках при ежедневном часовом обслуживании."
  },

  // По решению пользователя: требования из описания (стр. 68), не таблицы (стр. 67).
  finalPush: {
    "key": "finalPush",
    "name": "Final Push",
    "tier": 2,
    "patronage": "nurgle",
    "prerequisites": "",
    "requirements": [],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет тестом T +0 отложить применение полученных Критических Эффектов до конца своего Хода."
  },

  hunkerDown: {
    "key": "hunkerDown",
    "name": "Hunker Down",
    "tier": 2,
    "patronage": "nurgle",
    "prerequisites": "",
    "requirements": [],
    "specialization": "",
    "repeatable": false,
    "description": "За полудействие удваивает расчётный AP укрытия и даёт обычный AP укрытия выглядывающим частям тела до начала следующего Хода."
  },

  tireless: {
    "key": "tireless",
    "name": "Tireless",
    "tier": 2,
    "patronage": "nurgle",
    "prerequisites": "T 45",
    "requirements": [
      {
        "type": "characteristic",
        "key": "toughness",
        "value": 45,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Убирает штраф −10 от Усталости для действий без типа Ментальное."
  },

  hardy: {
    "key": "hardy",
    "name": "Hardy",
    "tier": 2,
    "patronage": "nurgle",
    "prerequisites": "T 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "toughness",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Для лечения персонаж всегда считается легко раненным."
  },

  mentalFortitude: {
    "key": "mentalFortitude",
    "name": "Mental Fortitude",
    "tier": 2,
    "patronage": "tzeentch",
    "prerequisites": "W 45",
    "requirements": [
      {
        "type": "characteristic",
        "key": "willpower",
        "value": 45,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При Усталости не выше W.b не получает её штрафов; теряет сознание при T.b + 2×W.b вместо T.b + W.b."
  },

  stonewall: {
    "key": "stonewall",
    "name": "Stonewall",
    "tier": 2,
    "patronage": "nurgle",
    "prerequisites": "S 40, T 40",
    "requirements": [
      {
        "type": "characteristic",
        "key": "strength",
        "value": 40,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "toughness",
        "value": 40,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Тест S +0 позволяет игнорировать сбивание с ног или принудительное перемещение; при рукопашном приёме на 5+ Успехах можно соответственно сбить или сдвинуть атакующего."
  },

  ablativeHardening: {
    "key": "ablativeHardening",
    "name": "Ablative Hardening",
    "tier": 3,
    "patronage": "undivided",
    "prerequisites": "Trade (Armourer) +20",
    "requirements": [
      {
        "type": "skill",
        "key": "trade",
        "value": 20,
        "specialization": "Armourer"
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "После часового обслуживания броня получает I.b зарядов прочности; каждый позволяет игнорировать один эффект снижения AP."
  },

  hardenedSoul: {
    "key": "hardenedSoul",
    "name": "Hardened Soul",
    "tier": 3,
    "patronage": "tzeentch",
    "prerequisites": "Forbidden Lore (Warp) +10",
    "requirements": [
      {
        "type": "skill",
        "key": "forbiddenLore",
        "value": 10,
        "specialization": "Warp"
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Добавляет половину I.b с округлением вверх к поглощению урона варп-оружия и на столько же уменьшает кубики урона при проигрыше против Выжигания Души, минимум до одного."
  },

  neverDie: {
    "key": "neverDie",
    "name": "Never Die",
    "tier": 3,
    "patronage": "nurgle",
    "prerequisites": "W 50, T 50",
    "requirements": [
      {
        "type": "characteristic",
        "key": "willpower",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "characteristic",
        "key": "toughness",
        "value": 50,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Позволяет потратить Очко Бесчестия, чтобы игнорировать все эффекты полученного Критического Эффекта; урон не предотвращается."
  },

  painIsAnIllusion: {
    "key": "painIsAnIllusion",
    "name": "Pain Is an Illusion",
    "tier": 3,
    "patronage": "tzeentch",
    "prerequisites": "W 50",
    "requirements": [
      {
        "type": "characteristic",
        "key": "willpower",
        "value": 50,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Тест W +0 уменьшает полученный Критический Эффект на число Успехов, минимум до 1."
  },

  trueGrit: {
    "key": "trueGrit",
    "name": "True Grit",
    "tier": 3,
    "patronage": "nurgle",
    "prerequisites": "T 45",
    "requirements": [
      {
        "type": "characteristic",
        "key": "toughness",
        "value": 45,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При отрицательных Ранах уменьшает получаемый урон на T.b до минимума 1; действует и на попадание, переводящее Раны ниже нуля, но оставляет как минимум −1 Рану."
  },

  // Core, стр. 68. Infamy/Corruption prerequisites; эффекты не автоматизированы.
  eyeOfTheGods: {
    "key": "eyeOfTheGods",
    "name": "Eye of the Gods",
    "tier": 3,
    "patronage": "undivided",
    "prerequisites": "Inf 70, Cor 60",
    "requirements": [
      {
        "type": "resource",
        "key": "infamy",
        "value": 70,
        "specialization": ""
      },
      {
        "type": "resource",
        "key": "corruption",
        "value": 60,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "Ограничивает потерю Ран от атак рядовых врагов суммарно 10 за Раунд и отдельно 10 от каждого значимого персонажа; игнорирование урона считается действием щита-дефлектора и обходится методами против него."
  },

  hellishResilience: {
    "key": "hellishResilience",
    "name": "Hellish Resilience",
    "tier": 3,
    "patronage": "nurgle",
    "prerequisites": "T 50, Cor 30",
    "requirements": [
      {
        "type": "characteristic",
        "key": "toughness",
        "value": 50,
        "specialization": ""
      },
      {
        "type": "resource",
        "key": "corruption",
        "value": 30,
        "specialization": ""
      }
    ],
    "specialization": "",
    "repeatable": false,
    "description": "При получении непоглощённого урона позволяет потратить Очко Бесчестия для +Cor.b поглощения против этого урона и до конца следующего Хода."
  }
};

export function getTalentDefinition(
  talentKey
) {
  const key =
    String(talentKey ?? "").trim();

  return TALENTS[key] ?? null;
}

export function getTalentDisplayName(
  talentKey,
  specialization = ""
) {
  const definition =
    getTalentDefinition(talentKey);

  if (!definition) {
    return null;
  }

  const spec =
    String(
      specialization ?? ""
    ).trim();

  if (spec) {
    return `${definition.name} (${spec})`;
  }

  return definition.name;
}
