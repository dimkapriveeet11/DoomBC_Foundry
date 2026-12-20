// Core, pp. 95–97. Calm Winds, Meditation and Blasphemous Incantation are already in the catalog.
const pr = value => ({ type: "resource", key: "psyRating", value });
const characteristic = (key, value) => ({ type: "characteristic", key, value });
const skill = (key, value, specialization = "") => ({ type: "skill", key, value, specialization });
const talent = (key, specialization = "") => ({ type: "talent", key, specialization });

export const PSYKANA_TALENTS = {
  channel: {
    key: "channel", name: "Channel", tier: 1, patronage: "tzeentch",
    prerequisites: "I 30, PR 1", requirements: [characteristic("intelligence", 30), pr(1)],
    description: "После успешного теста психофокуса манифестация Путём Силы «Психофокус» вызывает Проявления Силы только вместе с Феноменом."
  },
  psychicLocus: {
    key: "psychicLocus", name: "Psychic Locus", tier: 1, patronage: "tzeentch",
    prerequisites: "PR 1, Meditation, Psyniscience +20",
    requirements: [pr(1), talent("meditation"), skill("psyniscience", 20)],
    description: "После восьми часов изучения местности успешный Psyniscience +0 позволяет запомнить один локус и число Успехов. В пределах P.b×100 м от локуса можно уменьшить свой бросок Феномена на число оставшихся Успехов ×5, после чего запас уменьшается на 1. Новый локус заменяет прежний."
  },
  techniqueFocus: {
    key: "techniqueFocus", name: "Technique Focus", tier: 1, patronage: "undivided",
    prerequisites: "PR 1", requirements: [pr(1)], customSpecialization: true,
    description: "Даёт +10 к манифестации выбранной психосилы и –10 к вызванным ею Феноменам."
  },
  warpSense: {
    key: "warpSense", name: "Warp Sense", tier: 1, patronage: "tzeentch",
    prerequisites: "P 30, PR 1, Psyniscience +0",
    requirements: [characteristic("perception", 30), pr(1), skill("psyniscience", 0)],
    description: "Варп-Чутьё можно применять свободным действием и пассивно без концентрации. Когда возникает доступное для обнаружения событие, тест на Псичутьё возможен и вне своего Хода."
  },
  dreamingOfMind: {
    key: "dreamingOfMind", name: "Dreaming of Mind", tier: 2, patronage: "tzeentch",
    prerequisites: "W 50, PR 4, Light Sleeper, поддерживаемая психосила",
    requirements: [characteristic("willpower", 50), pr(4), talent("lightSleeper"), { type: "psychicPower", key: "sustainable" }],
    customSpecialization: true,
    description: "Выбранная поддерживаемая психосила остаётся активной во сне, без сознания и при Оглушении, если оно обычно прерывает поддержание."
  },
  childOfTheWarp: {
    key: "childOfTheWarp", name: "Child of the Warp", tier: 2, patronage: "undivided",
    prerequisites: "PR 1", requirements: [pr(1)],
    description: "Даёт +1 PR при Усиленной манифестации. При покупке ГМ назначает постоянный малый психический Феномен вокруг персонажа."
  },
  corpusConversion: {
    key: "corpusConversion", name: "Corpus Conversion", tier: 2, patronage: "nurgle",
    prerequisites: "PR 3", requirements: [pr(3)],
    description: "Открывает Путь Силы «Телесная Конверсия»."
  },
  fastWeaving: {
    key: "fastWeaving", name: "Fast Weaving", tier: 2, patronage: "tzeentch",
    prerequisites: "P 50, PR 5", requirements: [characteristic("perception", 50), pr(5)],
    description: "После бросков Инициативы даёт два Полудействия для психосил без типа «Атака». Если персонаж застигнут Врасплох, талант не срабатывает."
  },
  psychicPrecision: {
    key: "psychicPrecision", name: "Psychic Precision", tier: 2, patronage: "tzeentch",
    prerequisites: "PR 4", requirements: [pr(4)],
    description: "При стрелковой манифестации можно снизить эPR на 2 для выбора части тела или на 4 для прицеливания в сочленения либо глаза. При нескольких попаданиях место выбирается отдельно для каждого."
  },
  psychicSpite: {
    key: "psychicSpite", name: "Psychic Spite", tier: 2, patronage: "undivided",
    prerequisites: "PR 1, Hatred", requirements: [pr(1), talent("hatred", "*")],
    description: "При манифестации против Ненавистного врага даёт +2 эPR к психотесту, дальности либо одновременно к Dmg и Pen. Вариант выбирается до психотеста."
  },
  sacrifice: {
    key: "sacrifice", name: "Sacrifice", tier: 2, patronage: "undivided",
    prerequisites: "PR 1", requirements: [pr(1)],
    description: "Открывает Путь Силы «Жертва»."
  },
  unburdened: {
    key: "unburdened", name: "Unburdened", tier: 2, patronage: "tzeentch",
    prerequisites: "Meditation, известная психосила", requirements: [talent("meditation"), { type: "psychicPower", key: "known" }],
    customSpecialization: true, singleSpecialization: true,
    description: "Выбранная известная сила игнорирует штрафы к тPR от поддерживаемых психосил, если сама ещё не поддерживается. За восемь часов медитации можно сменить выбранную силу."
  },
  warpConduit: {
    key: "warpConduit", name: "Warp Conduit", tier: 2, patronage: "tzeentch",
    prerequisites: "W 50, PR 1, Strong Minded", requirements: [characteristic("willpower", 50), pr(1), talent("strongMinded")],
    description: "При Усиленной манифестации за 1 Очко Бесчестия даёт +1d5 эPR к итоговым эффектам силы без изменения теста манифестации. Бросок Феномена получает +30."
  },
  warpWhisper: {
    key: "warpWhisper", name: "Warp Whisper", tier: 2, patronage: "undivided",
    prerequisites: "P 50, PR 4, Warp Sense", requirements: [characteristic("perception", 50), pr(4), talent("warpSense")],
    description: "За каждый пункт снижения эPR тесты Псичутья на обнаружение силы получают –10. В Безопасном режиме успешные тесты на обнаружение нужно перебросить."
  },
  aegisOfWill: {
    key: "aegisOfWill", name: "Aegis of Will", tier: 3, patronage: "tzeentch",
    prerequisites: "W 50, PR 6", requirements: [characteristic("willpower", 50), pr(6)],
    description: "Из области воздействия силы можно исключить до половины PR целей с округлением вверх. Психическая стрельба огибает защищённых союзников, а силы с несколькими выстрелами при этом теряют половину попаданий с округлением вниз."
  },
  alpha: {
    key: "alpha", name: "Alpha", tier: 3, patronage: "undivided",
    prerequisites: "W 70, PR 7, Forbidden Lore (Warp) +30",
    requirements: [characteristic("willpower", 70), pr(7), skill("forbiddenLore", 30, "Warp")],
    description: "Позволяет повысить базовый PR до 15 независимо от бонусов W и Cor."
  },
  favouredByTheWarp: {
    key: "favouredByTheWarp", name: "Favoured by the Warp", tier: 3, patronage: "tzeentch",
    prerequisites: "W 50, PR 3", requirements: [characteristic("willpower", 50), pr(3)],
    description: "На Психические Феномены можно бросить дважды и выбрать результат. Для Прорыва используется обычный бросок."
  },
  fluidWeave: {
    key: "fluidWeave", name: "Fluid Weave", tier: 3, patronage: "tzeentch",
    prerequisites: "PR 7, Forbidden Lore (Warp) +30", requirements: [pr(7), skill("forbiddenLore", 30, "Warp")],
    description: "Запас Текучего Плетения равен I.b. Раз в Ход можно свободным действием за 1 очко снять и немедленно повторно наложить собственное Вливание, Призыв или Психический Клинок на ту же цель или место с прежними эPR и Успехами. Допустимо выбрать другой эффект, если Предел теста не повышается. Полное действие Концентрации восстанавливает 1 очко."
  },
  innumerations: {
    key: "innumerations", name: "Innumerations", tier: 3, patronage: "tzeentch",
    prerequisites: "I 50, Logic +0, Forbidden Lore (Warp) +10",
    requirements: [characteristic("intelligence", 50), skill("logic", 0), skill("forbiddenLore", 10, "Warp")],
    description: "После психотеста и до применения эффектов можно снизить эPR на 1, чтобы уменьшить вызванный Феномен на величину до 2×I.b."
  },
  psyRating: {
    key: "psyRating", name: "Psy Rating", tier: 3, patronage: "undivided", repeatable: true,
    prerequisites: "PR 0 и свободный пункт до лимита", requirements: [pr(0), { type: "psyRatingLimit" }],
    description: "Каждая покупка повышает базовый PR на 1. Предел равен W.b + Cor.b у хаоситов и W.b у остальных. Alpha устанавливает предел 15."
  },
  psychicResurgence: {
    key: "psychicResurgence", name: "Psychic Resurgence", tier: 3, patronage: "tzeentch",
    prerequisites: "W 60, PR 6", requirements: [characteristic("willpower", 60), pr(6)],
    description: "За 1 Очко Бесчестия персонаж игнорирует штрафы к тPR от поддерживаемых сил до начала следующего Хода."
  },
  psychicVampire: {
    key: "psychicVampire", name: "Psychic Vampire", tier: 3, patronage: "slaanesh",
    prerequisites: "PR 6", requirements: [pr(6)],
    description: "Раз в Раунд после гибели существа с душой от психосилы или психосилового оружия персонажа успешный психотест W +0 восстанавливает ему 1d5 Ран или снимает всю Усталость. Изгнание демона не считается. Параметры зависимости при успехе — порог 6, тест W +0, срок 6 дней и Агрессия тяжести 2."
  },
  restraint: {
    key: "restraint", name: "Restraint", tier: 3, patronage: "tzeentch",
    prerequisites: "P 50, PR 7, Warp Sense", requirements: [characteristic("perception", 50), pr(7), talent("warpSense")],
    description: "В Безопасном режиме позволяет рассчитывать эPR как тPR минус 3 вместо половины тPR."
  },
  signaturePowers: {
    key: "signaturePowers", name: "Signature Powers", tier: 3, patronage: "undivided",
    prerequisites: "PR 9, Mastery (Forbidden Lore (Psykers))",
    requirements: [pr(9), talent("mastery", "Forbidden Lore (Psykers)")],
    description: "При покупке можно выбрать до I.b известных психосил. Раз в Раунд один тест, связанный с выбранной силой, получает пользу от Очка Бесчестия без его расхода, включая Феномены, Прорывы и противодействие чужой манифестации. Новые силы добавляются Исследованием Forbidden Lore (Psykers) –30 с банком 30 Успехов. При превышении лимита лишние силы убираются, кроме случаев временного снижения I от урона."
  },
  warpLock: {
    key: "warpLock", name: "Warp Lock", tier: 3, patronage: "tzeentch",
    prerequisites: "W 50, PR 3, Strong Minded", requirements: [characteristic("willpower", 50), pr(3), talent("strongMinded")],
    description: "Раз в час можно игнорировать выпавший Феномен или Прорыв ценой 1d5 непоглощаемого E Dmg в голову. Все поддерживаемые силы развеиваются, а Psyker теряется до следующего Хода. Управляемое применение в начале Хода обходится без урона и доступно W.b раз в час."
  },
  woundInReality: {
    key: "woundInReality", name: "Wound In Reality", tier: 3, patronage: "tzeentch",
    prerequisites: "W 50, PR 7, Cor 50",
    requirements: [characteristic("willpower", 50), pr(7), { type: "resource", key: "corruption", value: 50 }],
    description: "При затратах не менее 3 тPR на поддержание позволяет бесплатно поддерживать до Cor.b новых сил. Каждая даёт всем в радиусе Cor.b×2 м –5 к Псичутью и +10 к Феноменам и Варп-Нестабильности. Каждые три увеличивают Истончение Завесы на 1."
  },
  // Dependencies in other groups, Core pp. 62 and 100.
  mastery: {
    key: "mastery", name: "Mastery", tier: 3,
    prerequisites: "Выбранный Навык +30", requirements: [{ type: "masteredSkill", value: 30 }],
    customSpecialization: true,
    description: "Покровительство соответствует выбранному Навыку. За 1 Очко Бесчестия тест с итоговым модификатором +0 или легче автоматически успешен с числом Успехов, равным бонусу Характеристики. Пять и более Успехов считаются критическими, кроме психотестов и активации Техночудес."
  },
  strongMinded: {
    key: "strongMinded", name: "Strong Minded", tier: 2, patronage: "tzeentch",
    prerequisites: "W 30", requirements: [characteristic("willpower", 30)],
    description: "Позволяет перебрасывать встречные тесты против психосил и других эффектов Варпа, воздействующих на разум."
  }
};

// Supply the defaults for fields stored on talent Items.
for (const definition of Object.values(PSYKANA_TALENTS)) {
  definition.specialization = "";
  definition.repeatable ??= false;
  for (const requirement of definition.requirements) {
    requirement.key ??= "";
    requirement.value ??= 0;
    requirement.specialization ??= "";
  }
}
