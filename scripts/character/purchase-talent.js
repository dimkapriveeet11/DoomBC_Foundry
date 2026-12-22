import { getToleranceLimitDetails } from "./tolerance.js";
import { getSoundConstitutionDetails } from "./sound-constitution.js";
import { getSpaceMarineFlag } from "./space-marine.js";
import { getMinionVariant } from "../data/minion-variants.js";
import { getBeyondHumanCharacteristic } from "../data/general-talents.js";
import { findKnownPsychicPower, findTrainedSkill } from "./talent-specializations.js";
import { getSkillByDisplayName } from "../data/aptitudes.js";
import { resolveSkillPatronage } from "../data/skill-catalog.js";
import { withAdvancementUpdate } from "./advancement-update.js";

import { logger } from "../core/logger.js";

import {
  assertAdvancementReady,
  getAdvancementCostDetails,
  getAdvancementPricePatronage,
  getCharacteristicTalentCostDetails
} from "./advancement-costs.js";

import {
  getTalentDefinition,
  getTalentDisplayName
} from "../data/talent-catalog.js";

import {
  getAvailableExperience
} from "./purchase-characteristic-advancement.js";

import {
  assertTalentPrerequisites,
  findOwnedMinion
} from "./talent-prerequisites.js";

function validateActor(actor) {
  if (!actor || actor.documentName !== "Actor") {
    throw new Error(
      "DoomBC | purchaseTalent: Actor не найден."
    );
  }

  if (actor.type !== "character") {
    throw new Error(
      `DoomBC | Actor "${actor.name}" не является character.`
    );
  }

  assertAdvancementReady(actor);
}

function normalizeSpecialization(
  specialization
) {
  return String(specialization ?? "").trim().replace(/\s+/g, " ");
}

function getExoticGroupSpecialization(talentKey, specialization) {
  if (!["litanyOfCleaning", "armourTraining"].includes(talentKey)) return null;
  const exotic = /^exotic\s*\(([^()]*)\)$/i.exec(specialization);
  const group = exotic?.[1].trim().replace(/\s+/g, " ");
  return group && group !== "*" ? `Exotic (${group})` : null;
}

export function validateTalentSpecialization(
  definition,
  specialization,
  { grant = false } = {}
) {
  const exotic = getExoticGroupSpecialization(definition.key, specialization);
  if (exotic) return exotic;
  if (definition.customSpecialization) {
    const spec = specialization.replace(/\s+/g, " ").trim();
    if (!spec || spec === "*") {
      throw new Error(`DoomBC | Для Таланта "${definition.name}" необходимо указать конкретную специализацию.`);
    }
    return definition.specializations?.find(option => option.toLowerCase() === spec.toLowerCase()) ?? spec;
  }

  const allowed =
    Array.from(
      definition.specializations ?? []
    );
  if (grant) allowed.push(...(definition.grantSpecializations ?? []));

  if (allowed.length === 0) {
    if (specialization) {
      throw new Error(
        `DoomBC | Талант "${definition.name}" не использует специализацию.`
      );
    }

    return "";
  }

  if (!specialization) {
    throw new Error(
      `DoomBC | Для Таланта "${definition.name}" необходимо выбрать специализацию: ${allowed.join(", ")}.`
    );
  }

  const matched =
    allowed.find(
      option =>
        option.toLowerCase() ===
        specialization.toLowerCase()
    );

  if (!matched) {
    throw new Error(
      `DoomBC | Недопустимая специализация "${specialization}" для Таланта "${definition.name}". Допустимо: ${allowed.join(", ")}.`
    );
  }

  return matched;
}

function copyPurchase(
  purchase
) {
  return {
    type:
      String(purchase.type ?? ""),

    key:
      String(purchase.key ?? ""),

    level:
      Number(purchase.level ?? 0),

    advancementPatronage:
      String(
        purchase.advancementPatronage ?? ""
      ),

    relation:
      String(purchase.relation ?? ""),

    cost:
      Number(purchase.cost ?? 0)
  };
}

function hasTalent(
  actor,
  talentKey,
  specialization = "",
  singleSpecialization = false
) {
  const spec =
    normalizeSpecialization(
      specialization
    ).toLowerCase();

  return actor.items.some(item => {
    if (item.type !== "talent") {
      return false;
    }

    if (
      String(item.system.key ?? "") !==
      talentKey
    ) {
      return false;
    }

    if (talentKey === "cannonFodder") {
      return item.system.specialization === specialization;
    }
    if (singleSpecialization) return true;

    const storedSpec = normalizeSpecialization(item.system.specialization);
    const itemSpec = (getExoticGroupSpecialization(talentKey, storedSpec) ?? storedSpec).toLowerCase();

    return itemSpec === spec || (talentKey === "heightenedSenses" && itemSpec === "all" && spec !== "");
  });
}

function getPurchasableTalent(talentKey) {
  const definition = getTalentDefinition(talentKey);
  if (!definition) throw new Error(`DoomBC | Неизвестный Талант: ${talentKey}`);
  if (definition.gmAward) {
    throw new Error(`DoomBC | Талант "${definition.name}" выдаётся ГМ или Элитным Архетипом.`);
  }
  return definition;
}

// Use this talent-aware preview for special prices; generic Tier tables are unchanged.
export function getTalentPurchaseDetails(actor, talentKey, options = {}) {
  validateActor(actor);
  const definition = getPurchasableTalent(talentKey);
  if (!["minionOfChaos", "mastery", "beyondHuman"].includes(definition.key)) {
    return getTalentPrice(actor, definition, options);
  }
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new Error(`DoomBC | Укажите специализацию ${definition.name} в options.specialization.`);
  }
  const { specialization, ...purchaseOptions } = options;
  const spec = validateTalentSpecialization(definition, normalizeSpecialization(specialization));
  return getTalentPrice(actor, definition, purchaseOptions, spec);
}

function getTalentPrice(actor, definition, options, specialization = "") {
  if (!options || typeof options !== "object" || Array.isArray(options) ||
      Object.keys(options).some(key => key !== "hatredScope") ||
      (options.hatredScope !== undefined &&
        (definition.key !== "hatred" || !["broad", "narrow"].includes(options.hatredScope)))) {
    throw new Error("DoomBC | hatredScope: broad или narrow допустим только для Hatred.");
  }
  const tier = definition.key === "minionOfChaos" ? getMinionVariant(specialization).tier
    : definition.key === "hatred" && options.hatredScope === "narrow" ? 1 : definition.tier;
  if (definition.key === "soundConstitution") return getSoundConstitutionDetails(actor);
  if (definition.key === "mastery" && !findTrainedSkill(actor, specialization)) {
    throw new Error("DoomBC | Для Mastery выберите приобретённый Навык.");
  }
  const details = getTalentAdvancementCostDetails(actor, definition, tier, specialization);
  return definition.key === "tolerance" ? { ...details, ...getToleranceLimitDetails(actor) } : details;
}

export function getTalentAdvancementCostDetails(actor, definition, tier, specialization) {
  if (definition.key === "beyondHuman") {
    return getCharacteristicTalentCostDetails(actor, getBeyondHumanCharacteristic(specialization), tier);
  }

  let advancementPatronage = definition.patronage;
  let pricePatronage = advancementPatronage;
  if (definition.key === "mastery") {
    const skill = getSkillByDisplayName(specialization);
    if (!skill) throw new Error("DoomBC | Для Mastery укажите Навык и его специализацию.");
    advancementPatronage = resolveSkillPatronage(skill.key, skill.specialization);
    pricePatronage = getAdvancementPricePatronage(actor, "skill", skill.key, advancementPatronage, skill.specialization);
  }
  if (definition.alwaysAlliedForSpaceMarines) {
    const races = actor.items.filter(item => item.type === "race");
    if (races.length === 1 && getSpaceMarineFlag(races[0]) === true) {
      pricePatronage = "alwaysAllied";
    }
  }
  return {
    ...getAdvancementCostDetails(actor, "talent", tier, pricePatronage, definition.key, specialization),
    advancementPatronage
  };
}

export async function purchaseTalent(actor, talentKey, specialization = "", options = {}) {
  validateActor(actor);
  return withAdvancementUpdate(actor, () => performTalentPurchase(actor, talentKey, specialization, options));
}

async function performTalentPurchase(
  actor,
  talentKey,
  specialization = "",
  options = {}
) {
  validateActor(actor);

  const key =
    String(talentKey ?? "").trim();

  const definition = getPurchasableTalent(key);

  const requestedSpec =
    normalizeSpecialization(
      specialization
    );

  let spec =
    validateTalentSpecialization(
      definition,
      requestedSpec
    );
  if (key === "mastery") {
    spec = findTrainedSkill(actor, spec)?.name ?? spec;
  } else if (definition.requirements?.some(requirement => requirement.type === "psychicPower")) {
    spec = findKnownPsychicPower(actor, spec)?.name ?? spec;
  }

  if (
    !definition.repeatable &&
    hasTalent(
      actor,
      key,
      spec,
      definition.singleSpecialization
    )
  ) {
    throw new Error(
      `DoomBC | Талант "${getTalentDisplayName(
        key,
        spec
      )}" уже приобретён.`
    );
  }

  const prerequisiteResult =
    assertTalentPrerequisites(
      actor,
      key,
      spec
    );

  const minionVariant = key === "minionOfChaos" ? getMinionVariant(spec) : null;
  const requirements = minionVariant?.requirements ?? definition.requirements ?? [];
  const details = getTalentPrice(actor, definition, options, spec);
  const tier = details.level;
  if (key === "hatred" && tier === 1 && definition.specializations.includes(spec)) {
    throw new Error("DoomBC | Для Hatred первого уровня выберите более узкую специализацию.");
  }
  if (["soundConstitution", "tolerance"].includes(key) && details.remaining === 0) {
    throw new Error(`DoomBC | Достигнут лимит ${definition.name}: ${details.purchased}/${details.limit}.`);
  }

  const cost =
    Number(details.cost);

  const available =
    getAvailableExperience(actor);

  if (available < cost) {
    throw new Error(
      `DoomBC | Недостаточно опыта. Нужно ${cost} XP, доступно ${available} XP.`
    );
  }

  const currentSpent =
    Number(
      actor.system.experience.spent ?? 0
    );

  const purchases =
    Array.from(
      actor.system.experience.purchases ??
      []
    ).map(copyPurchase);

  const purchaseKey =
    spec
      ? `${key}:${spec}`
      : key;

  purchases.push({
    type: "talent",
    key: purchaseKey,
    level: tier,
    advancementPatronage:
      details.advancementPatronage,
    relation:
      details.relation,
    cost
  });

  const minionTarget = key === "cannonFodder" ? findOwnedMinion(actor, spec) : null;
  const displayName =
    getTalentDisplayName(
      key,
      minionTarget?.name ?? spec
    );

  const [talent] =
    await actor.createEmbeddedDocuments(
      "Item",
      [
        {
          name:
            displayName,

          type:
            "talent",

          system: {
            key:
              definition.key,

            tier,

            patronage:
              details.advancementPatronage,

            prerequisites:
              minionVariant
                ? prerequisiteResult.requirements.slice(0, requirements.length).map(result => result.label).join(", ")
                : definition.prerequisites,

            requirements,

            specialization:
              spec,

            specializations:
              definition.specializations ?? [],

            repeatable:
              definition.repeatable,

            description:
              definition.description
          }
        }
      ]
    );

  if (!talent) throw new Error("DoomBC | Foundry не создал предмет Таланта.");
  const purchaseIndex = purchases.length - 1;
  const purchaseSaved = () => {
    const saved = actor.system.experience.purchases?.[purchaseIndex];
    return saved?.type === "talent" && saved.key === purchaseKey && saved.level === tier && saved.cost === cost;
  };
  try {
    await actor.update({
      "system.experience.spent": currentSpent + cost,
      "system.experience.purchases": purchases
    });
    if (!purchaseSaved()) throw new Error("DoomBC | Foundry не сохранил покупку Таланта.");
  } catch (error) {
    if (!purchaseSaved()) await actor.deleteEmbeddedDocuments("Item", [talent.id]);
    throw error;
  }

  logger.info(
    `Talent purchased: ${displayName}, ${tier === 0 ? "Особое" : `Tier ${tier}`}, ${details.relation}, ${cost} XP -> ${actor.name}`
  );

  return {
    actor,
    talent,
    key,
    specialization: spec,
    tier,
    patronage:
      details.advancementPatronage,
    relation:
      details.relation,
    cost,
    prerequisites:
      prerequisiteResult,
    availableBefore:
      available,
    availableAfter:
      available - cost
  };
}
