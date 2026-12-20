const trait = (key, name, value = 0, specialization = "") => ({ type: "trait", key, name, value, specialization });
const claws = (profile, rating) => ["руки", "ноги"].map(location =>
  trait("deadlyNaturalWeapons", `Deadly Natural Weapons (${profile}, ${location})`, rating, `${profile}, ${location}`));

export const spliceUnnaturalTraits = {
  strength: trait("unnaturalStrength", "Unnatural Strength", 2),
  toughness: trait("unnaturalToughness", "Unnatural Toughness", 2),
  agility: trait("unnaturalAgility", "Unnatural Agility", 2),
  perception: trait("unnaturalPerception", "Unnatural Perception", 2)
};

// DoomBC Core, p. 12.
const requiredGroups = ["sensory", "defensive", "offensive"];
const adaptations = {
  bloodhound: {
    group: "sensory", name: "Ищейка", description: "Улучшает нюх и позволяет выслеживать по запаху.",
    grants: [trait("unnaturalSenses", "Unnatural Senses (нюх, P.b)", 0, "Нюх (P.b)")]
  },
  nightPredator: {
    group: "sensory", name: "Ночной Хищник", description: "Даёт Dark Sight и бонусы к обнаружению скрывающихся и сопротивлению ослеплению.",
    grants: [trait("darkSight", "Dark Sight")]
  },
  electroreception: {
    group: "sensory", name: "Электрочутье", description: "Позволяет замечать электрическую активность и магнитные поля.",
    grants: [trait("unnaturalSenses", "Unnatural Senses (электричество, ⌈P/2⌉)", 0, "Электричество (⌈P/2⌉)")]
  },
  echolocation: {
    group: "sensory", name: "Эхолокация", description: "Даёт Sonar Senses и улучшает слух ценой зрения.",
    grants: [trait("sonarSense", "Sonar Senses")]
  },
  amphibian: {
    group: "defensive", name: "Амфибия", description: "Даёт +5 Стойкости и Amphibious. Улучшает плавание и устойчивость к холоду.",
    toughnessBonus: 5, grants: [trait("amphibious", "Amphibious")]
  },
  resilience: {
    group: "defensive", name: "Живучесть", description: "Даёт +3 Раны и повышает устойчивость к отравлению, болезням, Усталости и Оглушению.",
    woundsBonus: 3
  },
  defensiveReflexes: {
    group: "defensive", name: "Защитные Рефлексы", description: "Даёт Nimble (10), Light Sleeper и дружественные цены на шесть защитных талантов.",
    grants: [trait("nimble", "Nimble", 10), { type: "talent", key: "lightSleeper" }]
  },
  scales: {
    group: "defensive", name: "Чешуя/Панцирь", description: "Даёт Natural Armour (3), снижает потребность в воде и ослабляет осязание.",
    grants: [trait("naturalArmour", "Natural Armour", 3)]
  },
  retractableClaws: {
    group: "offensive", name: "Выдвижные Когти", description: "Даёт Deadly Natural Weapons (1) и помогает карабкаться и двигаться бесшумно.",
    grants: claws("Когти.Р", 1)
  },
  largeClaws: {
    group: "offensive", name: "Большие Когти", description: "Даёт Deadly Natural Weapons (3) и помогает маневрировать на четвереньках.",
    grants: claws("Когти", 3)
  },
  largeMaw: {
    group: "offensive", name: "Огромная Пасть", description: "Даёт Deadly Natural Weapons (3) для укуса и позволяет проводить захват пастью.",
    grants: [trait("deadlyNaturalWeapons", "Deadly Natural Weapons (Укус)", 3, "Укус")]
  },
  whiplikeMuscles: {
    group: "offensive", name: "Хлыстовидные Мышцы", description: "Даёт Brutal Charge (3) и бонусы к прыжкам и кратким проверкам Силы.",
    grants: [trait("brutalCharge", "Brutal Charge", 3)]
  },
  explosiveAction: {
    group: "advanced", name: "Взрывное Действие", description: "Даёт дополнительное полудействие ценой Усталости и урона характеристикам."
  },
  prehensileFeet: {
    group: "advanced", name: "Ладони на Ногах", description: "Даёт Multiple Arms +2 для ног и позволяет свободно карабкаться.",
    grants: [trait("multipleArms", "Multiple Arms (+2)", 0, "+2")]
  },
  dexterousTail: {
    group: "advanced", name: "Проворный Хвост", description: "Позволяет держать предмет хвостом и помогает карабкаться свободным хвостом."
  },
  shapeshifter: {
    group: "advanced", name: "Перевертыш", description: "Постоянно даёт эффект Полиморфина по правилам Core."
  },
  advancedPhysiology: {
    group: "advanced", name: "Продвинутая Физиология", description: "Даёт Unnatural Characteristic (2) для выбранной характеристики.",
    characteristics: Object.keys(spliceUnnaturalTraits)
  },
  regeneration: {
    group: "advanced", name: "Регенерация", description: "Даёт Regeneration (1).", grants: [trait("regeneration", "Regeneration", 1)]
  }
};

export function listSpliceAdaptations() {
  return Object.fromEntries([...requiredGroups, "advanced"].map(group => [group, Object.entries(adaptations)
    .filter(([, adaptation]) => adaptation.group === group)
    .map(([key, { name, description, characteristics }]) => ({
      key, name, description, ...(characteristics && { characteristics: [...characteristics] })
    }))]));
}

function readAdaptation(value, group) {
  const { key, characteristic } = typeof value === "string" ? { key: value } : value ?? {};
  if (!Object.hasOwn(adaptations, key) || (group && adaptations[key].group !== group)) {
    throw new Error("DoomBC | Укажите доступную адаптацию для каждой группы Сплайса. Продвинутые адаптации выбираются только дополнительно.");
  }
  const { characteristics } = adaptations[key];
  if (characteristics ? !characteristics.includes(characteristic) : characteristic !== undefined) {
    throw new Error("DoomBC | Для Продвинутой Физиологии укажите Силу, Стойкость, Ловкость или Восприятие.");
  }
  return { key, ...(characteristic && { characteristic }) };
}

export function configureSpliceRace(profile, selection) {
  if (!selection || typeof selection !== "object" || Array.isArray(selection) ||
      Object.keys(selection).some(key => key !== "extra" && !requiredGroups.includes(key))) {
    throw new Error("DoomBC | Выберите по одной сенсорной, защитной и атакующей адаптации Сплайса.");
  }
  const extra = selection.extra ?? [];
  if (!Array.isArray(extra) || extra.length > 3) throw new Error("DoomBC | Доступно не более трёх дополнительных адаптаций.");

  const primary = Object.fromEntries(requiredGroups.map(group => [group, readAdaptation(selection[group], group)]));
  const additional = Array.from(extra, value => readAdaptation(value));
  const selected = [...Object.values(primary), ...additional];
  if (new Set(selected.map(({ key }) => key)).size !== selected.length) {
    throw new Error("DoomBC | Выберите разные адаптации Сплайса.");
  }

  profile.system.startingAbilities = [
    trait("fastLearner", "Fast Learner", 15 - 5 * additional.length),
    trait("unstableGenome", "Unstable Genome", 1 + additional.length),
    ...selected.flatMap(({ key, characteristic }) => {
      const { name, grants = [] } = adaptations[key];
      return [trait("spliceAdaptation", name, 0, key), ...grants,
        ...(characteristic ? [spliceUnnaturalTraits[characteristic]] : [])];
    })
  ];
  profile.system.characteristics.toughness += selected.reduce((bonus, { key }) => bonus + (adaptations[key].toughnessBonus ?? 0), 0);
  profile.system.woundsBonus = selected.reduce((bonus, { key }) => bonus + (adaptations[key].woundsBonus ?? 0), 0);
  profile.flags.doombc.spliceAdaptations = { ...primary, extra: additional };
}
