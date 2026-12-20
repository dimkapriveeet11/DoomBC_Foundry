import { getFlyerRating } from "../character/flyer.js";
import { getActorSize, getRatedTrait } from "../character/traits.js";
import { getHovererRating } from "../character/wild-psyker.js";
import { rollBasicTestToChat } from "../chat/test-chat.js";
import { getBasicTestDetails } from "../rules/basic-test.js";
import {
  getActionSpendError, getAimBonus, getCurrentMovementAction, getTraversalResult, getVaultResults,
  isProne, requireActionSpend, updateActionEconomy
} from "./action-economy.js";
import { getInitiativeDetails } from "./initiative.js";
import { rollVaultTests } from "./vault.js";
import { getCoverAt } from "./cover.js";
import { getTraversalPlan, rollTraversal, traversalVariants } from "./traversal.js";
import { flightBands, getAltitudeTransitions, getFlightState } from "./flight.js";
import { metresPerUnit } from "./scene-scale.js";
import { isDeepContactSubject } from "./deep-contact-state.js";
import { measureDifficultTerrain, measureRecordedTerrain } from "./difficult-terrain.js";
import { resolveTerrainRisk } from "./terrain-risk.js";
import { areBasesInContact, getBaseContactOnSegment, tokenAtPosition } from "./base-contact.js";
import { areMeleeEnemies } from "./melee.js";
import { getStance } from "./stance-state.js";
import { getGrapple, getGrappleDragAllowed } from "./grapple-state.js";
import { getStatusActionError } from "./status-rules.js";
import { getDivineProtection } from "./death-state.js";

const movementTypes = ["movement", "physical"];
export const movementActions = Object.freeze({
  half: Object.freeze({ cost: "half", range: "half", label: "MovementHalf" }),
  full: Object.freeze({ cost: "full", range: "full", label: "MovementFull" }),
  run: Object.freeze({ cost: "full", range: "run", label: "MovementRun" }),
  charge: Object.freeze({ cost: "full", range: "charge", label: "MovementCharge" }),
  disengage: Object.freeze({ cost: "full", range: "half", label: "MovementDisengage" }),
  vault: Object.freeze({ cost: "half", range: "half", label: "MovementVault" }),
  coverDash: Object.freeze({ cost: "full", range: "full", label: "MovementCoverDash" }),
  climb: Object.freeze({ cost: "full", label: "MovementClimb" }),
  jump: Object.freeze({ cost: "full", label: "MovementJump" })
});
const mentalMovementTypes = [...movementTypes, "mental"];
const chargeTypes = [...movementTypes, "attack", "melee"];
const prefix = "DOOMBC.CombatActions.";
const distanceTolerance = 0.000001;
export const minimumChargeDistance = 4;

// DoomBC Core, pp. 29–30 and 32. Distances are in metres.
export function getMovementDetails(actor, { combatant } = {}) {
  const { agilityBonus } = getInitiativeDetails(actor);
  const size = getActorSize(actor);
  const speeds = { ground: Math.max(0.5, agilityBonus + size) };
  if (actor?.items) {
    speeds.burrower = getRatedTrait(actor, "burrower");
    speeds.hoverer = getHovererRating(actor);
    speeds.flyer = getFlyerRating(actor);
  }
  const modes = {};
  for (const [mode, speed] of Object.entries(speeds)) {
    if (speed === null) continue;
    const standingSpeed = mode === "ground" && getStance(combatant).id === "spring" ? Math.max(0, speed - 2) : speed;
    const effectiveSpeed = isProne(actor) ? standingSpeed / 2 : standingSpeed;
    modes[mode] = { speed: effectiveSpeed, half: effectiveSpeed, full: effectiveSpeed * 2, run: effectiveSpeed * 6 };
  }
  return { agilityBonus, size, modes };
}

export function getDodgeLeapDistance(combatant) {
  const { modes } = getMovementDetails(combatant.actor);
  const mode = getFlightState(combatant).mode;
  return (modes[mode] ?? modes.ground).speed + (getStance(combatant).id === "spring" ? 2 : 0);
}

export function getMovementRange(mode, kind) {
  return kind === "charge" ? mode.speed * 3 : mode[movementActions[kind].range];
}

function measureRecordedPath(token, waypoints = token?.movementHistory) {
  if (!(waypoints?.length > 1)) return { distance: 0, diagonals: 0 };
  const { distance, diagonals = 0 } = token.measureMovementPath(waypoints);
  return { distance: distance * metresPerUnit(token), diagonals };
}

function getMovementStart(token) {
  const { distance, diagonals } = measureRecordedPath(token);
  return {
    startDistance: distance, startDiagonals: diagonals, startWaypointCount: token?.movementHistory?.length ?? 0,
    startDiagonalRule: token?.parent?.grid?.diagonals ?? null
  };
}

export function getGrappleMovement(combatant, limit) {
  return { id: foundry.utils.randomID(), kind: "grapple", mode: "ground", phase: "moving", limit,
    ...getMovementStart(combatant.token), prone: isProne(combatant.actor), round: combatant.parent.round };
}

function getMovementBaseline(token, action) {
  const rule = token?.parent?.grid?.diagonals ?? null;
  if (Number.isSafeInteger(action.startWaypointCount) && action.startDiagonalRule !== rule) {
    return measureRecordedPath(token, token?.movementHistory?.slice(0, action.startWaypointCount));
  }
  return { distance: action.startDistance, diagonals: action.startDiagonals };
}

// DoomBC Core, p. 31. Round the action's total after measuring the whole path.
function countMovement(token, action, metres, diagonals) {
  const grid = token?.parent?.grid;
  const rules = globalThis.CONST?.GRID_DIAGONALS;
  if (!(diagonals > 0) || !grid?.isSquare || !rules ||
      (grid.diagonals !== rules.EXACT && grid.diagonals !== rules.APPROXIMATE) ||
      (action.traversal && action.traversal.stage !== "runUp")) return metres;
  return Math.min(metres, Math.floor(metres + distanceTolerance));
}

export function getMovementAction(combatant) {
  const action = getCurrentMovementAction(combatant);
  if (!action) return null;
  const progress = action.phase === "moving" ? movementProgress(combatant, action) : { distance: action.distance };
  return {
    ...action, ...(action.originCover && { originCover: { ...action.originCover } }),
    ...(action.traversal && { traversal: { ...action.traversal } }),
    ...progress, limit: action.phase === "moving" ? movementLimit(combatant, action) : action.limit
  };
}

function isVerticalJump(action) {
  return action.kind === "jump" && action.traversal?.stage === "travel" && action.traversal.vertical;
}

function movementProgress(combatant, action) {
  const token = combatant.token;
  if (token && isVerticalJump(action)) {
    return { distance: Math.max(0, (token.elevation - action.traversal.originElevation) * metresPerUnit(token)) };
  }
  const measured = measureRecordedPath(token);
  const baseline = getMovementBaseline(token, action);
  const rawDistance = Math.max(0, measured.distance - baseline.distance);
  const difficultDistance = measureRecordedTerrain(token, action).distance;
  const distance = countMovement(token, action, rawDistance + difficultDistance, measured.diagonals - baseline.diagonals);
  return { distance, ...(difficultDistance > 0 && { difficultDistance }),
    ...(difficultDistance > 0 || distance < rawDistance ? { rawDistance } : {}) };
}

function movementLimit(combatant, action) {
  if (action.traversal) return action.limit;
  if (!isProne(combatant.actor)) return action.limit;
  if (action.kind === "run" || action.kind === "charge") return 0;
  return action.prone ? action.limit : action.limit / 2;
}

function fail(key) {
  throw new Error(game.i18n.localize(`${prefix}${key}`));
}

export function requireMovementAction(combatant, id, phase) {
  if (!combatant.isOwner) fail("Permission");
  const action = getCurrentMovementAction(combatant);
  if (!action || action.id !== id || action.phase !== phase) fail("MovementUnavailable");
  return action;
}

export function startMovementAction(combatant, kind, { mode, followUpId, opponentIds = [], traversal } = {}) {
  const combat = combatant.parent;
  const round = combat?.round;
  return updateActionEconomy(combatant, async save => {
    if (isDeepContactSubject(combatant.token)) throw new Error(game.i18n.localize("DOOMBC.DeepContact.SubjectMovement"));
    if (typeof kind !== "string" || !Object.hasOwn(movementActions, kind)) fail("UnknownAction");
    if (getDivineProtection(combatant.actor) && kind !== "half") fail("DivineMovementOnly");
    const { modes } = getMovementDetails(combatant.actor, { combatant });
    const flight = getFlightState(combatant);
    mode ??= flight.mode;
    if (flight.band !== "ground" && mode !== flight.mode) fail("MovementModeInvalid");
    if (!Object.hasOwn(modes, mode)) fail("MovementModeInvalid");
    const plan = Object.hasOwn(traversalVariants, kind) ? getTraversalPlan(kind, traversal) : null;
    if (plan && mode !== "ground") fail("MovementModeInvalid");
    const definition = movementActions[kind];
    const checkStart = () => {
      if (combat?.round !== round) fail("TurnChanged");
      if (kind === "run" && isProne(combatant.actor)) fail("ProneRun");
      if (kind === "charge" && isProne(combatant.actor)) fail("ProneCharge");
      if (kind === "charge" && getMovementRange(modes[mode], kind) < minimumChargeDistance) fail("ChargeSpeed");
      const stance = getStance(combatant).id;
      if (stance !== "standard" && mode !== "ground") fail("StanceMovement");
      if (stance === "palisade" && ["run", "charge"].includes(kind)) fail("StancePalisadeMovement");
      if (plan?.running && isProne(combatant.actor)) fail("JumpRunUpProne");
      if (followUpId) {
        if (definition.cost !== "half") fail("UnknownAction");
        requireMovementAction(combatant, followUpId, "followUp");
      } else if (getCurrentMovementAction(combatant)) fail("MovementPending");
      const types = kind === "charge" ? chargeTypes : kind === "vault" || kind === "coverDash" ? mentalMovementTypes : movementTypes;
      return requireActionSpend(combatant, followUpId ? "free" : definition.cost, types, {
        grappleAllowed: mode === "ground" && getGrappleDragAllowed(combatant, kind)
      });
    };
    let cost = checkStart();
    const originCover = kind === "coverDash" ? getCoverAt(combatant.token) : null;
    if (kind === "coverDash" && !originCover) fail("CoverDashStart");
    let vault;
    if (kind === "vault") {
      vault = await rollVaultTests(combatant, opponentIds, { disadvantage: Boolean(followUpId) });
      cost = checkStart();
    }
    const trackRunUp = Boolean(plan?.running && combatant.token);
    let result;
    if (plan && !trackRunUp) {
      result = await rollTraversal(combatant.actor, plan, { speed: modes.ground.speed, runUp: plan.runUp, combatant });
      cost = checkStart();
    }
    const action = {
      id: foundry.utils.randomID(), kind, mode, phase: "moving",
      limit: plan ? result?.limit ?? plan.runUp : getMovementRange(modes[mode], kind),
      ...getMovementStart(combatant.token), prone: isProne(combatant.actor), ...(originCover && { originCover }),
      ...((kind === "charge" || kind === "jump") && { aimBonus: getAimBonus(combatant) }),
      ...(plan && { traversal: { ...plan, stage: trackRunUp ? "runUp" : "travel", originElevation: combatant.token?.elevation ?? 0 } })
    };
    const resolved = result ? { ...result, kind, variant: plan.variant, actionId: action.id } : null;
    const canMove = !resolved || resolved.limit > 0;
    await save({
      ...cost, movementAction: canMove ? action : null, ...(kind === "run" && { running: true }),
      ...(vault && { vaultResults: [...getVaultResults(combatant), { ...vault, actionId: action.id,
        ...(!vault.test && followUpId && { disadvantage: true }) }] }),
      ...(plan && { traversalResult: resolved })
    });
    return canMove ? action : { ...action, phase: "resolved", result: resolved };
  });
}

export function getMovementAltitudeTransitions(combatant) {
  if (getStance(combatant).id !== "standard") return [];
  const action = getCurrentMovementAction(combatant);
  const options = getAltitudeTransitions(combatant);
  if (!action) return options;
  if (action.kind !== "charge" || action.altitudeChanged || action.mode !== "flyer") return [];
  const { band } = getFlightState(combatant);
  return options.filter(option => option.mode === "flyer" &&
    ((band === "near" && option.to === "low") || (band === "low" && option.to === "near")));
}

export function startAltitudeChange(combatant, to, { mode, elevation } = {}) {
  if (getDivineProtection(combatant.actor)) fail("DivineMovementOnly");
  const combat = combatant.parent;
  const round = combat?.round;
  return updateActionEconomy(combatant, async save => {
    if (combat?.round !== round) fail("TurnChanged");
    if (!combatant.isOwner) fail("Permission");
    if (getStance(combatant).id !== "standard") fail("StanceMovement");
    if (isDeepContactSubject(combatant.token)) throw new Error(game.i18n.localize("DOOMBC.DeepContact.SubjectMovement"));
    const charge = getCurrentMovementAction(combatant);
    if (charge && charge.kind !== "charge") fail("MovementPending");
    const transition = getMovementAltitudeTransitions(combatant).find(option => option.to === to && (!mode || option.mode === mode));
    if (!transition) fail("FlightTransitionInvalid");
    const { token } = combatant;
    const current = getFlightState(combatant);
    const changes = requireActionSpend(combatant, charge ? "free" : transition.cost, movementTypes);
    const target = elevation ?? transition.elevation;
    const height = (target - current.surfaceElevation) * metresPerUnit(token);
    if (!Number.isFinite(target) || (to === "near" && (height <= 0 || height > 2 + distanceTolerance)) ||
        ((to === "low" || to === "high") && height <= 2)) fail("FlightElevationInvalid");
    const previousElevation = token?.elevation;
    if (token && to !== "ground" && (flightBands.indexOf(to) > flightBands.indexOf(current.band) ?
      target <= previousElevation : target >= previousElevation)) fail("FlightElevationInvalid");
    const speed = getMovementDetails(combatant.actor).modes[transition.mode]?.half;
    if (!Number.isFinite(speed)) fail("FlightTransitionInvalid");

    const id = foundry.utils.randomID();
    const flight = { band: to, mode: to === "ground" ? "ground" : transition.mode,
      surfaceElevation: to === "ground" ? target : current.surfaceElevation, changeId: id };
    const previousFlight = token?.getFlag("doombc", "flight") ?? null;
    try {
      if (token) {
        const completed = await token.move({ elevation: target, action: "fly", flags: { doombc: { flight } } }, { animate: false });
        if ((!completed && target !== previousElevation) || token.elevation !== target || token.getFlag("doombc", "flight")?.changeId !== id) {
          fail("FlightMoveFailed");
        }
      }
      if (combat.round !== round || combat.combatant?.id !== combatant.id) fail("TurnChanged");
      const action = charge ? { ...charge, altitudeChanged: true } :
        { id, kind: "altitude", mode: transition.mode, phase: "moving", limit: speed,
          ...getMovementStart(token), prone: isProne(combatant.actor) };
      await save({ ...changes, movementAction: action, ...(!token && { flight }) });
      return action;
    } catch (error) {
      if (token && (token.getFlag("doombc", "flight")?.changeId === id ||
          (token.elevation === target && target !== previousElevation))) {
        try {
          await token.move({ elevation: previousElevation, action: "displace", flags: { doombc: { flight: previousFlight } } }, { animate: false });
          if (token.elevation !== previousElevation || token.getFlag("doombc", "flight")?.changeId === id) fail("FlightMoveFailed");
        } catch (restoreError) {
          throw new AggregateError([error, restoreError], game.i18n.localize(`${prefix}FlightRestoreFailed`));
        }
      }
      throw error;
    }
  });
}

function getChargeContact(token, target, action) {
  if (areBasesInContact(token, target)) return token;
  if (action.kind !== "jump") return null;
  const path = token?.movementHistory?.slice(Math.max(0, action.startWaypointCount - 1)) ?? [];
  for (let index = 1; index < path.length; index++) {
    const end = path[index];
    if (end.action === "displace" || globalThis.CONFIG?.Token?.movement?.actions[end.action]?.teleport) continue;
    const contact = getBaseContactOnSegment(token, target, path[index - 1], end);
    if (contact) return tokenAtPosition(token, contact);
  }
  return null;
}

function isChargeReady(action) {
  return action?.phase === "moving" && (action.kind === "charge" ||
    (action.kind === "jump" && action.traversal?.stage === "travel"));
}

function getChargeTargets(combatant, action) {
  const token = combatant.token;
  return Array.from(combatant.parent.combatants?.values() ?? []).filter(target =>
    target !== combatant && target.actor && !target.isDefeated && !target.actor.statuses?.has("dead") &&
    target.visible !== false && (globalThis.game?.user?.isGM || (!target.token?.hidden && !target.token?.isSecret)) &&
    (!token || areMeleeEnemies(token, target.token))
  ).flatMap(target => {
    const contact = token && getChargeContact(token, target.token, action);
    return !token || contact ? [{ target, contact }] : [];
  });
}

export function getChargeAttackTargets(combatant) {
  const action = getCurrentMovementAction(combatant);
  if (!isChargeReady(action) || isProne(combatant.actor)) return [];
  return getChargeTargets(combatant, action).map(({ target }) => target);
}

// DoomBC Core, pp. 29 and 37. A jump uses its own travel limit and may strike along the flight path.
export function requireChargeAttack(combatant, actionId, target, manualDistance) {
  const action = requireMovementAction(combatant, actionId, "moving");
  if (!isChargeReady(action)) fail("ChargeUnavailable");
  if (isProne(combatant.actor)) fail("ProneCharge");
  if (getStance(combatant).id === "palisade") fail("StancePalisadeMovement");
  const progress = movementProgress(combatant, action);
  const travelled = combatant.token ? progress.rawDistance ?? progress.distance : manualDistance;
  const jump = action.kind === "jump";
  if (!Number.isFinite(travelled) || travelled <= distanceTolerance ||
      (!jump && travelled + distanceTolerance < minimumChargeDistance)) fail(jump ? "JumpChargeUnavailable" : "ChargeMinimum");
  if ((combatant.token ? progress.distance : travelled) > action.limit + distanceTolerance) fail("ChargeDistance");
  const entry = getChargeTargets(combatant, action).find(candidate => candidate.target === target);
  if (!entry) fail("ChargeContact");
  const changes = requireActionSpend(combatant, "free", jump ? chargeTypes : movementTypes);
  const traversal = jump ? getTraversalResult(combatant) : null;
  if (jump && traversal?.actionId !== action.id) fail("JumpChargeUnavailable");
  return {
    action, contact: entry.contact ?? combatant.token, travelled,
    changes: { ...changes, movementAction: null, ...(jump && { traversalResult: { ...traversal, charge: true } }) }
  };
}

export function finishJumpRunUp(combatant, id) {
  return updateActionEconomy(combatant, async save => {
    const action = requireMovementAction(combatant, id, "moving");
    if (action.kind !== "jump" || action.traversal.stage !== "runUp") fail("MovementUnavailable");
    const progress = movementProgress(combatant, action);
    const runUp = progress.rawDistance ?? progress.distance;
    if (runUp + distanceTolerance < 4) fail("JumpRunUpRequired");
    if (isProne(combatant.actor)) fail("JumpRunUpProne");
    requireActionSpend(combatant, "free", movementTypes);
    const result = await rollTraversal(combatant.actor, action.traversal, { runUp, combatant });
    if (requireMovementAction(combatant, id, "moving").traversal.stage !== "runUp") fail("MovementUnavailable");
    if (isProne(combatant.actor)) fail("JumpRunUpProne");
    requireActionSpend(combatant, "free", movementTypes);
    const next = {
      ...action, limit: result.limit, ...getMovementStart(combatant.token),
      traversal: { ...action.traversal, stage: "travel", originElevation: combatant.token.elevation ?? 0,
        runUpTerrain: measureRecordedTerrain(combatant.token, action).modifier }
    };
    const resolved = { ...result, kind: action.kind, variant: action.traversal.variant, actionId: id, runUp };
    await save({ movementAction: result.limit > 0 ? next : null, traversalResult: resolved });
    return resolved;
  });
}

export function finishMovementAction(combatant, id, { charge = false } = {}) {
  return updateActionEconomy(combatant, async save => {
    const action = requireMovementAction(combatant, id, "moving");
    if (action.kind === "coverDash" && !getCoverAt(combatant.token)) fail("CoverDashEnd");
    const { distance } = movementProgress(combatant, action);
    const next = action.kind === "full" ? { ...action, phase: "followUp", distance } : null;
    if (charge) {
      if (getStance(combatant).id === "palisade") fail("StancePalisadeMovement");
      const result = getTraversalResult(combatant);
      if (action.kind !== "jump" || result?.actionId !== id || isProne(combatant.actor) ||
          (combatant.token && distance <= distanceTolerance)) fail("JumpChargeUnavailable");
      const changes = requireActionSpend(combatant, "free", [...movementTypes, "attack", "melee"]);
      if (!await resolveTerrainRisk(combatant, action, action.traversal.runUpTerrain, save)) return null;
      await save({ ...changes, movementAction: null, traversalResult: { ...result, charge: true },
        meleeAttackRound: combatant.parent.round });
    } else await save({ movementAction: next });
    return next;
  });
}

export function skipFullMoveFollowUp(combatant, id) {
  return updateActionEconomy(combatant, async save => {
    requireMovementAction(combatant, id, "followUp");
    await save({ movementAction: null });
  });
}

export async function spendFullMoveFollowUp(combatant, id, { types = [], test } = {}) {
  const options = test ? { ...test, disadvantage: true } : null;
  await updateActionEconomy(combatant, async save => {
    requireMovementAction(combatant, id, "followUp");
    const changes = requireActionSpend(combatant, "free", types);
    if (types.includes("attack")) fail("MovementFollowUpAttack");
    if (options) getBasicTestDetails(combatant.actor, options);
    await save({ ...changes, movementAction: null });
  });
  return options ? rollBasicTestToChat(combatant.actor, options) : null;
}

function getTraversalPathError(combatant, action, waypoints) {
  if (!action.traversal) return null;
  const [origin, ...destinations] = waypoints;
  if (action.traversal.stage === "runUp" && isProne(combatant.actor)) return "JumpRunUpProne";
  if (action.kind === "jump" && !isVerticalJump(action) && destinations.some(point => point.elevation !== origin.elevation)) {
    return "JumpLevelPath";
  }
  if (isVerticalJump(action) && destinations.some((point, index) => point.x !== origin.x || point.y !== origin.y ||
      point.elevation < waypoints[index].elevation)) return "JumpVerticalPath";
  if (action.traversal.variant === "rope") {
    const upward = destinations.some((point, index) => point.elevation > waypoints[index].elevation);
    const sideways = destinations.some(point => point.x !== origin.x || point.y !== origin.y);
    if (upward || (sideways && waypoints.at(-1).elevation === origin.elevation)) return "ClimbRopeDown";
  }
  return null;
}

export function checkMovementPath(token, movement, operation) {
  const combatant = token.combatant;
  if (!combatant || operation.isUndo || (operation.doombcDeepContact && game.user?.isActiveGM)) return;
  const action = getCurrentMovementAction(combatant);
  const grapple = getGrapple(combatant);
  const status = combatant.parent?.started && (getStatusActionError(combatant.actor, movementTypes) ||
    (getDivineProtection(combatant.actor) && action?.kind !== "half" && "DivineMovementOnly"));
  if (status || grapple && !getGrappleDragAllowed(combatant, action?.kind)) {
    const origin = movement.origin;
    if ([...movement.passed.waypoints, ...movement.pending.waypoints].some(point =>
      point.x !== origin.x || point.y !== origin.y || point.elevation !== origin.elevation || point.level !== origin.level)) {
      ui.notifications.warn(game.i18n.localize(`${prefix}${status || "GrapplePhysicalAction"}`));
      return false;
    }
  }
  if (action?.phase !== "moving") return;
  if (action.kind === "altitude" && [...movement.passed.waypoints, ...movement.pending.waypoints]
    .some(point => point.elevation !== movement.origin.elevation)) {
    ui.notifications.warn(game.i18n.localize(`${prefix}FlightLevelPath`));
    return false;
  }
  const scale = metresPerUnit(token);
  const waypoints = action.traversal ? [movement.origin, ...movement.passed.waypoints, ...movement.pending.waypoints] : [];
  const traversalError = getTraversalPathError(combatant, action, waypoints);
  if (traversalError) {
    ui.notifications.warn(game.i18n.localize(`${prefix}${traversalError}`));
    return false;
  }
  const vertical = isVerticalJump(action);
  const moved = (vertical ? waypoints.at(-1).elevation - movement.origin.elevation : movement.passed.distance + movement.pending.distance) * scale;
  if (moved <= 0) return;
  const posture = isProne(combatant.actor) && (action.kind === "run" || action.kind === "charge");
  const error = posture ? (action.kind === "charge" ? "ProneCharge" : "ProneRun") :
    getActionSpendError(combatant, "free", movementTypes, { grappleAllowed: getGrappleDragAllowed(combatant, action.kind) });
  if (error) {
    ui.notifications.warn(game.i18n.localize(`${prefix}${error}`));
    return false;
  }
  if (action.kind === "coverDash" && !getCoverAt(token, movement.pending.waypoints.at(-1) ?? movement.destination)) {
    ui.notifications.warn(game.i18n.localize(`${prefix}CoverDashEnd`));
    return false;
  }
  const limit = movementLimit(combatant, action);
  const baseline = getMovementBaseline(token, action);
  const traveled = vertical ? Math.max(0, (movement.origin.elevation - action.traversal.originElevation) * scale) :
    Math.max(0, movement.history.distance * scale - baseline.distance);
  const previousDiagonals = (movement.history.diagonals ?? 0) - baseline.diagonals;
  const diagonals = previousDiagonals + (movement.passed.diagonals ?? 0) + (movement.pending.diagonals ?? 0);
  const previousTerrain = vertical ? 0 : measureRecordedTerrain(token, action, movement.history.recorded?.waypoints).distance;
  const nextTerrain = vertical || !Number.isSafeInteger(action.startWaypointCount) ? 0 :
    measureDifficultTerrain(token, [movement.origin, ...(movement.passed.waypoints ?? []), ...(movement.pending.waypoints ?? [])], action).distance;
  const total = countMovement(token, action, traveled + previousTerrain + moved + nextTerrain, diagonals);
  if (limit > 0 && total <= limit + distanceTolerance) return;
  const alreadyUsed = countMovement(token, action, traveled + previousTerrain, previousDiagonals);
  const remaining = Math.max(0, limit - alreadyUsed);
  const formatted = new Intl.NumberFormat(game.i18n.lang, { maximumFractionDigits: 2 }).format(remaining);
  ui.notifications.warn(game.i18n.format(`${prefix}MovementTooFar`, { remaining: formatted }));
  return false;
}
