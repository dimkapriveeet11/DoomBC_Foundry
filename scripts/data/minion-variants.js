// Core, pp. 111–113. Thrall-Wyrd uses W and Forbidden Lore (Psykers).
const groups = [
  { name: "Human", characteristic: "fellowship", skill: "command", specialization: "" },
  { name: "Beast", characteristic: "perception", skill: "survival", specialization: "" },
  { name: "Machine", characteristic: "intelligence", skill: "techUse", specialization: "" },
  { name: "Daemon", characteristic: "willpower", skill: "forbiddenLore", specialization: "Daemons" },
  { name: "Thrall-Wyrd", characteristic: "willpower", skill: "forbiddenLore", specialization: "Psykers" }
];

const ranks = [
  { name: "Lesser", tier: 1, characteristic: 35, skill: 0, infamy: null },
  { name: "Ordinary", tier: 2, characteristic: 45, skill: 10, infamy: 30 },
  { name: "Greater", tier: 3, characteristic: 50, skill: 20, infamy: 50 },
  { name: "Superior", tier: 3, characteristic: 55, skill: 30, infamy: 60 },
  { name: "Horde", tier: 3, characteristic: 50, skill: 20, infamy: 45 }
];

export const MINION_VARIANTS = groups.flatMap(group => {
  const allowedRanks = group.name === "Thrall-Wyrd" ? ranks.slice(0, 3) : ranks;
  return allowedRanks.map(rank => {
    const requirements = [
      { type: "characteristic", key: group.characteristic, value: rank.characteristic, specialization: "" },
      { type: "skill", key: group.skill, value: rank.skill, specialization: group.specialization }
    ];
    if (rank.infamy !== null) {
      requirements.push({ type: "resource", key: "infamy", value: rank.infamy, specialization: "" });
    }
    return {
      name: `${group.name} (${rank.name})`,
      characteristic: group.characteristic,
      tier: rank.tier,
      superior: rank.name === "Superior",
      requirements
    };
  });
});

export function getMinionVariant(specialization) {
  const name = String(specialization ?? "").trim().toLowerCase();
  return MINION_VARIANTS.find(variant => variant.name.toLowerCase() === name) ?? null;
}
