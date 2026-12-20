import assert from "node:assert/strict";
import { formatBaseDistance, getBaseDistance } from "../scripts/combat/base-distance.js";
import { getBasicTestDetails, rollBasicTest } from "../scripts/rules/basic-test.js";
import { getTestCard } from "../scripts/chat/test-card.js";

globalThis.game = { i18n: {
  lang: "en", localize: key => key, format: (key, { distance }) => key === "DOOMBC.TokenBase.DistanceMetres" ? `${distance} m` : key
} };
const scene = { grid: { size: 100, distance: 1, units: "m", isSquare: true }, getFlag() { return this.mode; } };
const actor = { documentName: "Actor", items: [], system: { characteristics: { ballisticSkill: { base: 50 } } } };
function token(x, y, { elevation = 0, width = 100, height = width, radius } = {}) {
  return {
    actor, parent: scene, x, y, elevation,
    getFlag(_scope, key) { if (key === "baseRadius") return radius; },
    getCenterPoint() { return { x: x + width / 2, y: y + height / 2, elevation }; },
    getSize() { return { width, height }; }
  };
}

const source = token(0, 0);
const target = token(500, 0);
const large = token(500, 0, { radius: 1.5 });
const hull = token(400, -100, { width: 200, height: 300, radius: 0 });
const diagonal = token(300, 400);
assert.equal(getBaseDistance(source, target), 3);
assert.equal(getBaseDistance(target, source), 3);
assert.equal(getBaseDistance(source, large), 2.5);
assert.equal(getBaseDistance(source, diagonal), 3);
assert.equal(getBaseDistance(source, token(200, 0)), 0);
assert.equal(getBaseDistance(source, token(160, 0)), 0);
assert.equal(getBaseDistance(source, token(500, 0, { elevation: 4 })), 5);
assert.equal(getBaseDistance(source, token(0, 0, { elevation: 6 })), 6);
assert.equal(getBaseDistance(source, hull), 2.5);
assert.equal(getBaseDistance(hull, source), 2.5);
assert.equal(getBaseDistance(hull, token(700, -100, { radius: 0 })), 1);
assert.equal(getBaseDistance(source, { ...target, parent: {} }), null);
assert.equal(getBaseDistance(source, { ...target, actor: null }), null);
assert.equal(getBaseDistance(undefined, target), null);
assert.equal(formatBaseDistance(2.231), "2.24 m");

scene.mode = "grid";
assert.equal(getBaseDistance(source, token(200, 100)), 0, "use the outlined grid footprint");
assert.equal(getBaseDistance(source, diagonal), Math.hypot(1, 2));
assert.equal(getBaseDistance(source, hull), 2);
scene.grid.isSquare = false;
assert.ok(getBaseDistance(source, token(200, 100)) > 0, "use the circles on hex and gridless scenes");
scene.grid = { size: 100, distance: 5, units: "ft" };
assert.ok(Math.abs(getBaseDistance(source, target) - 5.62) < 1e-10);
assert.equal(getBaseDistance(source, token(0, 0, { elevation: 10 })), 3.048);
scene.grid = { size: 100, distance: 1, units: "m" };

const combatant = { documentName: "Combatant", token: source, actor };
const defender = { documentName: "Combatant", token: target, actor };
const attack = { type: "ranged", target: defender };
const test = { characteristic: "ballisticSkill", combatant, attack };
const details = getBasicTestDetails(actor, test);
assert.equal(details.target, 50);
assert.equal(details.targetDistance, 3);
const automaticRange = getBasicTestDetails(actor, { ...test, attack: { ...attack, range: 10 } });
assert.equal(automaticRange.target, 80);
assert.deepEqual(automaticRange.shootingRange, { band: "pointBlank", modifier: 30 });
const manualRange = getBasicTestDetails(actor, { ...test, attack: { ...attack, range: 10, distance: 25 } });
assert.equal(manualRange.target, 20);
assert.equal(manualRange.targetDistance, 25);
const highTarget = { ...defender, token: token(500, 0, { elevation: 4 }) };
assert.equal(getBasicTestDetails(actor, { ...test, attack: { ...attack, target: highTarget, range: 8 } }).shootingRange.band, "standard");
assert.throws(() => getBasicTestDetails(actor, { ...test, attack: { ...attack, range: 10, distance: 31 } }), /OutOfRange/);
assert.equal(getBasicTestDetails(actor, { ...test, combatant: undefined }).targetDistance, undefined);
assert.equal(getBasicTestDetails(actor, { ...test, attack: { ...attack, type: "melee" } }).targetDistance, undefined);
globalThis.Roll = class { async evaluate() { return { total: 15 }; } };
const result = await rollBasicTest(actor, test);
assert.equal(result.targetDistance, 3);
assert.ok(getTestCard(result).breakdown.some(({ value }) => value === "3 m"));
assert.ok(getTestCard({ ...result, targetDistance: 0 }).breakdown.some(({ value }) => value === "0 m"));

console.log("Base distances, cell footprints, profiles, height, feet and ranged test cards passed");
