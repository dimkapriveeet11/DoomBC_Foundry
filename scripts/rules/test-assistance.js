import { findSkill } from "../character/talent-prerequisites.js";
import { getSkillDisplayName } from "../data/skill-catalog.js";

const soloContexts = new Set(["freeAction", "reaction", "attack", "psychic", "poisonResistance", "fearResistance", "solo", "evasion", "suppression", "movement"]);

// DoomBC Core, p. 25. The caller supplies the participants permitted by the GM.
export function getTestAssistance(actor, { skill, specialization, context = "standard", assistance }) {
  if (assistance === undefined) return null;
  if (!assistance || typeof assistance !== "object" || Array.isArray(assistance)) {
    throw new Error("DoomBC | Укажите настройки помощи объектом assistance.");
  }
  const { assistants = [], minAssistants = 0, maxAssistants = 2, minimumAdvance = 0 } = assistance;
  if (!Array.isArray(assistants)) throw new Error("DoomBC | Передайте ассистентов массивом Actor.");
  if (![minAssistants, maxAssistants, minimumAdvance].every(value => Number.isSafeInteger(value) && value >= 0) ||
      minAssistants > maxAssistants) throw new Error("DoomBC | Укажите допустимые пределы числа ассистентов и продвижения Навыка.");
  if (context !== "standard" && !soloContexts.has(context)) throw new Error("DoomBC | Неизвестный контекст помощи при тесте.");
  if (soloContexts.has(context) && (assistants.length > 0 || minAssistants > 0)) {
    throw new Error("DoomBC | Этот тест проводится без ассистентов.");
  }
  if (assistants.length < minAssistants || assistants.length > maxAssistants) {
    throw new Error(`DoomBC | Для теста требуется от ${minAssistants} до ${maxAssistants} ассистентов.`);
  }

  const identities = new Set([actor.uuid || actor.id || actor]);
  for (const helper of assistants) {
    if (helper?.documentName !== "Actor") throw new Error("DoomBC | Ассистент должен быть Actor.");
    const identity = helper.uuid || helper.id || helper;
    if (identities.has(identity)) throw new Error("DoomBC | Укажите разных ассистентов, каждый из которых отличается от исполнителя.");
    identities.add(identity);
    if (skill) {
      const advance = findSkill(helper, skill, specialization)?.system.advance;
      if (!Number.isSafeInteger(advance) || advance < minimumAdvance) {
        const name = getSkillDisplayName(skill, specialization);
        throw new Error(`DoomBC | Ассистент «${helper.name ?? "Actor"}» должен владеть Навыком «${name}» на уровне +${minimumAdvance} или выше.`);
      }
    }
  }

  return { count: assistants.length, minAssistants, maxAssistants, minimumAdvance, targetBonus: 10 * assistants.length };
}
