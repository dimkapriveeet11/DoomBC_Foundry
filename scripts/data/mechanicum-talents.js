// Core, pp. 103–104. Cyberdeacon grants access under the rule on p. 102.
const access = { type: "mechanicumTalentAccess", key: "mechanicumImplants", value: 0, specialization: "" };
const machine = { type: "machineTrait", key: "machine", value: 0, specialization: "" };
const characteristic = (key, value) => ({ type: "characteristic", key, value, specialization: "" });
const skill = (key, value, specialization = "") => ({ type: "skill", key, value, specialization });
const talent = (key, specialization = "") => ({ type: "talent", key, value: 0, specialization });
const intelligenceLimit = key => ({ type: "intelligenceTalentLimit", key, value: 0, specialization: "" });

const mechanicum = {
  binaryDominion: {
    name: "Binary Dominion", tier: 1,
    prerequisites: "Logic +0, Tech-Use +10",
    requirements: [skill("logic", 0), skill("techUse", 10)],
    description: "Позволяет применять Tech-Use вместо Command для командования сервиторами, роботами и Скитариями. Для сервиторов и роботов Риск считается равным 3, для Скитариев он не может быть ниже 3."
  },
  calculusLogi: {
    name: "Calculus Logi", tier: 1,
    prerequisites: "Logic +10", requirements: [skill("logic", 10)],
    description: "Позволяет перебрасывать тесты Logic, быстро подсчитывать видимые предметы и выполнять сложные вычисления в уме."
  },
  cyberMantleCalibration: {
    name: "Cyber-Mantle Calibration", tier: 1,
    prerequisites: "Лимит покупок I.b", requirements: [intelligenceLimit("cyberMantleCalibration")],
    repeatable: true,
    description: "Каждая покупка увеличивает максимум мехадендритов на 1."
  },
  infiniteOptimization: {
    name: "Infinite Optimization", tier: 1,
    prerequisites: "Medicae +10, Tech-Use +10",
    requirements: [skill("medicae", 10), skill("techUse", 10)],
    description: "Позволяет за минуту без теста заменить собственный имплант на одноимённый другого Качества или Вариации, а также ремонтировать и улучшать имплант прямо на себе. При улучшении собственными силами незавершённая работа не даёт обычных штрафов."
  },
  ironGarden: {
    name: "Iron Garden", tier: 1,
    prerequisites: "Mechadendrite Use (Weapon)",
    requirements: [talent("mechadendriteUse", "Weapon")],
    description: "Одноимённые мехадендриты могут атаковать врукопашную как одно оружие с Multi-strike (X), где X равно их числу. Группа тратит одну Реакцию либо считается атакой с одной руки. Для бросков атаки и урона берётся худшее Качество."
  },
  steelRatio: {
    name: "Steel Ratio", tier: 1,
    description: "Увеличивает лимит покупок Sound Constitution на I.b."
  },
  binaryFlock: {
    name: "Binary Flock", tier: 2,
    prerequisites: "Binary Dominion", requirements: [talent("binaryDominion")],
    description: "Для требований и лимита свиты позволяет считать людей с Латами Скитарии или Mechanicum Implants миньонами-машинами. Профили этих миньонов создаются по правилам для людей."
  },
  blessingOfSteel: {
    name: "Blessing of Steel", tier: 2,
    prerequisites: "Trade (Weaponsmith) +0 или Trade (Armourer) +0",
    requirements: [{
      type: "anyOf", key: "", value: 0, specialization: "",
      anyOf: [skill("trade", 0, "Weaponsmith"), skill("trade", 0, "Armourer")]
    }],
    description: "Пятиминутный ритуал улучшает Качество одного оружия или комплекта брони на 1 до конца следующего боя. Благословение другого предмета прекращает прежний эффект."
  },
  cyberneticExcellence: {
    name: "Cybernetic Excellence", tier: 2,
    prerequisites: "I 40, лимит покупок половина I.b +1 с округлением вниз",
    requirements: [characteristic("intelligence", 40), intelligenceLimit("cyberneticExcellence")],
    repeatable: true,
    description: "Каждая покупка позволяет установить дополнительную бионическую руку с Multiple Arms (+1)."
  },
  cyberpreacher: {
    name: "Cyberpreacher", tier: 2,
    prerequisites: "Medicae +20, Tech-Use +20",
    requirements: [skill("medicae", 20), skill("techUse", 20)],
    description: "Даёт Преимущество на тесты имплантации и вдвое сокращает восстановление. Пациент с Латами Скитарии или Mechanicum Implants восстанавливается за час. Медицинский мехадендрит или сервиторы под управлением Ноосферы позволяют провести такую операцию на себе без штрафов."
  },
  fleshIsWeak: {
    name: "Flesh is Weak", tier: 2,
    prerequisites: "Machine, лимит покупок половина I.b с округлением вверх",
    requirements: [machine, intelligenceLimit("fleshIsWeak")], repeatable: true,
    description: "Каждая покупка повышает рейтинг Machine на 1."
  },
  mechadendriteUse: {
    name: "Mechadendrite Use", tier: 2,
    specializations: ["Weapon", "Utility"],
    description: "Даёт подготовку к применению мехадендритов выбранного типа."
  },
  cyberneticRebirth: {
    name: "Cybernetic Rebirth", tier: 3,
    prerequisites: "Mastery (Tech-Use)", requirements: [talent("mastery", "Tech-Use")],
    description: "Даёт Трейт Machine (2)."
  },
  fleshmetal: {
    name: "Fleshmetal", tier: 3,
    prerequisites: "Cor 50, Machine",
    requirements: [{ type: "resource", key: "corruption", value: 50, specialization: "" }, machine],
    description: "Позволяет лечиться как органическое существо, получать эффекты Биомантии, употреблять пищу и пользоваться лекарствами и наркотиками. Haywire вместо Оглушения или Паралича отнимает одно Полудействие в следующий Ход. Sanctified игнорирует AP от Machine."
  },
  masterEngineseer: {
    name: "Master Engineseer", tier: 3,
    prerequisites: "Tech-Use +20", requirements: [skill("techUse", 20)],
    description: "Даёт +10 к Tech-Use для Крафта и ремонта. Очко Бесчестия обеспечивает автоматический успех расширенного теста с I.b Успехами за смену, пока перерыв между сменами не превышает суток. Персонаж может чинить механизмы без необходимых запчастей."
  },
  testudo: {
    name: "Testudo", tier: 3,
    prerequisites: "WS 45, Trade (Weaponsmith) +30",
    requirements: [characteristic("weaponSkill", 45), skill("trade", 30, "Weaponsmith")],
    description: "За смену без теста можно приспособить щит для Manipulator Mechadendrite, Technical Mechadendrite, Plasma Cutter, Fyceline Torch, Servo-Arm или Servo-Talon. Такой щит прикрывает персонажа, но не используется для атаки или Парирования. При Смене Стойки можно выбрать бок и фронт либо тыл. Одновременно защищают до половины WS.b щитов с округлением вверх, остальные прикрывают только собственные мехадендриты."
  }
};

const rankedMechanicumLore = key => ({ type: "rankedMechanicumLore", key, value: 3, specialization: "" });

// Core, pp. 105–106.
const technomystic = {
  apocryphaCoil: {
    name: "Apocrypha Coil", tier: 1,
    prerequisites: "Tech-Use +10", requirements: [skill("techUse", 10)],
    description: "Можно установить отдельно добытую вторую Катушку Потенции. За Полудействие без теста можно переносить заряды между катушками. За Полное действие можно зарядить вторую катушку через Электу-Индукторы. Заряды расходуются через основную катушку, а увеличение её ёмкости не влияет на вторую."
  },
  cloudCognition: {
    name: "Cloud Cognition", tier: 1,
    description: "Раз в Ход свободным действием и успешным Tech-Use (I) +0 можно передать до 2 Когниции согласной цели в пределах I×2 м, если оба подключены к Ноосфере. Получатель восстанавливает таким способом до половины I.b Когниции за Раунд с округлением вверх, считая от начала своего Хода."
  },
  decompile: {
    name: "Decompile", tier: 1,
    prerequisites: "Tech-Use +20", requirements: [skill("techUse", 20)],
    description: "За 1 Когницию можно распознать неизвестное Техночудо, обнаруженное Ноосферным Сканированием, как если бы персонаж его знал."
  },
  glimpseOfOmniscience: {
    name: "Glimpse of Omniscience", tier: 1,
    prerequisites: "P 40", requirements: [characteristic("perception", 40)],
    description: "За 1 Когницию можно перебросить тест Ноосферного Сканирования."
  },
  motiveEucharist: {
    name: "Motive Eucharist", tier: 1,
    description: "Раз в Ход свободным действием можно передать согласному персонажу в базовом контакте до 3 зарядов из своих Катушек Потенции через Электу-Индукторы."
  },
  noosphericPiety: {
    name: "Noospheric Piety", tier: 1, repeatable: true,
    prerequisites: "Forbidden Lore (Mechanicum) +10/+20/+30 для трёх покупок",
    requirements: [rankedMechanicumLore("noosphericPiety")],
    description: "Каждая покупка снижает суммарную стоимость Процессов скомпилированных и ещё не активированных Славословий на 1 Когницию."
  },
  virtualMemory: {
    name: "Virtual Memory", tier: 1, repeatable: true,
    prerequisites: "Forbidden Lore (Mechanicum) +10/+20/+30 для трёх покупок",
    requirements: [rankedMechanicumLore("virtualMemory")],
    description: "Каждая покупка повышает максимум Когниции на 2 при подключении к Ноосфере. При отключении излишек над обычным максимумом теряется."
  },
  digitalHatred: {
    name: "Digital Hatred", tier: 2,
    prerequisites: "Hatred", requirements: [talent("hatred", "*")],
    description: "Если вредоносное Техночудо действует только на Ненавистных врагов, его активация стоит на 1 Когницию меньше. Стоимость Процесса сохраняется."
  },
  overclock: {
    name: "Overclock", tier: 2,
    prerequisites: "Tech-Use +20", requirements: [skill("techUse", 20)],
    description: "Раз в Ход свободным действием можно потратить 1 заряд Энергии и восстановить до I.b Когниции. Каждый восстановленный пункт наносит 2 урона в I."
  },
  powerCache: {
    name: "Power Cache", tier: 2,
    prerequisites: "Tech-Use +20", requirements: [skill("techUse", 20)],
    description: "Увеличивает максимальный заряд основной Катушки Потенции на половину I.b с округлением вверх."
  },
  recompile: {
    name: "Recompile", tier: 2,
    prerequisites: "Forbidden Lore (Mechanicum) +20", requirements: [skill("forbiddenLore", 20, "Mechanicum")],
    description: "За Ментальное Полудействие и 1 Когницию можно заменить одно скомпилированное Славословие другим равного или меньшего рейтинга."
  },
  digitalRevelation: {
    name: "Digital Revelation", tier: 3, repeatable: true,
    prerequisites: "Forbidden Lore (Mechanicum) +10/+20/+30 для трёх покупок",
    requirements: [rankedMechanicumLore("digitalRevelation")],
    description: "Каждая покупка уменьшает суммарную стоимость всех Процессов на 1 Когницию."
  },
  electrovigour: {
    name: "Electrovigour", tier: 3,
    prerequisites: "T 45", requirements: [characteristic("toughness", 45)],
    description: "Даёт Преимущество на тесты T для Техночудес с типом «Компенсатор»."
  },
  omnimnesis: {
    name: "Omnimnesis", tier: 3,
    prerequisites: "I 50", requirements: [characteristic("intelligence", 50)],
    description: "За 1 Когницию можно перебросить тест I на активацию Техночуда либо встречный тест I против чужого Техночуда."
  },
  votiveMass: {
    name: "Votive Mass", tier: 3,
    prerequisites: "Forbidden Lore (Mechanicum) +30", requirements: [skill("forbiddenLore", 30, "Mechanicum")],
    description: "За Полное Ментальное действие можно скомпилировать Славословие, потратив Когницию в размере четырёх его рейтингов. Обычная компиляция занимает по пять минут за пункт рейтинга."
  }
};

function withMechanicumAccess(definitions) {
  return Object.fromEntries(Object.entries(definitions).map(([key, definition]) => [
    key,
    {
      key, patronage: "undivided", specialization: "", repeatable: false, ...definition,
      prerequisites: ["Mechanicum Implants или Cyberdeacon с Латами Скитарии", definition.prerequisites]
        .filter(Boolean).join(", "),
      requirements: [access, ...(definition.requirements ?? [])]
    }
  ]));
}

export const MECHANICUM_TALENTS = withMechanicumAccess(mechanicum);
export const TECHNOMYSTIC_TALENTS = withMechanicumAccess(technomystic);
