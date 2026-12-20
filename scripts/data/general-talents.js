// Core, p. 62. Mastery is already registered as a Psykana dependency.
const beyondHumanCharacteristics = {
  WS: "weaponSkill",
  BS: "ballisticSkill",
  S: "strength",
  T: "toughness",
  A: "agility",
  I: "intelligence",
  P: "perception",
  W: "willpower",
  F: "fellowship"
};

export function getBeyondHumanCharacteristic(specialization) {
  const code = String(specialization ?? "").trim().toUpperCase();
  return Object.hasOwn(beyondHumanCharacteristics, code) ? beyondHumanCharacteristics[code] : null;
}

export const GENERAL_TALENTS = {
  combatFormation: {
    key: "combatFormation", name: "Combat Formation", tier: 1, patronage: "tzeentch",
    prerequisites: "I 40",
    requirements: [
      { type: "characteristic", key: "intelligence", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Персонаж и союзники, с которыми он поделился планом, получают +1 к Инициативе и могут использовать I.b вместо A.b при её броске."
  },
  combatSense: {
    key: "combatSense", name: "Combat Sense", tier: 1, patronage: "undivided",
    prerequisites: "P 30",
    requirements: [
      { type: "characteristic", key: "perception", value: 30, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Позволяет использовать P.b вместо A.b при броске Инициативы."
  },
  lightningReflexes: {
    key: "lightningReflexes", name: "Lightning Reflexes", tier: 1, patronage: "slaanesh",
    prerequisites: "", requirements: [],
    specialization: "", repeatable: false,
    description: "Персонаж бросает Инициативу дважды и выбирает больший результат."
  },
  fastestHand: {
    key: "fastestHand", name: "Fastest Hand", tier: 2, patronage: "slaanesh",
    prerequisites: "A 40",
    requirements: [
      { type: "characteristic", key: "agility", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Если персонаж вооружён только ножами или пистолетами, к Инициативе добавляется WS.b для ножей или BS.b для пистолетов. Если есть оба вида, персонаж выбирает один бонус. При смене оружия значение Инициативы меняется сразу, а порядок ходов пересчитывается со следующего Раунда."
  },
  paranoia: {
    key: "paranoia", name: "Paranoia", tier: 2, patronage: "tzeentch",
    prerequisites: "", requirements: [],
    specialization: "", repeatable: false,
    description: "Даёт +2 к Инициативе. ГМ может тайно проверить P или Awareness, чтобы определить, заметил ли персонаж скрытую угрозу."
  },
  rapidReaction: {
    key: "rapidReaction", name: "Rapid Reaction", tier: 2, patronage: "slaanesh",
    prerequisites: "A 40",
    requirements: [
      { type: "characteristic", key: "agility", value: 40, specialization: "" }
    ],
    specialization: "", repeatable: false,
    description: "Если персонажа застали Врасплох, успешный тест A +0 позволяет ему действовать как обычно."
  },
  beyondHuman: {
    key: "beyondHuman", name: "Beyond Human", tier: 3,
    prerequisites: "Выбранная Характеристика 70",
    requirements: [
      { type: "chosenCharacteristic", key: "", value: 70, specialization: "" }
    ],
    specializations: Object.keys(beyondHumanCharacteristics),
    specialization: "", repeatable: false,
    description: "Даёт Unnatural Characteristic (+1) для выбранной Характеристики. При перебросе теста на неё можно оставить исходный результат и вернуть Очко Бесчестия, если оно было потрачено на переброс."
  }
};
