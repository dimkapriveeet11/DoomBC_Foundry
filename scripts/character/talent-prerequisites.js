import { getSpaceMarineFlag } from "./space-marine.js";
import { getCoreSubrace } from "../data/core-subraces.js";
import { getMinionVariant } from "../data/minion-variants.js";
import { getBeyondHumanCharacteristic } from "../data/general-talents.js";
import { getBasePsyRating, getPsyRatingForTalentRequirements, hasBrokenChains, usesDarkArts } from "./psy-rating.js";
import { getUnnaturalWillpowerRating, hasTrait } from "./traits.js";
import { countTalentAdvances } from "./talent-advances.js";
import { findKnownPsychicPower, findTrainedSkill } from "./talent-specializations.js";
import { getTerminatorCharacteristicBonus } from "./elite-equipment.js";
import { getElectroPriestCharacteristicBonus } from "./mechanicum-frames.js";

import {
  getTalentDefinition
} from "../data/talent-catalog.js";

const CHARACTERISTIC_NAMES = {
  weaponSkill: "WS",
  ballisticSkill: "BS",
  strength: "S",
  toughness: "T",
  agility: "A",
  intelligence: "I",
  perception: "P",
  willpower: "W",
  fellowship: "F"
};
const darkArtsExcludedTalents = new Set(["warpSense", "warpWhisper", "aegisOfWill"]);

function validateActor(actor) {
  if (!actor || actor.documentName !== "Actor") {
    throw new Error(
      "DoomBC | checkTalentPrerequisites: Actor не найден."
    );
  }

  if (actor.type !== "character") {
    throw new Error(
      `DoomBC | Actor "${actor.name}" не является character.`
    );
  }
}

export function getCharacteristicValue(
  actor,
  key
) {
  const characteristic =
    actor.system.characteristics?.[key];

  if (!characteristic) {
    return null;
  }

  return (
    Number(characteristic.base ?? 0) +
    Number(characteristic.creation ?? 0) +
    Number(characteristic.shift ?? 0) +
    Number(characteristic.advances ?? 0) +
    Number(characteristic.modifier ?? 0) +
    getTerminatorCharacteristicBonus(actor, key) +
    getElectroPriestCharacteristicBonus(actor, key)
  );
}

export function findSkill(
  actor,
  key,
  specialization = ""
) {
  const wanted =
    String(specialization ?? "")
      .trim()
      .toLowerCase();

  const anySpecialization = wanted === "*";
  let best = null;
  for (const item of actor.items) {
    if (item.type !== "skill") {
      continue;
    }

    if (
      String(item.system.key ?? "") !==
      key
    ) {
      continue;
    }

    const current =
      String(
        item.system.specialization ?? ""
      )
        .trim()
        .toLowerCase();

    const advance = item.system.advance;
    const matches = anySpecialization ? current && current !== "*" && Number.isFinite(advance) : current === wanted;
    if (!matches) continue;

    const bestAdvance = best?.system.advance;
    if (!best || (Number.isFinite(advance) && (!Number.isFinite(bestAdvance) || advance > bestAdvance))) {
      best = item;
    }
  }
  return best;
}

export function findTalent(
  actor,
  key,
  specialization = ""
) {
  const wanted =
    String(specialization ?? "")
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();

  return actor.items.find(item => {
    if (item.type !== "talent") {
      return false;
    }

    if (
      String(item.system.key ?? "") !==
      key
    ) {
      return false;
    }

    const current =
      String(
        item.system.specialization ?? ""
      )
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase();

    if (wanted === "*") return current.length > 0 && current !== "*";
    return current === wanted || (key === "heightenedSenses" && current === "all" && wanted !== "");
  }) ?? null;
}

export function hasSkitariiWarPlate(actor) {
  return actor.items.some(item => {
    if (item.type !== "armor") return false;
    const marked = item.flags?.doombc?.skitariiWarPlate;
    if (typeof marked === "boolean") return marked;
    const name = String(item.name ?? "").trim().replace(/\s+/g, " ").toLowerCase();
    return ["skitarii war plate", "skitarii warplate", "боевые латы скитарии"].includes(name);
  });
}

export { hasTrait };

function checkTalentPurchaseLimit(actor, requirement, limit, missingCharacteristic) {
  const current = countTalentAdvances(actor, requirement.key);
  return { type: requirement.type, key: requirement.key, required: limit, current,
    met: limit !== null && current < limit,
    label: limit === null ? `Требуется ${missingCharacteristic} для расчёта лимита покупок` : `Лимит покупок: ${limit}` };
}

function getOwnedMinions(actor) {
  return actor.items.filter(item => item.type === "talent" && item.system.key === "minionOfChaos");
}

export function findOwnedMinion(actor, itemId) {
  return itemId ? getOwnedMinions(actor).find(item => item.id === itemId) ?? null : null;
}

function checkMinionRoster(actor, variant) {
  if (!variant) {
    return [{
      type: "minionVariant", key: "minionOfChaos", required: true, current: false, met: false,
      label: "Выберите вид и силу миньона"
    }];
  }

  const owned = getOwnedMinions(actor).map(item => getMinionVariant(item.system.specialization));
  const hasLordOfChaos = Boolean(findTalent(actor, "lordOfChaos"));
  const hasValidRoster = owned.every(Boolean);
  const baseLimit = hasValidRoster
    ? Math.min(...[...owned, variant].map(entry =>
        Math.floor((getCharacteristicValue(actor, entry.characteristic) ?? 0) / 10)))
    : null;
  const limit = Number.isFinite(baseLimit)
    ? Math.floor(baseLimit * (hasLordOfChaos ? 1.5 : 1))
    : null;
  const hasSuperior = owned.some(entry => entry?.superior);
  const isMinion = actor.system.isMinion === true;

  return [
    { type: "minionOwner", key: "minionOfChaos", required: true, current: !isMinion, met: !isMinion,
      label: "Миньоны не могут приобретать Minion of Chaos" },
    { type: "minionLimit", key: "minionOfChaos", required: limit, current: owned.length + 1,
      met: limit !== null && owned.length < limit,
      label: limit === null ? "У каждого миньона в свите должен быть указан действительный вариант" : `Лимит миньонов: ${limit}` },
    { type: "superiorMinion", key: "minionOfChaos", required: 1, current: Number(hasSuperior) + Number(variant.superior),
      met: !variant.superior || !hasSuperior, label: "Разрешён только один превосходящий миньон" }
  ];
}

function checkCharacteristicRequirement(
  actor,
  requirement
) {
  const current =
    getCharacteristicValue(
      actor,
      requirement.key
    );

  const required =
    Number(requirement.value ?? 0);

  const name =
    CHARACTERISTIC_NAMES[
      requirement.key
    ] ?? requirement.key;

  return {
    type: "characteristic",
    key: requirement.key,
    required,
    current,

    met:
      current !== null &&
      current >= required,

    label:
      `${name} ${required}`
  };
}

// Only explicit character values are allowed; Infamy points are not Infamy.
function checkResourceRequirement(actor, requirement) {
  const resources = {
    ageYears: { label: "Возраст (лет)", value: Number.isInteger(actor.system.ageYears) ? actor.system.ageYears : null },
    coverUpCells: { label: "Ячейки Cover Up", value: Number.isInteger(actor.system.coverUpCells) ? actor.system.coverUpCells : null },
    infamy: { label: "Inf", value: actor.system.infamy?.value },
    corruption: { label: "Cor", value: actor.system.corruption },
    psyRating: { label: "PR", value: requirement.key === "psyRating" ? getPsyRatingForTalentRequirements(actor) : null }
  };
  const resource = Object.hasOwn(resources, requirement.key)
    ? resources[requirement.key]
    : null;
  const raw = resource?.value;
  const current = typeof raw === "number" && Number.isFinite(raw)
    ? raw
    : null;
  const required = requirement.value;

  return {
    type: "resource",
    key: requirement.key,
    required,
    current,
    met: current !== null && Number.isFinite(required) && current >= required,
    label: `${resource?.label ?? requirement.key} ${required}`
  };
}

function checkSkillRequirement(
  actor,
  requirement
) {
  const skill =
    findSkill(
      actor,
      requirement.key,
      requirement.specialization
    );

  const required =
    Number(requirement.value ?? 0);

  const current =
    skill
      ? Number(
          skill.system.advance ?? 0
        )
      : null;

  const specialization =
    String(
      requirement.specialization ?? ""
    ).trim();

  const label =
    specialization
      ? `${requirement.key} (${specialization === "*" ? "любая" : specialization}) +${required}`
      : `${requirement.key} +${required}`;

  return {
    type: "skill",
    key: requirement.key,
    specialization,
    required,
    current,

    met:
      skill !== null &&
      current >= required,

    label
  };
}

function checkTalentRequirement(
  actor,
  requirement,
  talentSpecialization
) {
  const needsMatchingSpecialization =
    requirement.type === "matchingTalentSpecialization";
  const specialization =
    String(
      (needsMatchingSpecialization ? talentSpecialization : requirement.specialization) ?? ""
    ).trim();
  const canMatch =
    !needsMatchingSpecialization || Boolean(specialization && specialization !== "*");

  let talent = canMatch ? findTalent(actor, requirement.key, specialization) : null;
  if (canMatch && !talent && specialization) {
    if (["weaponTraining", "meleeTraining"].includes(requirement.key)) {
      talent = findTalent(actor, "legionWeaponTraining");
    }
    if (!talent && requirement.key === "meleeTraining") {
      talent = findTalent(actor, "armsMaster");
    }
  }

  const definition =
    getTalentDefinition(
      requirement.key
    );

  const baseName =
    definition?.name ??
    requirement.key;

  const label =
    needsMatchingSpecialization && !canMatch
      ? `${baseName} (та же специализация)`
      : specialization && specialization !== "*"
        ? `${baseName} (${specialization})`
        : baseName;

  return {
    type: requirement.type,
    key: requirement.key,
    specialization,
    required: true,
    current: Boolean(talent),
    met: Boolean(talent),
    label
  };
}

function checkAnyOfRequirement(
  actor,
  requirement,
  talentSpecialization
) {
  const options =
    Array.from(
      requirement.anyOf ?? []
    ).map(
      option =>
        checkRequirement(
          actor,
          option,
          talentSpecialization
        )
    );

  return {
    type: "anyOf",
    key: "",
    required: true,
    current:
      options.some(
        option => option.met
      ),

    met:
      options.some(
        option => option.met
      ),

    options,

    label:
      options
        .map(
          option => option.label
        )
        .join(" ИЛИ ")
  };
}

export function checkRequirement(
  actor,
  requirement,
  talentSpecialization
) {
  switch (requirement.type) {
    case "chosenCharacteristic": {
      const key = getBeyondHumanCharacteristic(talentSpecialization);
      if (key) return checkCharacteristicRequirement(actor, { ...requirement, key });
      return { type: requirement.type, key: "", required: requirement.value, current: null, met: false,
        label: "Выберите Характеристику" };
    }
    case "skitariiWarPlate": {
      const current = hasSkitariiWarPlate(actor);
      return { type: requirement.type, key: requirement.key, required: true, current, met: current,
        label: "Боевые Латы Скитарии" };
    }
    case "mechanicumTalentAccess": {
      const current = hasTrait(actor, "mechanicumImplants", ["mechanicum implants", "импланты механикум"]) ||
        (Boolean(findTalent(actor, "cyberdeacon")) && hasSkitariiWarPlate(actor));
      return { type: requirement.type, key: requirement.key, required: true, current, met: current,
        label: "Mechanicum Implants или Cyberdeacon с Латами Скитарии" };
    }
    case "machineTrait": {
      const current = hasTrait(actor, "machine", ["machine", "машина"]) ||
        Boolean(findTalent(actor, "cyberneticRebirth"));
      return { type: requirement.type, key: requirement.key, required: true, current, met: current, label: "Machine" };
    }
    case "intelligenceTalentLimit": {
      const intelligence = getCharacteristicValue(actor, "intelligence");
      if (!Number.isFinite(intelligence)) return checkTalentPurchaseLimit(actor, requirement, null, "Интеллект");
      const bonus = Math.max(0, Math.floor(intelligence / 10));
      const limits = {
        cyberMantleCalibration: bonus,
        cyberneticExcellence: Math.floor(bonus / 2) + 1,
        fleshIsWeak: Math.ceil(bonus / 2)
      };
      return checkTalentPurchaseLimit(actor, requirement, limits[requirement.key] ?? null, "Интеллект");
    }
    case "rankedMechanicumLore": {
      const purchased = countTalentAdvances(actor, requirement.key);
      if (purchased >= requirement.value) {
        return checkTalentPurchaseLimit(actor, requirement, requirement.value);
      }
      return checkSkillRequirement(actor, {
        type: "skill", key: "forbiddenLore", value: (purchased + 1) * 10, specialization: "Mechanicum"
      });
    }
    case "patronLore": {
      if (actor.system.isChaosAligned !== false) {
        return checkSkillRequirement(actor, requirement);
      }
      const lore = findTrainedSkill(actor, actor.system.divineProtectionLore);
      const key = lore?.item.system.key ?? "";
      const current = ["commonLore", "scholasticLore", "forbiddenLore"].includes(key)
        ? lore.item.system.advance : null;
      return { type: requirement.type, key, required: requirement.value, current,
        met: Number.isFinite(current) && current >= requirement.value,
        label: `${actor.system.divineProtectionLore || "Знание о потустороннем покровителе"} +${requirement.value}` };
    }
    case "willpowerTalentLimit": {
      const willpower = getCharacteristicValue(actor, "willpower");
      const limit = Number.isFinite(willpower) ? Math.max(0, Math.floor(willpower / (10 * requirement.value))) : null;
      return checkTalentPurchaseLimit(actor, requirement, limit, "Воля");
    }
    case "psyRatingLimit": {
      const current = getBasePsyRating(actor);
      const willpower = getCharacteristicValue(actor, "willpower");
      const darkArts = usesDarkArts(actor);
      const corruption = !darkArts && actor.system.isChaosAligned === false ? 0 : (actor.system.corruption ?? 0);
      const corruptionBonus = Number.isFinite(corruption) ? Math.floor(corruption / 10) : null;
      let limit = null;
      if (darkArts) limit = corruptionBonus;
      else if (findTalent(actor, "alpha")) limit = 15;
      else if (Number.isFinite(willpower) && corruptionBonus !== null) {
        const chains = hasBrokenChains(actor) ? getUnnaturalWillpowerRating(actor) : 0;
        limit = Math.floor(willpower / 10) + chains + corruptionBonus;
      }
      return { type: requirement.type, key: "psyRating", required: limit, current,
        met: current !== null && limit !== null && current < limit,
        label: limit === null ? "Требуются значения W и Cor для расчёта лимита PR" : `Лимит PR: ${limit}` };
    }
    case "masteredSkill": {
      const skill = findTrainedSkill(actor, talentSpecialization);
      const current = skill?.item.system.advance ?? null;
      return { type: requirement.type, key: skill?.item.system.key ?? "", required: requirement.value, current,
        met: Number.isFinite(current) && current >= requirement.value,
        label: `${skill?.name ?? "Выбранный Навык"} +${requirement.value}` };
    }
    case "psychicPower": {
      const known = findKnownPsychicPower(actor, talentSpecialization);
      const sustainable = requirement.key === "sustainable";
      const current = Boolean(known && (!sustainable || known.flags?.doombc?.sustainable === true));
      return { type: requirement.type, key: requirement.key, required: true, current, met: current,
        label: sustainable ? "Известная поддерживаемая психосила" : "Известная психосила" };
    }
    case "minionTarget": {
      const current = Boolean(findOwnedMinion(actor, String(talentSpecialization ?? "").trim()));
      return { type: "minionTarget", key: requirement.key, required: true, current, met: current,
        label: "Выберите собственного миньона" };
    }
    case "race": {
      const races = actor.items.filter(item => item.type === "race");
      if (requirement.key === "human") {
        const race = races.length === 1 ? races[0] : null;
        const human = race && getSpaceMarineFlag(race) !== true &&
          (race.system.isHuman ?? ["human", "человек"].includes(String(race.name ?? "").trim().toLowerCase()));
        return { type: "race", key: "human", label: "Человек", required: true, current: human, met: human === true };
      }
      const current = races.length === 1 ? getSpaceMarineFlag(races[0]) : null;
      return { type: "race", key: requirement.key, label: "Космодесантник",
        required: true, current, met: requirement.key === "spaceMarine" && current === true };
    }
    case "subrace": {
      const current = actor.items.some(item => getCoreSubrace(item)?.key === requirement.key);
      return { type: "subrace", key: requirement.key, label: requirement.specialization, required: true, current, met: current };
    }
    case "resource":
      return checkResourceRequirement(actor, requirement);

    case "characteristic":
      return checkCharacteristicRequirement(
        actor,
        requirement
      );

    case "skill":
      return checkSkillRequirement(
        actor,
        requirement
      );

    case "talent":
    case "matchingTalentSpecialization":
      return checkTalentRequirement(
        actor,
        requirement,
        talentSpecialization
      );

    case "anyOf":
      return checkAnyOfRequirement(
        actor,
        requirement,
        talentSpecialization
      );

    default:
      return {
        type:
          String(
            requirement.type ?? ""
          ),

        key:
          String(
            requirement.key ?? ""
          ),

        required:
          requirement.value ?? null,

        current: null,
        met: false,

        label:
          `Неподдерживаемое требование: ${requirement.type}`
      };
  }
}

const minionInfamyExemptions = new Map([
  ["Machine", ["masterOfMachines", ["master of machines", "повелитель машин"]]],
  ["Human", ["serpentsTongue", ["serpent's tongue", "serpent’s tongue", "змеиный язык"]]],
  ["Daemon", ["cultLeader", ["cult leader", "лидер культа"]]]
]);

export function checkTalentPrerequisites(
  actor,
  talentKey,
  specialization = ""
) {
  validateActor(actor);

  const definition =
    getTalentDefinition(talentKey);

  if (!definition) {
    throw new Error(
      `DoomBC | Неизвестный Талант: ${talentKey}`
    );
  }

  const isMinionPurchase = definition.key === "minionOfChaos";
  const variant = isMinionPurchase ? getMinionVariant(specialization) : null;
  const exemption = minionInfamyExemptions.get(variant?.name.split(" (")[0]);
  const skipMinionInfamy = exemption && hasTrait(actor, ...exemption);
  const results =
    Array.from(
      variant?.requirements ?? definition.requirements ?? []
    ).filter(requirement => !(skipMinionInfamy && requirement.type === "resource" && requirement.key === "infamy"))
    .map(
      requirement =>
        checkRequirement(
          actor,
          requirement,
          specialization
        )
    );
  if (isMinionPurchase) {
    results.push(...checkMinionRoster(actor, variant));
  }
  if (darkArtsExcludedTalents.has(definition.key) && usesDarkArts(actor)) {
    results.push({ type: "darkArtsRestriction", key: definition.key, required: false, current: true, met: false,
      label: `${definition.name} недоступен через Dark Arts` });
  }

  const missing =
    results.filter(
      result => !result.met
    );

  return {
    talentKey:
      definition.key,

    talentName:
      definition.name,

    met:
      missing.length === 0,

    requirements:
      results,

    missing
  };
}

export function assertTalentPrerequisites(
  actor,
  talentKey,
  specialization = ""
) {
  const result =
    checkTalentPrerequisites(
      actor,
      talentKey,
      specialization
    );

  if (result.met) {
    return result;
  }

  const missingText =
    result.missing
      .map(
        requirement =>
          requirement.label
      )
      .join(", ");

  throw new Error(
    `DoomBC | Не выполнены требования Таланта "${result.talentName}": ${missingText}.`
  );
}
