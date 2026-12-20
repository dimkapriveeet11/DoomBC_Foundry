import assert from "node:assert/strict";
import { getActionEconomy, getStandResult, isProne, refreshTurnResources, spendAction } from "../scripts/combat/action-economy.js";
import { checkMovementPath, finishMovementAction, getMovementAction, getMovementDetails, startMovementAction } from "../scripts/combat/movement.js";
import { dropProne, finishJumpStand, jumpStand, standUp } from "../scripts/combat/posture.js";
import { getBasicTestDetails } from "../scripts/rules/basic-test.js";

let lastId = 0;
globalThis.foundry = { utils: { randomID: () => String(++lastId) } };
globalThis.game = { i18n: { lang: "en", localize: key => key, format: key => key } };
const warnings = [];
globalThis.ui = { notifications: { warn: message => warnings.push(message) } };
const actor = {
  documentName: "Actor", isOwner: true, statuses: new Set(),
  system: { characteristics: { agility: { base: 43 }, weaponSkill: { base: 50 }, ballisticSkill: { base: 50 } } },
  items: ["acrobatics", "dodge", "stealth"].map(key => ({ type: "skill", system: { key, advance: 0, specialization: "" } })),
  async toggleStatusEffect(status, { active }) { if (active) this.statuses.add(status); else this.statuses.delete(status); }
};
const opponent = { ...actor, statuses: new Set() };
const combat = { started: true, round: 1 };
const combatant = {
  documentName: "Combatant", id: "character", actor, parent: combat, isOwner: true,
  getFlag() { return this.saved; },
  async setFlag(_scope, _key, changes) { this.saved = { ...this.saved, ...structuredClone(changes) }; }
};
const token = { combatant, parent: { grid: { units: "m" } }, movementHistory: [] };
combatant.token = token;
combat.combatant = combatant;
const nextRound = async () => { combat.round++; await refreshTurnResources(combatant, { round: combat.round }); };
await refreshTurnResources(combatant, { round: combat.round });

await dropProne(combatant);
assert.equal(isProne(actor), true);
assert.equal(getActionEconomy(combatant).actionPoints, 2);
assert.equal(getMovementDetails(actor).modes.ground.speed, 2);
assert.equal(getMovementDetails({ statuses: actor.statuses }).modes.ground.speed, 0.25);
assert.equal(getBasicTestDetails(actor, { characteristic: "weaponSkill" }).target, 30);
assert.equal(getBasicTestDetails(actor, { skill: "dodge" }).target, 23);
assert.equal(getBasicTestDetails(actor, { skill: "stealth" }).target, 63);
assert.equal(getBasicTestDetails(actor, { skill: "acrobatics" }).target, 43);
assert.equal(getBasicTestDetails(opponent, { characteristic: "weaponSkill", attack: { target: combatant, type: "melee" } }).target, 70);
assert.equal(getBasicTestDetails(opponent, { characteristic: "ballisticSkill", attack: { target: combatant, type: "ranged" } }).target, 30);
await assert.rejects(startMovementAction(combatant, "run"), /ProneRun/);
const crawl = await startMovementAction(combatant, "half");
assert.equal(crawl.limit, 2);
await assert.rejects(standUp(combatant), /MovementPending/);
await finishMovementAction(combatant, crawl.id);
const save = combatant.setFlag;
combatant.setFlag = async () => { throw new Error("write failed"); };
await assert.rejects(standUp(combatant), /write failed/);
assert.equal(isProne(actor), true);
assert.equal(getActionEconomy(combatant).actionPoints, 1);
combatant.setFlag = save;
await standUp(combatant);
assert.equal(isProne(actor), false);
assert.equal(getActionEconomy(combatant).actionPoints, 0);
await dropProne(combatant);
await assert.rejects(jumpStand(combatant), /NoActionPoints/);

const dice = [35, 75];
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d100"); }
  async evaluate() { assert.ok(dice.length); return { total: dice.shift() }; }
};
await nextRound();
const success = await jumpStand(combatant);
assert.equal(success.phase, "complete");
assert.equal(isProne(actor), false);
assert.equal(getActionEconomy(combatant).actionPoints, 2);
await dropProne(combatant);
const failure = await jumpStand(combatant);
assert.equal(failure.phase, "awaitingAttacks");
assert.equal(isProne(actor), true);
assert.equal(getActionEconomy(combatant).actionPoints, 1);
assert.deepEqual(getStandResult({ ...combatant, saved: structuredClone(combatant.saved) }), failure);
await assert.rejects(standUp(combatant), /StandAttacksPending/);
await spendAction(combatant, "reaction");
const freeAttack = { characteristic: "weaponSkill", attack: { target: combatant, type: "melee", trigger: "failedJumpStand" } };
assert.equal(getBasicTestDetails(opponent, freeAttack).target, 70);
await finishJumpStand(combatant, failure.id);
assert.equal(isProne(actor), false);
assert.equal(getActionEconomy(combatant).actionPoints, 1);
await assert.rejects(finishJumpStand(combatant, failure.id), /StandUnavailable/);
assert.throws(() => getBasicTestDetails(opponent, freeAttack), /StandFreeAttackUnavailable/);

await nextRound();
const run = await startMovementAction(combatant, "run");
await actor.toggleStatusEffect("prone", { active: true });
assert.equal(getMovementAction(combatant).limit, 0);
const path = { history: { distance: 0 }, passed: { distance: 1 }, pending: { distance: 0 } };
assert.equal(checkMovementPath(token, path, {}), false);
assert.match(warnings.at(-1), /ProneRun/);
await finishMovementAction(combatant, run.id);

await nextRound();
const move = await startMovementAction(combatant, "full");
assert.equal(move.limit, 4);
await finishMovementAction(combatant, move.id);
await standUp(combatant, { followUpId: move.id });
assert.equal(isProne(actor), false);
assert.equal(getActionEconomy(combatant).actionPoints, 0);
assert.equal(getMovementAction(combatant), null);

console.log("Prone effects, movement, standing, jump outcomes, Free Attacks and state rollback passed");
