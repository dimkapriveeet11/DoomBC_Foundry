import { findSkill, getCharacteristicValue } from "../character/talent-prerequisites.js";
import { getUnnaturalCharacteristicRating } from "../character/traits.js";
import { getSkillDefinition, getSkillDisplayName } from "../data/skill-catalog.js";
import {
  getAimBonus, getCurrentMovementAction, getDashCover, getRunAttackModifier, getStandResult, isDisengaging, isProne
} from "../combat/action-economy.js";
import { getTestAssistance } from "./test-assistance.js";
import { getFlightAttackEffect, getFlightState } from "../combat/flight.js";
import { isDeepContactSubject } from "../combat/deep-contact-state.js";
import { formatBaseDistance, getBaseDistance } from "../combat/base-distance.js";
import { getShootingRange } from "../combat/shooting.js";
import { coverLocations, getAttackCover } from "../combat/cover.js";
import { getTightPassage } from "../combat/passages.js";
import { areBasesInContact } from "../combat/base-contact.js";
import { getMeleeStanceDefenseModifiers, getStanceTestModifier } from "../combat/stance-state.js";
import { getStatusTestEffects, getTargetStatusEffects } from "../combat/status-rules.js";
import { getGrapple, getGrapplePressure } from "../combat/grapple-state.js";

// DoomBC Core, pp. 25–26, 56–57.
function prepareBasicTest(actor, {
  characteristic, skill, specialization = "", modifiers = [], assistance, context, attack, combatant,
  advantage = false, disadvantage = false, reroll, requiresSight = false, requiresHearing = false,
  spoken = false, alternateSenses = false, mental = false
} = {}) {
  if (actor?.documentName !== "Actor") throw new Error("DoomBC | Для теста нужен Actor.");
  if (typeof advantage !== "boolean" || typeof disadvantage !== "boolean") {
    throw new Error(game.i18n.localize("DOOMBC.TestCard.RollBiasInvalid"));
  }
  if (reroll !== undefined && reroll !== "failure" && reroll !== "always" && reroll !== "ask") {
    throw new Error(game.i18n.localize("DOOMBC.TestCard.RerollInvalid"));
  }
  if (combatant !== undefined && (combatant?.documentName !== "Combatant" || combatant.actor !== actor)) {
    throw new Error(game.i18n.localize("DOOMBC.TestCard.TestCombatantInvalid"));
  }
  if (attack !== undefined && (attack?.target?.documentName !== "Combatant" ||
      (attack.type !== "ranged" && attack.type !== "melee"))) {
    throw new Error(game.i18n.localize("DOOMBC.TestCard.AttackTargetInvalid"));
  }
  if (attack?.location !== undefined && !coverLocations.includes(attack.location)) {
    throw new Error(game.i18n.localize("DOOMBC.Cover.InvalidLocation"));
  }
  if (attack?.minMeleeRange !== undefined && (attack.type !== "melee" ||
      !Number.isSafeInteger(attack.minMeleeRange) || attack.minMeleeRange < 0)) {
    throw new Error(game.i18n.localize("DOOMBC.Passage.InvalidMeleeRange"));
  }
  if (attack?.trigger !== undefined) {
    if ((attack.trigger !== "leavingMelee" && attack.trigger !== "failedJumpStand") || attack.type !== "melee") {
      throw new Error(game.i18n.localize("DOOMBC.TestCard.AttackTriggerInvalid"));
    }
    if (attack.trigger === "leavingMelee") {
      if (isDeepContactSubject(attack.target.token)) throw new Error(game.i18n.localize("DOOMBC.DeepContact.FreeAttack"));
      if (isDisengaging(attack.target)) throw new Error(game.i18n.localize("DOOMBC.TestCard.DisengageProtects"));
      if (getCurrentMovementAction(attack.target)?.kind === "vault") {
        throw new Error(game.i18n.localize("DOOMBC.TestCard.VaultResolvesFreeAttacks"));
      }
    } else if (!isProne(attack.target.actor) || getStandResult(attack.target)?.phase !== "awaitingAttacks") {
      throw new Error(game.i18n.localize("DOOMBC.TestCard.StandFreeAttackUnavailable"));
    }
  }
  const skillKey = String(skill ?? "").trim();
  const definition = skillKey ? getSkillDefinition(skillKey) : null;
  if (skillKey && !definition?.key) throw new Error(`DoomBC | Неизвестный Навык «${skillKey}».`);

  const spec = String(specialization ?? "").trim();
  if (spec === "*" || Boolean(definition?.group) !== Boolean(spec)) {
    throw new Error("DoomBC | Укажите конкретную специализацию только для группы Навыков.");
  }
  const trainedSkill = definition ? findSkill(actor, skillKey, spec) : null;
  const displayName = definition ? getSkillDisplayName(skillKey, spec) : null;
  if (definition && !trainedSkill && !definition.canUseUntrained) {
    throw new Error(`DoomBC | Навык «${displayName}» требует обучения.`);
  }
  const skillBonus = !definition ? 0 : trainedSkill ? trainedSkill.system.advance : -20;
  if (!Number.isSafeInteger(skillBonus)) throw new Error(`DoomBC | Некорректное продвижение Навыка «${displayName}».`);

  const key = String(characteristic ?? definition?.characteristic ?? "").trim();
  const rawValue = key === "infamy" ? actor.system?.infamy?.value : key === "corruption" ? actor.system?.corruption :
    Object.hasOwn(actor.system?.characteristics ?? {}, key) ? getCharacteristicValue(actor, key) : null;
  if (!Number.isSafeInteger(rawValue)) throw new Error(`DoomBC | Укажите действующую Характеристику${key ? ` «${key}»` : ""}.`);
  const characteristicValue = key === "infamy" ? rawValue : Math.min(rawValue, 100);

  const targetDistance = attack?.type === "ranged" ? attack.distance ?? getBaseDistance(combatant?.token, attack.target.token) : null;
  const shootingRange = attack?.type === "ranged" ? getShootingRange(attack.range, targetDistance, attack) : null;
  if (shootingRange?.band === "outOfRange") {
    throw new Error(game.i18n.format("DOOMBC.Shooting.OutOfRange", {
      distance: formatBaseDistance(targetDistance), maximum: formatBaseDistance(shootingRange.maximum)
    }));
  }

  if (!Array.isArray(modifiers)) throw new Error("DoomBC | Передайте модификаторы массивом целых чисел.");
  const amounts = Array.from(modifiers);
  const status = getStatusTestEffects(actor, key, { requiresSight, requiresHearing, spoken, alternateSenses, mental });
  amounts.push(...status.modifiers);
  const targetStatus = attack && getTargetStatusEffects(attack.target.actor, {
    type: attack.type, inMelee: attack.inMelee, distance: targetDistance
  });
  if (targetStatus?.attackModifier) amounts.push(targetStatus.attackModifier);
  const targetGrapple = attack && getGrapple(attack.target);
  if (targetGrapple && targetGrapple.opponent !== combatant) amounts.push(20);
  if (attack || context === "movement") {
    const pressure = getGrapplePressure(combatant);
    if (pressure) amounts.push(pressure);
  }
  const stanceModifier = getStanceTestModifier(combatant, key, skillKey, context);
  if (stanceModifier) amounts.push(stanceModifier);
  if (attack?.type === "melee") amounts.push(...getMeleeStanceDefenseModifiers(attack.target));
  if (combatant?.token) {
    const movementTest = !attack && (skillKey === "dodge" || context === "movement");
    const longWeapon = attack?.type === "melee" && attack.minMeleeRange !== undefined;
    const passage = movementTest || longWeapon ? getTightPassage(combatant.token) : null;
    if (movementTest && passage?.testPenalty) amounts.push(-passage.testPenalty);
    if (longWeapon && passage?.meleeThreshold && attack.minMeleeRange > passage.meleeThreshold &&
        areBasesInContact(combatant.token, attack.target.token)) {
      amounts.push(-5 * (attack.minMeleeRange - passage.meleeThreshold));
    }
  }
  const runModifier = attack ? getRunAttackModifier(attack.target, attack.type) : 0;
  if (runModifier) amounts.push(runModifier);
  if (attack) {
    const effect = getFlightAttackEffect(combatant, attack.target, attack.type);
    if (effect.error) throw new Error(game.i18n.localize(`DOOMBC.TestCard.${effect.error}`));
    if (effect.modifier) amounts.push(effect.modifier);
  }
  if (attack && isProne(attack.target.actor)) amounts.push(attack.type === "ranged" ? -20 : 20);
  if (isProne(actor)) {
    if (key === "weaponSkill" || skillKey === "dodge") amounts.push(-20);
    if (skillKey === "stealth") amounts.push(20);
  }
  let target = characteristicValue + skillBonus;
  for (const modifier of amounts) {
    if (!Number.isSafeInteger(modifier)) throw new Error("DoomBC | Модификаторы должны быть целыми числами.");
    target += modifier;
    if (!Number.isSafeInteger(target)) throw new Error("DoomBC | Предел теста выходит за допустимые числовые границы.");
  }
  const help = getTestAssistance(actor, { skill: skillKey, specialization: spec, context: attack ? "attack" : context, assistance });
  target += help?.targetBonus ?? 0;
  const aimBonus = attack?.useAim === true ? attack.aimBonus ?? getAimBonus(combatant) : 0;
  target += aimBonus + (shootingRange?.modifier ?? 0);
  if (status.automaticFailure) target = 0;
  if (!Number.isSafeInteger(target)) throw new Error("DoomBC | Предел теста выходит за допустимые числовые границы.");

  const unnaturalTrait = `unnatural${key[0].toUpperCase()}${key.slice(1)}`;
  const targetCover = attack?.type === "ranged" ? getAttackCover(attack.target, combatant?.token, { location: attack.location }) : null;
  const canRerollFromCoverDash = !attack && combatant && (context === "evasion" || context === "suppression" ||
    skillKey === "dodge" || skillKey === "parry") && getDashCover(combatant);
  return {
    characteristic: key, characteristicValue, skill: skillKey || null, skillName: displayName, specialization: spec,
    trained: definition ? Boolean(trainedSkill) : null, skillBonus, modifiers: amounts, target,
    ...(status.criticalFailure && { criticalFailure: status.criticalFailure }),
    ...(targetStatus?.automatic && !status.automaticFailure && { automaticHit: true, damageMultiplier: targetStatus.damageMultiplier }),
    unnaturalRating: getUnnaturalCharacteristicRating(actor, unnaturalTrait), ...(help && { assistance: help }),
    ...(aimBonus && { aimBonus }),
    ...(advantage !== disadvantage && { rollBias: advantage ? "advantage" : "disadvantage" }),
    ...(targetCover && { targetCover }),
    ...(targetDistance !== null && { targetDistance }),
    ...(shootingRange && { shootingRange }),
    ...(canRerollFromCoverDash && { canRerollFromCoverDash: true, ...(reroll && { reroll }) })
  };
}

// DoomBC Core, p. 25. On equal limits, the first listed component supplies the characteristic.
export function getCombinedLimits(components) {
  const limitingIndex = components.reduce((lowest, part, index) => part.target < components[lowest].target ? index : lowest, 0);
  return { components, limitingIndex, target: components[limitingIndex].target };
}

export function getBasicTestDetails(actor, options = {}) {
  const test = prepareBasicTest(actor, options);
  if ((test.skill !== "acrobatics" && test.skill !== "dodge") || getFlightState(options.combatant).band === "ground") return test;

  // DoomBC Core, p. 30. Aerial Acrobatics and Dodge are combined with Operate (Aeronautica).
  const pilot = prepareBasicTest(actor, {
    skill: "operateAeronautica", modifiers: test.modifiers, context: options.context, assistance: options.assistance,
    advantage: options.advantage, disadvantage: options.disadvantage
  });
  const combined = getCombinedLimits([test, pilot]);
  return { ...test, ...combined.components[combined.limitingIndex], ...combined };
}

export function resolveD100Test(target, roll, { unnaturalRating = 0, assistantCount = 0, criticalFailure = 96 } = {}) {
  if (!Number.isSafeInteger(target)) throw new Error("DoomBC | Предел теста должен быть целым числом.");
  if (!Number.isSafeInteger(unnaturalRating) || unnaturalRating < 0) {
    throw new Error("DoomBC | Рейтинг Сверхъестественной Характеристики должен быть неотрицательным целым числом.");
  }
  if (!Number.isSafeInteger(assistantCount) || assistantCount < 0) {
    throw new Error("DoomBC | Число ассистентов должно быть неотрицательным целым числом.");
  }
  if (!Number.isInteger(criticalFailure) || criticalFailure <= 5 || criticalFailure > 100) throw new Error("DoomBC | Некорректный порог критического провала.");
  if (target <= 0) {
    return { target, roll: null, automatic: true, success: false, critical: null, successes: 0, failures: 1, unnaturalRating,
      unnaturalSuccesses: 0, ...(assistantCount && { assistantCount, assistantSuccesses: 0 }) };
  }
  if (!Number.isSafeInteger(roll) || roll < 1 || roll > 100) throw new Error("DoomBC | Бросок d100 должен дать целое число от 1 до 100.");

  const critical = roll <= 5 ? "success" : roll >= criticalFailure ? "failure" : null;
  const success = critical === null ? roll <= target : critical === "success";
  const margin = success ? target - roll : roll - target;
  const degrees = 1 + Math.floor(Math.max(0, margin) / 10);
  const unnaturalSuccesses = success ? Math.floor(unnaturalRating / 2) : 0;
  const assistantSuccesses = success ? assistantCount : 0;
  const successes = success ? degrees + unnaturalSuccesses + assistantSuccesses : 0;
  if (!Number.isSafeInteger(successes)) throw new Error("DoomBC | Число Успехов выходит за допустимые числовые границы.");
  return {
    target, roll, automatic: false, success, critical, successes,
    failures: success ? 0 : degrees, unnaturalRating, unnaturalSuccesses, ...(assistantCount && { assistantCount, assistantSuccesses })
  };
}

async function rollOnce(details) {
  if (details.automaticHit) return { target: details.target, roll: null, automatic: true, success: true, critical: null,
    successes: 1, failures: 0, unnaturalRating: details.unnaturalRating, unnaturalSuccesses: 0 };
  let roll;
  let rolls;
  if (details.target > 0) {
    roll = (await new Roll("1d100").evaluate()).total;
    if (details.rollBias) {
      const second = (await new Roll("1d100").evaluate()).total;
      rolls = [roll, second];
      roll = details.rollBias === "advantage" ? Math.min(...rolls) : Math.max(...rolls);
    }
  }
  const result = resolveD100Test(details.target, roll, {
    unnaturalRating: details.unnaturalRating, assistantCount: details.assistance?.count, criticalFailure: details.criticalFailure
  });
  return { ...result, ...(rolls && { rolls }) };
}

export async function rollPreparedBasicTest(details) {
  const result = await rollOnce(details);
  if (result.automatic || !details.canRerollFromCoverDash) return { ...details, ...result };

  let reroll = details.reroll === "always" || (details.reroll === "failure" && !result.success);
  if (details.reroll === "ask") {
    reroll = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("DOOMBC.TestCard.RerollTitle") },
      content: `<p>${game.i18n.format("DOOMBC.TestCard.RerollPrompt", result)}</p>`,
      modal: true
    });
  }
  if (!reroll) return { ...details, ...result };

  const { roll, rolls } = result;
  return { ...details, ...await rollOnce(details), rerolledFrom: { roll, ...(rolls && { rolls }) } };
}

export async function rollBasicTest(actor, options) {
  return rollPreparedBasicTest(getBasicTestDetails(actor, options));
}
