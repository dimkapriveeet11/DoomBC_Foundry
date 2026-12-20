import { getCoreStartingAbilities } from "../data/core-starting-abilities.js";
import { getCoreArchetype } from "../data/core-character-profiles.js";
import { getActorCoreSubrace, removesSubraceTrait } from "../data/core-subraces.js";
import { getMinionVariant, MINION_VARIANTS } from "../data/minion-variants.js";
import { numenEliteArchetypes, numenGifts, numenMutations } from "../data/numen-choices.js";
import { getSkillDefinition, getSkillDisplayName, resolveSkillPatronage } from "../data/skill-catalog.js";
import { getTalentDefinition, getTalentDisplayName, TALENTS } from "../data/talent-catalog.js";
import { validateTalentSpecialization } from "./purchase-talent.js";

const originTypes = ["race", "subrace", "archetype"];
const confirming = new WeakSet();
const normalize = value => String(value ?? "").trim().replace(/\s+/g, " ");
const identity = ({ type, key, specialization }) =>
  JSON.stringify([type, normalize(key).toLowerCase(), normalize(specialization).toLowerCase()]);

function assertCharacter(actor) {
  if (actor?.documentName !== "Actor" || actor.type !== "character") {
    throw new Error("DoomBC | Нужен Actor типа character.");
  }
}

export function getStartingAbilities(actor) {
  assertCharacter(actor);
  const plan = actor.system.creation?.startingAbilityPlan;
  if (plan != null) return { grants: Array.from(plan, grant => ({ ...grant })), choices: [] };
  const origins = actor.items.filter(item => originTypes.includes(item.type));
  const races = origins.filter(item => item.type === "race");
  if (races.length !== 1) throw new Error("DoomBC | Для стартовых способностей требуется ровно одна раса.");
  const { grants, choices } = getCoreStartingAbilities(races[0]);
  const archetype = getCoreArchetype(origins.find(item => item.type === "archetype"));
  const subrace = getActorCoreSubrace(actor);
  const startingGrants = [...grants, ...origins.flatMap(origin => Array.from(origin.system.startingAbilities ?? []))]
    .filter(grant => grant.type !== "trait" || !removesSubraceTrait(subrace, grant.key, grant.specialization))
    .map(grant => ({ ...grant }));
  const startingChoices = structuredClone(choices);
  for (const { addToRace, ...choice } of archetype?.choices ?? []) {
    const raceChoice = addToRace && startingChoices.find(candidate => candidate.key === choice.key);
    if (raceChoice) {
      raceChoice.count += choice.count;
      continue;
    }
    if (choice.talentTier) choice.talentOptions = startingTalentOptions(choice.talentTier, startingGrants);
    if (choice.key === "divinelyGifted") {
      const patronage = actor.system.patronage;
      choice.mutations = numenMutations.map(mutation => ({ ...mutation }));
      choice.gifts = Object.hasOwn(numenGifts, patronage) ? [...numenGifts[patronage]] : [];
    }
    if (choice.key === "fatedPath") choice.options = [...numenEliteArchetypes];
    startingChoices.push(choice);
  }
  return {
    grants: startingGrants,
    choices: startingChoices
  };
}

function startingTalentOptions(tier, grants) {
  const alreadyGranted = new Set(grants.filter(grant => grant.type === "talent").map(identity));
  return Object.values(TALENTS).flatMap(({ key, name, tier: regularTier, specializations = [], customSpecialization,
    gmAward, repeatable }) => {
    if (gmAward || (key !== "minionOfChaos" && regularTier !== tier)) return [];
    const options = key === "minionOfChaos" ? MINION_VARIANTS.filter(variant => variant.tier === tier)
      .map(variant => variant.name) : specializations;
    const available = options.filter(specialization => repeatable || !alreadyGranted.has(identity({
      type: "talent", key, specialization
    })));
    if (!repeatable && !customSpecialization && !available.length &&
        (options.length || alreadyGranted.has(identity({ type: "talent", key })))) return [];
    return [{ key, name, specializations: available, customSpecialization: Boolean(customSpecialization) }];
  });
}

function resolveTalentChoices(choice, selection, grants) {
  const { count, talentTier, talentOptions } = choice;
  if (!Array.isArray(selection) || selection.length !== count) {
    throw new Error(`DoomBC | Выберите ${count} стартовых талантов уровня ${talentTier}.`);
  }
  const occupied = new Set(grants.filter(grant => grant.type === "talent").map(identity));
  return Array.from(selection, entry => {
    const key = typeof entry === "string" ? normalize(entry) : normalize(entry?.key);
    const specialization = typeof entry?.specialization === "string" ? normalize(entry.specialization) : "";
    const definition = getTalentDefinition(key);
    if (!definition || !talentOptions.some(option => option.key === key) ||
        (key === "minionOfChaos" && getMinionVariant(specialization)?.tier !== talentTier)) {
      throw new Error(`DoomBC | «${key}» недоступен для выбора стартовых талантов уровня ${talentTier}.`);
    }
    const grant = normalizeGrant({ type: "talent", key, specialization });
    const id = identity(grant);
    if (!definition.repeatable && occupied.has(id)) {
      throw new Error(`DoomBC | Талант «${definition.name}» с этой специализацией уже выбран.`);
    }
    occupied.add(id);
    return grant;
  });
}

const foldName = name => normalize(name).toLowerCase().replace(/ё/g, "е");
const findNamedChoice = (options, selection) => typeof selection === "string" ?
  options.find(option => foldName(option) === foldName(selection)) : undefined;

function resolveDivineGift(choice, selection) {
  if (selection === undefined) return [];
  const submutation = typeof selection?.submutation === "string" ? normalize(selection.submutation) : "";
  if (selection?.type === "gift") {
    const name = findNamedChoice(choice.gifts, selection.name);
    if (!name || selection.submutation !== undefined) throw new Error("DoomBC | Выберите Дар своего Покровителя.");
    return [{ type: "trait", key: "divinelyGiftedGift", name, specialization: name }];
  }
  const mutation = choice.mutations.find(candidate => foldName(candidate.name) === foldName(selection?.name));
  if (selection?.type !== "mutation" || !mutation) {
    throw new Error("DoomBC | Выберите доступную мутацию для Divinely Gifted.");
  }
  if (Boolean(submutation) !== mutation.requiresSubmutation || submutation === "*") {
    throw new Error("DoomBC | Укажите субмутацию, если она предусмотрена выбранной мутацией.");
  }
  const { name } = mutation;
  return [{ type: "trait", key: "divinelyGiftedMutation", name: submutation ? `${name} (${submutation})` : name,
    specialization: name }];
}

function resolveChoices(choices, selections, grants) {
  if (!selections || typeof selections !== "object" || Array.isArray(selections) ||
      Object.keys(selections).some(key => !choices.some(choice => choice.key === key))) {
    throw new Error("DoomBC | Передайте только доступные выборы стартовых способностей.");
  }
  const resolved = [];
  for (const choice of choices) {
    resolved.push(...resolveChoice(choice, selections[choice.key], [...grants, ...resolved]));
  }
  return resolved;
}

function resolveChoice(choice, selection, grants) {
  const { key, label, count, options, excluded = [], type = "skill", grantsByOption, infamyBudget, costs } = choice;
  if (infamyBudget !== undefined) return resolveCoverUpCells(selection, infamyBudget, costs);
  if (choice.talentTier) return resolveTalentChoices(choice, selection, grants);
  if (key === "divinelyGifted") return resolveDivineGift(choice, selection);
  if (key === "fatedPath") {
    const name = findNamedChoice(options, selection);
    if (!name) throw new Error("DoomBC | Выберите Элитный Архетип для Fated Path.");
    return [{ type: "trait", key, name: `Fated Path (${name})`, specialization: name }];
  }
  const values = Array.isArray(selection) ? selection : [selection];
  const normalized = Array.from(values, value => {
    if (typeof value === "string") return normalize(value);
    return typeof value?.option === "string" ? normalize(value.option) : "";
  });
  const folded = normalized.map(value => value.toLowerCase());
  if (values.length !== count || folded.some(value => !value || value === "*") || new Set(folded).size !== count) {
    if (grantsByOption && count === 1) throw new Error(`DoomBC | Укажите вариант «${label}».`);
    if (grantsByOption) throw new Error(`DoomBC | Выберите ${count} разных вариантов «${label}».`);
    throw new Error(`DoomBC | Выберите ${count} разных специализаций ${label}.`);
  }
  return normalized.map((name, index) => {
    const option = options?.find(value => value.toLowerCase() === folded[index]);
    if ((options && !option) || excluded.some(value => value.toLowerCase() === folded[index])) {
      throw new Error(`DoomBC | «${name}» недоступно для стартового выбора ${label}.`);
    }
    const grant = grantsByOption?.[option] ?? { type, key, specialization: option ?? name, value: choice.value };
    const value = values[index];
    if (grant.chooseSpecialization) {
      return { ...grant, specialization: typeof value?.specialization === "string" ? value.specialization : "" };
    }
    if (typeof value !== "string") throw new Error(`DoomBC | Укажите «${label}» строкой.`);
    return grant;
  });
}

function resolveCoverUpCells(selection, budget, costs) {
  if (!Array.isArray(selection) || Array.from(selection).some(cell =>
    typeof cell?.name !== "string" || !normalize(cell.name) || !costs.includes(cell.infamy))) {
    throw new Error("DoomBC | Укажите название и стоимость от 1 до 4 Inf для каждой ячейки Cover Up.");
  }
  if (new Set(selection.map(cell => normalize(cell.name).toLowerCase())).size !== selection.length) {
    throw new Error("DoomBC | Укажите разные названия ячеек Cover Up.");
  }
  if (selection.reduce((total, cell) => total + cell.infamy, 0) !== budget) {
    throw new Error(`DoomBC | Суммарная стоимость стартовых ячеек Cover Up должна быть ${budget} Inf.`);
  }
  return selection.map(({ name, infamy }) => ({
    type: "trait", key: "coverUpCell", name: `Cover Up: ${normalize(name)}`, specialization: name, value: infamy
  }));
}

function normalizeGrant(raw) {
  const { type, value = 0, count = 1, additive = false } = raw;
  const key = normalize(raw.key);
  const name = normalize(raw.name);
  let specialization = normalize(raw.specialization);
  if (!key || !Number.isInteger(value) || !Number.isInteger(count) || count < 1) {
    throw new Error("DoomBC | Некорректная запись стартовой способности.");
  }
  if (additive && (type !== "trait" || !specialization || value < 1)) {
    throw new Error("DoomBC | Для прибавки к рейтингу трейта укажите источник и положительный рейтинг.");
  }
  if (type === "skill") {
    const skill = getSkillDefinition(key);
    if (!skill || count !== 1 || ![0, 10, 20, 30].includes(value) ||
        Boolean(specialization) !== skill.group || specialization === "*") {
      throw new Error(`DoomBC | Некорректный стартовый Навык «${key} ${specialization}».`);
    }
  } else if (type === "talent") {
    const talent = getTalentDefinition(key);
    if (!talent || (!talent.repeatable && count !== 1)) {
      throw new Error(`DoomBC | Некорректный стартовый Талант «${key}».`);
    }
    specialization = validateTalentSpecialization(talent, specialization, { grant: true });
    if (talent.gmAward && !talent.tiers.includes(value)) {
      throw new Error(`DoomBC | Для стартового Таланта «${talent.name}» укажите его уровень в value.`);
    }
  } else if (type !== "trait" || count !== 1) {
    throw new Error(`DoomBC | Некорректная стартовая способность «${key}».`);
  }
  return { type, key, name, specialization, value, count, additive };
}

function makePlan(grants) {
  const plan = new Map();
  for (const raw of grants) {
    const grant = normalizeGrant(raw);
    const id = identity(grant);
    const previous = plan.get(id);
    if (previous && grant.type === "talent" && getTalentDefinition(grant.key).repeatable) {
      previous.count += grant.count;
    } else if (!previous || grant.value > previous.value) {
      plan.set(id, grant);
    }
  }
  return Array.from(plan.values());
}

function traitName(grant) {
  const name = grant.name || grant.key;
  return grant.value === 0 ? name : `${name} (${grant.additive ? "+" : ""}${grant.value})`;
}

function makeItem(grant) {
  const { type, key, specialization, value } = grant;
  if (type === "skill") {
    const definition = getSkillDefinition(key);
    return { type, name: getSkillDisplayName(key, specialization), system: {
      key, specialization, advance: value, characteristic: definition.characteristic,
      patronage: resolveSkillPatronage(key, specialization), group: definition.group,
      canUseUntrained: definition.canUseUntrained
    }};
  }
  if (type === "talent") {
    const definition = getTalentDefinition(key);
    const minion = key === "minionOfChaos" ? getMinionVariant(specialization) : null;
    return { type, name: getTalentDisplayName(key, specialization), system: {
      key, specialization, tier: minion?.tier ?? (definition.gmAward ? value : definition.tier),
      patronage: definition.patronage ?? "", prerequisites: definition.prerequisites ?? "",
      requirements: minion?.requirements ?? definition.requirements ?? [],
      specializations: definition.specializations ?? [], repeatable: definition.repeatable ?? false,
      description: definition.description ?? ""
    }};
  }
  return { type, name: traitName(grant), flags: {
    doombc: { traitKey: key, traitSpecialization: specialization, traitRating: value, ...(grant.additive && { traitAdditive: true }) }
  }};
}

function matchingItems(actor, grant) {
  const grantId = identity(grant);
  if (grant.type !== "trait") {
    return actor.items.filter(item => item.type === grant.type && identity({
      type: item.type, key: item.system.key, specialization: item.system.specialization
    }) === grantId);
  }
  return actor.items.filter(item => {
    if (item.type !== "trait") return false;
    const flags = item.flags?.doombc;
    const key = flags?.traitKey || item.system?.key;
    if (key) {
      const specialization = flags?.traitSpecialization ?? item.system?.specialization;
      return identity({ type: item.type, key, specialization }) === grantId;
    }
    return !grant.specialization && normalize(item.name).replace(/\s*\(-?\d+\)$/, "").toLowerCase() ===
      (grant.name || grant.key).toLowerCase();
  });
}

function prepareItems(actor, plan) {
  const create = [];
  const update = [];
  for (const grant of plan) {
    const items = matchingItems(actor, grant);
    if (items.length < grant.count) {
      for (let index = items.length; index < grant.count; index++) create.push(makeItem(grant));
    } else if (grant.type === "skill" && Number(items[0].system.advance ?? 0) < grant.value) {
      update.push({ _id: items[0].id, "system.advance": grant.value });
    } else if (grant.type === "trait") {
      const item = items[0];
      const ratingInName = /\(([+-]?\d+)\)$/.exec(normalize(item.name))?.[1];
      const rating = Number(item.flags?.doombc?.traitRating ?? item.system?.rating ?? ratingInName ?? 0);
      if (rating < grant.value) update.push({
        _id: item.id, name: traitName(grant), "flags.doombc.traitKey": grant.key,
        "flags.doombc.traitSpecialization": grant.specialization, "flags.doombc.traitRating": grant.value,
        ...(grant.additive && { "flags.doombc.traitAdditive": true })
      });
    }
  }
  return { create, update };
}

async function applyAbilityPlan(actor, plan, subrace) {
  const { create, update } = prepareItems(actor, plan);
  if (update.length) await actor.updateEmbeddedDocuments("Item", update);
  if (create.length) await actor.createEmbeddedDocuments("Item", create);
  if (subrace?.removedTraits) {
    const obsolete = actor.items.filter(item => item.type === "trait" && removesSubraceTrait(subrace,
      item.flags?.doombc?.traitKey ?? item.system?.key, item.flags?.doombc?.traitSpecialization ?? item.system?.specialization));
    if (obsolete.length) await actor.deleteEmbeddedDocuments("Item", obsolete.map(item => item.id));
  }
}

export async function applyAbilityGrants(actor, grants, subrace) {
  await applyAbilityPlan(actor, makePlan(grants), subrace);
}

export async function confirmStartingAbilities(actor, selections) {
  assertCharacter(actor);
  const creation = actor.system.creation;
  if (creation?.completed?.abilities) return actor;
  if (creation?.step !== "abilities" || !creation.completed?.patronage) {
    throw new Error("DoomBC | Стартовые способности выбираются после подтверждения Покровительства.");
  }
  if (confirming.has(actor)) throw new Error("DoomBC | Дождитесь подтверждения стартовых способностей.");

  confirming.add(actor);
  try {
    const storedPlan = creation.startingAbilityPlan ?? null;
    let plan = storedPlan;
    if (plan === null) {
      const { grants, choices } = getStartingAbilities(actor);
      plan = makePlan([...grants, ...resolveChoices(choices, selections ?? {}, grants)]);
    }
    // Keep the accepted selection before creating Items so retries can only complete the same grants.
    if (storedPlan === null) await actor.update({ "system.creation.startingAbilityPlan": plan });
    const subrace = getActorCoreSubrace(actor);
    await applyAbilityPlan(actor, plan, subrace);
    const coverUpCells = plan.filter(grant => grant.type === "trait" && grant.key === "coverUpCell").length;
    await actor.update({
      "system.creation.completed.abilities": true, "system.creation.step": "equipment",
      ...(coverUpCells && { "system.coverUpCells": (actor.system.coverUpCells ?? 0) + coverUpCells })
    });
    return actor;
  } finally {
    confirming.delete(actor);
  }
}
