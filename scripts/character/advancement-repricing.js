import { resolveSkillPatronage } from "../data/skill-catalog.js";
import { getTalentDefinition } from "../data/talent-catalog.js";
import { getAdvancementCostDetails, getCharacteristicAdvancementCostDetails } from "./advancement-costs.js";
import { getTalentAdvancementCostDetails } from "./purchase-talent.js";
import { getSoundConstitutionPrice } from "./sound-constitution.js";

function getUpdatedPurchasePrice(actor, purchase, patronageChanged) {
  const { type, key, level } = purchase;
  if (type === "characteristic") return getCharacteristicAdvancementCostDetails(actor, key, level);
  if (type !== "skill" && type !== "talent") return purchase;

  const colon = key.indexOf(":");
  const baseKey = colon < 0 ? key : key.slice(0, colon);
  const specialization = colon < 0 ? "" : key.slice(colon + 1);
  if (type === "skill") {
    return getAdvancementCostDetails(actor, type, level, resolveSkillPatronage(baseKey, specialization), baseKey, specialization);
  }
  if (baseKey === "soundConstitution") {
    return patronageChanged ? { cost: getSoundConstitutionPrice(actor), relation: "special" } : purchase;
  }
  const definition = getTalentDefinition(baseKey);
  if (!definition?.key) throw new Error(`DoomBC | В истории XP неизвестный Талант «${key}».`);
  return getTalentAdvancementCostDetails(actor, definition, level, specialization);
}

export function getRepricedExperience(actor, overrides) {
  const original = actor.system.experience;
  const system = { ...(actor.system.toObject?.() ?? actor.system), ...overrides };
  const pricingActor = { documentName: actor.documentName, type: actor.type, name: actor.name, items: actor.items, system };
  const patronageChanged = system.patronage !== actor.system.patronage;
  let recordedSpent = 0;
  let repricedSpent = 0;
  const purchases = Array.from(original.purchases ?? [], purchase => {
    if (!Number.isSafeInteger(purchase.cost) || purchase.cost < 0) {
      throw new Error("DoomBC | В истории XP указана неверная стоимость продвижения.");
    }
    recordedSpent += purchase.cost;
    const { cost, relation } = getUpdatedPurchasePrice(pricingActor, purchase, patronageChanged);
    repricedSpent += cost;
    return { ...purchase, cost, relation };
  });
  const spent = original.spent - recordedSpent + repricedSpent;
  if (!Number.isSafeInteger(original.spent) || recordedSpent > original.spent || !Number.isSafeInteger(spent)) {
    throw new Error("DoomBC | Сумма расходов XP не согласуется с историей покупок.");
  }
  return { spent, purchases };
}
