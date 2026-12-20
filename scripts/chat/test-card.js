import { DOOMBC } from "../core/config.js";
import { formatBaseDistance } from "../combat/base-distance.js";
import { fireModes } from "../combat/shooting.js";
import { meleeBases } from "../combat/melee.js";
import { getHitLocationLabel, summarizeHitImpacts } from "../combat/hit-locations.js";

const prefix = "DOOMBC.TestCard.";
const text = key => game.i18n.localize(`${prefix}${key}`);
const format = (key, values) => game.i18n.format(`${prefix}${key}`, values);
const metric = (key, value) => ({ label: text(key), value });
const signed = value => value > 0 ? `+${value}` : String(value);

// Keep names literal when Foundry enriches the chat message's text nodes.
const label = value => String(value ?? "").replaceAll("[[", "[\u200B[").replaceAll("@", "@\u200B");

function nameOf(result) {
  return label(result.skillName || DOOMBC.characteristics[result.characteristic] || (result.characteristic === "corruption" ? "Cor" : text("Attempt")));
}

function diceText(result, bias = result.rollBias) {
  return result.rolls?.length === 2 ?
    format(bias === "advantage" ? "AdvantageRolls" : "DisadvantageRolls", {
      first: result.rolls[0], second: result.rolls[1], chosen: result.roll
    }) : result.roll ?? text("NoRoll");
}

function testPart(result) {
  const success = result.successes > 0;
  const status = result.critical === "success" ? "CriticalSuccess" : result.critical === "failure" ? "CriticalFailure" :
    result.roll === null && !success ? "AutomaticFailure" : success ? "Success" : "Failure";
  const breakdown = [];
  if (result.characteristicValue !== undefined) breakdown.push(metric("Characteristic", result.characteristicValue));
  if (result.skill) breakdown.push(metric("Skill", signed(result.skillBonus)));
  if (result.modifiers?.length) breakdown.push(metric("Modifiers", result.modifiers.map(signed).join(", ")));
  if (result.aimBonus) breakdown.push(metric("AimBonus", signed(result.aimBonus)));
  if (result.assistance?.count) breakdown.push(metric("Assistance", signed(result.assistance.targetBonus)));
  if (result.assistantSuccesses > 0) breakdown.push(metric("AssistedSuccesses", signed(result.assistantSuccesses)));
  if (result.unnaturalSuccesses > 0) breakdown.push(metric("Unnatural", signed(result.unnaturalSuccesses)));
  if (result.targetCover) {
    const cover = result.targetCover;
    breakdown.push(metric("TargetCoverArmor", cover.armor));
    if (cover.locations?.length) breakdown.push(metric("TargetCoverLocations", cover.locations.map(location =>
      game.i18n.localize(`DOOMBC.Cover.Location.${location}`)).join(", ")));
    if (Number.isFinite(cover.armorAtLocation)) breakdown.push(metric("TargetCoverAtLocation", cover.armorAtLocation));
  }
  if (Number.isFinite(result.targetDistance)) breakdown.push(metric("TargetDistance", formatBaseDistance(result.targetDistance)));
  if (result.shootingRange) {
    const { band, modifier } = result.shootingRange;
    const name = game.i18n.localize(`DOOMBC.Shooting.RangeBand.${band}`);
    breakdown.push(metric("ShootingRange", `${name} (${modifier === 0 ? "+0" : signed(modifier)})`));
  }
  if (result.rerolledFrom) breakdown.push(metric("RerolledFrom", diceText(result.rerolledFrom, result.rollBias)));
  if (result.grappleRolls?.length > 1) breakdown.push({ label: game.i18n.localize("DOOMBC.Grapple.Rolls"), value: result.grappleRolls.join(", ") });
  return {
    title: nameOf(result), outcome: text(status), tone: success ? "success" : "failure",
    metrics: [metric("Target", result.target), metric("Dice", diceText(result)),
      success ? metric("Successes", result.successes) : metric("Failures", result.failures)],
    breakdown
  };
}

function opposedCard(result, actor, opponent) {
  const attacker = label(actor?.name || text("Attacker"));
  const defender = label(opponent?.name || text("Defender"));
  const psychicFailure = result.resolution === "psychicFailure";
  const sections = [{ name: attacker, ...testPart(result.attacker) }];
  sections.push(result.defender ? { name: defender, ...testPart(result.defender) } : { name: defender, outcome: text("DefenseSkipped") });
  const contest = result.maneuverResult;
  const notes = [];
  if (result.resolution === "unnaturalTie") notes.push(text("UnnaturalTiebreak"));
  if (result.resolution === "target") notes.push(text("TargetTiebreak"));
  if (contest?.won) notes.push(game.i18n.localize(contest.maneuver === "trip" ? "DOOMBC.Maneuver.TripWon" : "DOOMBC.Maneuver.GrappleWon"));
  if (contest?.impact) notes.push(game.i18n.localize("DOOMBC.Maneuver.TripImpact"));
  const title = contest ? game.i18n.localize(`DOOMBC.Maneuver.${contest.maneuver}`) :
    text(result.mode === "vss" ? "SafeOpposed" : "Opposed");
  return {
    kind: "opposed", title: result.psychic ? format("Psychic", { title }) : title,
    outcome: psychicFailure ? text("PsychicFailure") : result.winner ? format("Winner", { name: result.winner === "attacker" ? attacker : defender }) : text("Tie"),
    tone: psychicFailure ? "failure" : "neutral", metrics: psychicFailure ? [] : [metric("Successes", result.successes)],
    note: notes.join(" ") || null, sections
  };
}

function extendedCard(result) {
  const summary = result.pendingCritical ? "PendingCritical" : result.complete ? "Complete" : "InProgress";
  const metrics = [metric("Bank", `${result.bank} / ${result.goal}`)];
  if (result.lastResult?.criticalLoss != null) metrics.push(metric("CriticalLoss", signed(-result.lastResult.criticalLoss)));
  return {
    kind: "extended", title: text("Extended"), name: label(result.key), outcome: text(summary),
    tone: result.pendingCritical ? "failure" : result.complete ? "success" : "neutral", metrics,
    sections: result.lastResult ? [{ ...testPart(result.lastResult), title: text("LastAttempt") }] : []
  };
}

function grappleCard(result, actor, opponent) {
  const action = result.grappleAction;
  const localize = key => game.i18n.localize(`DOOMBC.Grapple.${key}`);
  const base = result.attacker ? opposedCard(result, actor, opponent) :
    result.target === undefined ? { kind: "grapple" } : { kind: "basic", ...testPart(result) };
  const notes = [base.note];
  if (action.hands) notes.push(game.i18n.format("DOOMBC.Grapple.HandsResult", { hands: action.hands }));
  if (action.penalty) notes.push(game.i18n.format("DOOMBC.Grapple.PressureResult", { penalty: action.penalty }));
  if (action.damage) notes.push(game.i18n.format(`DOOMBC.Grapple.${action.id === "lock" ? "LockDamage" : "ThrowDamage"}`, { damage: action.damage }));
  if (action.fatigue) notes.push(localize("Fatigue"));
  if (action.claws) notes.push(localize("Claws"));
  if (action.limit != null) notes.push(game.i18n.format("DOOMBC.Grapple.Distance", { distance: action.limit }));
  if (action.location) notes.push(game.i18n.format("DOOMBC.Grapple.BiteHit", { location: getHitLocationLabel(action.calledLocation ?? action.location) }));
  return { ...base, title: localize(action.id), name: label(opponent?.name),
    outcome: base.outcome ?? localize("Performed"), tone: base.tone ?? "neutral", note: notes.filter(Boolean).join(" ") || null };
}

function damageCard(result) {
  const damageText = key => game.i18n.localize(`DOOMBC.Damage.${key}`);
  const damageFormat = (key, values) => game.i18n.format(`DOOMBC.Damage.${key}`, values);
  const sections = result.hits.map(hit => {
    const location = getHitLocationLabel(hit.impact.calledLocation ?? hit.impact.location);
    const outcome = [];
    if (hit.protection.armorBreached) outcome.push(game.i18n.localize("DOOMBC.Armor.Breached"));
    if (hit.extremeRoll) outcome.push(damageFormat("ExtremeResult", { roll: hit.extremeRoll }));
    if (hit.stunTurns > 0) outcome.push(damageFormat("Stun", { turns: hit.stunTurns }));
    if (hit.concussive != null) outcome.push(damageFormat("ConcussiveHit", { rating: hit.concussive }));
    if (hit.shocking) outcome.push(damageText("Shocking"));
    const dice = hit.dice.map(die => {
      const rolled = `d${die.faces}=${die.rolled}`;
      if (die.discarded) return damageFormat("Discarded", { die: rolled });
      return die.value === die.rolled ? rolled : `${rolled} → ${die.value}`;
    }).join(", ");
    return { name: `${label(hit.name)} · ${location}`, outcome: outcome.join(" "), metrics: [
      ...(dice ? [{ label: damageText("Dice"), value: dice }] : []),
      ...(hit.strength ? [{ label: "S.b", value: signed(hit.strength) }] : []),
      { label: damageText("Raw"), value: hit.raw },
      { label: game.i18n.localize("DOOMBC.Armor.Protection"), value: hit.protection.absorption },
      { label: damageText("WoundDamage"), value: hit.woundDamage }
    ] };
  });
  return { kind: "damage", title: damageText("Title"), tone: "neutral", sections,
    outcome: `${label(result.formula)} · ${result.damageType}${result.area ? ` · ${damageText("Area")}` : ""}` };
}

export function getTestCard(result, { actor, opponent } = {}) {
  if (result?.damageResult) return damageCard(result.damageResult);
  if (result?.grappleAction) return grappleCard(result, actor, opponent);
  if (result?.attacker) return opposedCard(result, actor, opponent);
  if (result && Number.isSafeInteger(result.goal)) return extendedCard(result);
  if (result?.attack?.maneuver === "trip" && result.attack.hit) {
    return {
      kind: "attack", title: game.i18n.localize("DOOMBC.Maneuver.trip"), name: label(result.attack.targetName),
      outcome: game.i18n.localize("DOOMBC.Maneuver.AwaitingContest"), tone: "neutral"
    };
  }
  if (!Number.isSafeInteger(result?.target) || !Number.isSafeInteger(result.successes) || !Number.isSafeInteger(result.failures)) {
    throw new Error("DoomBC | Для карточки нужен результат теста.");
  }
  const part = testPart(result);
  if (result.stanceInspection) {
    return {
      kind: "basic", ...part, title: game.i18n.localize("DOOMBC.Stance.Inspect"),
      note: result.stanceInspection.map(entry => `${label(entry.name)} · ${game.i18n.localize(`DOOMBC.Stance.${entry.stance}`)}`).join(", ") || null
    };
  }
  const components = result.components?.map((component, index) => ({
    name: nameOf(component), target: component.target, limiting: index === result.limitingIndex
  }));
  if (result.evasion) {
    const { type, method, balance, avoided, remaining, grip } = result.evasion;
    const parry = method === "parry";
    const locations = summarizeHitImpacts(result.evasion.remainingImpacts);
    const notes = [];
    if (result.evasion.unarmedRiposte) notes.push(game.i18n.localize("DOOMBC.WeaponType.UnarmedRiposte"));
    else if (avoided && type === "ranged") notes.push(text(parry ? "ParryDeflectedShot" : "DodgeRangedFollowThrough"));
    return {
      kind: parry ? "parry" : "dodge", ...part,
      title: game.i18n.localize(parry ? "DOOMBC.Evasion.ParryTitle" : "DOOMBC.Evasion.Title"),
      ...(components && { components }),
      metrics: [...part.metrics, metric("DodgeAvoided", avoided), metric("DodgeRemaining", remaining)],
      breakdown: parry ? [...part.breakdown, metric("ParryBalance", signed(balance)),
        ...(grip ? [metric("Grip", game.i18n.localize(`DOOMBC.Grip.${grip}`))] : [])] : part.breakdown,
      ...(locations && { locationSummary: game.i18n.format("DOOMBC.HitLocation.Remaining", { locations }) }),
      note: notes.join(" ") || null
    };
  }
  if (result.attack) {
    const { type, targetName, hits, evasionPenalty, shot, inMelee, dodgePenalty, secondaryHits, melee, intoMelee, strayHits,
      freeAttack, vault, charge, maneuver, parryPenalty, stanceEvasion, thrown, impacts, calledLocation } = result.attack;
    const attackName = shot?.mode ? fireModes[shot.mode].label : shot ? (inMelee ? "SingleShotInMelee" : "SingleShot") :
      type === "melee" ? "Melee" : inMelee ? "RangedInMelee" : "Ranged";
    const total = hits + (secondaryHits?.reduce((sum, entry) => sum + entry.hits, 0) ?? 0);
    const metrics = [...part.metrics, metric("AttackHits", total)];
    if (Number.isSafeInteger(shot?.roundsLeft)) metrics.push(metric("ShotRoundsLeft", `${shot.roundsLeft} / ${shot.capacity}`));
    const breakdown = [...part.breakdown];
    const damage = result.attack.damage;
    if (Number.isSafeInteger(damage?.pen)) {
      const pen = damage.razorSharp && result.successes >= 3 ? damage.pen * 2 : damage.pen;
      breakdown.push({ label: game.i18n.localize("DOOMBC.Armor.Pen"), value: pen });
      if (damage.damageType) breakdown.push({ label: game.i18n.localize("DOOMBC.Armor.DamageType"), value: damage.damageType });
    }
    if (shot?.weaponName) breakdown.push(metric("ShotWeapon", label(shot.weaponName)));
    if (shot?.rounds) breakdown.push(metric("BurstRounds", shot.rounds));
    if (melee) {
      if (melee.weaponName) breakdown.push(metric("ShotWeapon", label(melee.weaponName)));
      breakdown.push(metric("MeleeLength", melee.length));
    }
    const grip = melee?.grip ?? thrown?.grip;
    if (grip) breakdown.push(metric("Grip", game.i18n.localize(`DOOMBC.Grip.${grip}`)));
    if (thrown) breakdown.push(metric("ShotWeapon", label(thrown.weaponName)));
    if (intoMelee) breakdown.push(metric("ShotIntoMelee", "-20"));
    if (charge) breakdown.push(metric("ChargeDistance", formatBaseDistance(charge.distance)));
    if (calledLocation) breakdown.push(metric("AttackAimLocation", getHitLocationLabel(calledLocation)));
    if (!impacts?.length && result.attack.location) breakdown.push(metric("AttackLocation", getHitLocationLabel(result.attack.location)));
    if (!impacts?.length && result.attack.shieldCover) breakdown.push(metric("ShieldArmor", result.attack.shieldCover.armor));
    const visited = new Set();
    for (const impact of impacts ?? []) {
      const id = impact.calledLocation ?? impact.location;
      if (visited.has(id)) continue;
      visited.add(id);
      const location = getHitLocationLabel(id);
      if (impact.armorDivisor) breakdown.push({ label: location, value: format("AttackJointArmor", { divisor: impact.armorDivisor }) });
      if (impact.ignoreHelmetArmor) breakdown.push({ label: location, value: text("AttackEyeArmor") });
      if (impact.targetCover?.armorAtLocation) breakdown.push({ label: `${location} · ${text("TargetCoverArmor")}`, value: impact.targetCover.armorAtLocation });
      if (impact.shieldCover?.armor) breakdown.push({ label: `${location} · ${text("ShieldArmor")}`, value: impact.shieldCover.armor });
    }
    if (secondaryHits?.length) {
      for (const entry of secondaryHits) {
        breakdown.push({ label: label(entry.targetName), value: summarizeHitImpacts(entry.impacts) || format("BurstTorsoHits", { hits: entry.hits }) });
      }
    }
    const locations = summarizeHitImpacts(impacts);
    const notes = [];
    if (result.attack.grappleRedirectedFrom) {
      notes.push(game.i18n.format("DOOMBC.Grapple.Redirected", { name: label(result.attack.grappleRedirectedFrom) }));
    }
    if (result.attack.selfHit) {
      const location = game.i18n.localize(`DOOMBC.Cover.Location.${result.attack.selfHit.location}`);
      notes.push(game.i18n.format("DOOMBC.WeaponType.SelfHit", { location }));
      if (result.attack.selfHit.noStrengthBonus) notes.push(game.i18n.localize("DOOMBC.WeaponType.WhipSelfHit"));
    }
    for (const [effect, key] of Object.entries({
      extraDice: "ExtraDamage", optionalSnare: "WhipSnare", canLodge: "HookLodges",
      weaponDamageOnGrapple: "ClawsGrapple", higherTargetToughnessBonus: "BraceDamage"
    })) {
      if (result.attack.damage?.[effect]) notes.push(game.i18n.localize(`DOOMBC.WeaponType.${key}`));
    }
    const criticalPenalty = evasionPenalty - (melee?.chargeEvasionBonus ?? 0) - (stanceEvasion ?? 0);
    if (vault) notes.push(game.i18n.localize("DOOMBC.FreeAttack.VaultResult"));
    if (criticalPenalty) notes.push(format("AttackEvasionPenalty", { penalty: criticalPenalty }));
    if (stanceEvasion) notes.push(format("StanceEvasion", { penalty: signed(stanceEvasion) }));
    if (melee?.chargeEvasionBonus) notes.push(format("ChargeEvasionBonus", { bonus: signed(melee.chargeEvasionBonus) }));
    if (dodgePenalty) notes.push(format(maneuver ? "ManeuverDodge" : "BurstDodgePenalty", { penalty: maneuver ? signed(dodgePenalty) : dodgePenalty }));
    if (parryPenalty) notes.push(format("ManeuverParry", { penalty: signed(parryPenalty) }));
    if (strayHits) notes.push(format("StrayHits", { hits: strayHits }));
    if (maneuver === "saw" || maneuver === "stun" || maneuver === "grapple") {
      notes.push(game.i18n.localize(`DOOMBC.Maneuver.Effect.${maneuver}`));
    }
    const baseTitle = game.i18n.localize(thrown ? "DOOMBC.Grip.Throw" : charge ? "DOOMBC.Attack.Charge" : freeAttack ? "DOOMBC.FreeAttack.Title" :
      melee && melee.base !== "basic" ? `DOOMBC.Melee.${meleeBases[melee.base].label}` : `DOOMBC.Attack.${attackName}`);
    return {
      kind: "attack", ...part,
      title: maneuver ? `${baseTitle} · ${game.i18n.localize(`DOOMBC.Maneuver.${maneuver}`)}` : baseTitle,
      name: label(targetName),
      metrics, breakdown,
      ...(locations && { locationSummary: game.i18n.format("DOOMBC.HitLocation.Impacts", { locations }) }),
      note: notes.join(" ") || null
    };
  }
  if (!components) return { kind: "basic", ...part };
  return {
    kind: "combined", ...part, title: text("Combined"), name: part.title, components
  };
}
