import { getEliteArchetypeDefinition } from "../data/elite-archetypes.js";
import { getMasterpieceCyberneticsChoices } from "./masterpiece-cybernetics.js";
import { listPossessedDemons } from "../data/warp-elite-benefits.js";
import { withAdvancementUpdate } from "./advancement-update.js";
import {
  finishEliteBenefits, getCultElitePatronageLock, getEliteBenefitsState, getEliteMechadendriteChoices, getPossessionUpdate,
  markEliteBenefitsApplied, prepareEliteBenefitsUpdate
} from "./elite-archetype-benefits.js";
import { getBasePsyRating } from "./psy-rating.js";
import { getAvailableExperience } from "./purchase-characteristic-advancement.js";
import { getSpaceMarineFlag } from "./space-marine.js";
import { checkRequirement, hasSkitariiWarPlate, hasTrait } from "./talent-prerequisites.js";
import { getVeteranAdaptationChoices } from "./veteran-adaptation.js";

const historyType = "eliteArchetype";
const fixedPrice = "special";
const fatedPrice = "fatedPath";
const incompatibleRank = "DoomBC | У персонажа уже есть несовместимый ранг Механикума.";
const normalize = value => String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase().replace(/ё/g, "е");

function assertCharacter(actor) {
  if (actor?.documentName !== "Actor" || actor.type !== "character") {
    throw new Error("DoomBC | Нужен Actor типа character.");
  }
}

function requireGM() {
  if (globalThis.game?.user && !game.user.isGM) {
    throw new Error("DoomBC | Получение Элитного Архетипа подтверждает ГМ.");
  }
}

function getProfile(key) {
  const definition = getEliteArchetypeDefinition(key);
  if (!definition) throw new Error(`DoomBC | Элитный Архетип «${key}» не найден.`);
  return definition;
}

function getConflictingCult(actor, profile) {
  if (!profile.locksPatronage) return null;
  const lock = getCultElitePatronageLock(actor);
  return lock && lock.patronage !== profile.patronage ? lock : null;
}

function requireCultElitePatronage(actor, profile) {
  if (profile.locksPatronage && actor.system.patronage !== profile.patronage) {
    throw new Error(`DoomBC | «${profile.name}» требует Покровительство ${profile.patronage}.`);
  }
}

function getAcquisitions(actor) {
  const acquired = new Map();
  for (const purchase of actor.system.experience?.purchases ?? []) {
    if (purchase.type === historyType && purchase.key && !acquired.has(purchase.key)) acquired.set(purchase.key, purchase);
  }
  return acquired;
}

function getConflictingRanks(acquired, profile) {
  if (!profile.exclusiveGroup) return [];
  return Array.from(acquired.keys()).filter(key => key !== profile.key &&
    getEliteArchetypeDefinition(key)?.exclusiveGroup === profile.exclusiveGroup);
}

export function listOwnedEliteArchetypes(actor) {
  assertCharacter(actor);
  return Array.from(getAcquisitions(actor).values(), ({ key, level, relation, cost }) => ({
    key, name: getEliteArchetypeDefinition(key)?.name ?? key,
    order: level, fatedPath: relation === fatedPrice, cost
  }));
}

function hasFatedPath(actor, profile) {
  const name = normalize(profile.name);
  const choices = new Set(actor.items.filter(item => item.type === "trait" && item.flags?.doombc?.traitKey === "fatedPath")
    .map(item => normalize(item.flags.doombc.traitSpecialization)).filter(Boolean));
  return choices.size === 1 && choices.has(name);
}

function getAcquisitionPosition(actor, profile, acquired) {
  const previous = Array.from(acquired.values());
  const fatedPurchase = previous.find(purchase => purchase.relation === fatedPrice);
  const fatedPath = fatedPurchase ? fatedPurchase.key === profile.key : hasFatedPath(actor, profile);
  const order = fatedPath ? 0 : previous.filter(purchase => purchase.relation !== fatedPrice).length + 1;
  return { order, fatedPath };
}

function getRacePrice(actor, profile) {
  const races = actor.items.filter(item => item.type === "race");
  const race = races.length === 1 ? races[0] : null;
  const marine = race ? getSpaceMarineFlag(race) ?? (race.system.isHuman === true ? false : null) : null;
  const raceKey = marine === null ? null : marine ? "spaceMarine" : "human";
  const baseXP = typeof profile.xp === "number" ? profile.xp : profile.xp[raceKey] ?? null;
  const label = profile.race === "spaceMarine" ? "Космодесантник" :
    profile.race === "human" ? "Человек или абчеловек" : "Указана раса персонажа";
  const met = Boolean(race && baseXP !== null && (profile.race === "any" || profile.race === raceKey));
  return {
    baseXP,
    requirement: { type: "race", key: profile.race, label, required: profile.race, current: race?.name ?? null, met }
  };
}

function checkEliteRequirement(actor, requirement) {
  const { type, key, value, specialization } = requirement;
  if (type === "trait") {
    const current = hasTrait(actor, key, requirement.names);
    return { type, key, label: requirement.label, required: true, current, met: current };
  }
  if (type === "noMechanicumAugments") {
    const current = hasSkitariiWarPlate(actor) || hasTrait(actor, "mechanicumImplants", ["mechanicum implants", "импланты механикум"]);
    return { type, key, label: "Без Лат Скитарии и Имплантов Механикум", required: false, current, met: !current };
  }
  if (type === "distinctTalents") {
    const talents = new Set(actor.items.filter(item => item.type === "talent" && item.system.key === key)
      .map(item => normalize(item.system.specialization)).filter(name => name && name !== "*"));
    return { type, key, label: requirement.label, required: value, current: talents.size, met: talents.size >= value };
  }
  if (type === "psyRating" || type === "wounds" || type === "spentExperience") {
    const [label, current] = type === "psyRating" ? ["PR", getBasePsyRating(actor)] :
      type === "wounds" ? ["Максимум Ран", actor.system.wounds?.max ?? null] : ["Потраченный XP", actor.system.experience.spent];
    return { type, key, label: `${label} ${value}`, required: value, current, met: Number.isFinite(current) && current >= value };
  }
  const result = checkRequirement(actor, requirement, specialization);
  return type === "psychicPower" ? { ...result, specialization, label: `${result.label} — ${specialization}` } : result;
}

function getPricing(actor, profile, acquired) {
  const purchase = acquired.get(profile.key);
  const { order, fatedPath } = purchase
    ? { order: purchase.level, fatedPath: purchase.relation === fatedPrice }
    : getAcquisitionPosition(actor, profile, acquired);
  const multiplier = fatedPath ? 1 : 2 ** (order - 1);
  const discount = fatedPath ? 1000 : 0;
  const { baseXP, requirement } = getRacePrice(actor, profile);
  const cost = purchase?.cost ?? (baseXP === null ? null : Math.max(0, baseXP * multiplier - discount));
  if (cost !== null && !Number.isSafeInteger(cost)) throw new Error("DoomBC | Стоимость Элитного Архетипа выходит за пределы XP.");
  return { order, multiplier, discount, fatedPath, baseXP, cost, owned: Boolean(purchase), requirement };
}

export function getEliteArchetypePurchaseDetails(actor, key) {
  assertCharacter(actor);
  const step = actor.system.creation?.step;
  if (!["equipment", "complete"].includes(step)) {
    throw new Error("DoomBC | Элитный Архетип доступен после подтверждения стартовых способностей.");
  }
  const profile = getProfile(key);
  const acquired = getAcquisitions(actor);
  const { requirement, ...pricing } = getPricing(actor, profile, acquired);
  const requirements = [requirement];
  if (profile.patronage) {
    const current = actor.system.patronage;
    requirements.push({ type: "patronage", key: profile.patronage, label: `Покровительство ${profile.patronage}`,
      required: profile.patronage, current, met: current === profile.patronage });
  }
  const conflictingCult = getConflictingCult(actor, profile);
  if (conflictingCult) {
    requirements.push({ type: "patronageLock", key: profile.patronage, label: `Покровительство закреплено архетипом «${conflictingCult.name}»`,
      required: profile.patronage, current: conflictingCult.patronage, met: false });
  }
  if (profile.exclusiveGroup) {
    const conflicts = getConflictingRanks(acquired, profile);
    requirements.push({ type: "exclusiveGroup", key: profile.exclusiveGroup, label: "Совместимый ранг Механикума",
      required: [], current: conflicts, met: conflicts.length === 0 });
  }
  requirements.push(...profile.requirements.map(entry => checkEliteRequirement(actor, entry)));
  const availableBefore = getAvailableExperience(actor);
  return {
    key, name: profile.name, page: profile.page, ...pricing, requirements,
    benefits: profile.benefits ?? null, benefitsState: getEliteBenefitsState(actor, key),
    adaptationChoices: profile.benefits?.adaptation ? getVeteranAdaptationChoices(actor) : null,
    possessedDemons: profile.benefits?.possession ? listPossessedDemons() : null,
    possession: profile.benefits?.possession ? structuredClone(actor.flags?.doombc?.possession ?? null) : null,
    mechadendriteChoices: getEliteMechadendriteChoices(profile),
    cyberneticChoices: getMasterpieceCyberneticsChoices(profile),
    corruptionRoll: actor.flags?.doombc?.eliteArchetypeCorruptionRolls?.[key] ?? null,
    gmChecks: profile.gmChecks ?? [],
    requiresFormation: step === "complete" && !pricing.owned && !pricing.fatedPath,
    availableBefore, availableAfter: pricing.cost === null ? null : availableBefore - (pricing.owned ? 0 : pricing.cost)
  };
}

async function saveAcquisition(actor, key, order, fatedPath, cost, benefitsUpdate = {}) {
  const experience = actor.system.experience;
  const spent = experience.spent + cost;
  if (!Number.isSafeInteger(spent) || spent < 0) throw new Error("DoomBC | Некорректная сумма потраченного XP.");
  const purchase = { type: historyType, key, level: order, advancementPatronage: "",
    relation: fatedPath ? fatedPrice : fixedPrice, cost };
  await actor.update({
    "system.experience.spent": spent,
    "system.experience.purchases": [...(experience.purchases ?? []), purchase],
    ...benefitsUpdate
  });
  return purchase;
}

export async function purchaseEliteArchetype(actor, key, options = {}) {
  assertCharacter(actor);
  requireGM();
  return withAdvancementUpdate(actor, async () => {
    const details = getEliteArchetypePurchaseDetails(actor, key);
    if (details.owned) throw new Error(`DoomBC | Элитный Архетип «${details.name}» уже получен.`);
    const failed = details.requirements.filter(requirement => !requirement.met);
    if (failed.length) throw new Error(`DoomBC | Требования Элитного Архетипа: ${failed.map(entry => entry.label).join(", ")}.`);
    if (details.availableAfter < 0) {
      throw new Error(`DoomBC | Недостаточно опыта. Нужно ${details.cost} XP, доступно ${details.availableBefore} XP.`);
    }
    const profile = getProfile(key);
    const updates = await prepareEliteBenefitsUpdate(actor, profile, options);
    const purchase = await saveAcquisition(actor, key, details.order, details.fatedPath, details.cost, updates);
    await finishEliteBenefits(actor, profile);
    return {
      actor, ...details, purchase,
      benefitsState: getEliteBenefitsState(actor, key),
      possession: details.possessedDemons ? structuredClone(actor.flags?.doombc?.possession ?? null) : null,
      corruptionRoll: actor.flags?.doombc?.eliteArchetypeCorruptionRolls?.[key] ?? null
    };
  });
}

export async function registerEliteArchetype(actor, key) {
  assertCharacter(actor);
  requireGM();
  return withAdvancementUpdate(actor, async () => {
    const profile = getProfile(key);
    const acquired = getAcquisitions(actor);
    if (acquired.has(key)) throw new Error(`DoomBC | Элитный Архетип «${profile.name}» уже получен.`);
    const conflict = getConflictingCult(actor, profile);
    if (conflict) throw new Error(`DoomBC | Покровительство закреплено архетипом «${conflict.name}».`);
    if (getConflictingRanks(acquired, profile).length) throw new Error(incompatibleRank);
    requireCultElitePatronage(actor, profile);
    const { order, fatedPath } = getAcquisitionPosition(actor, profile, acquired);
    return saveAcquisition(actor, key, order, fatedPath, 0);
  });
}

export async function setPossessedDemon(actor, demon) {
  assertCharacter(actor);
  requireGM();
  return withAdvancementUpdate(actor, async () => {
    if (!getAcquisitions(actor).has("possessed")) throw new Error("DoomBC | Элитный Архетип «Одержимый» ещё не получен.");
    if (demon === undefined) throw new Error("DoomBC | Выберите допустимого демона Одержимого.");
    await actor.update(getPossessionUpdate(actor, demon));
    return actor;
  });
}

export async function applyEliteArchetypeBenefits(actor, key, options = {}) {
  assertCharacter(actor);
  requireGM();
  return withAdvancementUpdate(actor, async () => {
    const profile = getProfile(key);
    const acquired = getAcquisitions(actor);
    if (!acquired.has(key)) throw new Error(`DoomBC | Элитный Архетип «${profile.name}» ещё не получен.`);
    if (!profile.benefits) throw new Error(`DoomBC | Выдача преимуществ «${profile.name}» пока не автоматизирована.`);
    const state = getEliteBenefitsState(actor, key);
    if (state === "applied") return actor;
    requireCultElitePatronage(actor, profile);
    if (!state && getConflictingRanks(acquired, profile).some(other => getEliteBenefitsState(actor, other))) {
      throw new Error(incompatibleRank);
    }
    if (options.alreadyApplied === true) {
      const selected = actor.flags?.doombc?.eliteArchetypeSelections?.[key];
      const { benefits } = profile;
      const missingConditionalChoices = benefits.conditionalCharacteristics && benefits.characteristicChoices && !selected?.characteristics;
      const changes = {};
      if (missingConditionalChoices) {
        const updates = await prepareEliteBenefitsUpdate(actor, profile, options);
        const selectionPath = `flags.doombc.eliteArchetypeSelections.${key}`;
        changes[selectionPath] = { characteristics: updates[selectionPath].characteristics };
      }
      if (benefits.mechanicumFrame && !actor.flags?.doombc?.mechanicumFrame) {
        changes["flags.doombc.mechanicumFrame"] = benefits.mechanicumFrame;
      }
      if (!state && key === "electroPriest" && options.characteristicsAlreadyAdded === true) {
        for (const [characteristic, bonus] of Object.entries(benefits.characteristics)) {
          changes[`system.characteristics.${characteristic}.modifier`] =
            (actor.system.characteristics[characteristic].modifier ?? 0) - bonus;
        }
      }
      await markEliteBenefitsApplied(actor, key, changes);
      return actor;
    }
    if (state !== "pending") await actor.update(await prepareEliteBenefitsUpdate(actor, profile, options));
    await finishEliteBenefits(actor, profile, options);
    return actor;
  });
}
