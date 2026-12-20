const talent = (key, specialization = "") => ({ type: "talent", key, specialization });
const trait = (key, name, value = 0) => ({ type: "trait", key, name, value });

const marineCharacteristicChoices = [["weaponSkill", "ballisticSkill"], ["willpower", "fellowship"]];

// DoomBC Core, pp. 119–126.
export const legionEliteBenefits = {
  darkApostle: {
    characteristics: { fellowship: 5, willpower: 5 },
    corruptionRoll: "1d5",
    equipment: [{ key: "accursedCrozius", quantity: 1 }],
    grants: [
      talent("hatred", "Ecclesiarchy"), trait("harbingerOfHeresy", "Harbinger of Heresy"),
      trait("darkDevotion", "Dark Devotion")
    ]
  },
  masterOfExecutions: {
    characteristics: { weaponSkill: 5, perception: 5, fellowship: -5 },
    corruptionRoll: "1d5",
    psychopathy: true,
    executionTrophies: 0,
    grants: [
      trait("fanatic", "Fanatic"), trait("unnaturalSenses", "Unnatural Senses (P)"), trait("warpSight", "Warp Sight"),
      trait("singleMindedHunter", "Single-Minded Hunter"), trait("trophyTaker", "Trophy Taker"),
      trait("hunterSight", "Hunter Sight"), trait("mistwalker", "Mistwalker"), trait("execution", "Execution")
    ]
  },
  warpsmith: {
    characteristics: { toughness: 5, intelligence: 5 },
    corruptionRoll: "1d5",
    equipment: [{ key: "omnissiahAxe", quantity: 1 }],
    warpforgedPlate: true,
    mechadendrites: { count: 4, maxRarity: 2 },
    grants: [
      talent("mechadendriteUse", "Weapon"), talent("strangeTechnique"), trait("mechanicumImplants", "Mechanicum Implants"),
      trait("warpforgedPlate", "Warpforged Plate"), trait("ironCage", "Iron Cage")
    ]
  },
  lordDiscordant: {
    characteristics: { weaponSkill: 5, intelligence: 5 },
    corruptionRoll: "1d5",
    equipment: [{ key: "hellStalkerShell", quantity: 1 }],
    grants: [
      ...["Dark Mechanicum", "Adeptus Mechanicus", "Vehicles"].map(name => talent("hatred", name)),
      trait("daemonic", "Daemonic", 2), trait("machineSpiritThief", "Machine Spirit Thief"),
      trait("corruptedNoosphere", "Corrupted Noosphere"), trait("daemonicUplink", "Daemonic Uplink")
    ]
  },
  terminatorChampion: {
    characteristics: {},
    characteristicChoices: marineCharacteristicChoices,
    conditionalCharacteristics: true,
    startingEquipment: [{ key: "terminatorArmour", quantity: 1 }],
    grants: [trait("gracefulGiant", "Graceful Giant"), trait("legendaryPlate", "Legendary Plate")]
  },
  veteranOfTheLongWar: {
    characteristics: {},
    characteristicChoices: marineCharacteristicChoices,
    adaptation: true,
    grants: [talent("hatred", "Imperium"), trait("archenemy", "Archenemy"), trait("adaptation", "Adaptation")]
  },
  moritat: {
    characteristics: { ballisticSkill: 5, agility: 5, fellowship: -5 },
    startingEquipment: [{ key: "moritatPowerPack", quantity: 1 }],
    grants: [trait("noLordNorServant", "No Lord, Nor Servant"), trait("chainShot", "Chain Shot")]
  },
  herald: {
    characteristics: { fellowship: 5, willpower: 5 },
    grants: [talent("peer", "Собственная банда"), trait("delegate", "Delegate"),
      trait("livingBanner", "Living Banner"), trait("noblesseOblige", "Noblesse Oblige")]
  }
};
