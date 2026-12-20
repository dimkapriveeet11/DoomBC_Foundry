import assert from "node:assert/strict";
import {
  checkDeepContactMovement, clearDeletedDeepContact, endDeepContact, followDeepContact, startDeepContact
} from "../scripts/combat/deep-contact.js";
import { getDeepContact, isDeepContactSubject } from "../scripts/combat/deep-contact-state.js";
import { checkBaseMovement } from "../scripts/combat/token-base.js";
import { getActionEconomy, refreshTurnResources } from "../scripts/combat/action-economy.js";
import { startMovementAction } from "../scripts/combat/movement.js";
import { getBasicTestDetails } from "../scripts/rules/basic-test.js";

class FixtureTokens extends Map {
  [Symbol.iterator]() { return this.values(); }
  find(test) { return [...this].find(test); }
  filter(test) { return [...this].filter(test); }
}
globalThis.game = { user: { isActiveGM: true }, users: { activeGM: {} }, i18n: { localize: key => key } };
globalThis.CONST = { TOKEN_DISPOSITIONS: { FRIENDLY: 1, HOSTILE: -1 } };
globalThis.CONFIG = { Token: { movement: { actions: { walk: {}, displace: { teleport: true } } } } };
const warnings = [];
globalThis.ui = { notifications: { warn: note => warnings.push(note) } };
const combat = { started: true, round: 1 };
const scene = { grid: { size: 100, distance: 1, units: "m", isSquare: true }, tokens: new FixtureTokens(), getFlag() {} };
const shifts = [];

function createToken(id, x, y, disposition) {
  const actor = { documentName: "Actor", items: [], system: { characteristics: { weaponSkill: { base: 50 } } } };
  const token = {
    id, x, y, disposition, actor, elevation: 0, level: "floor", parent: scene, flags: {},
    getCenterPoint({ x = this.x, y = this.y } = {}) { return { x: x + 50, y: y + 50, elevation: this.elevation }; },
    getFlag(_scope, key) { return this.flags[key]; },
    async setFlag(_scope, key, value) { this.flags[key] = structuredClone(value); },
    async unsetFlag(_scope, key) { delete this.flags[key]; },
    async move({ x, y, elevation, level, action, flags }, options) {
      shifts.push({ action, options, id: this.id });
      if (flags) Object.assign(this.flags, structuredClone(flags.doombc));
      if (this.refuseShift) return false;
      Object.assign(this, { x, y, elevation, level });
      return true;
    }
  };
  const combatant = { id, actor, token, parent: combat, isOwner: true, documentName: "Combatant",
    getFlag() { return this.resources; },
    async setFlag(_scope, _key, changes) { this.resources = { ...this.resources, ...structuredClone(changes) }; }
  };
  token.combatant = combatant;
  scene.tokens.set(id, token);
  return token;
}

const controller = createToken("controller", 300, 400, 1);
const subject = createToken("subject", 500, 400, -1);
const other = createToken("other", 1200, 400, -1);
combat.combatant = subject.combatant;
await refreshTurnResources(subject.combatant, { round: combat.round });

game.user.isActiveGM = false;
assert.throws(() => startDeepContact(controller, subject, "carry"), /Permission/);
game.user.isActiveGM = true;
await assert.rejects(startDeepContact(controller, other, "grapple"), /Unavailable/);
assert.throws(() => startDeepContact(controller, subject, "invalid"), /Unavailable/);
subject.refuseShift = true;
await assert.rejects(startDeepContact(controller, subject, "carry"), /ShiftFailed/);
assert.equal(getDeepContact(controller), null);
assert.equal(subject.x, 500);
subject.refuseShift = false;

const requests = await Promise.allSettled([
  startDeepContact(controller, subject, "carry"), startDeepContact(controller, subject, "grapple")
]);
assert.deepEqual(requests.map(result => result.status), ["fulfilled", "rejected"]);
assert.deepEqual(getDeepContact(subject), { controller, subject, kind: "carry" });
assert.deepEqual(getDeepContact(controller), getDeepContact(subject));
assert.equal(subject.x, 350, "the bases overlap substantially");
assert.equal(shifts.at(-1).action, "displace");
assert.equal(shifts.at(-1).options.doombcDeepContact, true);
assert.equal(isDeepContactSubject(controller), false);
assert.equal(isDeepContactSubject(subject), true);
assert.equal(getActionEconomy(subject.combatant).actionPoints, 2);

const movement = { origin: { x: 350, y: 400, level: "floor", elevation: 0 }, passed: { waypoints: [
  { x: 450, y: 400, level: "floor", elevation: 0, action: "walk" }
] }, pending: { waypoints: [] } };
assert.equal(checkDeepContactMovement(subject, movement, {}), false);
assert.equal(checkDeepContactMovement(subject, movement, { doombcDeepContact: true }), undefined);
assert.equal(checkDeepContactMovement(controller, movement, {}), undefined);
assert.equal(checkBaseMovement(controller, { ...movement, origin: { ...movement.origin, x: 300 } }, {}), undefined);
await assert.rejects(startMovementAction(subject.combatant, "half"), /SubjectMovement/);
assert.equal(getActionEconomy(subject.combatant).actionPoints, 2);
const attack = { characteristic: "weaponSkill", attack: { target: subject.combatant, type: "melee", trigger: "leavingMelee" } };
assert.throws(() => getBasicTestDetails(other.actor, attack), /FreeAttack/);

Object.assign(controller, { x: 450, y: 600, level: "upper", elevation: 2 });
assert.equal(followDeepContact(subject, null, { doombcDeepContact: true }), undefined);
await followDeepContact(controller, null, {});
assert.deepEqual([subject.x, subject.y, subject.level, subject.elevation], [500, 600, "upper", 2]);
assert.equal((await endDeepContact(subject)).kind, "carry");
assert.equal(getDeepContact(subject), null);
assert.equal(checkDeepContactMovement(subject, movement, {}), undefined);
assert.equal(getBasicTestDetails(other.actor, attack).target, 50);

await startDeepContact(controller, subject, "grapple");
assert.equal(getDeepContact(controller).kind, "grapple");
scene.tokens.delete(controller.id);
assert.equal(isDeepContactSubject(subject), false);
await clearDeletedDeepContact(controller);
assert.equal(subject.getFlag("doombc", "deepContact"), undefined);
assert.deepEqual(warnings, ["DOOMBC.DeepContact.SubjectMovement"]);

console.log("Deep contact placement, permissions, no AP or free attack, following, release and deletion passed");
