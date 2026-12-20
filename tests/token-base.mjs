import assert from "node:assert/strict";
import { checkBaseMovement, getTokenBase, getTokenBaseRadius } from "../scripts/combat/token-base.js";

globalThis.CONST = { TOKEN_DISPOSITIONS: { FRIENDLY: 1, HOSTILE: -1, NEUTRAL: 0 } };
globalThis.CONFIG = { Token: { movement: { actions: { walk: {}, displace: { teleport: true } } } } };
globalThis.game = { i18n: { localize: key => key } };
const warnings = [];
globalThis.ui = { notifications: { warn: key => warnings.push(key) } };

const scene = { grid: { size: 100, distance: 1, units: "m" }, tokens: [] };
const combat = { started: true };
const token = {
  actor: { items: [] }, parent: scene, disposition: 1, level: "floor", position: { x: 0, y: 0, elevation: 0 },
  combatant: { parent: combat },
  getFlag(scope, key) { assert.equal(scope, "doombc"); return this.flags?.[key]; },
  getCenterPoint(position = this.position) { return { x: position.x + 50, y: position.y + 50, elevation: position.elevation ?? 0 }; }
};
const hostile = { ...token, disposition: -1, position: { x: 400, y: 0, elevation: 0 }, combatant: { parent: combat } };
scene.tokens.push(token, hostile);

assert.deepEqual(getTokenBase(token), { x: 50, y: 50, elevation: 0, radius: 100, radiusMetres: 1 });
token.actor.items = [{ type: "trait", flags: { doombc: { traitKey: "size", traitRating: 1 } } }];
assert.equal(getTokenBaseRadius(token), 1);
token.actor.items.push({ type: "race", flags: { doombc: { coreProfile: "ogryn" } } });
assert.equal(getTokenBaseRadius(token), 1.5);
token.actor.items = [{ type: "armor", flags: { doombc: { equipment: { terminatorArmour: true, equipped: false } } } }];
assert.equal(getTokenBaseRadius(token), 1);
token.actor.items[0].flags.doombc.equipment.equipped = true;
assert.equal(getTokenBaseRadius(token), 1.5);
token.actor.items.push({ type: "armor", flags: { doombc: { equipment: { fused: true, warpforged: true } } } });
assert.equal(getTokenBaseRadius(token), 1);
token.actor.items.pop();
token.actor.items.push({ type: "trait", flags: { doombc: { traitKey: "fleshmetalBody" } } });
assert.equal(getTokenBaseRadius(token), 1);
token.actor.items.pop();
token.flags = { baseRadius: 2.25 };
assert.equal(getTokenBase(token).radius, 225);
scene.grid = { size: 60, distance: 5, units: "ft" };
assert.equal(getTokenBase(token).radius, 2.25 * 60 / 1.524);
token.flags.baseRadius = 0;
assert.equal(getTokenBase(token), null);
token.flags.baseRadius = null;
token.actor.items = [];
scene.grid = { size: 100, distance: 1, units: "m" };

const point = (x, y = 0, extra = {}) => ({ x, y, elevation: 0, level: "floor", action: "walk", ...extra });
const check = (origin, ...route) => checkBaseMovement(token, {
  origin, passed: { waypoints: route.slice(0, 1) }, pending: { waypoints: route.slice(1) }
}, {});
assert.equal(check(point(0), point(200)), undefined, "a tangent is allowed");
assert.equal(check(point(0), point(201)), false, "entry into an enemy base is blocked");
assert.equal(check(point(0), point(800)), false, "both clear endpoints can still cross an enemy base");
assert.equal(check(point(0), point(0, 200), point(800, 200)), undefined, "tangential route around the base");
assert.equal(check(point(0), point(0, 200), point(800)), false, "planned legs also receive the check");
assert.equal(check(point(300), point(0)), undefined, "a forced overlap can be exited");
assert.equal(check(point(300), point(800)), false, "a forced overlap cannot be used to cross through the enemy");
assert.equal(check(point(0), point(800, 0, { action: "displace" })), undefined);
assert.equal(check(point(0, 0, { elevation: 6 }), point(800, 0, { elevation: 6 })), undefined);
assert.equal(check(point(0, 0, { level: "upper" }), point(800, 0, { level: "upper" })), undefined);
assert.equal(check(point(400), point(400, 0, { elevation: 6 })), undefined);

hostile.disposition = 1;
assert.equal(check(point(0), point(400)), undefined, "allies may overlap");
assert.equal(check(point(0), point(800)), undefined, "allies may pass through");
hostile.disposition = 0;
assert.equal(check(point(0), point(800)), undefined);
hostile.disposition = -1;
hostile.combatant.isDefeated = true;
assert.equal(check(point(0), point(800)), undefined);
hostile.combatant.isDefeated = false;
hostile.flags = { basePassable: true };
assert.equal(check(point(0), point(800)), undefined);
hostile.flags = {};
hostile.hidden = true;
assert.equal(check(point(0), point(800)), undefined);
hostile.hidden = false;
combat.started = false;
assert.equal(check(point(0), point(800)), undefined);
assert.equal(warnings.length, 4);
assert.ok(warnings.every(key => key === "DOOMBC.TokenBase.Blocked"));

console.log("Character bases, scene scale, radius overrides, tangency, transit and exceptions passed");
