const trait = (key, name, value = 0, specialization = "") => ({ type: "trait", key, name, value, specialization });
export const willpowerHovererFormula = "W.b";

// DoomBC Core, pp. 138–141.
export const psykanaEliteBenefits = {
  monarch: {
    characteristics: {},
    grants: [trait("coronaPolentia", "Corona Polentia"), trait("brainHarvesting", "Brain Harvesting")]
  },
  wildPsyker: {
    characteristics: { willpower: 10, strength: -5, toughness: -5 },
    corruptionRoll: "2d5",
    grants: [
      trait("brokenChains", "Broken Chains"),
      trait("hoverer", `Hoverer (${willpowerHovererFormula})`, 0, willpowerHovererFormula),
      trait("unnaturalWillpower", "Unnatural Willpower", 2),
      trait("chainRejection", "Chain Rejection"), trait("shieldOfChains", "Shield of Chains")
    ]
  },
  exorcist: {
    characteristics: { intelligence: 5 },
    corruptionRoll: "2d5",
    grants: [trait("nameSeal", "Name Seal"), trait("markOfSubjugator", "Mark of Subjugator"), trait("insorcism", "Insorcism")]
  },
  kenetai: {
    characteristics: { weaponSkill: 5, willpower: 5 },
    grants: [trait("occultBlade", "Occult Blade"), trait("sharedConsciousness", "Shared Consciousness")]
  }
};
