import { getSkillDefinition, getSkillDisplayName, resolveSkillPatronage } from "../data/skill-catalog.js";

function normalize(name) {
  return String(name ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

export function findTrainedSkill(actor, specialization) {
  const wanted = normalize(specialization);
  if (!wanted || wanted === "*") return null;

  for (const item of actor.items) {
    if (item.type !== "skill") continue;
    const { key, specialization: skillSpecialization } = item.system;
    const definition = getSkillDefinition(key);
    if (!definition || (definition.group && !normalize(skillSpecialization))) continue;
    const name = getSkillDisplayName(key, skillSpecialization);
    if (normalize(name) === wanted) {
      return { item, name, patronage: resolveSkillPatronage(key, skillSpecialization) };
    }
  }
  return null;
}

export function findKnownPsychicPower(actor, specialization) {
  const wanted = normalize(specialization);
  if (!wanted || wanted === "*") return null;
  return actor.items.find(item => item.type === "psychicPower" && normalize(item.name) === wanted) ?? null;
}
