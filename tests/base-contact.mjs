import assert from "node:assert/strict";
import { areBasesInContact, getBaseContacts } from "../scripts/combat/base-contact.js";
import { getBaseGridBounds } from "../scripts/combat/token-base.js";

const scene = { grid: { size: 100, distance: 1, units: "m", isSquare: true }, tokens: [],
  getFlag(scope, field) { assert.equal(scope, "doombc"); assert.equal(field, "baseContactMode"); return this.mode; } };
function token(x, y, { radius, width = 100, height = width, elevation = 0, flight, level = "floor" } = {}) {
  return {
    x, y, elevation, level, parent: scene, actor: { items: [] },
    getFlag(scope, field) {
      assert.equal(scope, "doombc");
      return field === "baseRadius" ? radius : flight;
    },
    getCenterPoint() { return { x: this.x + width / 2, y: this.y + height / 2, elevation: this.elevation }; },
    getSize() { return { width, height }; }
  };
}

const first = token(0, 0);
const side = token(200, 0);
const overlap = token(130, 0);
const separate = token(202, 0);
const diagonal = token(142, 141);
const corner = token(200, 200);
const mixedSize = token(200, 0, { width: 200, radius: 1.5 });
const profile = token(150, -100, { width: 100, height: 300, radius: 0 });
const above = token(200, 0, { level: "upper" });
const uphill = token(200, 0, { elevation: 3 });
const hovering = token(200, 0, { elevation: 1, flight: { band: "near", surfaceElevation: 0 } });
const low = token(200, 0, { elevation: 6, flight: { band: "low" } });
const lowMate = token(0, 0, { elevation: 6, flight: { band: "low" } });
const lowAbove = token(0, 0, { elevation: 7, flight: { band: "low" } });
const elsewhere = { ...side, parent: { ...scene } };
scene.tokens = [first, side, overlap, separate, diagonal, corner, mixedSize, profile, above, uphill, hovering, low];

assert.equal(areBasesInContact(first, first), false);
assert.equal(areBasesInContact(first, elsewhere), false);
assert.equal(areBasesInContact(first, side), true);
assert.equal(areBasesInContact(side, first), true);
assert.equal(areBasesInContact(first, separate), false);
assert.equal(areBasesInContact(first, diagonal), true, "admit a rounded diagonal tangent");
assert.equal(areBasesInContact(first, corner), false);
assert.equal(areBasesInContact(first, profile), true);
assert.equal(areBasesInContact(profile, token(200, 0, { radius: 0 })), false, "profile contact involves a base");
assert.equal(areBasesInContact(first, uphill), false);
assert.equal(areBasesInContact(first, hovering), true);
assert.equal(areBasesInContact(above, first), false);
assert.equal(areBasesInContact(first, low), false);
assert.equal(areBasesInContact(lowMate, low), true);
assert.equal(areBasesInContact(lowAbove, low), false);
assert.deepEqual(getBaseContacts(first), [side, overlap, diagonal, profile, hovering]);
assert.deepEqual(getBaseContacts(), []);

scene.mode = "grid";
assert.deepEqual(getBaseGridBounds(scene.grid, { x: 100, y: 100 }, 200), { left: 0, top: 0, right: 200, bottom: 200 });
assert.deepEqual(getBaseGridBounds(scene.grid, { x: 450, y: 150 }, 300), { left: 300, top: 0, right: 600, bottom: 300 });
assert.equal(areBasesInContact(first, side), true);
assert.equal(areBasesInContact(first, corner), false);
const offsetSide = token(200, 100);
assert.equal(areBasesInContact(first, offsetSide), true, "one shared edge of the two-cell footprint suffices");
assert.equal(areBasesInContact(first, mixedSize), true);
assert.equal(areBasesInContact(first, profile), true);
assert.equal(areBasesInContact(first, overlap), true);
assert.equal(areBasesInContact(first, token(300, 0)), false, "one empty cell separates the bases");
scene.grid.isSquare = false;
assert.equal(areBasesInContact(first, offsetSide), false, "other grids use round bases");

console.log("Base contact, grid edges and corners, flight levels, profiles and overlap passed");
