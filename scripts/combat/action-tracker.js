import {
  canSpendDelayedAction, canStartDelay, combatActionLimits, combatActionTypes, getActionEconomy, getActionSpendError, getAimBonus,
  getCurrentMovementAction, getDashCover,
  getDelayedAction, getMeleeGuard, getSimultaneousAction, getStandResult, getTerrainRisk, getTraversalResult, getTurnActionUsage, getVaultResults,
  isDisengaging, isProne, isRunning, spendAction,
  spendDelayedAction, startDelay
} from "./action-economy.js";
import {
  advanceOngoingAction, canAdvanceOngoingAction, canStartOngoingAction, getOngoingAction,
  interruptOngoingAction, ongoingActionKinds, recordOngoingActionTest, startOngoingAction
} from "./ongoing-actions.js";
import {
  advanceSimultaneousAction, canFinishSimultaneousResponse, getSimultaneousActionOrder,
  isSimultaneousActionPending, startSimultaneousAction
} from "./simultaneous-actions.js";
import {
  finishJumpRunUp, finishMovementAction, getChargeAttackTargets, getMovementAction, getMovementAltitudeTransitions, getMovementDetails,
  getMovementRange, minimumChargeDistance, movementActions, skipFullMoveFollowUp, spendFullMoveFollowUp, startAltitudeChange, startMovementAction
} from "./movement.js";
import { getVaultOpponents } from "./vault.js";
import { dropProne, finishJumpStand, jumpStand, standUp } from "./posture.js";
import { getCoverAt, getCoveredLocations } from "./cover.js";
import { traversalVariants } from "./traversal.js";
import { DOOMBC } from "../core/config.js";
import { getFlightState } from "./flight.js";
import { getBaseContacts } from "./base-contact.js";
import { deepContactKinds, getDeepContact, isDeepContactSubject } from "./deep-contact-state.js";
import { getTightPassage } from "./passages.js";
import { getDifficultTerrainAt } from "./difficult-terrain.js";
import {
  getBasicAttackError, getBasicAttackTargets, resumeStanceAttack, rollBasicAttack, rollChargeAttack, rollFreeAttack, rollMeleeAttack, rollReverseThrow, rollShot
} from "./attack.js";
import { declineFreeAttack, getFreeAttackOpportunities, getFreeAttackWeapons, hasUnresolvedStandAttacks } from "./free-attacks.js";
import { fireModes, getShootingDetails, getShootingWeapon, getShootingWeapons, setShootingProfile } from "./shooting.js";
import { getEffectiveMeleeProfile, getMeleeOpponents, getMeleeProfile, getMeleeWeapons, getWeaponGrip, isMeleeArmed, meleeBases, setMeleeArmed, setMeleeProfile } from "./melee.js";
import { meleeGrips } from "./grip-rules.js";
import { getMeleeManeuverError, meleeManeuvers, meleeWeaponTypes } from "./melee-maneuvers.js";
import { getDefensiveReaction, getStance, getStanceWeapons, meleeStances, canUseFootStance } from "./stance-state.js";
import { changeStance, getStanceChangeError, getStanceInspectionError, inspectStances } from "./stances.js";
import { cancelStanceAttack, getStanceAttackWindow, stanceAttackIsWaiting } from "./stance-reactions.js";
import { getUnarmedProfile, hasMeleeTraining, meleeVariants, unarmedProfiles } from "./weapon-types.js";
import { getHitLocationLabel, selectiveModifiers, summarizeHitImpacts } from "./hit-locations.js";
import { openArmorProfile, openHitProtection, readWeaponDamageFields, renderWeaponPenetration } from "./armor-dialogs.js";
import { getDamageAttacks } from "./damage.js";
import { openDamageRoll } from "./damage-dialogs.js";
import { openWounds, woundTrackerLabel } from "./wounds-ui.js";
import { getStatusLabel, openCombatStatuses } from "./status-ui.js";
import { getBleedingTreatmentTargets } from "./bleeding-treatment.js";
import { openBleedingTreatment } from "./bleeding-ui.js";
import { finishCombatFirstAid, getFirstAidTargets } from "./healing-treatment.js";
import { openHealing } from "./healing-ui.js";
import { shieldLocations } from "./shields.js";
import { canBraceWeapon, getWeaponBrace, setWeaponBrace } from "./weapon-brace.js";
import { getGrapple, getGrappleArms, getGrappleDragAllowed, getGrappleFreeHands, getGrapplePressure } from "./grapple-state.js";
import { getGrappleActionOptions, rollGrappleAction } from "./grapple.js";
import { aimBonuses, fullAim, getFullAimError, getHalfAimError, halfAim } from "./aim.js";
import {
  acceptHit, getCurrentAttackHits, getDodgeError, getIncomingHits, getParryError, getWeaponTrips, parryBalanceModifiers,
  rollDodge, rollMeleeContest, rollParry, rollWeaponTrip
} from "./evasion.js";

const prefix = "DOOMBC.CombatActions";
const controls = { half: "Half", full: "Full", reaction: "Reaction" };
const actionKinds = { free: "CostFree", half: "CostHalf", full: "CostFull", reaction: "CostReaction" };
const delayedKinds = { free: "DelayFree", half: "DelayHalf" };

async function openActionDialog(combatant, { delayed, followUpId } = {}) {
  const combat = combatant.parent;
  const round = combat.round;
  const activeId = combat.combatant?.id;
  const record = delayed ? "DelayUse" : followUpId ? "MovementFollowUpUse" : "Record";
  const allowedKinds = followUpId ? { half: "DelayHalf" } : delayed ? delayedKinds : actionKinds;
  const kinds = Object.entries(allowedKinds)
    .filter(([kind]) => delayed || followUpId || !getActionSpendError(combatant, kind))
    .map(([kind, label]) => ({ kind, label: game.i18n.localize(`${prefix}.${label}`) }));
  if (!kinds.length) return;
  const multiTurn = !delayed && !followUpId && canStartOngoingAction(combatant);
  if (multiTurn) {
    for (const [kind, label] of Object.entries(ongoingActionKinds)) {
      kinds.push({ kind, label: game.i18n.localize(`${prefix}.${label}`) });
    }
  }

  const types = Object.entries(combatActionTypes)
    .filter(([type]) => type !== "reaction")
    .filter(([type]) => (!followUpId && delayed?.attackAllowed !== false) || type !== "attack")
    .map(([type, label]) => ({ type, label: game.i18n.localize(`${prefix}.Type.${label}`) }));
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/action-dialog.hbs", {
    kinds, types, multiTurn, movementFollowUp: Boolean(followUpId)
  });
  const action = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize(`${prefix}.${record}`) },
    position: { width: 390 },
    modal: true,
    content,
    render: (_event, dialog) => {
      const fields = dialog.element.querySelector(".doombc-multi-turn-fields");
      if (!fields) return;
      const kind = fields.form.elements.kind;
      const update = () => {
        fields.hidden = fields.disabled = !Object.hasOwn(ongoingActionKinds, kind.value);
        const long = fields.querySelector("[data-doombc-long-fields]");
        const extended = fields.querySelector("[data-doombc-extended-fields]");
        long.hidden = long.disabled = kind.value !== "long";
        extended.hidden = extended.disabled = kind.value !== "extended";
        dialog.setPosition({ height: "auto" });
      };
      kind.addEventListener("change", update);
      update();
    },
    buttons: [
      {
        action: "record",
        label: game.i18n.localize(`${prefix}.${record}`),
        default: true,
        callback: (_event, button) => {
          const data = new FormData(button.form);
          return {
            kind: data.get("kind"), types: data.getAll("types"), name: data.get("actionName"),
            turns: Number(data.get("turns")), requiresTest: data.has("requiresTest"),
            testEvery: Number(data.get("testEvery"))
          };
        }
      },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (!action || action === "cancel") return;
  if (combat.round !== round || combat.combatant?.id !== activeId) {
    throw new Error(game.i18n.localize(`${prefix}.TurnChanged`));
  }
  if (delayed) await spendDelayedAction(combatant, action.kind, { types: action.types });
  else if (followUpId) await spendFullMoveFollowUp(combatant, followUpId, { types: action.types });
  else if (Object.hasOwn(ongoingActionKinds, action.kind)) await startOngoingAction(combatant, action);
  else await spendAction(combatant, action.kind, { types: action.types });
}

function bindTrackerClick(button, action, isDisabled = () => false) {
  button.disabled = isDisabled();
  button.addEventListener("click", async event => {
    event.stopPropagation();
    button.disabled = true;
    try {
      await action();
    } catch (error) {
      ui.notifications.warn(error.message);
    } finally {
      button.disabled = isDisabled();
    }
  });
}

async function chooseAvoidedImpacts({ impacts, count }) {
  if (new Set(impacts.map(impact => impact.calledLocation ?? impact.location)).size < 2) return null;
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/evasion-locations.hbs", {
    count, impacts: impacts.map((impact, index) => ({ index, selected: index < count,
      label: getHitLocationLabel(impact.calledLocation ?? impact.location) }))
  });
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize("DOOMBC.HitLocation.EvasionTitle") }, position: { width: 360 }, modal: true, content,
    render: (_event, dialog) => {
      const inputs = dialog.element.querySelectorAll('input[name="avoidedImpact"]');
      const confirm = dialog.element.querySelector('[data-action="confirm"]');
      const update = () => { confirm.disabled = Array.from(inputs).filter(input => input.checked).length !== count; };
      for (const input of inputs) input.addEventListener("change", update);
      update();
    },
    buttons: [{ action: "confirm", label: game.i18n.localize("DOOMBC.HitLocation.Confirm"), default: true,
      callback: (_event, button) => new FormData(button.form).getAll("avoidedImpact").map(Number) }]
  });
  return Array.isArray(choice) ? choice : null;
}

async function openParryDialog(combatant, hit) {
  const signed = value => value >= 0 ? `+${value}` : String(value);
  const balances = Object.entries(parryBalanceModifiers)
    .map(([balance, modifier]) => ({
      balance: Number(balance),
      blocked: modifier === null,
      label: `${balance} · ${modifier === null ? game.i18n.localize("DOOMBC.Evasion.BalanceBlocked") : signed(modifier)}`
    }))
    .sort((first, second) => first.balance - second.balance);
  const weapons = getMeleeWeapons(combatant.actor).flatMap(weapon => {
    const profile = getEffectiveMeleeProfile(combatant, weapon);
    return weapon.isOwner && profile.ready ? [{ id: weapon.id, name: weapon.name, balance: profile.balance, blocked: profile.balance === -2 }] : [];
  });
  weapons.push({ id: "unarmed:fist", name: game.i18n.localize("DOOMBC.WeaponType.Unarmed.fist"), balance: -1 });
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/parry-dialog.hbs", { balances, weapons });
  const options = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize("DOOMBC.Evasion.ParryTitle") }, position: { width: 390 }, modal: true, content,
    render: (_event, dialog) => {
      const { parryWeapon, balance } = dialog.element.querySelector("[name=balance]").form.elements;
      if (!parryWeapon) return;
      const update = () => {
        const profile = weapons.find(item => item.id === parryWeapon.value);
        balance.disabled = profile?.balance != null;
        if (balance.disabled) balance.value = String(profile.balance);
      };
      parryWeapon.addEventListener("change", update);
      update();
    },
    buttons: [
      {
        action: "parry", label: game.i18n.localize("DOOMBC.Evasion.RollParry"), default: true,
        callback: (_event, button) => {
          const data = new FormData(button.form);
          const modifier = Number(data.get("modifier"));
          return {
            weaponId: data.get("parryWeapon"),
            balance: data.get("balance") ? Number(data.get("balance")) : NaN,
            modifiers: modifier === 0 ? [] : [modifier]
          };
        }
      },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (options && options !== "cancel") await rollParry(combatant, hit.id, { ...options, avoidImpacts: chooseAvoidedImpacts });
}

function addIncomingHits(panel, combatant, attacks) {
  for (const hit of getIncomingHits(combatant, attacks)) {
    const attacker = combatant.parent.combatants.get(hit.attackerId);
    const name = attacker?.visible ? attacker.name || attacker.actor?.name : game.i18n.localize("DOOMBC.Evasion.UnknownAttacker");
    const section = document.createElement("div");
    section.className = "doombc-combat-action-usage";
    section.dataset.doombcIncomingHit = hit.id;
    section.dataset.outcome = hit.response?.outcome ?? "pending";
    const status = document.createElement("span");
    const trip = hit.maneuver === "trip";
    const contest = hit.response?.contest;
    const awaitingContest = trip ? !hit.response : hit.maneuver === "grapple" && hit.response?.remaining > 0 && !contest;
    if (contest) status.textContent = game.i18n.localize(contest.won ?
      (trip ? "DOOMBC.Maneuver.TripWon" : "DOOMBC.Maneuver.GrappleWon") : "DOOMBC.Maneuver.ContestResisted");
    else if (awaitingContest) status.textContent = game.i18n.format("DOOMBC.Maneuver.ContestIncoming", {
      name, maneuver: game.i18n.localize(`DOOMBC.Maneuver.${hit.maneuver}`)
    });
    else {
      const outcome = hit.response?.method === "parry" && hit.response.outcome === "failed" ? "parryFailed" : section.dataset.outcome;
      status.textContent = game.i18n.format(`DOOMBC.Evasion.${outcome}`, { name, hits: hit.hits, remaining: hit.response?.remaining });
    }
    section.append(status);
    const surviving = hit.response?.remainingImpacts ?? hit.impacts.slice(hit.response?.avoided ?? 0);
    const locations = summarizeHitImpacts(surviving);
    if (locations) {
      const label = document.createElement("span");
      label.dataset.doombcHitLocations = "";
      label.textContent = game.i18n.format(hit.response ? "DOOMBC.HitLocation.Remaining" : "DOOMBC.HitLocation.Impacts", { locations });
      section.append(" ", label);
    }
    if (awaitingContest) {
      const buttons = document.createElement("div");
      buttons.className = "doombc-combat-action-buttons";
      for (const skill of trip ? ["athletics", "acrobatics"] : ["athletics"]) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.doombcMeleeContest = skill;
        button.textContent = game.i18n.localize(`DOOMBC.Maneuver.Contest.${skill}`);
        bindTrackerClick(button, () => rollMeleeContest(combatant, hit.id, { skill }), () => !combatant.actor?.isOwner);
        buttons.append(button);
      }
      section.append(buttons);
    } else if (!hit.response) {
      const buttons = document.createElement("div");
      buttons.className = "doombc-combat-action-buttons";
      const dodge = document.createElement("button");
      dodge.type = "button";
      dodge.dataset.doombcDodge = "";
      dodge.textContent = game.i18n.localize("DOOMBC.Evasion.Dodge");
      bindTrackerClick(dodge, () => rollDodge(combatant, hit.id, { avoidImpacts: chooseAvoidedImpacts }), () => {
        const error = getDodgeError(combatant, hit);
        dodge.title = error ? game.i18n.localize(`${prefix}.${error}`) : dodge.textContent;
        return Boolean(error);
      });
      buttons.append(dodge);
      if (getParryError(combatant, hit)?.key !== "ParryMeleeOnly") {
        const parry = document.createElement("button");
        parry.type = "button";
        parry.dataset.doombcParry = "";
        parry.textContent = game.i18n.localize("DOOMBC.Evasion.Parry");
        bindTrackerClick(parry, () => openParryDialog(combatant, hit), () => {
          const error = getParryError(combatant, hit);
          parry.title = error ? game.i18n.format(`${prefix}.${error.key}`, error.values ?? {}) : parry.textContent;
          return Boolean(error);
        });
        buttons.append(parry);
      }
      const accept = document.createElement("button");
      accept.type = "button";
      accept.dataset.doombcAcceptHit = "";
      accept.textContent = game.i18n.localize("DOOMBC.Evasion.Accept");
      bindTrackerClick(accept, () => acceptHit(combatant, hit.id));
      buttons.append(accept);
      section.append(buttons);
    }
    if (!trip && (hit.response?.remaining ?? hit.hits) > 0) {
      const protection = document.createElement("button");
      protection.type = "button";
      protection.dataset.doombcHitProtection = hit.id;
      protection.textContent = game.i18n.localize("DOOMBC.Armor.Protection");
      bindTrackerClick(protection, () => openHitProtection(combatant, hit, surviving));
      section.append(" ", protection);
    }
    panel.append(section);
  }
}

async function openShootingProfile(weapon) {
  if (!weapon?.isOwner) throw new Error(game.i18n.localize("DOOMBC.Shooting.WeaponUnavailable"));
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/doombc/templates/combat/shooting-profile.hbs", { ...getShootingDetails(weapon),
      penetrationFields: await renderWeaponPenetration(weapon, "shooting") }
  );
  const options = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.format("DOOMBC.Shooting.ProfileTitle", { name: weapon.name }) },
    position: { width: 390 }, modal: true, content,
    buttons: [
      {
        action: "save", label: game.i18n.localize("Save"), default: true,
        callback: (_event, button) => {
          const data = new FormData(button.form);
          return {
            singleFire: data.has("singleFire"), loadedRounds: Number(data.get("loadedRounds")), pistol: data.has("pistol"),
            range: data.get("range") ? Number(data.get("range")) : null,
            shortRate: Number(data.get("shortRate")), longRate: Number(data.get("longRate")), damage: readWeaponDamageFields(data)
          };
        }
      },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (options && options !== "cancel") await setShootingProfile(weapon, options);
}

async function allocateBurst({ hits, targets }) {
  const choices = targets.map(target => ({ id: target.id, name: target.name || target.actor.name }));
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/doombc/templates/combat/burst-allocation.hbs", { targets: choices, maximum: Math.floor(hits / 2) }
  );
  const allocation = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize("DOOMBC.Shooting.AllocateBurst") },
    position: { width: 390 }, modal: true, content,
    render: (_event, dialog) => {
      const inputs = Array.from(dialog.element.querySelectorAll("[data-doombc-burst-target]"));
      const summary = dialog.element.querySelector("[data-doombc-primary-hits]");
      const update = () => {
        const counts = inputs.map(input => input.valueAsNumber || 0);
        const remaining = hits - counts.reduce((total, count) => total + count, 0);
        const valid = remaining >= 1 && counts.every(count => count <= remaining);
        inputs[0].setCustomValidity(valid ? "" : game.i18n.localize(`${prefix}.BurstAllocationInvalid`));
        summary.textContent = game.i18n.format("DOOMBC.Shooting.PrimaryHits", { hits: Math.max(0, remaining) });
      };
      for (const input of inputs) input.addEventListener("input", update);
      update();
    },
    buttons: [
      {
        action: "apply", label: game.i18n.localize("DOOMBC.Shooting.ApplyAllocation"), default: true,
        callback: (_event, button) => Object.fromEntries(choices.map(({ id }) => [id, button.form.elements.namedItem(id).valueAsNumber]))
      },
      { action: "primary", label: game.i18n.localize("DOOMBC.Shooting.AllPrimary"), type: "button" }
    ]
  });
  return allocation && typeof allocation === "object" ? allocation : null;
}

async function openMeleeProfile(weapon) {
  if (!weapon?.isOwner) throw new Error(game.i18n.localize("DOOMBC.Melee.WeaponUnavailable"));
  const profile = getMeleeProfile(weapon);
  const types = meleeWeaponTypes.map(id => ({
    id, label: game.i18n.localize(`DOOMBC.Melee.WeaponType.${id}`), selected: profile.type === id
  }));
  const balances = [-2, -1, 0, 1, 2].map(value => ({ value, selected: value === profile.balance }));
  const grips = meleeGrips.map(id => ({ id, label: game.i18n.localize(`DOOMBC.Grip.${id}`),
    primary: id === profile.grips[0], alternative: profile.grips.slice(1).includes(id) }));
  const maces = getMeleeWeapons(weapon.actor).flatMap(item => {
    const candidate = getMeleeProfile(item);
    return candidate.type === "mace" && candidate.grips[0] === "oneHand" ? [{ id: item.id, name: item.name, selected: item.id === profile.mordhauProfileId }] : [];
  });
  const sources = getMeleeWeapons(weapon.actor).filter(item => item !== weapon && !getMeleeProfile(item).sourceWeaponId)
    .map(item => ({ id: item.id, name: item.name, selected: item.id === profile.sourceWeaponId }));
  const shieldParts = shieldLocations.map(id => ({
    id, label: game.i18n.localize(`DOOMBC.WeaponType.ShieldPart.${id}`),
    ordinary: profile.shield?.protection.includes(id), defensive: profile.shield?.defensive.includes(id)
  }));
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/doombc/templates/combat/melee-profile.hbs", { ...profile, types, balances, grips, maces, sources, shieldParts,
      shieldRight: profile.shield?.side !== "left", penetrationFields: await renderWeaponPenetration(weapon, "meleeProfile") }
  );
  const options = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.format("DOOMBC.Melee.ProfileTitle", { name: weapon.name }) },
    position: { width: 390 }, modal: true, content,
    render: (_event, dialog) => {
      const primary = dialog.element.querySelector("[name=primaryGrip]");
      const alternatives = [...primary.form.querySelectorAll("[name=alternativeGrip]")];
      const { weaponType, variant } = primary.form.elements;
      const shield = primary.form.querySelector("[data-doombc-shield]");
      const update = () => {
        for (const input of alternatives) input.disabled = input.value === primary.value;
        primary.required = alternatives.some(input => input.checked && !input.disabled);
        const selected = variant.value || profile.variant;
        const choices = meleeVariants[weaponType.value] ?? [];
        variant.replaceChildren(new Option(game.i18n.localize("DOOMBC.Melee.WeaponType.Unspecified"), ""),
          ...choices.map(id => new Option(game.i18n.localize(`DOOMBC.WeaponType.Variant.${id}`), id, false, selected === id)));
        variant.closest(".form-group").hidden = variant.disabled = !choices.length;
        shield.hidden = shield.disabled = weaponType.value !== "shield";
      };
      primary.addEventListener("change", update);
      weaponType.addEventListener("change", update);
      for (const input of alternatives) input.addEventListener("change", update);
      update();
    },
    buttons: [
      {
        action: "save", label: game.i18n.localize("Save"), default: true,
        callback: (_event, button) => {
          const data = new FormData(button.form);
          return {
            minRange: Number(data.get("minRange")), maxRange: Number(data.get("maxRange")), ready: data.has("ready"),
            type: data.get("weaponType") || null, tearing: data.has("tearing"), powerField: data.has("powerField"),
            balance: data.get("balance") ? Number(data.get("balance")) : null,
            grips: Array.from(new Set([data.get("primaryGrip"), ...data.getAll("alternativeGrip")].filter(Boolean))),
            mordhauProfileId: data.get("mordhauProfile") || null, sourceWeaponId: data.get("sourceWeapon") || null,
            variant: data.get("variant") || null, grappleOnly: data.has("grappleOnly"),
            damage: readWeaponDamageFields(data),
            shield: data.get("weaponType") === "shield" ? { armor: Number(data.get("shieldArmor")), side: data.get("shieldSide"),
              primitive: data.has("shieldPrimitive"), protection: data.getAll("shieldProtection"), defensive: data.getAll("shieldDefensive") } : null
          };
        }
      },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (options && options !== "cancel") await setMeleeProfile(weapon, options);
}

function maneuverOptions() {
  return Object.keys(meleeManeuvers).map(id => ({ id, label: game.i18n.localize(`DOOMBC.Maneuver.${id}`) }));
}

function updateManeuverOptions(select, base, profile, ordinaryOnly = false) {
  for (const option of select.options) {
    option.disabled = ordinaryOnly ? option.value !== "ordinary" : Boolean(getMeleeManeuverError(option.value, base, profile));
  }
  if (select.selectedOptions[0]?.disabled) select.value = "ordinary";
}

function selectiveLocations() {
  return Object.entries(selectiveModifiers).map(([id, modifier]) => ({ id, label: `${getHitLocationLabel(id)} (${modifier})` }));
}

function updateMeleeTypeFields(form, profile, melee = true, selectable = melee) {
  const { location, maneuver, rapierPrecision, targetAgainstWall } = form.elements;
  const called = selectable && !profile.damage?.imprecise && !["sweep", "stun", "trip"].includes(maneuver.value);
  location.closest(".form-group").hidden = location.disabled = !called;
  if (!called) location.value = "";
  rapierPrecision.closest(".form-group").hidden = rapierPrecision.disabled =
    !(called && profile.variant === "rapier" && maneuver.value === "lunge" && location.value);
  targetAgainstWall.closest(".form-group").hidden = targetAgainstWall.disabled = !melee || !["axe", "hammer"].includes(profile.type);
}

async function openAttackDialog(combatant, delayed) {
  const combat = combatant.parent;
  const round = combat.round;
  const activeId = combat.combatant?.id;
  const available = getBasicAttackTargets(combatant);
  const targeted = available.filter(target => game.user.targets.has(target.token?.object));
  const selected = targeted.length === 1 ? targeted[0] : null;
  const targets = available.map(target => ({ id: target.id, name: target.name || target.actor.name, selected: target === selected }));
  const weapons = getShootingWeapons(combatant.actor).map(weapon => {
    const { usesAmmo, capacity, loadedRounds, singleFire, range, shortRate, longRate } = getShootingDetails(weapon);
    let label = weapon.name;
    if (usesAmmo) label = game.i18n.format("DOOMBC.Shooting.WeaponWithRounds", { name: label, rounds: loadedRounds, capacity });
    if (shortRate || longRate || !singleFire) {
      label = `${label} · RoF ${singleFire ? "S" : "–"}/${shortRate || "–"}/${longRate || "–"}`;
    }
    if (range != null) label = game.i18n.format("DOOMBC.Shooting.WeaponWithRange", { name: label, range });
    return { id: weapon.id, label, range };
  });
  const title = game.i18n.localize(delayed ? "DOOMBC.Attack.Delayed" : "DOOMBC.Attack.Basic");
  const modes = Object.entries(fireModes).map(([id, mode]) => ({ id, label: game.i18n.localize(`DOOMBC.Attack.${mode.label}`) }));
  const bases = Object.entries(meleeBases).filter(([, base]) => !delayed || base.cost === "half")
    .map(([id, base]) => ({ id, label: game.i18n.localize(`DOOMBC.Melee.${id === "basic" ? "Basic" : base.label}`) }));
  const meleeWeapons = getMeleeWeapons(combatant.actor).map(weapon => {
    const profile = getEffectiveMeleeProfile(combatant, weapon);
    const { ready, minRange, maxRange } = profile;
    const range = minRange === maxRange ? minRange : `${minRange}–${maxRange}`;
    const key = ready ? "WeaponWithLength" : "WeaponStowed";
    return { id: weapon.id, profile, trained: hasMeleeTraining(combatant.actor, getMeleeProfile(weapon).type),
      label: game.i18n.format(`DOOMBC.Melee.${key}`, { name: weapon.name, range }) };
  });
  const unarmed = Object.keys(unarmedProfiles).map(id => ({
    id: `unarmed:${id}`, label: game.i18n.localize(`DOOMBC.WeaponType.Unarmed.${id}`),
    profile: getUnarmedProfile(combatant.actor, id), trained: true
  }));
  const thrownWeapons = meleeWeapons.filter(item => item.profile.ready && item.profile.grip === "reverse");
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/attack-dialog.hbs", {
    targets, weapons, fireModes: modes, gm: game.user.isGM, meleeBases: bases, meleeWeapons: [...meleeWeapons, ...unarmed],
    thrownWeapons, maneuvers: maneuverOptions(), locations: selectiveLocations()
  });
  const options = await foundry.applications.api.DialogV2.wait({
    window: { title }, position: { width: 390 }, modal: true, content,
    render: (_event, dialog) => {
      const fieldset = dialog.element.querySelector("[data-doombc-shooting]");
      const distances = dialog.element.querySelector("[data-doombc-ranged-distance]");
      const manualRange = distances.querySelector("[data-doombc-manual-range]");
      const profile = dialog.element.querySelector('[data-action="shootingProfile"]');
      const meleeFields = dialog.element.querySelector("[data-doombc-melee]");
      const thrownFields = dialog.element.querySelector("[data-doombc-thrown]");
      const meleeProfile = dialog.element.querySelector('[data-action="meleeProfile"]');
      const manualRate = fieldset.querySelector("[data-doombc-manual-rate]");
      const override = fieldset.querySelector("[data-doombc-burst-override]");
      const { type, weapon, range, mode, rate, allowDistantTargets, meleeWeapon, meleeBase, maneuver, rangedLocation, area } = fieldset.form.elements;
      const update = () => {
        const single = type.value === "single" || type.value === "singleInMelee";
        const thrown = type.value === "reverseThrow";
        const hasRange = thrown || single && Boolean(weapon.selectedOptions[0]?.dataset.range);
        fieldset.hidden = fieldset.disabled = !single;
        distances.hidden = distances.disabled = type.value === "melee";
        area.disabled = thrown;
        area.closest(".form-group").hidden = thrown;
        rangedLocation.disabled = !thrown && area.checked;
        meleeFields.hidden = meleeFields.disabled = type.value !== "melee";
        if (thrownFields) thrownFields.hidden = thrownFields.disabled = !thrown;
        const selected = [...meleeWeapons, ...unarmed].find(item => item.id === meleeWeapon.value);
        const current = selected?.profile ?? { type: "fist" };
        meleeProfile.hidden = meleeProfile.disabled = type.value !== "melee" || !meleeWeapon.value || current.unarmed === true;
        updateManeuverOptions(maneuver, meleeBase.value, current, selected?.trained === false);
        updateMeleeTypeFields(fieldset.form, current, type.value === "melee");
        manualRange.hidden = range.disabled = hasRange;
        const burst = single && mode.value !== "single";
        manualRate.hidden = rate.disabled = !burst || Boolean(weapon.value);
        if (override) override.hidden = allowDistantTargets.disabled = !burst;
        profile.hidden = profile.disabled = !single || !weapon.value;
        dialog.setPosition({ height: "auto" });
      };
      type.addEventListener("change", update);
      weapon.addEventListener("change", update);
      mode.addEventListener("change", update);
      area.addEventListener("change", update);
      meleeWeapon.addEventListener("change", update);
      meleeBase.addEventListener("change", update);
      maneuver.addEventListener("change", update);
      fieldset.form.elements.location.addEventListener("change", update);
      update();
    },
    buttons: [
      {
        action: "attack", label: game.i18n.localize("DOOMBC.Attack.Roll"), default: true,
        callback: (_event, button) => {
          const data = new FormData(button.form);
          const modifier = Number(data.get("modifier"));
          const type = data.get("type");
          const single = type === "single" || type === "singleInMelee";
          const inMelee = type === "rangedInMelee" || type === "singleInMelee";
          return {
            targetId: data.get("target"), type: inMelee ? "ranged" : type, inMelee, single,
            weaponId: data.get("weapon"), modifiers: modifier === 0 ? [] : [modifier],
            range: data.get("range") ? Number(data.get("range")) : undefined,
            distance: data.get("distance") ? Number(data.get("distance")) : undefined,
            mode: data.get("mode") ?? undefined, rate: data.get("rate") ? Number(data.get("rate")) : undefined,
            allowDistantTargets: data.has("allowDistantTargets"),
            base: data.get("meleeBase") ?? undefined, meleeWeaponId: data.get("meleeWeapon"), maneuver: data.get("maneuver") ?? undefined,
            length: data.get("length") ? Number(data.get("length")) : undefined, thrownWeaponId: data.get("thrownWeapon"),
            location: data.get("location") || data.get("rangedLocation") || undefined, area: data.has("area"),
            rapierPrecision: data.has("rapierPrecision"), targetAgainstWall: data.has("targetAgainstWall")
          };
        }
      },
      {
        action: "shootingProfile", label: game.i18n.localize("DOOMBC.Shooting.EditProfile"), type: "button",
        callback: (_event, button) => ({ editWeaponId: button.form.elements.weapon.value })
      },
      {
        action: "meleeProfile", label: game.i18n.localize("DOOMBC.Melee.EditProfile"), type: "button",
        callback: (_event, button) => ({ editMeleeId: button.form.elements.meleeWeapon.value })
      },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (!options || options === "cancel") return;
  if (options.editWeaponId) return openShootingProfile(getShootingWeapon(combatant.actor, options.editWeaponId));
  if (options.editMeleeId) return openMeleeProfile(getMeleeWeapons(combatant.actor).find(weapon => weapon.id === options.editMeleeId));
  if (combat.round !== round || combat.combatant?.id !== activeId) {
    throw new Error(game.i18n.localize(`${prefix}.TurnChanged`));
  }
  if (options.single) await rollShot(combatant, { ...options, delayed, allocations: allocateBurst });
  else if (options.type === "reverseThrow") await rollReverseThrow(combatant, { ...options, delayed, weaponId: options.thrownWeaponId });
  else if (options.type === "melee") await rollMeleeAttack(combatant, {
    ...options, delayed, weaponId: options.meleeWeaponId, minRange: options.length
  });
  else await rollBasicAttack(combatant, { ...options, delayed });
}

function makeAttackButton(combatant, delayed) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.doombcBasicAttack = delayed ? "delayed" : "turn";
  const label = delayed ? "DOOMBC.Attack.Delayed" : getStance(combatant).id === "defensive" ? "DOOMBC.Stance.ShieldAttack" : "DOOMBC.Attack.Basic";
  button.textContent = game.i18n.localize(label);
  bindTrackerClick(button, () => openAttackDialog(combatant, delayed), () => {
    const error = getBasicAttackError(combatant, { delayed });
    button.title = game.i18n.localize(error ? `${prefix}.${error}` : label);
    return Boolean(error);
  });
  return button;
}

function makeAimButton(combatant, options = {}) {
  const { full, delayed, followUpId } = options;
  const button = document.createElement("button");
  button.type = "button";
  if (full) button.dataset.doombcFullAim = "";
  else button.dataset.doombcHalfAim = delayed ? "delayed" : followUpId ? "followUp" : "turn";
  const label = full ? "FullAim" : delayed ? "HalfAimDelayed" : followUpId ? "HalfAim" : "HalfAimPaid";
  button.textContent = game.i18n.localize(`${prefix}.${label}`);
  bindTrackerClick(button, () => full ? fullAim(combatant) : halfAim(combatant, options), () => {
    const error = full ? getFullAimError(combatant) : getHalfAimError(combatant, options);
    button.title = error ? game.i18n.localize(`${prefix}.${error}`) :
      game.i18n.format(`${prefix}.AimHint`, { bonus: aimBonuses[full ? "full" : "half"] });
    return Boolean(error);
  });
  return button;
}

function makeRecordButton(combatant) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.doombcRecordAction = "";
  button.textContent = game.i18n.localize(`${prefix}.RecordButton`);
  button.setAttribute("aria-label", game.i18n.localize(`${prefix}.Record`));
  bindTrackerClick(button, () => openActionDialog(combatant), () =>
    Object.keys(actionKinds).every(kind => getActionSpendError(combatant, kind)));
  return button;
}

function makeSpendButton(combatant, kind, labelKey) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.doombcAction = kind;
  button.textContent = game.i18n.localize(`${prefix}.${labelKey}Button`);
  button.title = game.i18n.localize(`${prefix}.${labelKey}`);
  button.setAttribute("aria-label", button.title);
  bindTrackerClick(button, () => spendAction(combatant, kind), () => Boolean(getActionSpendError(combatant, kind)));
  return button;
}

function addDelayControls(panel, buttons, combatant) {
  const delayed = getDelayedAction(combatant);
  if (delayed) {
    const status = document.createElement("span");
    status.className = "doombc-combat-action-usage";
    status.dataset.doombcDelay = delayed.status;
    const label = delayed.status === "pending" ? "DelayPending" :
      delayed.attackAllowed ? "DelayReserved" : "DelayReservedAfterAttack";
    status.textContent = game.i18n.localize(`${prefix}.${label}`);
    panel.append(status);
  }
  if (!buttons) return;

  const available = delayed?.status === "available";
  if (!available && !canStartDelay(combatant)) return;
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.doombcDelayAction = available ? "spend" : "start";
  const label = available ? "DelayUse" : delayed ? "DelayFinish" : "DelayStart";
  button.textContent = game.i18n.localize(`${prefix}.${label}`);
  if (available) {
    bindTrackerClick(button, () => openActionDialog(combatant, { delayed }), () => !canSpendDelayedAction(combatant));
  } else {
    bindTrackerClick(button, () => startDelay(combatant), () => !canStartDelay(combatant));
  }
  buttons.append(button);
}

function displayDistance(distance) {
  return new Intl.NumberFormat(game.i18n.lang, { maximumFractionDigits: 2 }).format(distance);
}

async function openVaultDialog(combatant, modes) {
  const engaged = new Set(getMeleeOpponents(combatant));
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/vault-dialog.hbs", {
    modes: modes.length > 1 ? modes : [], opponents: getVaultOpponents(combatant)
      .map(opponent => ({ id: opponent.id, name: opponent.name, selected: engaged.has(opponent) }))
  });
  return foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize(`${prefix}.VaultTitle`) },
    position: { width: 390 },
    modal: true,
    content,
    buttons: [
      {
        action: "start",
        default: true,
        label: game.i18n.localize(`${prefix}.VaultStart`),
        callback: (_event, button) => {
          const data = new FormData(button.form);
          return { mode: data.get("mode") ?? "ground", opponentIds: data.getAll("opponentIds") };
        }
      },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
}

async function openTraversalDialog(kind) {
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/traversal-dialog.hbs", {
    jump: kind === "jump", variants: traversalVariants[kind].map(value => ({
      value, label: game.i18n.localize(`${prefix}.TraversalVariant.${value}`)
    }))
  });
  return foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize(`${prefix}.${movementActions[kind].label}`) },
    position: { width: 390 }, modal: true, content,
    render: (_event, dialog) => {
      const field = dialog.element.querySelector("[data-doombc-run-up]");
      if (!field) return;
      const input = field.querySelector("input");
      const variant = input.form.elements.variant;
      const update = () => {
        field.hidden = input.disabled = !variant.value.startsWith("running");
        dialog.setPosition({ height: "auto" });
      };
      variant.addEventListener("change", update);
      update();
    },
    buttons: [
      { action: "start", label: game.i18n.localize(`${prefix}.TraversalBegin`), default: true,
        callback: (_event, button) => {
          const form = new FormData(button.form);
          return { traversal: { variant: form.get("variant"), runUp: Number(form.get("runUp") ?? 4) } };
        }
      },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
}

async function declareAltitude(combatant) {
  const combat = combatant.parent;
  const round = combat.round;
  const charge = getCurrentMovementAction(combatant)?.kind === "charge";
  const available = getMovementAltitudeTransitions(combatant)
    .map(option => charge ? { ...option, cost: "free" } : option)
    .filter(({ cost }) => !getActionSpendError(combatant, cost));
  if (!available.length) return;
  const labels = { free: "CostFree", half: "CostHalf", full: "CostFull" };
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/altitude-dialog.hbs", {
    token: Boolean(combatant.token), options: available.map((option, index) => ({ index, elevation: option.elevation,
      label: game.i18n.format(`${prefix}.FlightTransitionLabel`, {
        band: game.i18n.localize(`${prefix}.FlightBand.${option.to}`),
        mode: game.i18n.localize(`${prefix}.FlightMode.${option.mode}`),
        cost: game.i18n.localize(`${prefix}.${labels[option.cost]}`)
      }) }))
  });
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize(`${prefix}.MovementAltitude`) }, position: { width: 420 }, modal: true, content,
    render: (_event, dialog) => {
      const elevation = dialog.element.querySelector('[name="elevation"]');
      if (!elevation) return;
      const select = elevation.form.elements.transition;
      const update = () => { elevation.value = select.selectedOptions[0].dataset.elevation; };
      select.addEventListener("change", update);
      update();
    },
    buttons: [
      { action: "start", label: game.i18n.localize(`${prefix}.MovementAltitude`), default: true,
        callback: (_event, button) => {
          const form = new FormData(button.form);
          return { index: Number(form.get("transition")), elevation: form.has("elevation") ? Number(form.get("elevation")) : undefined };
        }
      },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (!choice || choice === "cancel") return;
  if (combat.round !== round || combat.combatant?.id !== combatant.id) {
    throw new Error(game.i18n.localize(`${prefix}.TurnChanged`));
  }
  const transition = available[choice.index];
  await startAltitudeChange(combatant, transition.to, { mode: transition.mode, elevation: choice.elevation });
}

async function declareMovement(combatant, kind, followUpId) {
  const combat = combatant.parent;
  const round = combat.round;
  const { range } = movementActions[kind];
  const flight = getFlightState(combatant);
  const stance = getStance(combatant).id;
  const modes = range ? Object.entries(getMovementDetails(combatant.actor, { combatant }).modes)
    .filter(([key]) => stance === "standard" ? flight.band === "ground" || key === flight.mode : key === "ground").map(([key, details]) => ({
    action: key, label: game.i18n.format(`${prefix}.MovementMode.${key}`, { distance: displayDistance(getMovementRange(details, kind)) })
  })) : [];
  let choice = { mode: flight.mode };
  if (Object.hasOwn(traversalVariants, kind)) {
    choice = await openTraversalDialog(kind);
    if (!choice || choice === "cancel") return;
  } else if (kind === "vault") {
    choice = await openVaultDialog(combatant, modes);
    if (!choice || choice === "cancel") return;
  } else if (modes.length > 1) {
    const mode = await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize(`${prefix}.MovementModeTitle`) },
      content: `<p>${game.i18n.localize(`${prefix}.MovementModeHint`)}</p>`,
      buttons: [...modes.map(entry => ({ ...entry, default: entry.action === "ground" })),
        { action: "cancel", label: game.i18n.localize("Cancel") }]
    });
    if (!mode || mode === "cancel") return;
    choice.mode = mode;
  }
  if (combat.round !== round || combat.combatant?.id !== combatant.id) {
    throw new Error(game.i18n.localize(`${prefix}.TurnChanged`));
  }
  await startMovementAction(combatant, kind, { ...choice, followUpId });
}

function addVaultResults(section, combatant) {
  const formatRoll = test => {
    const roll = test.rolls ? game.i18n.format("DOOMBC.TestCard.DisadvantageRolls", {
      first: test.rolls[0], second: test.rolls[1], chosen: test.roll
    }) : test.roll ?? game.i18n.localize("DOOMBC.TestCard.NoRoll");
    return game.i18n.format(`${prefix}.VaultRoll`, { roll, target: test.target });
  };
  for (const result of getVaultResults(combatant)) {
    const summary = document.createElement("span");
    summary.dataset.doombcVaultResult = result.actionId;
    summary.textContent = result.test ? game.i18n.format(`${prefix}.VaultResult`, { test: formatRoll(result.test) }) :
      game.i18n.localize(`${prefix}.VaultNoAttacks`);
    section.append(summary);
    if (!result.opponents.length) continue;

    const list = document.createElement("ul");
    for (const { id, test, hit } of result.opponents) {
      const opponent = combatant.parent.combatants.get(id);
      const name = opponent?.visible ? opponent.name : game.i18n.localize(`${prefix}.SimultaneousHidden`);
      const item = document.createElement("li");
      item.dataset.doombcVaultOutcome = hit ? "hit" : "miss";
      item.textContent = game.i18n.format(`${prefix}.${hit ? "VaultHit" : "VaultMiss"}`, { name, test: formatRoll(test) });
      list.append(item);
    }
    section.append(list);
  }
}

function addTraversalResult(section, combatant) {
  const result = getTraversalResult(combatant);
  if (!result) return;
  const tests = result.tests.map(test => {
    const name = test.components ? test.components.map(part => part.skillName).join(" + ") :
      test.skillName ?? DOOMBC.characteristics[test.characteristic];
    const roll = test.roll ?? game.i18n.localize("DOOMBC.TestCard.NoRoll");
    return `${name} ${roll}/${test.target}`;
  });
  const summary = document.createElement("span");
  summary.dataset.doombcTraversalResult = result.outcome;
  const outcome = result.charge ? "charge" : result.outcome;
  summary.textContent = game.i18n.format(`${prefix}.TraversalResult`, {
    name: game.i18n.localize(`${prefix}.TraversalVariant.${result.variant}`), tests: tests.join(" · "),
    outcome: game.i18n.format(`${prefix}.TraversalOutcome.${outcome}`, { distance: displayDistance(result.limit) })
  });
  section.append(summary);
}

function addMovementControls(panel, combatant) {
  if (!combatant.isOwner || !combatant.actor) return;
  const ownTurn = combatant.parent.combatant?.id === combatant.id;
  const action = getMovementAction(combatant);
  const flight = getFlightState(combatant);
  const modes = getMovementDetails(combatant.actor, { combatant }).modes;
  const speed = modes[flight.mode] ?? modes.ground;
  const section = document.createElement("div");
  section.className = "doombc-movement-action";
  const summary = document.createElement("span");
  summary.dataset.doombcMovement = action?.phase ?? "speed";
  if (action?.phase === "moving") {
    const key = action.traversal?.stage === "runUp" ? "JumpRunUpProgress" :
      action.traversal?.vertical && combatant.token ? "JumpVerticalProgress" :
        action.kind === "charge" && combatant.token ? "ChargeProgress" : combatant.token ? "MovementProgress" : "MovementManual";
    summary.textContent = game.i18n.format(`${prefix}.${key}`, {
      distance: displayDistance(action.distance), limit: displayDistance(action.limit)
    });
    if (action.difficultDistance > 0) {
      summary.title = game.i18n.format("DOOMBC.Terrain.MovementProgress", {
        measured: displayDistance(action.rawDistance), difficult: displayDistance(action.difficultDistance)
      });
    } else if (action.rawDistance !== undefined) {
      summary.title = game.i18n.format(`${prefix}.MovementDiagonalRounded`, {
        measured: displayDistance(action.rawDistance), distance: displayDistance(action.distance)
      });
    }
  } else {
    summary.textContent = action ? game.i18n.localize(`${prefix}.MovementFollowUpHint`) :
      game.i18n.format(`${prefix}.MovementSpeed`, { speed: displayDistance(speed.speed) });
  }
  section.append(summary);
  addVaultResults(section, combatant);
  addTraversalResult(section, combatant);
  panel.append(section);
  if (!ownTurn) return;

  const buttons = document.createElement("div");
  buttons.className = "doombc-combat-action-buttons";
  section.append(buttons);
  function addButton(operation, label, handler, isDisabled) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.doombcMovementControl = operation;
    button.textContent = game.i18n.localize(`${prefix}.${label}`);
    bindTrackerClick(button, handler, isDisabled);
    buttons.append(button);
    return button;
  }
  const blocked = kind => () => Boolean(getActionSpendError(combatant, kind));
  const movementBlocked = kind => () => isDeepContactSubject(combatant.token) || blocked(kind)();
  if (action?.phase === "moving") {
    if (action.traversal?.stage === "runUp") {
      addButton("finishRunUp", "JumpResolve", () => finishJumpRunUp(combatant, action.id), () =>
        (getMovementAction(combatant)?.distance ?? 0) + 0.000001 < 4 || isProne(combatant.actor) || blocked("free")());
    } else if (action.kind === "jump" || action.kind === "charge") {
      const charge = action.kind === "charge";
      const strike = addButton("finishCharge", charge ? "ChargeStrike" : "JumpFinishCharge", () => openChargeAttackDialog(combatant, action.id), () => {
        const progress = getMovementAction(combatant);
        const travelled = progress?.rawDistance ?? progress?.distance ?? 0;
        return (combatant.token && (charge ? travelled + 0.000001 < minimumChargeDistance : travelled <= 0)) ||
          !getChargeAttackTargets(combatant).length || Boolean(getActionSpendError(combatant, "free", charge ? [] : ["attack"]));
      });
      if (strike.disabled) strike.title = game.i18n.localize(`${prefix}.${charge ? "ChargeHint" : "ChargeContact"}`);
      if (charge && getMovementAltitudeTransitions(combatant).length) {
        addButton("chargeAltitude", "MovementAltitude", () => declareAltitude(combatant), blocked("free"));
      }
    }
    addButton("finish", action.kind === "charge" ? "ChargeEnd" : "MovementFinish", () => finishMovementAction(combatant, action.id));
  } else if (action?.phase === "followUp") {
    addButton("followUp", "MovementFollowUpUse", () => openActionDialog(combatant, { followUpId: action.id }), blocked("free"));
    addButton("followUpMove", "MovementFollowUpMove", () => declareMovement(combatant, "half", action.id), movementBlocked("free"));
    addButton("followUpVault", "VaultFollowUp", () => declareMovement(combatant, "vault", action.id), movementBlocked("free"));
    buttons.append(makeAimButton(combatant, { followUpId: action.id }));
    if (isProne(combatant.actor)) {
      addButton("followUpStand", "StandFollowUp", () => standUp(combatant, { followUpId: action.id }), blocked("free"));
    }
    addButton("skip", "MovementFollowUpSkip", () => skipFullMoveFollowUp(combatant, action.id));
  } else {
    for (const [kind, { cost, range, label }] of Object.entries(movementActions)) {
      const restriction = () => {
        if (getGrapple(combatant) && !getGrappleDragAllowed(combatant, kind)) return "GrapplePhysicalAction";
        if (getStance(combatant).id === "palisade" && ["run", "charge"].includes(kind)) return "StancePalisadeMovement";
        if (kind === "run" && isProne(combatant.actor)) return "ProneRun";
        if (kind === "charge" && isProne(combatant.actor)) return "ProneCharge";
        if (kind === "charge" && getMovementRange(speed, kind) < minimumChargeDistance &&
            (flight.band !== "ground" || Object.values(modes).every(mode => getMovementRange(mode, kind) < minimumChargeDistance))) return "ChargeSpeed";
        if (kind === "coverDash" && !getCoverAt(combatant.token)) return "CoverDashStart";
        if (flight.band !== "ground" && Object.hasOwn(traversalVariants, kind)) return "FlightLandForTraversal";
        return null;
      };
      const reason = restriction();
      const button = addButton(kind, label, () => declareMovement(combatant, kind), () =>
        Boolean(restriction()) || movementBlocked(cost)() || (kind === "charge" && Boolean(getActionSpendError(combatant, cost, ["attack"]))));
      if (isDeepContactSubject(combatant.token)) button.title = game.i18n.localize("DOOMBC.DeepContact.SubjectMovement");
      else if (reason) button.title = game.i18n.localize(`${prefix}.${reason}`);
      else if (range) button.title = game.i18n.format(`${prefix}.MovementRange`, { distance: displayDistance(getMovementRange(speed, kind)) });
    }
    if (getMovementAltitudeTransitions(combatant).length) {
      addButton("altitude", "MovementAltitude", () => declareAltitude(combatant), () =>
        !getMovementAltitudeTransitions(combatant).some(({ cost }) => !movementBlocked(cost)()));
    }
  }
}

async function openMeleeStrikeDialog({ combatant, title, base, melee, pistols = [], targets, manualDistance, manualWeapon = true }) {
  const choice = ({ id, name }) => ({ id, name });
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/free-attack-dialog.hbs", {
    melee: melee.map(choice), pistols: pistols.map(choice), targets, manualDistance, manualWeapon, maneuvers: maneuverOptions(), locations: selectiveLocations()
  });
  return foundry.applications.api.DialogV2.wait({
    window: { title },
    position: { width: 390 }, modal: true, content,
    render: (_event, dialog) => {
      const select = dialog.element.querySelector("[name=maneuver]");
      const weapon = select.form.elements.weapon;
      const update = () => {
        const [type, id] = weapon.value.split(":");
        const item = melee.find(candidate => candidate.id === id);
        const current = item ? getEffectiveMeleeProfile(combatant, item) : { type: "fist" };
        updateManeuverOptions(select, base, current, type === "pistol" || (item && !hasMeleeTraining(combatant.actor, getMeleeProfile(item).type)));
        updateMeleeTypeFields(select.form, current, type !== "pistol", true);
      };
      weapon.addEventListener("change", update);
      select.addEventListener("change", update);
      select.form.elements.location.addEventListener("change", update);
      update();
    },
    buttons: [
      {
        action: "attack", label: game.i18n.localize("DOOMBC.Attack.Roll"), default: true,
        callback: (_event, button) => {
          const data = new FormData(button.form);
          const [type, weaponId] = data.get("weapon").split(":");
          return {
            weaponId, pistol: type === "pistol", length: data.get("length") ? Number(data.get("length")) : undefined,
            modifiers: data.get("modifier") ? [Number(data.get("modifier"))] : [],
            targetId: data.get("target"), distance: data.has("distance") ? Number(data.get("distance")) : undefined,
            maneuver: data.get("maneuver"), location: data.get("location") || undefined,
            rapierPrecision: data.has("rapierPrecision"), targetAgainstWall: data.has("targetAgainstWall")
          };
        }
      },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
}

async function openFreeAttackDialog(combatant, opportunity) {
  const options = await openMeleeStrikeDialog({
    combatant, title: game.i18n.format("DOOMBC.FreeAttack.Target", { target: opportunity.targetName }), base: "free",
    manualWeapon: !["palisade", "brace"].includes(opportunity.stance),
    ...getFreeAttackWeapons(combatant, opportunity)
  });
  if (options && options !== "cancel") await rollFreeAttack(combatant, {
    ...options, opportunityId: opportunity.id, targetId: opportunity.targetId
  });
}

async function openChargeAttackDialog(combatant, movementId) {
  const targets = getChargeAttackTargets(combatant).map(target => ({
    id: target.id, name: target.name || target.actor.name, selected: game.user.targets.has(target.token?.object)
  }));
  if (!targets.length) throw new Error(game.i18n.localize(`${prefix}.ChargeContact`));
  const melee = getMeleeWeapons(combatant.actor).filter(weapon => getEffectiveMeleeProfile(combatant, weapon).ready);
  const options = await openMeleeStrikeDialog({
    combatant, title: game.i18n.localize("DOOMBC.Attack.Charge"), base: "charge", melee, targets, manualDistance: !combatant.token
  });
  if (options && options !== "cancel") await rollChargeAttack(combatant, { ...options, movementId });
}

function addFreeAttackControls(panel, combatant) {
  for (const opportunity of getFreeAttackOpportunities(combatant)) {
    const buttons = document.createElement("div");
    buttons.className = "doombc-combat-action-buttons";
    const attack = document.createElement("button");
    attack.type = "button";
    attack.dataset.doombcFreeAttack = opportunity.targetId;
    attack.textContent = game.i18n.format("DOOMBC.FreeAttack.Target", { target: opportunity.targetName });
    if (opportunity.stance) attack.title = game.i18n.localize(`DOOMBC.Stance.${opportunity.stance}`);
    bindTrackerClick(attack, () => openFreeAttackDialog(combatant, opportunity));
    const decline = document.createElement("button");
    decline.type = "button";
    decline.dataset.doombcDeclineFreeAttack = opportunity.targetId;
    decline.textContent = game.i18n.localize("DOOMBC.FreeAttack.Decline");
    bindTrackerClick(decline, () => declineFreeAttack(combatant, opportunity.id, opportunity.targetId));
    buttons.append(attack, decline);
    panel.append(buttons);
  }
}

async function openStanceDialog(combatant) {
  const current = getStance(combatant);
  const footing = canUseFootStance(combatant);
  const gripWeapons = getMeleeWeapons(combatant.actor).flatMap(weapon => {
    const profile = getMeleeProfile(weapon);
    if (!weapon.isOwner || !profile.ready || profile.grips.length < 2) return [];
    const selected = getWeaponGrip(combatant, weapon);
    return [{ id: weapon.id, name: weapon.name, grips: profile.grips.map(id => ({
      id, label: game.i18n.localize(`DOOMBC.Grip.${id}`), selected: id === selected,
      disabled: id !== selected && (!getEffectiveMeleeProfile(combatant, weapon, { grip: id }).ready ||
        (id !== profile.grips[0] && !hasMeleeTraining(combatant.actor, profile.type)))
    })) }];
  });
  const stances = meleeStances.map(id => ({
    id, label: game.i18n.localize(`DOOMBC.Stance.${id}`), selected: current.id === id,
    disabled: id !== "standard" && !footing
  }));
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/stance-dialog.hbs", { stances, gripWeapons });
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize("DOOMBC.Grip.Change") }, position: { width: 390 }, modal: true, content,
    render: (_event, dialog) => {
      const { stance, weapon } = dialog.element.querySelector("[name=stance]").form.elements;
      const gripInputs = [...dialog.element.querySelectorAll("[data-weapon-grip]")];
      const update = () => {
        const grips = Object.fromEntries(gripInputs.map(input => [input.dataset.weaponGrip, input.value]));
        for (const option of stance.options) {
          if (["spring", "palisade"].includes(option.value)) option.disabled = !footing || !getStanceWeapons(combatant, option.value, grips).length;
        }
        if (stance.selectedOptions[0]?.disabled) stance.value = "standard";
        const choices = ["spring", "palisade"].includes(stance.value) ? getStanceWeapons(combatant, stance.value, grips) : null;
        weapon.closest(".form-group").hidden = weapon.disabled = !choices;
        const selected = weapon.value || current.weaponId;
        weapon.replaceChildren(...(choices ?? []).map(item => new Option(item.name, item.id, false, selected === item.id)));
      };
      stance.addEventListener("change", update);
      for (const input of gripInputs) input.addEventListener("change", update);
      update();
    },
    buttons: [
      { action: "change", label: game.i18n.localize("DOOMBC.Grip.Change"), default: true,
        callback: (_event, button) => {
          const form = new FormData(button.form);
          return { id: form.get("stance"), weaponId: form.get("weapon") ?? undefined,
            grips: Object.fromEntries(gripWeapons.map(item => [item.id, form.get(`grip-${item.id}`)])) };
        } },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (choice && choice !== "cancel") await changeStance(combatant, choice.id, choice);
}

function addStanceControls(panel, combatant) {
  if (!combatant.isOwner || !combatant.actor) return;
  const isOwnTurn = combatant.parent.combatant?.id === combatant.id;
  const stance = getStance(combatant);
  const pending = getStanceAttackWindow(combatant);
  if (!isOwnTurn && stance.id === "standard" && !pending) return;
  const group = document.createElement("div");
  group.className = "doombc-combat-action-buttons";
  panel.append(group);
  const add = (action, text, handler, error = () => null) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.doombcStanceControl = action;
    button.textContent = text;
    bindTrackerClick(button, handler, () => {
      const key = error();
      button.title = key ? game.i18n.localize(`${prefix}.${key}`) : text;
      return Boolean(key);
    });
    group.append(button);
  };
  const stanceLabel = game.i18n.localize(`DOOMBC.Stance.${stance.id}`);
  if (isOwnTurn) {
    add("change", stanceLabel, () => openStanceDialog(combatant), () => getStanceChangeError(combatant));
    add("inspect", game.i18n.localize("DOOMBC.Stance.Inspect"), () => inspectStances(combatant), () => getStanceInspectionError(combatant));
    if (getWeaponBrace(combatant)) add("unbrace", game.i18n.localize("DOOMBC.WeaponType.Unbrace"), () => setWeaponBrace(combatant, null));
    else if (canBraceWeapon(combatant)) add("brace", game.i18n.localize("DOOMBC.WeaponType.Brace"), () => openWeaponBrace(combatant),
      () => getActionSpendError(combatant, "half", ["physical"]));
  } else {
    const label = document.createElement("span");
    label.textContent = stanceLabel;
    group.append(label);
  }
  if (getDefensiveReaction(combatant)) {
    const bonus = document.createElement("span");
    bonus.dataset.doombcStanceReaction = "";
    bonus.textContent = game.i18n.localize("DOOMBC.Stance.DefensiveReaction");
    group.append(bonus);
  }
  if (pending) {
    add("resume", game.i18n.localize("DOOMBC.Stance.Resume"), () => resumeStanceAttack(combatant, { allocateBurst }),
      () => stanceAttackIsWaiting(combatant, pending) ? "StanceResponseWaiting" : null);
    add("cancelAttack", game.i18n.localize("DOOMBC.Stance.CancelAttack"), () => cancelStanceAttack(combatant));
  }
}

async function openWeaponBrace(combatant) {
  const facing = ((combatant.token.rotation ?? 0) + 180) % 360;
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/weapon-brace.hbs", { facing });
  const bearing = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize("DOOMBC.WeaponType.Brace") }, content,
    buttons: [
      { action: "brace", label: game.i18n.localize("DOOMBC.WeaponType.Brace"), default: true,
        callback: (_event, button) => button.form.elements.bearing.valueAsNumber },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (Number.isFinite(bearing)) await setWeaponBrace(combatant, bearing);
}

function addPostureControls(panel, combatant) {
  const prone = isProne(combatant.actor);
  const result = getStandResult(combatant);
  const pending = result?.phase === "awaitingAttacks";
  const owner = combatant.isOwner && combatant.actor?.isOwner;
  const combat = combatant.parent;
  const canAct = combat.combatant?.id === combatant.id && getMovementAction(combatant)?.phase !== "moving";
  if (!prone && !pending && !(owner && (result || canAct))) return;

  const section = document.createElement("div");
  section.className = "doombc-movement-action";
  panel.append(section);
  if (prone) {
    const status = document.createElement("span");
    status.dataset.doombcProne = "";
    status.textContent = game.i18n.localize(`${prefix}.PostureProne`);
    section.append(status);
  }
  if (result && owner) {
    const summary = document.createElement("span");
    summary.dataset.doombcStand = result.phase;
    summary.textContent = game.i18n.format(`${prefix}.StandOutcome`, {
      roll: result.test.roll ?? game.i18n.localize("DOOMBC.TestCard.NoRoll"), target: result.test.target,
      outcome: game.i18n.localize(result.test.success ? "DOOMBC.TestCard.Success" : "DOOMBC.TestCard.Failure")
    });
    section.append(summary);
  }
  const awaitingReactions = pending && hasUnresolvedStandAttacks(combatant, result.id);
  if (awaitingReactions) {
    const notice = document.createElement("span");
    notice.textContent = game.i18n.localize(`${prefix}.StandAttacksPending`);
    section.append(notice);
  }
  if (!owner || (!pending && !canAct)) return;

  const buttons = document.createElement("div");
  buttons.className = "doombc-combat-action-buttons";
  section.append(buttons);
  function button(action, label, handler, cost) {
    const control = document.createElement("button");
    control.type = "button";
    control.dataset.doombcPosture = action;
    control.textContent = game.i18n.localize(`${prefix}.${label}`);
    bindTrackerClick(control, handler, () => Boolean(cost && getActionSpendError(combatant, cost)));
    buttons.append(control);
    return control;
  }
  if (pending) button("finish", "StandFinish", () => finishJumpStand(combatant, result.id)).disabled = awaitingReactions;
  else if (prone) {
    button("stand", "StandUp", () => standUp(combatant), "half");
    button("jump", "StandJump", () => jumpStand(combatant), "half").title = game.i18n.localize(`${prefix}.StandJumpHint`);
  } else button("prone", "PostureDrop", () => dropProne(combatant), "free");
}

function refreshCombatPosture(effect, changes = {}) {
  if (!effect.statuses?.has("prone") && !Object.hasOwn(changes, "statuses")) return;
  const combat = ui.combat?.viewed;
  const actor = effect.parent?.documentName === "Actor" ? effect.parent : effect.parent?.actor;
  if (combat?.started && combat.combatants.some(combatant => combatant.actor === actor)) ui.combat.render();
}

export function registerPostureTrackerHooks() {
  Hooks.on("createActiveEffect", refreshCombatPosture);
  Hooks.on("updateActiveEffect", refreshCombatPosture);
  Hooks.on("deleteActiveEffect", refreshCombatPosture);
}

async function openSimultaneousDialog(acting) {
  const combat = acting.parent;
  const round = combat.round;
  const candidates = combat.combatants.filter(combatant => combatant.id !== acting.id);
  if (!candidates.length) return;
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/simultaneous-dialog.hbs", {
    candidates: candidates.map(({ id, name }) => ({ id, name }))
  });
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize(`${prefix}.SimultaneousTitle`) },
    position: { width: 390 },
    modal: true,
    content,
    render: (_event, dialog) => {
      const responder = dialog.element.querySelector('[name="respondingId"]');
      const { usesDelay, tieFirstId } = responder.form.elements;
      const tie = tieFirstId.closest(".form-group");
      const preview = dialog.element.querySelector("[data-doombc-priority]");
      const update = () => {
        const responding = combat.combatants.get(responder.value);
        if (!responding) return;
        const { firstId, criterion } = getSimultaneousActionOrder(acting, responding);
        const couldDelay = getDelayedAction(responding)?.status === "available";
        usesDelay.disabled = !couldDelay;
        usesDelay.checked = couldDelay;
        tieFirstId.replaceChildren(new Option(game.i18n.localize(`${prefix}.SimultaneousChoose`), ""),
          new Option(acting.name, acting.id), new Option(responding.name, responding.id));
        tie.hidden = tieFirstId.disabled = firstId !== null;
        preview.textContent = firstId ? game.i18n.format(`${prefix}.SimultaneousPriority.${criterion}`, {
          name: combat.combatants.get(firstId).name
        }) : game.i18n.localize(`${prefix}.SimultaneousTie`);
        dialog.setPosition({ height: "auto" });
      };
      responder.addEventListener("change", update);
      update();
    },
    buttons: [
      {
        action: "start",
        label: game.i18n.localize(`${prefix}.SimultaneousStart`),
        default: true,
        callback: (_event, button) => {
          const data = new FormData(button.form);
          return { respondingId: data.get("respondingId"), source: data.has("usesDelay") ? "delay" : "other",
            tieFirstId: data.get("tieFirstId") };
        }
      },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (!choice || choice === "cancel") return;
  if (combat.round !== round || combat.combatant?.id !== acting.id) {
    throw new Error(game.i18n.localize(`${prefix}.TurnChanged`));
  }
  await startSimultaneousAction(combat, choice.respondingId, choice);
}

function addSimultaneousAction(panel, combatant) {
  const combat = combatant.parent;
  if (combat.combatant?.id !== combatant.id) return;
  const action = getSimultaneousAction(combat);
  const pending = isSimultaneousActionPending(action);
  if (!action && (!game.user.isGM || combat.combatants.size < 2)) return;

  const section = document.createElement("div");
  section.className = "doombc-simultaneous-action";
  panel.append(section);
  if (action) {
    const responding = combat.combatants.get(action.respondingId);
    const name = responding.visible ? responding.name : game.i18n.localize(`${prefix}.SimultaneousHidden`);
    const status = document.createElement("span");
    status.dataset.doombcSimultaneous = action.phase;
    status.textContent = game.i18n.format(`${prefix}.SimultaneousPhase.${action.phase}`, {
      acting: combatant.name, responding: name
    });
    if (action.phase === "responding" && !canFinishSimultaneousResponse(combat, action)) {
      status.textContent += ` ${game.i18n.localize(`${prefix}.SimultaneousSpendDelay`)}`;
    }
    section.append(status);
  }
  if (!game.user.isGM) return;

  const buttons = document.createElement("div");
  buttons.className = "doombc-combat-action-buttons";
  section.append(buttons);
  function addButton(operation, label, handler, isDisabled) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.doombcSimultaneousControl = operation;
    button.textContent = game.i18n.localize(`${prefix}.${label}`);
    bindTrackerClick(button, handler, isDisabled);
    buttons.append(button);
  }
  if (!pending) {
    addButton("open", "SimultaneousOpen", () => openSimultaneousDialog(combatant));
    return;
  }
  const advance = decision => advanceSimultaneousAction(combat, action.id, action.phase, decision);
  if (action.phase === "decision") {
    addButton("continue", "SimultaneousContinue", () => advance("continue"));
    addButton("interrupt", "SimultaneousInterrupt", () => advance("interrupt"));
  } else {
    const label = action.phase === "responding" ? "SimultaneousResponseDone" :
      action.phase === "followUp" ? "SimultaneousGoToResponse" : "SimultaneousActionDone";
    addButton("done", label, () => advance("done"), () =>
      action.phase === "responding" && !canFinishSimultaneousResponse(combat, action));
  }
  addButton("cancel", "SimultaneousCancel", () => advance("cancel"));
}

function addOngoingAction(panel, combatant) {
  const ongoing = getOngoingAction(combatant);
  if (!ongoing) return;
  const section = document.createElement("div");
  section.className = "doombc-ongoing-action";
  section.dataset.status = ongoing.status;
  const kind = game.i18n.localize(`${prefix}.OngoingKind.${ongoing.kind}`);
  const title = document.createElement("strong");
  title.textContent = ongoing.name ? `${ongoing.name} · ${kind}` : kind;
  const progress = document.createElement("span");
  progress.textContent = game.i18n.format(`${prefix}.OngoingProgress`, ongoing);
  const status = document.createElement("span");
  status.textContent = game.i18n.localize(`${prefix}.OngoingStatus.${ongoing.status}`);
  section.append(title, progress, status);
  panel.append(section);

  if (!combatant.isOwner || ongoing.status === "complete") return;
  const buttons = document.createElement("div");
  buttons.className = "doombc-combat-action-buttons";
  function addButton(operation, label, handler, isDisabled) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.doombcOngoing = operation;
    button.textContent = game.i18n.localize(`${prefix}.${label}`);
    bindTrackerClick(button, () => handler(combatant, ongoing.id), isDisabled);
    buttons.append(button);
  }
  if (ongoing.status === "testDue") {
    addButton("test", "OngoingRecordTest", ongoing.treatment ? finishCombatFirstAid : recordOngoingActionTest);
  } else {
    const consecutive = !ongoing.treatment || ongoing.lastPaidRound + 1 >= combatant.parent.round;
    const label = ongoing.status === "working" && consecutive ? "OngoingContinue" :
      ongoing.kind === "long" ? "OngoingRestart" : "OngoingResume";
    addButton("advance", label, advanceOngoingAction, () => !canAdvanceOngoingAction(combatant, ongoing));
  }
  if (ongoing.status !== "interrupted") addButton("interrupt", "OngoingInterrupt", interruptOngoingAction);
  section.append(buttons);
}

async function openGrappleAction(combatant, id) {
  if (!["hands", "lock", "overpower", "throw", "bite"].includes(id)) return rollGrappleAction(combatant, id);
  const grapple = getGrapple(combatant);
  if (!grapple) return;
  const localize = key => game.i18n.localize(`DOOMBC.Grapple.${key}`);
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/combat/grapple-action.hbs", {
    hands: id === "hands", lock: id === "lock", overpower: id === "overpower", throw: id === "throw", bite: id === "bite",
    currentHands: grapple.record.hands, maximumHands: getGrappleArms(combatant), canCarry: grapple.record.canCarry,
    locations: selectiveLocations()
  });
  const options = await foundry.applications.api.DialogV2.wait({
    window: { title: localize(id) }, position: { width: 430 }, modal: true, content,
    buttons: [
      { action: "grapple", label: localize(id), default: true, callback: (_event, button) => {
        const data = new FormData(button.form);
        return { hands: Number(data.get("hands")), canCarry: data.has("canCarry"), damage: data.has("damage"),
          fatigue: data.has("fatigue"), effect: data.get("effect"), variant: data.get("variant"), location: data.get("location") };
      } },
      { action: "cancel", label: game.i18n.localize("Cancel") }
    ]
  });
  if (options && options !== "cancel") await rollGrappleAction(combatant, id, options);
}

function addGrappleControls(panel, combatant) {
  if (!combatant.isOwner) return;
  const grapple = getGrapple(combatant);
  if (!grapple) return;
  const status = document.createElement("span");
  status.className = "doombc-combat-action-usage";
  status.dataset.doombcGrappleStatus = grapple.holding ? "controller" : "subject";
  const opponent = grapple.opponent;
  status.textContent = game.i18n.format(`DOOMBC.Grapple.${grapple.holding ? "Controller" : "Subject"}`, {
    name: opponent.visible === false ? game.i18n.localize("DOOMBC.DeepContact.Unknown") : opponent.name || opponent.actor.name,
    hands: getGrappleFreeHands(combatant, grapple)
  });
  const pressure = getGrapplePressure(combatant);
  if (pressure) status.title = game.i18n.format("DOOMBC.Grapple.PressureResult", { penalty: pressure });
  panel.append(status);
  if (combatant.parent.combatant?.id !== combatant.id) return;
  const buttons = document.createElement("div");
  buttons.className = "doombc-combat-action-buttons";
  for (const { id, cost, reason } of getGrappleActionOptions(combatant)) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.doombcGrappleAction = id;
    button.textContent = game.i18n.localize(`DOOMBC.Grapple.${id}`);
    button.title = game.i18n.localize(`${prefix}.${reason ?? actionKinds[cost]}`);
    bindTrackerClick(button, () => openGrappleAction(combatant, id), () =>
      Boolean(getGrappleActionOptions(combatant).find(action => action.id === id)?.reason));
    buttons.append(button);
  }
  panel.append(buttons);
}

export function renderCombatActions(tracker, element) {
  const combat = tracker.viewed;
  if (!combat?.started) return;
  const attackHits = getCurrentAttackHits(combat);
  for (const row of element.querySelectorAll(".combatant[data-combatant-id] .token-name")) {
    if (row.querySelector(".doombc-combat-actions")) continue;
    const combatant = combat.combatants.get(row.closest(".combatant").dataset.combatantId);
    if (!combatant) continue;

    const panel = document.createElement("div");
    panel.className = "doombc-combat-actions";
    const summary = document.createElement("span");
    summary.className = "doombc-combat-action-counts";
    const { actionPoints, reactions } = getActionEconomy(combatant);
    const running = isRunning(combatant);
    summary.textContent = game.i18n.format(`${prefix}.Counts`, {
      actionPoints, reactions: running ? 0 : reactions,
      maxActionPoints: combatActionLimits.actionPoints,
      maxReactions: combatActionLimits.reactions
    });
    panel.append(summary);
    if (combatant.actor?.isOwner) {
      const wounds = document.createElement("button");
      wounds.type = "button";
      wounds.dataset.doombcWounds = "";
      wounds.textContent = woundTrackerLabel(combatant.actor);
      bindTrackerClick(wounds, () => openWounds(combatant.actor));
      panel.append(wounds);
      const status = document.createElement("button");
      status.type = "button";
      status.dataset.doombcStatuses = "";
      status.textContent = getStatusLabel(combatant.actor);
      bindTrackerClick(status, () => openCombatStatuses(combatant));
      panel.append(status);
    }
    if (getBleedingTreatmentTargets(combatant).length) {
      const treatment = document.createElement("button");
      treatment.type = "button";
      treatment.dataset.doombcTreatBleeding = "";
      treatment.textContent = game.i18n.localize("DOOMBC.Bleeding.Treat");
      bindTrackerClick(treatment, () => openBleedingTreatment(combatant));
      panel.append(treatment);
    }
    if (getFirstAidTargets(combatant).length) {
      const aid = document.createElement("button");
      aid.type = "button";
      aid.dataset.doombcFirstAid = "";
      aid.textContent = game.i18n.localize("DOOMBC.Healing.FirstAid");
      bindTrackerClick(aid, () => openHealing(combatant.actor, combatant));
      panel.append(aid);
    }
    if (combatant.isOwner && combatant.token && getMeleeOpponents(combatant).length) {
      const status = document.createElement("span");
      status.className = "doombc-combat-action-usage";
      status.dataset.doombcMeleeBound = "";
      status.textContent = game.i18n.localize("DOOMBC.Melee.Bound");
      panel.append(status);
    }
    const meleeGuard = getMeleeGuard(combatant);
    if (meleeGuard) {
      const status = document.createElement("span");
      status.className = "doombc-combat-action-usage";
      status.dataset.doombcMeleeGuard = meleeGuard;
      status.textContent = game.i18n.localize(meleeGuard === "full" ? "DOOMBC.Melee.FullStatus" : "DOOMBC.Melee.CautiousStatus");
      panel.append(status);
    }
    addIncomingHits(panel, combatant, attackHits);
    for (const attack of getDamageAttacks(combatant, attackHits)) {
      const damage = document.createElement("button");
      damage.type = "button";
      damage.dataset.doombcRollDamage = attack.id;
      const label = attack.recorded ? "Repost" : "Roll";
      damage.textContent = game.i18n.localize(`DOOMBC.Damage.${label}`);
      bindTrackerClick(damage, () => openDamageRoll(combatant, attack));
      panel.append(damage);
    }
    if (combatant.isOwner && combatant.actor?.items?.some(item => item.type === "armor" && item.isOwner)) {
      const armor = document.createElement("button");
      armor.type = "button";
      armor.dataset.doombcArmor = "";
      armor.textContent = game.i18n.localize("DOOMBC.Armor.Item");
      bindTrackerClick(armor, () => openArmorProfile(combatant.actor));
      panel.append(armor);
    }
    addGrappleControls(panel, combatant);
    for (const hit of getWeaponTrips(combatant, attackHits)) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.doombcWeaponTrip = hit.id;
      button.textContent = game.i18n.localize("DOOMBC.WeaponType.Trip");
      bindTrackerClick(button, () => rollWeaponTrip(combatant, hit.id));
      panel.append(button);
    }
    addFreeAttackControls(panel, combatant);
    addStanceControls(panel, combatant);
    if (combatant.isOwner && combatant.token && (game.user.isGM || combatant.token.object?.visible)) {
      const canShow = other => game.user.isGM ||
        (!other.hidden && !other.isSecret && other.object?.visible && other.combatant?.parent === combat && other.combatant.visible);
      const deepContact = getDeepContact(combatant.token);
      const partner = deepContact?.subject === combatant.token ? deepContact.controller : deepContact?.subject;
      const contacts = getBaseContacts(combatant.token).filter(other => other !== partner && canShow(other));
      if (contacts.length) {
        const status = document.createElement("span");
        status.className = "doombc-combat-action-usage";
        status.dataset.doombcBaseContacts = "";
        status.textContent = game.i18n.format("DOOMBC.TokenBase.ContactStatus", {
          names: contacts.map(other => other.combatant?.name ?? other.name).join(", ")
        });
        panel.append(status);
      }
      if (deepContact && !getGrapple(combatant)) {
        const role = deepContact.subject === combatant.token ? "Subject" : "Controller";
        const status = document.createElement("span");
        status.className = "doombc-combat-action-usage";
        status.dataset.doombcDeepContactStatus = role.toLowerCase();
        status.textContent = game.i18n.format(`DOOMBC.DeepContact.${role}Status`, {
          kind: game.i18n.localize(`DOOMBC.DeepContact.${deepContactKinds[deepContact.kind]}`),
          name: canShow(partner) ? partner.combatant?.name ?? partner.name : game.i18n.localize("DOOMBC.DeepContact.Unknown")
        });
        panel.append(status);
      }
    }
    if (running) {
      const status = document.createElement("span");
      status.className = "doombc-combat-action-usage";
      status.dataset.doombcRunning = "";
      status.textContent = game.i18n.localize(`${prefix}.RunningStatus`);
      panel.append(status);
    }
    if (isDisengaging(combatant)) {
      const status = document.createElement("span");
      status.className = "doombc-combat-action-usage";
      status.dataset.doombcDisengaging = "";
      status.textContent = game.i18n.localize(`${prefix}.DisengageStatus`);
      panel.append(status);
    }
    if (combatant.isOwner) {
      const terrain = getDifficultTerrainAt(combatant.token);
      if (terrain) {
        const status = document.createElement("span");
        status.className = "doombc-combat-action-usage";
        status.dataset.doombcDifficultTerrain = "";
        status.textContent = game.i18n.format("DOOMBC.Terrain.Status", { name: terrain.name });
        panel.append(status);
      }
      const risk = getTerrainRisk(combatant);
      if (risk) {
        const status = document.createElement("span");
        const outcome = risk.test.success ? "Passed" : "Failed";
        status.className = "doombc-combat-action-usage";
        status.dataset.doombcTerrainRisk = outcome.toLowerCase();
        status.textContent = game.i18n.format(`DOOMBC.Terrain.${outcome}`, {
          roll: risk.test.roll ?? "—", target: risk.test.target
        });
        panel.append(status);
      }
    }
    const tightPassage = combatant.isOwner ? getTightPassage(combatant.token) : null;
    if (tightPassage) {
      const status = document.createElement("span");
      status.className = "doombc-combat-action-usage";
      status.dataset.doombcTightPassage = "";
      status.textContent = game.i18n.format("DOOMBC.Passage.Status", { width: displayDistance(tightPassage.width) });
      panel.append(status);
    }
    const dashCover = getDashCover(combatant);
    const cover = dashCover ?? (combatant.isOwner ? getCoverAt(combatant.token) : null);
    if (cover) {
      const status = document.createElement("span");
      status.className = "doombc-combat-action-usage";
      if (dashCover) status.dataset.doombcCoverDash = "";
      else status.dataset.doombcCoverRegion = cover.id;
      const key = dashCover ? `${prefix}.CoverDashStatus` : "DOOMBC.Cover.Nearby";
      status.textContent = game.i18n.format(key, { name: cover.name, armor: cover.armor });
      const locations = getCoveredLocations(combatant.token, cover.id);
      if (locations.length) status.title = locations.map(location => game.i18n.localize(`DOOMBC.Cover.Location.${location}`)).join(", ");
      panel.append(status);
    }
    const flight = getFlightState(combatant);
    if (flight.band !== "ground") {
      const status = document.createElement("span");
      status.className = "doombc-combat-action-usage";
      status.dataset.doombcFlight = flight.band;
      status.textContent = game.i18n.format(`${prefix}.FlightStatus`, {
        band: game.i18n.localize(`${prefix}.FlightBand.${flight.band}`),
        mode: game.i18n.localize(`${prefix}.FlightMode.${flight.mode}`)
      });
      panel.append(status);
    }
    const spent = Object.entries(getTurnActionUsage(combatant))
      .filter(([, used]) => used)
      .map(([type]) => game.i18n.localize(`${prefix}.Type.${combatActionTypes[type]}`));
    if (spent.length) {
      const usage = document.createElement("span");
      usage.className = "doombc-combat-action-usage";
      usage.textContent = game.i18n.format(`${prefix}.UsedTypes`, { types: spent.join(", ") });
      panel.append(usage);
    }
    const aimBonus = getAimBonus(combatant);
    if (aimBonus) {
      const aim = document.createElement("span");
      aim.className = "doombc-combat-action-usage";
      aim.dataset.doombcAimBonus = String(aimBonus);
      aim.textContent = game.i18n.format(`${prefix}.AimStatus`, { bonus: aimBonus });
      panel.append(aim);
    }
    const buttons = combatant.isOwner ? document.createElement("div") : null;
    if (buttons) {
      buttons.className = "doombc-combat-action-buttons";
      for (const [kind, label] of Object.entries(controls)) buttons.append(makeSpendButton(combatant, kind, label));
      buttons.append(makeRecordButton(combatant));
      if (combatant.token) {
        const armed = document.createElement("button");
        armed.type = "button";
        armed.dataset.doombcMeleeArmed = "";
        const ready = isMeleeArmed(combatant);
        armed.setAttribute("aria-pressed", String(ready));
        armed.textContent = game.i18n.localize(ready ? "DOOMBC.Melee.Armed" : "DOOMBC.Melee.Unarmed");
        armed.title = game.i18n.localize("DOOMBC.Melee.ArmedHint");
        bindTrackerClick(armed, () => setMeleeArmed(combatant, !isMeleeArmed(combatant)));
        buttons.append(armed);
      }
      const delayedAttack = getDelayedAction(combatant)?.status === "available";
      const ownTurn = combat.combatant?.id === combatant.id;
      if (ownTurn || delayedAttack) buttons.append(makeAttackButton(combatant, delayedAttack));
      if (delayedAttack) buttons.append(makeAimButton(combatant, { delayed: true }));
      if (ownTurn && getCurrentMovementAction(combatant)?.phase !== "followUp") {
        buttons.append(makeAimButton(combatant), makeAimButton(combatant, { full: true }));
      }
    }
    addDelayControls(panel, buttons, combatant);
    if (buttons) panel.append(buttons);
    addMovementControls(panel, combatant);
    addPostureControls(panel, combatant);
    addSimultaneousAction(panel, combatant);
    addOngoingAction(panel, combatant);
    row.append(panel);
  }
}
