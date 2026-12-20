import { getToughnessBonus, resolveHitProtection } from "./armor.js";
import { updateActionEconomy } from "./action-economy.js";
import { damageTypes, getStrengthBonus, parseDamageFormula } from "./damage-profile.js";
import { getAttackHitResponse, getCurrentAttackHits } from "./evasion.js";
import { readHitImpacts } from "./hit-locations.js";
import { tryPostTestResult } from "../chat/test-chat.js";

function fail(key) {
  throw new Error(game.i18n.localize(`DOOMBC.Damage.${key}`));
}

export function canCauseExtremeDamage(actor) {
  return actor.type !== "npc" || actor.getFlag?.("doombc", "extremeDamage") === true;
}

function getSavedDamage(combatant) {
  const combat = combatant.parent;
  const book = combatant.getFlag("doombc", "actionEconomy")?.damageRolls;
  return book?.round === combat.round && book.activeId === combat.combatant?.id ? book.entries ?? [] : [];
}

function damageImpacts(hits, combat) {
  const impacts = [];
  for (const hit of hits) {
    const target = combat.combatants.get(hit.targetId);
    if (!target?.actor) return null;
    const response = getAttackHitResponse(target, hit.id);
    if (!response) return null;
    if (!response.remaining) continue;
    if (hit.maneuver === "grapple") {
      if (!response.contest) return null;
      if (!response.contest.won || !hit.damage?.weaponDamageOnGrapple) continue;
    }
    const remaining = response.remainingImpacts ?? readHitImpacts(hit).slice(response.avoided);
    if (remaining.length !== response.remaining) return null;
    remaining.forEach((impact, index) => impacts.push({ id: `${hit.id}:${index}`, target, impact, damageMultiplier: hit.damageMultiplier === 2 ? 2 : 1 }));
  }
  return impacts;
}

export function getDamageAttacks(combatant, hits = getCurrentAttackHits(combatant.parent)) {
  if (!combatant.isOwner) return [];
  const saved = getSavedDamage(combatant);
  const byMessage = new Map();
  for (const hit of hits.values()) {
    if (hit.attackerId !== combatant.id || hit.maneuver === "trip") continue;
    const group = byMessage.get(hit.message) ?? [];
    group.push(hit);
    byMessage.set(hit.message, group);
  }
  return [...byMessage].flatMap(([message, group]) => {
    const primary = message.getFlag("doombc", "attackHit");
    if (!group.some(hit => hit.id === primary.id)) return [];
    const impacts = damageImpacts(group, combatant.parent);
    const recorded = saved.find(entry => entry.attackId === primary.id);
    return impacts?.length || recorded ? [{ ...primary, message, impacts, recorded }] : [];
  });
}

async function rollDie(faces) {
  const roll = await new Roll(`1d${faces}`).evaluate();
  return roll.total;
}

// DoomBC Core, pp. 34 and 39. Dice from Accurate cannot cause Extreme Damage.
async function rollWeaponDice(parsed, damage) {
  const faces = [...parsed.faces];
  let flat = parsed.flat + (damage.flatAdjustment ?? 0);
  if (damage.diceAdjustment === -1) {
    if (faces.length > 1) faces.pop();
    else if (faces.length === 1) flat += damage.singleDieAdjustment ?? -4;
  }
  const pool = faces.map(faces => ({ faces, kind: "base" }));
  if (damage.tearing && faces.length) pool.push({ faces: faces[0], kind: "tearing" });
  const extra = parseDamageFormula(damage.extraDice);
  if (extra) {
    flat += extra.flat;
    pool.push(...extra.faces.map(faces => ({ faces, kind: "bonus" })));
  }
  for (let index = 0; index < (damage.accurateDice ?? 0); index++) pool.push({ faces: 10, kind: "accurate" });
  const dice = await Promise.all(pool.map(async die => ({ ...die, rolled: await rollDie(die.faces) })));
  if (damage.tearing && faces.length) {
    const candidates = dice.slice(0, faces.length + 1);
    const lowest = candidates.reduce((best, die, index) => die.rolled < candidates[best].rolled ? index : best, 0);
    dice[lowest].discarded = true;
  }
  for (const die of dice) {
    die.value = die.kind === "base" ? Math.max(die.rolled, Math.min(damage.proven ?? 0, die.faces)) : die.rolled;
  }
  return { dice, flat };
}

function strengthForHit(attack, actor, target, damage) {
  if ((attack.type !== "melee" && attack.strengthBonus == null) || damage.noStrengthBonus || damage.contained) return 0;
  const bonus = attack.strengthBonus ?? getStrengthBonus(actor);
  if (damage.higherTargetToughnessBonus) return Math.max(bonus, getToughnessBonus(target));
  if (damage.bonusHalfStrength) return bonus + Math.ceil(bonus / 2);
  return damage.halfStrengthBonus ? Math.ceil(bonus / 2) : bonus;
}

export async function rollAttackDamage(combatant, attackId, {
  formula, modifier = 0, pen, damageType, extreme = canCauseExtremeDamage(combatant.actor), substitute, chat = true
} = {}) {
  const { result, message } = await updateActionEconomy(combatant, async save => {
    const attack = getDamageAttacks(combatant).find(entry => entry.id === attackId);
    if (!attack) fail("Unavailable");
    if (attack.recorded) return { result: attack.recorded, message: attack.message };
    const profile = attack.damage ?? {};
    const expression = formula ?? profile.formula;
    const parsed = parseDamageFormula(expression);
    const effectivePen = pen ?? profile.pen ?? 0;
    const kind = damageType ?? profile.damageType ?? "I";
    if (!parsed || !Number.isSafeInteger(modifier) || Math.abs(modifier) > 10000 || !Number.isSafeInteger(effectivePen) || effectivePen < 0 ||
        !damageTypes.includes(kind) || typeof extreme !== "boolean") fail("InvalidRoll");
    const rolls = attack.area ? [await rollWeaponDice(parsed, profile)] :
      await Promise.all(attack.impacts.map(() => rollWeaponDice(parsed, profile)));
    const forImpact = index => rolls[attack.area ? 0 : index];
    const successes = attack.maneuver === "grapple" ? 1 : attack.attackSuccesses ?? 0;
    const choices = attack.impacts.flatMap(({ id, target, impact }, hitIndex) => forImpact(hitIndex).dice.flatMap(({ discarded, value }, dieIndex) =>
      discarded ? [] : [{ hitIndex, dieIndex, id, name: target.name || target.actor.name, impact, value }]));
    const chosen = successes > 0 && choices.length ?
      (typeof substitute === "function" ? await substitute({ choices, successes }) : substitute) : null;
    if (chosen != null && !choices.some(choice => choice.hitIndex === chosen.hitIndex && choice.dieIndex === chosen.dieIndex)) fail("InvalidSubstitution");
    const hits = [];
    for (const [index, { id, target, impact, damageMultiplier }] of attack.impacts.entries()) {
      const { dice: original, flat } = forImpact(index);
      const dice = original.map((die, dieIndex) => index === chosen?.hitIndex && dieIndex === chosen.dieIndex ?
        { ...die, value: successes, substituted: true } : die);
      const strength = strengthForHit(attack, combatant.actor, target.actor, profile);
      const raw = damageMultiplier * Math.max(0, dice.reduce((total, die) => total + (die.discarded ? 0 : die.value), flat + strength + modifier));
      const protection = resolveHitProtection(target.actor, impact, { ...profile, damage: raw, pen: effectivePen, damageType: kind,
        successes, type: attack.type, area: attack.area });
      const trigger = extreme && (canCauseExtremeDamage(combatant.actor) || game.user?.isGM) &&
        dice.some(die => !die.discarded && !die.substituted && die.kind !== "accurate" && die.rolled === die.faces);
      const extremeRoll = trigger ? await rollDie(5) : null;
      const unabsorbed = Math.max(trigger ? 1 : 0, protection.unabsorbed);
      // DoomBC Core, pp. 42 and 167. Crushing head hits have at least Concussive (-1).
      const concussive = kind === "I(Cr)" && impact.location === "head" ?
        Math.max(-1, profile.concussive ?? -1) : profile.concussive;
      hits.push({ id, targetId: target.id, ...(target.actor.uuid && { targetActorUuid: target.actor.uuid }),
        name: target.name || target.actor.name, impact, dice, flat, strength, modifier, raw, protection,
        unabsorbed, woundDamage: profile.stunInsteadOfDamage ? 0 : unabsorbed,
        ...(extremeRoll && { extremeRoll }), ...(profile.stunInsteadOfDamage && { stunTurns: Math.ceil(unabsorbed / 2) }),
        ...(Number.isSafeInteger(concussive) && Number.isSafeInteger(10 * concussive) && { concussive }),
        ...(profile.shocking === true && protection.armorBreached && { shocking: true }) });
    }
    const current = getDamageAttacks(combatant).find(entry => entry.id === attackId);
    if (current?.recorded) return { result: current.recorded, message: current.message };
    const signature = entry => JSON.stringify(entry.impacts?.map(({ id, impact, target, damageMultiplier }) => [id, impact, target.id, damageMultiplier]));
    if (current?.message !== attack.message || signature(current) !== signature(attack)) fail("Unavailable");
    const result = { attackId, combatId: attack.combatId, attackerId: attack.attackerId,
      ...(attack.message.id && { sourceMessageId: attack.message.id }), formula: expression, damageType: kind, area: attack.area === true, hits };
    await save({ damageRolls: { round: attack.round, activeId: attack.activeId, entries: [...getSavedDamage(combatant), result] } });
    return { result, message: attack.message };
  });
  if (chat) await tryPostTestResult(combatant.actor, { damageResult: result }, { sourceMessage: message });
  return result;
}
