import { logger } from "../core/logger.js";
import { rollBasicTest } from "../rules/basic-test.js";
import { rollCombinedTest } from "../rules/combined-test.js";
import { rollOpposedTest } from "../rules/opposed-test.js";
import { getExtendedTest, recordExtendedTest, rollExtendedTest, settleExtendedCriticalFailure } from "../rules/extended-test.js";
import { getTestCard } from "./test-card.js";

function chatMode(messageMode) {
  const selected = messageMode ?? game.settings.get("core", "messageMode");
  const mode = selected === "ic" ? "public" : selected;
  if (!Object.hasOwn(CONFIG.ChatMessage.modes, mode)) throw new Error("DoomBC | Неизвестный режим видимости сообщения.");
  return mode;
}

export async function postTestResult(actor, result, { messageMode, opponent, sourceMessage } = {}) {
  const mode = sourceMessage ? null : chatMode(messageMode);
  const card = getTestCard(result, { actor, opponent });
  const content = await foundry.applications.handlebars.renderTemplate("systems/doombc/templates/chat/test-result.hbs", card);
  const ChatMessage = CONFIG.ChatMessage.documentClass;
  const flags = { testCard: card.kind };
  const attack = result.attack;
  if (attack?.hit) {
    const hitData = entry => ({
      ...entry.hit, targetId: entry.targetId, type: attack.type, hits: entry.hits, evasionPenalty: attack.evasionPenalty,
      ...(entry.inMelee === true && { inMelee: true }), ...(entry.location && { location: entry.location }),
      ...(entry.calledLocation && { calledLocation: entry.calledLocation }), ...(entry.impacts?.length && { impacts: entry.impacts }),
      ...(attack.area && { area: true }),
      ...(Number.isSafeInteger(attack.attackSuccesses) && { attackSuccesses: attack.attackSuccesses }),
      ...(Number.isSafeInteger(attack.strengthBonus) && { strengthBonus: attack.strengthBonus }),
      ...(entry.damageMultiplier === 2 && { damageMultiplier: 2 }),
      ...(attack.dodgePenalty && { dodgePenalty: attack.dodgePenalty }),
      ...(entry.parryPenalty && { parryPenalty: entry.parryPenalty }),
      ...(entry.maneuver && { maneuver: entry.maneuver }), ...(entry.damage && { damage: entry.damage }),
      ...(entry.weaponType && { weaponType: entry.weaponType, variant: entry.variant }),
      ...(entry.unarmed && { unarmed: entry.unarmed }),
      ...(entry.shieldCover && { shieldCover: entry.shieldCover }),
      ...(entry.contestModifiers && { contestModifiers: entry.contestModifiers })
    });
    flags.attackHit = hitData(attack);
    if (attack.secondaryHits?.length) flags.secondaryAttackHits = attack.secondaryHits.map(hitData);
  }
  if (result.damageResult) flags.damageResult = result.damageResult;
  const audience = sourceMessage?.whisper?.length ? {
    whisper: Array.from(new Set([
      ...sourceMessage.whisper, ...(!sourceMessage.blind && sourceMessage.author ? [sourceMessage.author.id] : [])
    ])), blind: sourceMessage.blind
  } : {};
  const message = await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }), content, flags: { doombc: flags }, ...audience
  }, mode ? { messageMode: mode } : {});
  if (!message) throw new Error("DoomBC | Foundry не создал сообщение.");
  return message;
}

export async function tryPostTestResult(actor, result, options) {
  try {
    await postTestResult(actor, result, options);
  } catch (error) {
    logger.warn("Не удалось опубликовать результат теста.", error);
    globalThis.ui?.notifications?.warn(game.i18n.localize("DOOMBC.TestCard.PostFailed"));
  }
}

async function showTest(actor, options, perform, { opponent, replay = false } = {}) {
  const { chat = true, messageMode } = options ?? {};
  const mode = chat && !replay ? chatMode(messageMode) : null;
  const result = await perform();
  if (mode) await tryPostTestResult(actor, result, { messageMode: mode, opponent });
  return result;
}

export function rollBasicTestToChat(actor, options) {
  return showTest(actor, options, () => rollBasicTest(actor, options));
}

export function rollCombinedTestToChat(actor, parts, options) {
  return showTest(actor, options, () => rollCombinedTest(actor, parts));
}

export function rollOpposedTestToChat(attacker, defender, options) {
  return showTest(attacker?.actor, options, () => rollOpposedTest(attacker, defender, options), { opponent: defender?.actor });
}

function wasRecorded(actor, key, options) {
  const id = typeof options?.attemptId === "string" && options.attemptId.trim();
  return Boolean(id && getExtendedTest(actor, key)?.attemptIds.includes(id));
}

export async function rollExtendedTestToChat(actor, key, test, options) {
  const replay = wasRecorded(actor, key, options);
  return showTest(actor, options, () => rollExtendedTest(actor, key, test, options), { replay });
}

export async function recordExtendedTestToChat(actor, key, result, options) {
  const replay = wasRecorded(actor, key, options);
  return showTest(actor, options, () => recordExtendedTest(actor, key, result, options), { replay });
}

export function settleExtendedCriticalFailureToChat(actor, key, loss, options) {
  return showTest(actor, options, () => settleExtendedCriticalFailure(actor, key, loss));
}
