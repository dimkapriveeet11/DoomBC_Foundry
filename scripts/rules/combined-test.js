import { getBasicTestDetails, getCombinedLimits, rollPreparedBasicTest } from "./basic-test.js";

// DoomBC Core, p. 25. On equal limits, the first listed component supplies the characteristic.
export function getCombinedTestDetails(actor, tests) {
  if (!Array.isArray(tests) || tests.length < 2) throw new Error("DoomBC | Укажите не менее двух частей комбинированного теста.");
  const components = Array.from(tests, options => getBasicTestDetails(actor, options))
    .flatMap(test => test.components ?? [test]);
  return getCombinedLimits(components);
}

export async function rollCombinedTest(actor, tests) {
  const details = getCombinedTestDetails(actor, tests);
  const result = await rollPreparedBasicTest(details.components[details.limitingIndex]);
  return { ...result, ...details };
}
