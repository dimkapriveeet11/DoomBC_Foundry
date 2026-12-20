import assert from "node:assert/strict";
import { getActionEconomy, getAimBonus, getTraversalResult, getTurnActionUsage, refreshTurnResources } from "../scripts/combat/action-economy.js";
import { rollChargeAttack } from "../scripts/combat/attack.js";
import {
  checkMovementPath, finishMovementAction, getChargeAttackTargets, getMovementAction, getMovementAltitudeTransitions,
  startAltitudeChange, startMovementAction
} from "../scripts/combat/movement.js";
import { getFlightState } from "../scripts/combat/flight.js";

globalThis.CONST = { TOKEN_DISPOSITIONS: { FRIENDLY: 1, HOSTILE: -1 } };
let serial = 0;
const dice = [];
const warnings = [];
globalThis.foundry = { utils: { randomID: () => String(++serial) } };
globalThis.game = { user: { isGM: true }, i18n: { localize: key => key, format: key => key } };
globalThis.ui = { notifications: { warn: value => warnings.push(value) } };
globalThis.Roll = class {
  async evaluate() {
    assert.ok(dice.length);
    return { total: dice.shift() };
  }
};

const combat = { id: "encounter", round: 1, started: true, combatants: new Map() };
const scene = { grid: { size: 100, distance: 1, units: "m" }, getFlag() {} };
const point = (x, y = 0, elevation = 0) => ({ x, y, elevation });
function makeFighter(id, x, disposition) {
  const actor = {
    id, name: id, documentName: "Actor", isOwner: true, statuses: new Set(),
    items: [{ type: "skill", system: { key: "acrobatics", advance: 0, specialization: "" } }],
    system: { characteristics: { agility: { base: 45 }, strength: { base: 50 }, weaponSkill: { base: 50 } } }
  };
  const token = {
    id, actor, parent: scene, ...point(x), disposition, movementHistory: [point(x)], flags: {},
    getFlag(_scope, name) { return this.flags[name]; },
    getCenterPoint(position = this) { return position; },
    measureMovementPath(path) {
      return { distance: path.slice(1).reduce((total, p, index) => {
        const from = path[index];
        return total + Math.hypot(p.x - from.x, p.y - from.y, (p.elevation - from.elevation) * 100) / 100;
      }, 0) };
    },
    async move(position) {
      if (position.flags) Object.assign(this.flags, position.flags.doombc);
      this.elevation = position.elevation;
      this.movementHistory.push(point(this.x, this.y, this.elevation));
      return true;
    }
  };
  const fighter = {
    id, name: id, actor, token, parent: combat, documentName: "Combatant", visible: true, isOwner: true, flags: {},
    getFlag(_scope, key) { return this.flags[key]; },
    async setFlag(_scope, key, value) { this.flags[key] = { ...this.flags[key], ...structuredClone(value) }; }
  };
  token.combatant = fighter;
  combat.combatants.set(id, fighter);
  return fighter;
}

const attacker = makeFighter("Attacker", 0, 1);
const target = makeFighter("Defender", 600, -1);
const ally = makeFighter("Ally", 600, 1);
const { token } = attacker;
combat.combatant = attacker;
const refresh = () => refreshTurnResources(attacker, { round: combat.round });
const advance = async () => { combat.round++; await refresh(); };
const position = (...points) => {
  token.movementHistory = points;
  Object.assign(token, points.at(-1));
};
const strike = (action, options = {}) => rollChargeAttack(attacker, {
  movementId: action.id, targetId: target.id, chat: false, ...options
});

await refresh();
attacker.actor.statuses.add("prone");
await assert.rejects(startMovementAction(attacker, "charge"), /ProneCharge/);
attacker.actor.statuses.clear();
attacker.actor.system.characteristics.agility.base = 12;
await assert.rejects(startMovementAction(attacker, "charge"), /ChargeSpeed/);
attacker.actor.system.characteristics.agility.base = 45;
await attacker.setFlag("doombc", "actionEconomy", { aimBonus: 10 });
const charge = await startMovementAction(attacker, "charge");
assert.equal(charge.limit, 12);
assert.equal(getActionEconomy(attacker).actionPoints, 0);
assert.equal(getTurnActionUsage(attacker).attack, true);
assert.equal(getAimBonus(attacker), 0);
assert.equal(checkMovementPath(token, {
  origin: point(0), history: { distance: 0 }, passed: { distance: 13, waypoints: [point(1300)] },
  pending: { distance: 0, waypoints: [] }
}, {}), false);
assert.match(warnings.at(-1), /MovementTooFar/);
position(point(0), point(300));
await assert.rejects(strike(charge), /ChargeMinimum/);
position(point(0), point(-400));
await assert.rejects(strike(charge), /ChargeContact/);
position(point(0), point(400));
assert.deepEqual(getChargeAttackTargets(attacker), [target]);
await assert.rejects(strike(charge, { targetId: ally.id }), /ChargeContact/);
dice.push(51);
const [resolved, duplicate] = await Promise.allSettled([strike(charge), strike(charge)]);
assert.equal(resolved.status, "fulfilled");
assert.equal(resolved.value.target, 80);
assert.equal(resolved.value.aimBonus, 10);
assert.equal(resolved.value.attack.hits, 1);
assert.deepEqual(resolved.value.attack.charge, { distance: 4, jump: false });
assert.equal(duplicate.status, "rejected");
assert.equal(getMovementAction(attacker), null);
assert.deepEqual(getActionEconomy(attacker), { round: 1, actionPoints: 0, reactions: 1 });

await advance();
position(point(0, 200));
target.token.x = 250;
dice.push(25);
const jump = await startMovementAction(attacker, "jump", { traversal: { variant: "standingHorizontal" } });
position(point(0, 200), point(550, 200));
assert.deepEqual(getChargeAttackTargets(attacker), [target], "The combatant touched the enemy's Base along the jump");
dice.push(70);
const jumpingStrike = await strike(jump);
assert.equal(jumpingStrike.target, 70);
assert.equal(jumpingStrike.attack.hits, 1);
assert.deepEqual(jumpingStrike.attack.charge, { distance: 5.5, jump: true });
assert.equal(getTraversalResult(attacker).charge, true);
assert.equal(getTurnActionUsage(attacker).attack, true);

await advance();
attacker.actor.items.push({ type: "trait", flags: { doombc: { traitKey: "flyer", traitRating: 6 } } });
token.flags.flight = { band: "near", mode: "flyer", surfaceElevation: 0 };
position(point(0, 0, 1));
const aerial = await startMovementAction(attacker, "charge");
assert.equal(aerial.mode, "flyer");
assert.deepEqual(getMovementAltitudeTransitions(attacker).map(option => option.to), ["low"]);
assert.equal((await startAltitudeChange(attacker, "low")).id, aerial.id);
assert.equal(getFlightState(attacker).band, "low");
assert.deepEqual(getMovementAltitudeTransitions(attacker), []);
assert.equal(getActionEconomy(attacker).actionPoints, 0);
await finishMovementAction(attacker, aerial.id);
assert.equal(getTurnActionUsage(attacker).attack, true);

await advance();
attacker.token = null;
await attacker.setFlag("doombc", "actionEconomy", { flight: null });
const manual = await startMovementAction(attacker, "charge");
await assert.rejects(strike(manual, { distance: 13 }), /ChargeDistance/);
dice.push(83);
assert.equal((await strike(manual, { distance: 4 })).attack.hits, 0);
assert.equal(getMovementAction(attacker), null);
assert.deepEqual(dice, []);
console.log("Charge distance and contact, Aim, one strike, jump, ascent, AP and manual play passed");
