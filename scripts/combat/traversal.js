import { getCharacteristicValue } from "../character/talent-prerequisites.js";
import { getUnnaturalCharacteristicRating } from "../character/traits.js";
import { rollBasicTest } from "../rules/basic-test.js";
import { rollCombinedTest } from "../rules/combined-test.js";

export const traversalVariants = Object.freeze({
  climb: ["simple", "sheer", "rope"],
  jump: ["standingHorizontal", "standingVertical", "runningHorizontal", "runningVertical"]
});

export function getTraversalPlan(kind, { variant = traversalVariants[kind][0], runUp = 4 } = {}) {
  if (!traversalVariants[kind].includes(variant)) {
    throw new Error(game.i18n.localize("DOOMBC.CombatActions.TraversalVariantInvalid"));
  }
  const running = kind === "jump" && variant.startsWith("running");
  if (running && (!Number.isFinite(runUp) || runUp < 4)) {
    throw new Error(game.i18n.localize("DOOMBC.CombatActions.JumpRunUpRequired"));
  }
  return { kind, variant, running, vertical: kind === "jump" && variant.endsWith("Vertical"), ...(running && { runUp }) };
}

// DoomBC Core, pp. 29 and 32. All lengths are in metres.
export async function rollTraversal(actor, plan, { speed, runUp = 0, combatant }) {
  const movement = { context: "movement", combatant };
  const athletics = { ...movement, skill: "athletics" };
  const acrobatics = { ...movement, skill: "acrobatics" };
  if (plan.kind === "jump") {
    const strength = getCharacteristicValue(actor, "strength") ?? 0;
    const bonus = Math.max(0, Math.floor(Math.min(strength, 100) / 10) + getUnnaturalCharacteristicRating(actor, "unnaturalStrength"));
    const modifier = plan.running ? Math.max(0, Math.min(30, 10 * (Math.floor((runUp + 0.000001) / 4) - 1))) : 0;
    const test = await rollBasicTest(actor, { ...acrobatics, modifiers: modifier ? [modifier] : [] });
    if (!test.success) return { limit: 0, outcome: "failed", tests: [test] };

    const limit = plan.vertical ? (plan.running ? (bonus + test.successes) / 2 : bonus / 4) :
      bonus + (plan.running ? test.successes : test.successes / 2);
    return { limit, outcome: limit > 0 ? "move" : "noDistance", tests: [test] };
  }

  if (plan.variant === "rope") {
    const test = await rollBasicTest(actor, { ...athletics, modifiers: [10] });
    if (test.success) return { limit: 10 + 3 * test.successes, outcome: "move", tests: [test] };
    if (test.failures === 1) return { limit: 5, outcome: "move", tests: [test] };
    const grip = await rollBasicTest(actor, { ...movement, characteristic: "strength" });
    return { limit: 0, outcome: grip.success ? "held" : "fall", tests: [test, grip] };
  }

  const test = plan.variant === "sheer" ?
    await rollCombinedTest(actor, [{ ...athletics, modifiers: [-10] }, acrobatics]) : await rollBasicTest(actor, athletics);
  return { limit: test.success ? speed / 2 + test.successes : 0, outcome: test.success ? "move" : "fall", tests: [test] };
}
