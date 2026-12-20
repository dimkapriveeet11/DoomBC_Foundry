import assert from "node:assert/strict";
import { getActionEconomy, getVaultResults, refreshTurnResources } from "../scripts/combat/action-economy.js";
import { finishMovementAction, getMovementAction, startMovementAction } from "../scripts/combat/movement.js";
import { getVaultOpponents } from "../scripts/combat/vault.js";
import { getBasicTestDetails } from "../scripts/rules/basic-test.js";

let lastId = 0;
globalThis.foundry = { utils: { randomID: () => String(++lastId) } };
globalThis.game = { i18n: { localize: key => key }, user: { isGM: false } };
const combat = { started: true, round: 1, combatants: new Map() };

function makeCombatant(id, { weaponSkill = 50, visible = true, isDefeated = false } = {}) {
  const member = {
    id, parent: combat, documentName: "Combatant", isOwner: false, visible, isDefeated,
    actor: {
      documentName: "Actor", items: [], system: { characteristics: { agility: { base: 43 }, weaponSkill: { base: weaponSkill } } }
    },
    getFlag() { return this.saved; },
    async setFlag(_scope, _key, changes) { this.saved = { ...this.saved, ...structuredClone(changes) }; }
  };
  combat.combatants.set(id, member);
  return member;
}

const mover = makeCombatant("mover");
mover.isOwner = true;
mover.actor.items.push({ type: "skill", system: { key: "acrobatics", advance: 10, specialization: "" } });
const guard = makeCombatant("guard", { weaponSkill: 60 });
const guard2 = makeCombatant("guard2", { weaponSkill: 45 });
const tie = makeCombatant("tie", { weaponSkill: 53 });
const hidden = makeCombatant("hidden", { visible: false });
const defeated = makeCombatant("defeated", { isDefeated: true });
const running = makeCombatant("running");
running.saved = { round: combat.round, running: true };
combat.combatant = mover;
await refreshTurnResources(mover, { round: combat.round });
assert.deepEqual(getVaultOpponents(mover), [guard, guard2, tie]);
game.user.isGM = true;
assert.deepEqual(getVaultOpponents(mover), [guard, guard2, tie, hidden]);
game.user.isGM = false;

let dice = [35, 10, 70, 35];
let draws = 0;
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d100"); }
  async evaluate() { draws++; assert.ok(dice.length); return { total: dice.shift() }; }
};
for (const opponentIds of [[guard.id, guard.id], [mover.id], [running.id], [hidden.id], [defeated.id], ["missing"]]) {
  await assert.rejects(startMovementAction(mover, "vault", { opponentIds }), /VaultOpponentsInvalid/);
}
assert.equal(draws, 0);
assert.equal(getActionEconomy(mover).actionPoints, 2);

const vault = await startMovementAction(mover, "vault", { opponentIds: [guard.id, guard2.id, tie.id] });
assert.equal(vault.limit, 4);
assert.equal(getActionEconomy(mover).actionPoints, 1);
const [result] = getVaultResults(mover);
assert.equal(result.actionId, vault.id);
assert.equal(result.test.roll, 35);
assert.equal(result.test.target, 53);
assert.deepEqual(result.opponents.map(opponent => [opponent.id, opponent.test.roll, opponent.hit]), [
  [guard.id, 10, true], [guard2.id, 70, false], [tie.id, 35, false]
]);
assert.equal(draws, 4);
assert.deepEqual(getVaultResults({ ...mover, saved: structuredClone(mover.saved) }), [result]);
const attack = { target: mover, type: "melee", trigger: "leavingMelee" };
assert.throws(() => getBasicTestDetails(guard.actor, { characteristic: "weaponSkill", attack }), /VaultResolvesFreeAttacks/);
await finishMovementAction(mover, vault.id);
assert.deepEqual(getVaultResults(mover), [result]);

const vaultWithoutAttacks = await startMovementAction(mover, "vault");
assert.equal(draws, 4);
assert.equal(getVaultResults(mover).length, 2);
assert.deepEqual(getVaultResults(mover)[1], { actionId: vaultWithoutAttacks.id, test: null, opponents: [] });
await finishMovementAction(mover, vaultWithoutAttacks.id);

combat.round++;
await refreshTurnResources(mover, { round: combat.round });
assert.deepEqual(getVaultResults(mover), []);
const full = await startMovementAction(mover, "full");
await finishMovementAction(mover, full.id);
dice = [20, 90, 25];
const bonusVault = await startMovementAction(mover, "vault", { opponentIds: [guard.id], followUpId: full.id });
assert.deepEqual(getVaultResults(mover)[0].test.rolls, [20, 90]);
assert.equal(getVaultResults(mover)[0].test.roll, 90);
assert.equal(getVaultResults(mover)[0].opponents[0].hit, true);
assert.equal(getActionEconomy(mover).actionPoints, 0);
await finishMovementAction(mover, bonusVault.id);

combat.round++;
await refreshTurnResources(mover, { round: combat.round });
globalThis.Roll = class {
  async evaluate() { combat.combatant = guard; return { total: 40 }; }
};
await assert.rejects(startMovementAction(mover, "vault", { opponentIds: [guard.id] }), /OwnTurn/);
assert.equal(getActionEconomy(mover).actionPoints, 2);
assert.equal(getMovementAction(mover), null);
assert.deepEqual(getVaultResults(mover), []);

console.log("Vault cost, shared Acrobatics, individual WS, opponent eligibility, follow-up, and stale turn passed");
