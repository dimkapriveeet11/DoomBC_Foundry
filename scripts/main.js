import { applyRace } from "./character/apply-race.js";
import { setCharacteristicMethod } from "./character/set-characteristic-method.js";
import { generateCharacteristics } from "./character/generate-characteristics.js";
import { selectGenerationSet } from "./character/select-generation-set.js";
import { assignGenerationResult } from "./character/assign-generation-result.js";
import { confirmGenerationAssignments } from "./character/confirm-generation-assignments.js";
import { applyCharacteristicShift } from "./character/apply-characteristic-shift.js";
import { setPointBuyValue } from "./character/set-point-buy-value.js";
import { confirmPointBuy } from "./character/confirm-point-buy.js";
import { setStartingExperience } from "./character/set-starting-experience.js";
import { getStartingResourceDetails } from "./character/starting-resources.js";
import { applySubrace } from "./character/apply-subrace.js";
import { skipSubrace } from "./character/skip-subrace.js";
import { applyArchetype } from "./character/apply-archetype.js";
import { listCoreRaces, listCoreArchetypes } from "./data/core-character-profiles.js";
import { listCoreSubraces } from "./data/core-subraces.js";
import { listSpliceAdaptations } from "./data/splice-adaptations.js";
import { listEliteArchetypes } from "./data/elite-archetypes.js";

import { generateAspirations } from "./character/generate-aspirations.js";
import { selectAspiration } from "./character/select-aspiration.js";
import { setAspirationChoice } from "./character/set-aspiration-choice.js";
import { confirmAspirations } from "./character/confirm-aspirations.js";

import { setPatronage } from "./character/set-patronage.js";
import { setPatronageStereotype } from "./character/set-patronage-stereotype.js";
import { changePatronage, getPatronageChangeDetails } from "./character/change-patronage.js";
import { changeAptitude, setAptitudes } from "./character/set-aptitudes.js";
import { getAptitudePair, listAptitudes } from "./data/aptitudes.js";
import { getStartingAbilities, confirmStartingAbilities } from "./character/starting-abilities.js";
import {
  getStartingEquipment,
  planStartingEquipment,
  confirmStartingEquipment
} from "./character/starting-equipment.js";
import { openStartingEquipment, registerStartingEquipmentMenu } from "./character/starting-equipment-ui.js";

import {
  getAdvancementRelation,
  getAdvancementCost,
  getAdvancementCostDetails,
  getCharacteristicAdvancementCost,
  getCharacteristicAdvancementCostDetails
} from "./character/advancement-costs.js";

import {
  getAvailableExperience,
  purchaseCharacteristicAdvancement
} from "./character/purchase-characteristic-advancement.js";

import {
  purchaseSkillAdvancement
} from "./character/purchase-skill-advancement.js";

import {
  purchaseTalent,
  getTalentPurchaseDetails
} from "./character/purchase-talent.js";
import {
  applyEliteArchetypeBenefits, getEliteArchetypePurchaseDetails, listOwnedEliteArchetypes, purchaseEliteArchetype, registerEliteArchetype,
  setPossessedDemon
} from "./character/purchase-elite-archetype.js";
import { preUpdateCultElitePatronage } from "./character/elite-archetype-benefits.js";

import {
  checkTalentPrerequisites,
  assertTalentPrerequisites,
  getCharacteristicValue
} from "./character/talent-prerequisites.js";
import { getBasePsyRating, getPsyRatingForTalentRequirements, getVerminousConduitBonus, usesDarkArts } from "./character/psy-rating.js";
import { getRegenerationRating } from "./character/regeneration.js";
import { getUnnaturalCharacteristicRating } from "./character/traits.js";
import {
  getGladiatorMomentumDetails, getHierophantHordeDetails, getNoteWarriorMusicDetails, getRavenCombatDetails
} from "./character/cult-champion-details.js";
import { getMonarchVassalDetails, registerMonarchVassal, selectMonarchVassal } from "./character/monarch-vassals.js";
import { getChainsShieldDetails, getHovererRating } from "./character/wild-psyker.js";
import { getElectroPriestDetails, getMalagraCoilDetails, getTechThrallHordeMagnitude } from "./character/mechanicum-benefits.js";
import { getFlyerRating } from "./character/flyer.js";
import { setEliteEquipmentEquipped } from "./character/elite-equipment.js";
import { listVeteranAdaptationEquipment } from "./character/veteran-adaptation.js";
import { getNagaInfamyRewards, preUpdateNaga, selectNagaInfamyReward } from "./character/naga-infamy.js";
import { getMaxInfamyPoints, preUpdatePariah } from "./character/infamy-points.js";

import { DoomBCRaceData } from "./data/race-data.js";
import { DoomBCSubraceData } from "./data/subrace-data.js";
import { DoomBCArchetypeData } from "./data/archetype-data.js";
import { DoomBCAspirationData } from "./data/aspiration-data.js";
import { DoomBCSkillData } from "./data/skill-data.js";
import { DoomBCTalentData } from "./data/talent-data.js";
import { DoomBCCharacterData } from "./data/character-data.js";

import {
  SKILLS,
  getSkillDefinition,
  getSkillDisplayName,
  resolveSkillPatronage
} from "./data/skill-catalog.js";

import {
  TALENTS,
  getTalentDefinition,
  getTalentDisplayName
} from "./data/talent-catalog.js";

import { logger } from "./core/logger.js";
import { DOOMBC } from "./core/config.js";
import { combatRoundSeconds, getInitiativeDetails, registerCombatInitiative } from "./combat/initiative.js";
import {
  combatActionTypes, getActionEconomy, getAimBonus, getDashCover, getDelayedAction, getSimultaneousAction, getTurnActionUsage, refreshTurnResources,
  getRunAttackModifier, getStandResult, getTerrainRisk, getTraversalResult, getVaultResults, isDisengaging, isProne, isRunning, spendAction,
  spendDelayedAction, startDelay
} from "./combat/action-economy.js";
import {
  advanceOngoingAction, getOngoingAction, interruptOngoingAction, recordOngoingActionTest, startOngoingAction
} from "./combat/ongoing-actions.js";
import { advanceSimultaneousAction, getSimultaneousActionOrder, startSimultaneousAction } from "./combat/simultaneous-actions.js";
import {
  checkMovementPath, finishJumpRunUp, finishMovementAction, getChargeAttackTargets, getDodgeLeapDistance, getMovementAction, getMovementDetails, skipFullMoveFollowUp,
  spendFullMoveFollowUp, startAltitudeChange, startMovementAction
} from "./combat/movement.js";
import { registerPostureTrackerHooks, renderCombatActions } from "./combat/action-tracker.js";
import { dropProne, finishJumpStand, jumpStand, standUp } from "./combat/posture.js";
import {
  damageCover, getAttackCover, getCoverArmor, getCoverAt, getCoveredLocations,
  listCoverAt, refreshCoverTracker, renderCoverHUD, renderCoverRegionConfig, setCoveredLocations
} from "./combat/cover.js";
import { getAltitudeTransitions, getFlightState, renderFlightSceneConfig } from "./combat/flight.js";
import {
  checkBaseMovement, drawTokenBase, getTokenBase, getTokenBaseRadius, refreshActorBases, renderTokenBaseConfig
} from "./combat/token-base.js";
import {
  areBasesInContact, getBaseContacts, refreshBaseContactTracker, refreshBaseContactVisibility, renderBaseContactSceneConfig
} from "./combat/base-contact.js";
import {
  checkDeepContactMovement, clearDeletedDeepContact, endDeepContact, followDeepContact,
  renderDeepContactHUD, restoreSceneDeepContacts, startDeepContact
} from "./combat/deep-contact.js";
import { getDeepContact } from "./combat/deep-contact-state.js";
import { checkPassageMovement, getPassageWidth, getTightPassage, renderPassageWallConfig } from "./combat/passages.js";
import { getDifficultTerrainAt, measureDifficultTerrain, renderDifficultTerrainConfig } from "./combat/difficult-terrain.js";
import { registerTerrainMovement } from "./combat/terrain-risk.js";
import { resumeStanceAttack, rollBasicAttack, rollChargeAttack, rollFreeAttack, rollMeleeAttack, rollReverseThrow, rollShot, rollSingleShot } from "./combat/attack.js";
import { getDefensiveReaction, getStance } from "./combat/stance-state.js";
import { changeStance, changeWeaponGrips, inspectStances } from "./combat/stances.js";
import { cancelStanceAttack } from "./combat/stance-reactions.js";
import { declineFreeAttack, getFreeAttackOpportunities, recordFreeAttackMovement } from "./combat/free-attacks.js";
import { getEffectiveMeleeProfile, getMeleeOpponents, getMeleeProfile, getWeaponGrip, isMeleeArmed, setMeleeArmed, setMeleeProfile } from "./combat/melee.js";
import { getShootingDetails, getShootingRange, getShootingWeapons, setShootingProfile } from "./combat/shooting.js";
import { fullAim, halfAim } from "./combat/aim.js";
import { acceptHit, getIncomingHits, refreshAttackHitTracker, rollDodge, rollMeleeContest, rollParry, rollWeaponTrip } from "./combat/evasion.js";
import { clearMovedWeaponBrace, getWeaponBrace, setWeaponBrace } from "./combat/weapon-brace.js";
import { getShieldCover } from "./combat/shields.js";
import { getHitLocation, getCalledHitLocation } from "./combat/hit-locations.js";
import { getArmorProfile, getToughnessBonus, resolveHitProtection, setArmorProfile } from "./combat/armor.js";
import { getDamageAttacks, rollAttackDamage } from "./combat/damage.js";
import { applyDamageWounds, getWounds, getWoundTargets, setWounds } from "./combat/wounds.js";
import { refreshWoundTracker, renderWoundApplication } from "./combat/wounds-ui.js";
import { getCombatStatuses, getFatigueLimits, getWorldStatusActors, recoverFatigueAt, registerCombatStatuses, restFatigue, setCombatStatus, setFatigue } from "./combat/status-effects.js";
import { getCriticalEffect, getCriticalOutcomes, resolveCriticalEffect } from "./combat/critical-effects.js";
import { getBloodLoss, getBloodLossLimit } from "./combat/bleeding-state.js";
import { recoverBloodLossAt, resumeBleedingDeath, setBloodLoss } from "./combat/bleeding.js";
import { applyBleedingTreatment, treatBleeding } from "./combat/bleeding-treatment.js";
import { renderBleedingTreatment } from "./combat/bleeding-ui.js";
import { closeDeathScene, endDeathProtection, getDeathChoices, reconcileWorldDeaths, recordDeath, releaseDeathStatus, resolveDeath } from "./combat/death.js";
import { getDeathState } from "./combat/death-state.js";
import { addActorDeathContext, renderDeathDecision } from "./combat/death-ui.js";
import { getRecoveryDetails, getRecoveryState, recoverWoundsAt, setRecoveryMode } from "./combat/healing.js";
import { applyHealingTreatment, finishCombatFirstAid, startCombatFirstAid, treatWounds } from "./combat/healing-treatment.js";
import { addActorHealingContext, renderHealingTreatment } from "./combat/healing-ui.js";
import { getFatigue } from "./combat/status-rules.js";
import { refreshStatusTracker } from "./combat/status-ui.js";
import { getGrapple } from "./combat/grapple-state.js";
import { getGrappleActionOptions, rollGrappleAction } from "./combat/grapple.js";
import { registerGrappleHooks } from "./combat/grapple-sync.js";
import { getBaseDistance } from "./combat/base-distance.js";
import { clearBaseDistanceDisplay, refreshBaseDistanceDisplay, refreshBaseDistanceForToken } from "./combat/base-distance-display.js";
import { getBasicTestDetails, resolveD100Test } from "./rules/basic-test.js";
import { resolveOpposedTest } from "./rules/opposed-test.js";
import { getCombinedTestDetails } from "./rules/combined-test.js";
import { getExtendedTest, startExtendedTest } from "./rules/extended-test.js";
import {
  postTestResult, rollBasicTestToChat, rollCombinedTestToChat, rollOpposedTestToChat, rollExtendedTestToChat,
  recordExtendedTestToChat, settleExtendedCriticalFailureToChat
} from "./chat/test-chat.js";
import { registerSettings } from "./core/settings.js";
import { runMigrations } from "./core/migrations.js";

Hooks.once("init", () => {
  registerSettings();
  registerCombatInitiative();
  registerTerrainMovement([checkDeepContactMovement, checkPassageMovement, checkMovementPath, checkBaseMovement]);
  registerPostureTrackerHooks();
  registerGrappleHooks();
  registerCombatStatuses();
  registerStartingEquipmentMenu();

  CONFIG.Actor.dataModels.character =
    DoomBCCharacterData;

  CONFIG.Item.dataModels.race =
    DoomBCRaceData;

  CONFIG.Item.dataModels.subrace =
    DoomBCSubraceData;

  CONFIG.Item.dataModels.archetype =
    DoomBCArchetypeData;

  CONFIG.Item.dataModels.aspiration =
    DoomBCAspirationData;

  CONFIG.Item.dataModels.skill =
    DoomBCSkillData;

  CONFIG.Item.dataModels.talent =
    DoomBCTalentData;

  game.doombc = {
    config: DOOMBC,
    logger,

    combat: {
      roundSeconds: combatRoundSeconds, getInitiativeDetails, actionTypes: combatActionTypes,
      getActionEconomy, getTurnActionUsage, spendAction,
      rollBasicAttack, rollMeleeAttack, rollShot, rollSingleShot, getShootingDetails, getShootingRange, getShootingWeapons, setShootingProfile,
      getFreeAttackOpportunities, rollFreeAttack, declineFreeAttack, getChargeAttackTargets, rollChargeAttack,
      getStance, changeStance, inspectStances, getDefensiveReaction, getDodgeLeapDistance, resumeStanceAttack, cancelStanceAttack,
      getMeleeOpponents, getMeleeProfile, isMeleeArmed, setMeleeArmed, setMeleeProfile,
      getEffectiveMeleeProfile, getWeaponGrip, changeWeaponGrips, rollReverseThrow,
      getAimBonus, halfAim, fullAim,
      getIncomingHits, rollDodge, rollParry, acceptHit, rollMeleeContest,
      getWeaponBrace, setWeaponBrace, getShieldCover, rollWeaponTrip,
      getHitLocation, getCalledHitLocation,
      getArmorProfile, setArmorProfile, getToughnessBonus, resolveHitProtection,
      getDamageAttacks, rollAttackDamage,
      getWounds, setWounds, getWoundTargets, applyDamageWounds,
      getRecoveryDetails, getRecoveryState, setRecoveryMode, treatWounds, applyHealingTreatment, startCombatFirstAid, finishCombatFirstAid,
      getCriticalEffect, getCriticalOutcomes, resolveCriticalEffect,
      getDeathState, getDeathChoices, recordDeath, resolveDeath, closeDeathScene, endDeathProtection, releaseDeathStatus,
      getBloodLoss, getBloodLossLimit, setBloodLoss, treatBleeding, applyBleedingTreatment,
      getCombatStatuses, setCombatStatus, getFatigue, getFatigueLimits, setFatigue, restFatigue,
      getGrapple, getGrappleActionOptions, rollGrappleAction,
      getDelayedAction, startDelay, spendDelayedAction,
      getSimultaneousAction, getSimultaneousActionOrder, startSimultaneousAction, advanceSimultaneousAction,
      getMovementDetails, getMovementAction, startMovementAction, finishMovementAction, spendFullMoveFollowUp, skipFullMoveFollowUp,
      isDisengaging, isRunning, getRunAttackModifier, getVaultResults,
      isProne, getStandResult, dropProne, standUp, jumpStand, finishJumpStand,
      getDashCover, getCoverAt, listCoverAt, getAttackCover, getCoverArmor, getCoveredLocations, setCoveredLocations, damageCover,
      getFlightState, getAltitudeTransitions, startAltitudeChange,
      getTokenBase, getTokenBaseRadius,
      getBaseDistance,
      areBasesInContact, getBaseContacts,
      getDeepContact, startDeepContact, endDeepContact,
      getPassageWidth, getTightPassage,
      getDifficultTerrainAt, measureDifficultTerrain, getTerrainRisk,
      finishJumpRunUp, getTraversalResult,
      getOngoingAction, startOngoingAction, advanceOngoingAction, recordOngoingActionTest, interruptOngoingAction
    },

    tests: {
      getDetails: getBasicTestDetails,
      resolve: resolveD100Test,
      roll: rollBasicTestToChat,
      resolveOpposed: resolveOpposedTest,
      rollOpposed: rollOpposedTestToChat,
      getCombinedDetails: getCombinedTestDetails,
      rollCombined: rollCombinedTestToChat,
      startExtended: startExtendedTest,
      getExtended: getExtendedTest,
      rollExtended: rollExtendedTestToChat,
      recordExtended: recordExtendedTestToChat,
      settleExtendedCriticalFailure: settleExtendedCriticalFailureToChat,
      postResult: postTestResult
    },

    skills: {
      definitions:
        SKILLS,

      getDefinition:
        getSkillDefinition,

      getDisplayName:
        getSkillDisplayName,

      resolvePatronage:
        resolveSkillPatronage
    },

    talents: {
      definitions:
        TALENTS,

      getDefinition:
        getTalentDefinition,

      getDisplayName:
        getTalentDisplayName,

      checkPrerequisites:
        checkTalentPrerequisites,

      assertPrerequisites:
        assertTalentPrerequisites
    },

    character: {
      listCoreRaces,
      listCoreSubraces,
      listSpliceAdaptations,
      listCoreArchetypes,
      listEliteArchetypes,
      applyRace,

      setCharacteristicMethod,
      generateCharacteristics,
      selectGenerationSet,
      assignGenerationResult,
      confirmGenerationAssignments,

      setPointBuyValue,
      confirmPointBuy,

      applyCharacteristicShift,

      setStartingExperience,
      getStartingResourceDetails,

      applySubrace,
      skipSubrace,

      applyArchetype,

      generateAspirations,
      selectAspiration,
      setAspirationChoice,
      confirmAspirations,

      setPatronage,
      setPatronageStereotype,
      getPatronageChangeDetails,
      changePatronage,
      listAptitudes,
      getAptitudePair,
      setAptitudes,
      changeAptitude,
      getStartingAbilities,
      confirmStartingAbilities,
      getStartingEquipment,
      planStartingEquipment,
      confirmStartingEquipment,
      openStartingEquipment,

      getAdvancementRelation,
      getAdvancementCost,
      getAdvancementCostDetails,

      getCharacteristicAdvancementCost,
      getCharacteristicAdvancementCostDetails,

      getAvailableExperience,
      purchaseCharacteristicAdvancement,
      purchaseSkillAdvancement,
      purchaseTalent,
      getTalentPurchaseDetails,
      listOwnedEliteArchetypes,
      getEliteArchetypePurchaseDetails,
      purchaseEliteArchetype,
      applyEliteArchetypeBenefits,
      setPossessedDemon,
      setEliteEquipmentEquipped,
      listVeteranAdaptationEquipment,
      getCharacteristicValue,
      registerEliteArchetype,
      getBasePsyRating,
      getPsyRatingForTalentRequirements,
      usesDarkArts,
      getVerminousConduitBonus,
      getRegenerationRating,
      getUnnaturalCharacteristicRating,
      getHierophantHordeDetails,
      getNoteWarriorMusicDetails,
      getRavenCombatDetails,
      getGladiatorMomentumDetails,
      getMonarchVassalDetails,
      registerMonarchVassal,
      selectMonarchVassal,
      getHovererRating,
      getChainsShieldDetails,
      getElectroPriestDetails,
      getMalagraCoilDetails,
      getTechThrallHordeMagnitude,
      getFlyerRating,
      getMaxInfamyPoints,
      getNagaInfamyRewards,
      selectNagaInfamyReward,

      checkTalentPrerequisites,
      assertTalentPrerequisites
    }
  };

  logger.info("init");
  logger.debug("Debug logger loaded.");
  logger.info("Config loaded:", DOOMBC);

  logger.debug(
    "Character Data Model registered."
  );

  logger.debug(
    "Race Data Model registered."
  );

  logger.debug(
    "Subrace Data Model registered."
  );

  logger.debug(
    "Archetype Data Model registered."
  );

  logger.debug(
    "Aspiration Data Model registered."
  );

  logger.debug(
    "Skill Data Model registered."
  );

  logger.debug(
    "Talent Data Model registered."
  );
});

Hooks.once("ready", async () => {
  logger.info("ready");

  await runMigrations();
  if (game.user.isActiveGM) {
    for (const combat of game.combats) {
      if (combat.started && combat.combatant) await refreshTurnResources(combat.combatant, { round: combat.round });
    }
    await recoverWoundsAt(game.time.worldTime);
    await reconcileWorldDeaths();
    for (const actor of getWorldStatusActors()) {
      await resumeBleedingDeath(actor).catch(error => logger.warn("Unable to resume DoomBC bleeding death", error));
    }
  }
});

Hooks.on("renderCombatTracker", renderCombatActions);
Hooks.on("renderChatMessageHTML", renderWoundApplication);
Hooks.on("renderChatMessageHTML", renderBleedingTreatment);
Hooks.on("renderChatMessageHTML", renderDeathDecision);
Hooks.on("renderChatMessageHTML", renderHealingTreatment);
Hooks.on("getActorContextOptions", addActorHealingContext);
Hooks.on("getActorContextOptions", addActorDeathContext);
Hooks.on("deleteCombat", reconcileWorldDeaths);
Hooks.on("doombcDeathSessionChanged", () => reconcileWorldDeaths());
Hooks.on("updateActor", refreshWoundTracker);
Hooks.on("updateActor", (actor, changes) => {
  if (changes.flags?.doombc?.fatigue || changes.flags?.doombc?.bleeding) refreshStatusTracker(actor);
});
for (const hook of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) {
  Hooks.on(hook, effect => { if (effect.parent?.documentName === "Actor") refreshStatusTracker(effect.parent); });
}
Hooks.on("updateWorldTime", recoverFatigueAt);
Hooks.on("updateWorldTime", recoverBloodLossAt);
Hooks.on("updateWorldTime", recoverWoundsAt);
for (const hook of ["createChatMessage", "updateChatMessage", "deleteChatMessage"]) Hooks.on(hook, refreshAttackHitTracker);
Hooks.on("renderRegionConfig", renderCoverRegionConfig);
Hooks.on("renderRegionConfig", renderDifficultTerrainConfig);
Hooks.on("renderWallConfig", renderPassageWallConfig);
Hooks.on("renderSceneConfig", renderFlightSceneConfig);
Hooks.on("renderSceneConfig", renderBaseContactSceneConfig);
Hooks.on("updateScene", scene => {
  if (globalThis.canvas?.scene?.id === scene.id) {
    for (const token of canvas.tokens?.placeables ?? []) if (token.document.rendered) drawTokenBase(token);
    refreshBaseDistanceDisplay();
  }
  refreshBaseContactTracker(scene);
});
Hooks.on("createRegion", refreshCoverTracker);
Hooks.on("updateRegion", refreshCoverTracker);
Hooks.on("deleteRegion", refreshCoverTracker);
Hooks.on("renderTokenConfig", renderTokenBaseConfig);
Hooks.on("renderPrototypeTokenConfig", renderTokenBaseConfig);
Hooks.on("renderTokenHUD", renderDeepContactHUD);
Hooks.on("renderTokenHUD", renderCoverHUD);
Hooks.on("drawToken", drawTokenBase);
Hooks.on("refreshToken", drawTokenBase);
Hooks.on("refreshToken", refreshBaseContactVisibility);
Hooks.on("refreshToken", refreshBaseDistanceForToken);
Hooks.on("controlToken", refreshBaseDistanceDisplay);
Hooks.on("targetToken", user => { if (user === game.user) refreshBaseDistanceDisplay(); });
Hooks.on("canvasReady", refreshBaseDistanceDisplay);
Hooks.on("canvasTearDown", clearBaseDistanceDisplay);
Hooks.on("canvasReady", readyCanvas => refreshBaseContactTracker(readyCanvas.scene));
Hooks.on("canvasReady", restoreSceneDeepContacts);
Hooks.on("updateToken", (token, changes) => {
  if (token.rendered) drawTokenBase(token.object);
  refreshBaseDistanceForToken(token.object);
  if (["flags", "hidden", "name", "actorId", "actorLink"].some(key => key in changes)) refreshBaseContactTracker(token.parent);
});
for (const hook of ["createItem", "updateItem", "deleteItem"]) {
  Hooks.on(hook, item => {
    if (["weapon", "armor"].includes(item.type) && item.actor && ui.combat?.viewed?.combatants.some(combatant => combatant.actor === item.actor)) ui.combat.render();
    if (!refreshActorBases(item)) return;
    refreshBaseContactTracker(canvas.scene);
    refreshBaseDistanceDisplay();
  });
}
Hooks.on("moveToken", followDeepContact);
Hooks.on("moveToken", (token, movement, operation, user) => {
  clearMovedWeaponBrace(token, movement, operation, user)?.catch(error => {
    logger.warn("DoomBC weapon brace could not be cleared after movement.", error);
  });
  recordFreeAttackMovement(token, movement, operation, user)?.catch(error => {
    logger.warn("DoomBC free attack trigger failed.", error);
    ui.notifications.warn(game.i18n.localize("DOOMBC.FreeAttack.RecordFailed"));
  });
});
Hooks.on("deleteToken", clearDeletedDeepContact);
for (const hook of ["createToken", "moveToken", "deleteToken"]) {
  Hooks.on(hook, token => refreshBaseContactTracker(token.parent));
}
for (const hook of ["createWall", "updateWall", "deleteWall"]) {
  Hooks.on(hook, wall => refreshBaseContactTracker(wall.parent));
}
Hooks.on("preUpdateActor", preUpdateNaga);
Hooks.on("preUpdateActor", preUpdatePariah);
Hooks.on("preUpdateActor", preUpdateCultElitePatronage);
