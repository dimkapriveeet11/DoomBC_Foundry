import { getBasicTestDetails, rollPreparedBasicTest } from "./basic-test.js";

function testOptions({ safe = false, psychic = false } = {}) {
  if (typeof safe !== "boolean" || typeof psychic !== "boolean") {
    throw new Error("DoomBC | Параметры safe и psychic должны быть логическими значениями.");
  }
  return { safe, psychic };
}

function testScore(result) {
  const { target, successes, failures, unnaturalRating = 0 } = result ?? {};
  if (!Number.isSafeInteger(target) || !Number.isSafeInteger(successes) || !Number.isSafeInteger(failures) ||
      successes < 0 || failures < 0 || (successes === 0) === (failures === 0) ||
      !Number.isSafeInteger(unnaturalRating) || unnaturalRating < 0) {
    throw new Error("DoomBC | Для сравнения передайте результат базового d100-теста.");
  }
  return successes - failures;
}

function compareTargets(attacker, defender) {
  if (attacker.target === defender.target) return null;
  return attacker.target > defender.target ? "attacker" : "defender";
}

// DoomBC Core, p. 25. Each side uses the rating for its tested characteristic.
export function resolveOpposedTest(attacker, defender = null, options) {
  const { safe, psychic } = testOptions(options);
  if (psychic && (attacker?.assistantCount > 0 || defender?.assistantCount > 0)) {
    throw new Error("DoomBC | Психотест проводится без ассистентов.");
  }
  const attackerScore = testScore(attacker);
  const outcome = { mode: safe ? "vss" : "vs", psychic, attacker, defender };
  if (psychic && attackerScore < 0) {
    return { ...outcome, winner: null, successes: 0, resolution: "psychicFailure" };
  }

  const defenderScore = testScore(defender);
  if (attackerScore === defenderScore) {
    const winner = compareTargets(attacker, defender);
    return { ...outcome, winner, successes: winner ? 1 : 0, resolution: winner ? "target" : "tie" };
  }

  const attackerWins = attackerScore > defenderScore;
  const winningResult = attackerWins ? attacker : defender;
  const losingResult = attackerWins ? defender : attacker;
  if (losingResult.unnaturalRating > 0 && !(winningResult.unnaturalRating > 0)) {
    const winner = compareTargets(attacker, defender);
    return { ...outcome, winner, successes: winner ? 1 : 0, resolution: "unnaturalTie" };
  }

  const winningScore = Math.max(attackerScore, defenderScore);
  const losingScore = Math.min(attackerScore, defenderScore);
  const successes = safe && winningScore > 0 && losingScore < 0 ? winningScore : winningScore - losingScore;
  if (!Number.isSafeInteger(successes)) throw new Error("DoomBC | Разница результатов выходит за допустимые числовые границы.");
  return { ...outcome, winner: attackerWins ? "attacker" : "defender", successes, resolution: "degrees" };
}

export async function rollOpposedTest(attacker, defender, options) {
  const settings = testOptions(options);
  const context = settings.psychic ? { context: "psychic" } : {};
  const attackerDetails = getBasicTestDetails(attacker?.actor, { ...attacker, ...context });
  const defenderDetails = getBasicTestDetails(defender?.actor, { ...defender, ...context });
  const attack = await rollPreparedBasicTest(attackerDetails);
  const defense = settings.psychic && !attack.success ? null : await rollPreparedBasicTest(defenderDetails);
  return resolveOpposedTest(attack, defense, settings);
}
