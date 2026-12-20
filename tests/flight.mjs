import assert from "node:assert/strict";
import { getActionEconomy, refreshTurnResources } from "../scripts/combat/action-economy.js";
import { getAltitudeTransitions, getFlightState } from "../scripts/combat/flight.js";
import { checkMovementPath, finishMovementAction, getMovementAction, startAltitudeChange, startMovementAction } from "../scripts/combat/movement.js";
import { getBasicTestDetails, rollBasicTest } from "../scripts/rules/basic-test.js";
import { getCombinedTestDetails } from "../scripts/rules/combined-test.js";

let lastId = 0;
globalThis.foundry = { utils: { randomID: () => String(++lastId) } };
globalThis.game = { i18n: { lang: "en", localize: key => key, format: key => key } };
globalThis.ui = { notifications: { warn() {} } };
const skill = (key, advance) => ({ type: "skill", system: { key, advance, specialization: "" } });
const trait = (traitKey, traitRating) => ({ type: "trait", flags: { doombc: { traitKey, traitRating } } });
const actor = {
  documentName: "Actor", items: [trait("flyer", 7), skill("dodge", 10), skill("operateAeronautica", 0)],
  system: { characteristics: { agility: { base: 43 }, ballisticSkill: { base: 54 }, weaponSkill: { base: 60 } } }
};
const combat = { started: true, round: 1 };
const combatant = {
  documentName: "Combatant", id: "flyer", actor, parent: combat, isOwner: true,
  getFlag() { return this.saved; },
  async setFlag(_scope, _key, changes) { this.saved = { ...this.saved, ...structuredClone(changes) }; }
};
const scene = { grid: { units: "m" }, getFlag() { return this.ceiling; } };
const token = {
  combatant, parent: scene, elevation: 3, movementHistory: [],
  getFlag() { return this.flight; },
  async move({ elevation, flags }) { this.elevation = elevation; this.flight = structuredClone(flags.doombc.flight); return true; }
};
combatant.token = token;
combat.combatant = combatant;
await refreshTurnResources(combatant, { round: combat.round });
assert.deepEqual(getAltitudeTransitions(combatant), [{ to: "near", mode: "flyer", cost: "free", elevation: 4 }]);
await assert.rejects(startAltitudeChange(combatant, "high"), /FlightTransitionInvalid/);
await assert.rejects(startAltitudeChange(combatant, "near", { elevation: 6 }), /FlightElevationInvalid/);
assert.equal(getActionEconomy(combatant).actionPoints, 2);

const near = await startAltitudeChange(combatant, "near");
assert.equal(near.limit, 7);
assert.equal(getActionEconomy(combatant).actionPoints, 2);
assert.equal(getFlightState(combatant).band, "near");
assert.equal(token.elevation, 4);
const path = (elevation, distance) => ({
  origin: { elevation: token.elevation }, destination: { elevation }, history: { distance: 0 },
  passed: { distance, waypoints: [{ elevation }] }, pending: { distance: 0, waypoints: [] }
});
assert.equal(checkMovementPath(token, path(4, 7), {}), undefined);
assert.equal(checkMovementPath(token, path(4, 7.1), {}), false);
assert.equal(checkMovementPath(token, path(5, 1), {}), false);
await finishMovementAction(combatant, near.id);
scene.ceiling = "near";
assert.deepEqual(getAltitudeTransitions(combatant).map(option => option.to), ["ground"]);
await assert.rejects(startAltitudeChange(combatant, "low"), /FlightTransitionInvalid/);
scene.ceiling = "high";

const save = combatant.setFlag;
combatant.setFlag = async () => { throw new Error("save failed"); };
await assert.rejects(startAltitudeChange(combatant, "low"), /save failed/);
assert.equal(token.elevation, 4);
assert.equal(getFlightState(combatant).band, "near");
assert.equal(getActionEconomy(combatant).actionPoints, 2);
combatant.setFlag = save;

const low = await startAltitudeChange(combatant, "low");
assert.equal(token.elevation, 9);
assert.equal(getActionEconomy(combatant).actionPoints, 1);
assert.equal(getFlightState({ ...combatant, token: { ...token, flight: structuredClone(token.flight) } }).band, "low");
await finishMovementAction(combatant, low.id);
await assert.rejects(startAltitudeChange(combatant, "high"), /NoActionPoints/);
const ranged = { characteristic: "ballisticSkill", attack: { target: combatant, type: "ranged" } };
assert.equal(getBasicTestDetails(actor, ranged).target, 44);
assert.throws(() => getBasicTestDetails(actor, { ...ranged, attack: { target: combatant, type: "melee" } }), /FlightLowMelee/);

const dodge = { skill: "dodge", combatant, modifiers: [-10] };
const prepared = getBasicTestDetails(actor, dodge);
assert.deepEqual(prepared.components.map(part => [part.skill, part.target]), [["dodge", 43], ["operateAeronautica", 33]]);
assert.equal(prepared.target, 33);
let rolls = 0;
globalThis.Roll = class { async evaluate() { rolls++; return { total: 32 }; } };
assert.equal((await rollBasicTest(actor, dodge)).target, 33);
assert.equal(rolls, 1);
assert.equal(getCombinedTestDetails(actor, [dodge, { characteristic: "agility" }]).components.length, 3);

combat.round++;
await refreshTurnResources(combatant, { round: combat.round });
const high = await startAltitudeChange(combatant, "high");
assert.equal(getActionEconomy(combatant).actionPoints, 0);
assert.equal(getFlightState(combatant).band, "high");
assert.throws(() => getBasicTestDetails(actor, ranged), /FlightHighTarget/);
assert.equal(getBasicTestDetails(actor, { ...ranged, combatant }).target, 54);
await finishMovementAction(combatant, high.id);

combat.round++;
await refreshTurnResources(combatant, { round: combat.round });
const airborne = await startMovementAction(combatant, "half");
assert.equal(airborne.mode, "flyer");
assert.equal(airborne.limit, 7);
assert.equal(getMovementAction(combatant).limit, 7);

const hoverer = { ...combatant, id: "hoverer", token: null, saved: undefined, actor: { ...actor, items: [trait("hoverer", 5)] } };
combat.combatant = hoverer;
await refreshTurnResources(hoverer, { round: combat.round });
const hover = await startAltitudeChange(hoverer, "near");
assert.equal(getFlightState(hoverer).mode, "hoverer");
assert.equal(hover.limit, 5);
await finishMovementAction(hoverer, hover.id);
assert.deepEqual(getAltitudeTransitions(hoverer).map(({ to }) => to), ["ground"]);
await assert.rejects(startAltitudeChange(hoverer, "low"), /FlightTransitionInvalid/);
const land = await startAltitudeChange(hoverer, "ground");
assert.equal(getFlightState(hoverer).band, "ground");
assert.equal(land.limit, 5);
assert.equal(getActionEconomy(hoverer).actionPoints, 2);

console.log("Flight transitions, ceiling, altitude, AP, rollback, attacks and aerial tests passed");
