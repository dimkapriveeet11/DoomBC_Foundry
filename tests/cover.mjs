import assert from "node:assert/strict";
import { getTestCard } from "../scripts/chat/test-card.js";
import {
  damageCover, getAttackCover, getCoverArmor, getCoverAt, listCoverAt, setCoveredLocations
} from "../scripts/combat/cover.js";
import { getBasicTestDetails, rollBasicTest } from "../scripts/rules/basic-test.js";

globalThis.CONST = { REGION_MOVEMENT_SEGMENTS: { MOVE: 1 } };
globalThis.game = { user: { isActiveGM: true }, i18n: { lang: "en", localize: key => key, format: (_key, { distance }) => `${distance} m` } };
const regions = new Map();
regions[Symbol.iterator] = regions.values;
const scene = { grid: { size: 100, distance: 1, units: "m", isSquare: true }, regions,
  getFlag() { return this.mode; } };
const actor = { documentName: "Actor", items: [], system: { characteristics: { ballisticSkill: { base: 50 } } } };
function token(x, y, elevation = 0) {
  return {
    actor, parent: scene, isOwner: true, x, y, elevation, level: "floor", savedLocations: {},
    getFlag(_scope, key) { if (key === "coverLocations") return this.savedLocations; },
    getCenterPoint(position = {}) { return { x: (position.x ?? this.x) + 50, y: (position.y ?? this.y) + 50, elevation: position.elevation ?? this.elevation }; },
    async update(changes) {
      for (const [path, locations] of Object.entries(changes)) this.savedLocations[path.split(".").at(-1)] = locations;
    }
  };
}
function region(id, armor, [left, top, right, bottom], line) {
  const bounds = { left, top, right, bottom };
  const value = {
    id, name: id, current: armor, parent: scene, isOwner: true, bounds, elevation: { bottom: 0, top: 2, topInclusive: false },
    polygonTree: { testPoint: point => point.x >= left && point.x <= right && point.y >= top && point.y <= bottom },
    polygons: [{ points: [left, top, right, top, right, bottom, left, bottom] }],
    includedInLevel: level => level === "floor",
    getFlag() { return this.current; },
    async setFlag(_scope, _key, next) { this.current = next; },
    segmentizeMovementPath([from, to], samples) {
      assert.deepEqual(samples, [{ x: 0, y: 0 }]);
      return line?.(from, to) ? [{ type: 1, from: { x: left, y: from.y, elevation: 0 }, to: { x: right, y: from.y, elevation: 0 } }] : [];
    }
  };
  regions.set(id, value);
  return value;
}

const defender = token(300, 400);
const ahead = token(0, 400);
const flank = token(700, 400);
const lowWall = region("Wall", 8, [150, 425, 250, 475], (from, to) => from.x < 150 && to.x > 250);
region("Behind", 12, [450, 420, 600, 480], (from, to) => from.x > 600 && to.x < 450);
const combatant = (id, token) => ({ id, token, actor, documentName: "Combatant" });
const shooter = combatant("shooter", ahead);
const target = combatant("target", defender);
assert.deepEqual(listCoverAt(defender).map(cover => cover.id), ["Behind", "Wall"]);
assert.equal(getCoverAt(defender).armor, 12);
assert.equal(getCoverAt(defender, { x: 300, y: 400, elevation: 2 }), null);
assert.equal(getCoverAt(defender, { level: "upper" }), null);
assert.equal(getCoverAt(defender, { x: 900, y: 400 }), null);
assert.equal(getAttackCover(target, ahead).armor, 8);
assert.equal(getAttackCover(target, flank).armor, 12);
assert.equal(getAttackCover(target, token(300, 100)), null);
assert.equal(getAttackCover(target), null);
assert.equal(getAttackCover(target, ahead, { location: "torso" }).armorAtLocation, 0);

await setCoveredLocations(defender, "Wall", ["torso", "leftLeg", "torso"]);
assert.deepEqual(getAttackCover(target, ahead, { location: "torso" }),
  { id: "Wall", name: "Wall", armor: 8, locations: ["torso", "leftLeg"], armorAtLocation: 8 });
const protection = getAttackCover(target, ahead);
assert.equal(getCoverArmor(protection, "head"), 0);
assert.equal(getCoverArmor(protection, "torso", "standard"), 16);
assert.equal(getCoverArmor(protection, "torso", "explosive"), 24);
assert.equal(getCoverArmor(protection, "torso", "fragmentation"), 32);
await assert.rejects(setCoveredLocations(defender, "Wall", ["spine"]), /Unavailable/);
defender.isOwner = false;
await assert.rejects(setCoveredLocations(defender, "Wall", ["head"]), /Permission/);
defender.isOwner = true;

const test = { characteristic: "ballisticSkill", combatant: shooter, attack: { type: "ranged", target, location: "head" } };
assert.equal(getBasicTestDetails(actor, test).target, 50);
assert.equal(getBasicTestDetails(actor, test).targetCover.armorAtLocation, 0);
assert.equal(getBasicTestDetails(actor, { ...test, attack: { ...test.attack, type: "melee" } }).targetCover, undefined);
assert.throws(() => getBasicTestDetails(actor, { ...test, attack: { ...test.attack, location: "spine" } }), /InvalidLocation/);
globalThis.Roll = class { async evaluate() { return { total: 15 }; } };
const result = await rollBasicTest(actor, test);
assert.ok(getTestCard(result).breakdown.some(({ label, value }) => label.endsWith("TargetCoverAtLocation") && value === 0));

assert.deepEqual(await Promise.all([damageCover(lowWall), damageCover(lowWall, 2)]), [7, 5]);
assert.equal(getAttackCover(target, ahead, { location: "torso" }).armorAtLocation, 5);
assert.equal(await damageCover(lowWall, 20), 0);
assert.equal(getAttackCover(target, ahead), null);
assert.equal(listCoverAt(defender).length, 1);
game.user.isActiveGM = false;
assert.throws(() => damageCover(lowWall), /Permission/);

regions.clear();
scene.mode = "grid";
region("Corner", 9, [500, 600, 550, 650]);
assert.equal(getCoverAt(defender), null);
region("Shared edge", 6, [500, 450, 550, 550]);
assert.equal(getCoverAt(defender).id, "Shared edge");
region("Overlap", 8, [480, 440, 540, 520]);
assert.equal(getCoverAt(defender).id, "Overlap");

console.log("Cover tangency, grid edges, line of fire, protected locations, blast and wear passed");
