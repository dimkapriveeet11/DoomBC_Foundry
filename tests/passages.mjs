import assert from "node:assert/strict";
import { checkPassageMovement, getPassageWidth, getTightPassage } from "../scripts/combat/passages.js";
import { rollTraversal } from "../scripts/combat/traversal.js";
import { getBasicTestDetails } from "../scripts/rules/basic-test.js";

globalThis.CONST = { EDGE_SENSE_TYPES: { NONE: 0 } };
globalThis.CONFIG = { Token: { movement: { actions: { walk: {}, displace: { teleport: true } } } } };
globalThis.game = { user: { isGM: false }, i18n: { localize: key => key, format: key => key } };
const warnings = [];
globalThis.ui = { notifications: { warn: note => warnings.push(note) } };
const walls = new Set();
const scene = { grid: { size: 100, distance: 1, units: "m" }, walls };
const skills = ["dodge", "acrobatics", "athletics"].map(key => ({ type: "skill", system: { key, advance: 0 } }));
const actor = { documentName: "Actor", items: skills,
  system: { characteristics: { agility: { base: 50 }, weaponSkill: { base: 50 }, strength: { base: 40 } } } };
function token(x, y, radius) {
  return {
    actor, parent: scene, x, y, level: "floor", elevation: 0,
    getFlag(_scope, key) { if (key === "baseRadius") return radius; },
    getCenterPoint(position = {}) {
      return { x: (position.x ?? this.x) + 50, y: (position.y ?? this.y) + 50, elevation: position.elevation ?? this.elevation };
    }
  };
}
function wall(id, c, data = {}) {
  const document = { id, c, parent: scene, isDoor: true, isOpen: true, move: 1,
    includedInLevel: level => level === "floor", getFlag(_scope, key) { return this.flags?.[key]; }, ...data };
  walls.add(document);
  return document;
}

const mover = token(400, 400);
const combatant = { documentName: "Combatant", actor, token: mover };
const point = (x, y = 400, options = {}) => ({ x, y, level: "floor", elevation: 0, action: "walk", ...options });
const motion = (origin, ...route) => ({ origin, passed: { waypoints: route.slice(0, 1) }, pending: { waypoints: route.slice(1) } });
const narrow = wall("narrow", [500, 430, 500, 470]);
assert.equal(getPassageWidth(narrow), 0.4);
assert.equal(checkPassageMovement(mover, motion(point(400), point(500)), {}), false);
assert.equal(checkPassageMovement(mover, motion(point(400, 300), point(400), point(500)), {}), false);
assert.equal(checkPassageMovement(mover, motion(point(400), point(450)), {}), false);
assert.equal(checkPassageMovement(mover, motion(point(450), point(500)), {}), undefined, "a token already on the threshold may leave");
assert.equal(checkPassageMovement(mover, motion(point(400, 320), point(500, 320)), {}), undefined);
assert.equal(checkPassageMovement(mover, motion(point(400), point(500, 400, { action: "displace" })), {}), undefined);
assert.equal(checkPassageMovement(mover, motion(point(400, 400, { level: "other" }), point(500, 400, { level: "other" })), {}), undefined);
assert.equal(checkPassageMovement(mover, motion(point(400), point(500)), { isUndo: true }), undefined);
game.user.isGM = true;
assert.equal(checkPassageMovement(mover, { ...motion(point(400), point(500)), constrainOptions: { ignoreWalls: true } }, {}), undefined);
game.user.isGM = false;
walls.delete(narrow);

const doorway = wall("door", [500, 400, 500, 500], { flags: { tightTestPenalty: 10, tightMeleeThreshold: 3 } });
assert.equal(checkPassageMovement(mover, motion(point(400), point(500)), {}), undefined);
assert.equal(getTightPassage(token(400, 400, 1.5)), null);
assert.equal(checkPassageMovement(token(400, 400, 1.5), motion(point(400), point(500)), {}), false,
  "a door half the width of a standard base is too narrow for a larger base");
mover.x = 450;
assert.deepEqual(getTightPassage(mover), { id: "door", width: 1, testPenalty: 10, meleeThreshold: 3 });
assert.equal(getTightPassage(mover, { x: 510 }), null);
assert.equal(getTightPassage(mover, { y: 520 }), null);
assert.equal(getBasicTestDetails(actor, { skill: "dodge", combatant }).target, 40);
assert.equal(getBasicTestDetails(actor, { characteristic: "strength", context: "movement", combatant }).target, 30);
assert.equal(getBasicTestDetails(actor, { characteristic: "strength", combatant }).target, 40);
const nearby = { documentName: "Combatant", actor, token: token(650, 400) };
const melee = { characteristic: "weaponSkill", combatant, attack: { type: "melee", target: nearby, minMeleeRange: 6 } };
assert.equal(getBasicTestDetails(actor, melee).target, 35);
nearby.token.x += 20;
assert.equal(getBasicTestDetails(actor, melee).target, 50);
assert.throws(() => getBasicTestDetails(actor, { ...melee, attack: { ...melee.attack, minMeleeRange: -1 } }), /InvalidMeleeRange/);
globalThis.Roll = class { async evaluate() { return { total: 25 }; } };
assert.equal((await rollTraversal(actor, { kind: "jump" }, { combatant })).tests[0].target, 40);

doorway.isOpen = false;
assert.equal(getTightPassage(mover), null);
assert.equal(checkPassageMovement(mover, motion(point(400), point(500)), {}), undefined, "native Foundry handles the closed door");
walls.delete(doorway);
const mark = wall("gap", [500, 400, 500, 500], { isDoor: false, isOpen: false, move: 0, flags: { passage: true } });
assert.equal(getTightPassage(mover).id, "gap");
assert.equal(getTightPassage(mover).testPenalty, 0);
assert.equal(getBasicTestDetails(actor, { skill: "dodge", combatant }).target, 50);
mark.c = [500, 420, 500, 480];
assert.equal(checkPassageMovement(mover, motion(point(400), point(500)), {}), false);
mark.flags.passage = false;
assert.equal(getTightPassage(mover), null);
assert.equal(checkPassageMovement(mover, motion(point(400), point(500)), {}), undefined);
mark.c = [500, 400, 500, 500];
scene.grid.units = "ft";
scene.grid.distance = 5;
assert.equal(getPassageWidth(mark), 1.524);
assert.equal(warnings.length, 5);

console.log("Passage width, standard and large bases, native door state, levels and optional cramped penalties passed");
