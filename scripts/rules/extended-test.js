import { rollBasicTest } from "./basic-test.js";
import { rollCombinedTest } from "./combined-test.js";

const banksPath = "flags.doombc.extendedTests";
const updating = new WeakMap();

function readBanks(actor) {
  if (actor?.documentName !== "Actor") throw new Error("DoomBC | Для расширенного теста нужен Actor.");
  return actor.flags?.doombc?.extendedTests;
}

function normalizeKey(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`DoomBC | Укажите ${label}.`);
  return value.trim();
}

function bankField(key) {
  return `bank_${encodeURIComponent(key).replaceAll(".", "%2E")}`;
}

function summarize(bank) {
  if (!bank) return null;
  const remaining = Math.max(0, bank.goal - bank.bank);
  return { ...structuredClone(bank), remaining, complete: remaining === 0 };
}

export function getExtendedTest(actor, key) {
  const name = normalizeKey(key, "ключ расширенного теста");
  return summarize(readBanks(actor)?.[bankField(name)]);
}

async function updateBank(actor, key, change) {
  const name = normalizeKey(key, "ключ расширенного теста");
  const field = bankField(name);
  const previous = readBanks(actor)?.[field];
  const pending = updating.get(actor) ?? new Set();
  if (pending.has(field)) throw new Error("DoomBC | Дождитесь завершения предыдущей операции с банком Успехов.");
  pending.add(field);
  updating.set(actor, pending);
  try {
    const next = await change(previous, name);
    if (next !== previous) await actor.update({ [`${banksPath}.${field}`]: next });
    return summarize(next);
  } finally {
    pending.delete(field);
    if (!pending.size) updating.delete(actor);
  }
}

export async function startExtendedTest(actor, key, goal) {
  if (!Number.isSafeInteger(goal) || goal <= 0) throw new Error("DoomBC | Цель теста должна быть положительным целым числом Успехов.");
  return updateBank(actor, key, (previous, name) => {
    if (previous) throw new Error(`DoomBC | Расширенный тест «${name}» уже начат.`);
    return { key: name, goal, bank: 0, pendingCritical: false, lastResult: null, attemptIds: [] };
  });
}

function getAttemptResult(result) {
  const { target, roll, successes, failures, critical } = result ?? {};
  if (!Number.isSafeInteger(target) || (roll !== null && (!Number.isSafeInteger(roll) || roll < 1 || roll > 100)) ||
      !Number.isSafeInteger(successes) || !Number.isSafeInteger(failures) || successes < 0 || failures < 0 ||
      (successes === 0) === (failures === 0) || ![null, "success", "failure"].includes(critical) ||
      (critical === "success" && successes === 0) || (critical === "failure" && failures === 0)) {
    throw new Error("DoomBC | В банк принимается результат базового или комбинированного d100-теста.");
  }
  return { target, roll, successes, failures, critical, criticalLoss: null };
}

// DoomBC Core, p. 25. Ordinary failures leave the bank intact; the GM adjudicates critical failures.
async function applyAttempt(actor, key, attemptId, resolveResult) {
  const id = attemptId === undefined ? null : normalizeKey(attemptId, "идентификатор попытки");
  return updateBank(actor, key, async previous => {
    if (!previous) throw new Error("DoomBC | Расширенный тест ещё не начат.");
    if (id && previous.attemptIds.includes(id)) return previous;
    if (previous.pendingCritical) throw new Error("DoomBC | ГМ должен определить потерю Успехов за Критический Провал.");
    if (previous.bank >= previous.goal) throw new Error("DoomBC | Расширенный тест уже завершён.");

    const lastResult = getAttemptResult(await resolveResult());
    const bank = previous.bank + lastResult.successes;
    if (!Number.isSafeInteger(bank)) throw new Error("DoomBC | Банк Успехов выходит за допустимые числовые границы.");
    return { ...previous, bank, lastResult, pendingCritical: lastResult.critical === "failure",
      attemptIds: id ? [...previous.attemptIds, id] : previous.attemptIds };
  });
}

export async function rollExtendedTest(actor, key, test, { attemptId } = {}) {
  return applyAttempt(actor, key, attemptId, () => Array.isArray(test) ? rollCombinedTest(actor, test) : rollBasicTest(actor, test));
}

export async function recordExtendedTest(actor, key, result, { attemptId } = {}) {
  return applyAttempt(actor, key, attemptId, () => result);
}

export async function settleExtendedCriticalFailure(actor, key, loss) {
  if (globalThis.game?.user && !game.user.isGM) throw new Error("DoomBC | Потерю Успехов определяет ГМ.");
  if (!Number.isSafeInteger(loss) || loss < 5 || loss > 15) throw new Error("DoomBC | При Критическом Провале укажите потерю от 5 до 15 Успехов.");
  return updateBank(actor, key, previous => {
    if (!previous?.pendingCritical) throw new Error("DoomBC | Нет Критического Провала, который нужно разрешить.");
    return { ...previous, bank: Math.max(0, previous.bank - loss), pendingCritical: false,
      lastResult: { ...previous.lastResult, criticalLoss: loss } };
  });
}
