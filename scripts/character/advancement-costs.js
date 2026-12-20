import {
  getPatronageRelation,
  getCharacteristicRelation,
  hasNobleEugenics,
  PATRONAGE_RELATION_NAMES
} from "../data/patronage-data.js";
import { getCoreStartingAbilities } from "../data/core-starting-abilities.js";
import { getActorCoreSubrace, removesSubraceTrait } from "../data/core-subraces.js";
import { foldSubraceChoice } from "../data/human-subraces.js";
import { combineAdvancementRelations, getAptitudeRelation, validateAptitudes } from "../data/aptitudes.js";
import { resolveSkillPatronage } from "../data/skill-catalog.js";
import { getElectroPriestCharacteristicBonus } from "./mechanicum-frames.js";
import { hasTrait } from "./traits.js";

const CHARACTERISTIC_COSTS = {
  allied: {
    5: 100,
    10: 250,
    15: 500,
    20: 750,
    25: 1000
  },

  neutral: {
    5: 250,
    10: 500,
    15: 750,
    20: 1000,
    25: 1500
  },

  hostile: {
    5: 500,
    10: 750,
    15: 1000,
    20: 1500,
    25: 2500
  }
};

const SKILL_COSTS = {
  allied: {
    0: 100,
    10: 200,
    20: 350,
    30: 550
  },

  neutral: {
    0: 200,
    10: 350,
    20: 500,
    30: 750
  },

  hostile: {
    0: 300,
    10: 500,
    20: 700,
    30: 900
  }
};

const TALENT_COSTS = {
  allied: {
    1: 150,
    2: 300,
    3: 400
  },

  neutral: {
    1: 250,
    2: 500,
    3: 750
  },

  hostile: {
    1: 400,
    2: 750,
    3: 1000
  }
};

const advancementTraits = {
  skill: [{
    keys: new Set(["commonLore", "scholasticLore", "forbiddenLore", "trade"]),
    trait: "aversionToOrder", pricePatronage: "alwaysHostile"
  }],
  talent: [
    {
      keys: new Set(["leapUp", "jumper", "preternaturalSpeed", "sprint", "tireless", "steadyFootwork"]),
      trait: "clovenOne", pricePatronage: "alwaysAllied"
    },
    {
      keys: new Set(["adrenalineRush", "flip", "hardTarget", "headGuard", "salto", "stepAside"]),
      trait: "spliceAdaptation", specialization: "defensiveReflexes", pricePatronage: "alwaysAllied"
    }
  ]
};

// DoomBC Core, pp. 89–90 and 153.
const leadershipTalents = new Set([
  "airOfAuthority", "radiantPresence", "battleSigns", "warChant", "fieldExecution", "rally", "rancor",
  "backToBack", "bravado", "camaraderie", "eloquence", "ironDiscipline", "protege", "dutyAboveAll", "livingLegend",
  "adjutant", "bringItDown", "fanOut", "intoTheJawsOfHell", "frontlineCommander", "voiceOfGod"
]);

function hasBloodFather(actor) {
  return hasTrait(actor, "bloodFather", ["blood father", "отец крови"]);
}

export function getAdvancementPricePatronage(actor, type, key, patronage, specialization = "") {
  const normalizedType = String(type ?? "").trim().toLowerCase();
  if (normalizedType === "talent" && leadershipTalents.has(key) && hasBloodFather(actor)) return "alwaysAllied";
  const subrace = getActorCoreSubrace(actor);
  if (normalizedType === "skill") {
    const spec = foldSubraceChoice(specialization);
    if (subrace?.key === "mutant" && key === subrace.selected.alliedSkill &&
        spec === (key === "forbiddenLore" ? "mutants" : "")) return "alwaysAllied";
    if (subrace?.key === "afriel" && subrace.selected.skills?.some(skill =>
      skill.key === key && foldSubraceChoice(skill.specialization) === spec)) return "alwaysAllied";
  }
  const rules = advancementTraits[normalizedType];
  const rule = rules?.find?.(candidate => candidate.keys.has(key));
  if (!rule) return patronage;
  const matches = (trait, specialization) => trait === rule.trait &&
    (rule.specialization === undefined || specialization === rule.specialization);
  if (removesSubraceTrait(subrace, rule.trait, rule.specialization)) return patronage;
  if (actor.items?.some(item => item.type === "trait" && matches(item.flags?.doombc?.traitKey ?? item.system?.key,
      item.flags?.doombc?.traitSpecialization ?? item.system?.specialization))) return rule.pricePatronage;
  if (actor.system.creation?.completed?.abilities) return patronage;
  const race = actor.items?.find(item => item.type === "race");
  const grants = race ? [...getCoreStartingAbilities(race).grants, ...(race.system.startingAbilities ?? [])] : [];
  return grants.some(grant => grant.type === "trait" && matches(grant.key, grant.specialization)) ?
    rule.pricePatronage : patronage;
}

function getCharacteristicPriceRelation(actor, characteristic) {
  const mode = getAdvancementMode(actor);
  const patronage = mode === "aptitudes" ? null : getCharacteristicRelation(actor, characteristic);
  const choices = mode === "patronage" ? null : validateAptitudes(actor.system.aptitudes);
  const subrace = getActorCoreSubrace(actor);
  const key = String(characteristic ?? "").trim();
  const afriel = subrace?.key === "afriel" && subrace.selected.characteristics?.includes(key);
  if (afriel || hasNobleEugenics(actor, key) || getElectroPriestCharacteristicBonus(actor, key)) return "allied";
  if (key === "fellowship" && hasBloodFather(actor)) return "allied";
  if (!choices) return patronage;
  const aptitude = getAptitudeRelation(choices, "characteristic", key);
  return mode === "aptitudes" ? aptitude : combineAdvancementRelations(patronage, aptitude);
}

export function getAdvancementMode(actor) {
  return actor.system.advancementMode ?? "patronage";
}

function validateActor(actor) {
  if (!actor || actor.documentName !== "Actor") {
    throw new Error(
      "DoomBC | Actor не найден."
    );
  }

  if (actor.type !== "character") {
    throw new Error(
      `DoomBC | Actor "${actor.name}" не является character.`
    );
  }

  if (!actor.system.patronage && getAdvancementMode(actor) !== "aptitudes") {
    throw new Error(
      `DoomBC | У персонажа "${actor.name}" не выбрано Покровительство.`
    );
  }
}

export function assertAdvancementReady(actor) {
  if (getAdvancementMode(actor) !== "patronage") validateAptitudes(actor.system.aptitudes);
  if (getAdvancementMode(actor) !== "aptitudes" && !actor.system.creation?.completed?.patronage) {
    throw new Error("DoomBC | Сначала необходимо завершить выбор Покровительства.");
  }
}

function getCost(
  table,
  relation,
  level
) {
  const numericLevel =
    Number(level);

  if (
    !Object.prototype.hasOwnProperty.call(
      table[relation],
      numericLevel
    )
  ) {
    throw new Error(
      `DoomBC | Недопустимый уровень продвижения: ${level}`
    );
  }

  return Number(
    table[relation][numericLevel]
  );
}

export function getAdvancementRelation(
  actor,
  advancementPatronage
) {
  validateActor(actor);

  const affinity =
    String(
      advancementPatronage ?? ""
    ).trim();

  const fixed = fixedRelations[affinity];
  if (fixed) return fixed;

  return getPatronageRelation(
    actor.system.patronage,
    affinity
  );
}

const fixedRelations = Object.freeze({ __proto__: null, alwaysAllied: "allied", alwaysNeutral: "neutral", alwaysHostile: "hostile" });

function getPriceRelation(actor, type, key, advancementPatronage, specialization) {
  const mode = getAdvancementMode(actor);
  const skillPatronage = type === "skill" ? resolveSkillPatronage(key, specialization) : null;
  const basePatronage = mode !== "patronage" && skillPatronage === "alwaysAllied" ?
    skillPatronage : advancementPatronage ?? skillPatronage;
  const pricePatronage = getAdvancementPricePatronage(actor, type, key, basePatronage, specialization);
  if (mode === "patronage") return getAdvancementRelation(actor, pricePatronage);
  const choices = validateAptitudes(actor.system.aptitudes);
  const fixed = fixedRelations[String(pricePatronage ?? "").trim()];
  if (fixed) return fixed;
  const aptitude = getAptitudeRelation(choices, type, key, specialization);
  return mode === "aptitudes" ? aptitude : combineAdvancementRelations(getAdvancementRelation(actor, pricePatronage), aptitude);
}

export function getAdvancementCost(
  actor,
  type,
  level,
  advancementPatronage,
  key,
  specialization
) {
  return getAdvancementCostDetails(actor, type, level, advancementPatronage, key, specialization).cost;
}

export function getAdvancementCostDetails(
  actor,
  type,
  level,
  advancementPatronage,
  key,
  specialization
) {
  validateActor(actor);
  const normalizedType = String(type ?? "").trim().toLowerCase();
  if (normalizedType === "characteristic") {
    throw new Error("DoomBC | Для Характеристик используй getCharacteristicAdvancementCost().");
  }
  const table = normalizedType === "skill" ? SKILL_COSTS : normalizedType === "talent" ? TALENT_COSTS : null;
  if (!table) throw new Error(`DoomBC | Неизвестный тип продвижения: ${type}`);
  const relation = getPriceRelation(actor, normalizedType, key, advancementPatronage, specialization);
  const cost = getCost(table, relation, level);

  return {
    characterPatronage:
      actor.system.patronage,

    advancementPatronage,

    relation,

    relationName:
      PATRONAGE_RELATION_NAMES[
        relation
      ],

    type,

    level: Number(level),

    cost
  };
}

export function getCharacteristicTalentCostDetails(actor, characteristic, tier) {
  validateActor(actor);
  const relation = getCharacteristicPriceRelation(actor, characteristic);
  return {
    characterPatronage: actor.system.patronage,
    // The chosen characteristic is recorded as the talent specialization.
    advancementPatronage: "",
    relation,
    relationName: PATRONAGE_RELATION_NAMES[relation],
    type: "talent",
    level: Number(tier),
    cost: getCost(TALENT_COSTS, relation, tier)
  };
}

export function getCharacteristicAdvancementCost(
  actor,
  characteristic,
  level
) {
  validateActor(actor);

  const relation =
    getCharacteristicPriceRelation(
      actor,
      characteristic
    );

  return getCost(
    CHARACTERISTIC_COSTS,
    relation,
    level
  );
}

export function getCharacteristicAdvancementCostDetails(
  actor,
  characteristic,
  level
) {
  validateActor(actor);

  const relation =
    getCharacteristicPriceRelation(
      actor,
      characteristic
    );

  const cost =
    getCharacteristicAdvancementCost(
      actor,
      characteristic,
      level
    );

  return {
    patronage:
      actor.system.patronage,

    stereotype:
      actor.system.patronageStereotype,

    characteristic,

    relation,

    relationName:
      PATRONAGE_RELATION_NAMES[
        relation
      ],

    level: Number(level),

    cost
  };
}
