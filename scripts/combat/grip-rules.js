// DoomBC Core, p. 39. Profile data is stored separately from the combatant's current grip.
export const meleeGrips = Object.freeze(["oneHand", "twoHands", "forearm", "palm", "gauntlet", "reverse", "close", "fist", "mordhau", "leg", "head", "tail"]);

export function getGripEffects(grip, primary, { maneuver, base, context } = {}) {
  switch (grip) {
    case "oneHand":
      return primary === "twoHands" ? { reach: 1, balance: -1, ws: -5, damage: { diceAdjustment: -1, singleDieAdjustment: -4 } } : {};
    case "twoHands":
      return primary === "oneHand" ? { maneuverBonus: ["stun", "trip"].includes(maneuver) ? 10 : 0, damage: { flatAdjustment: 3 } } : {};
    case "reverse":
      return { reach: -2, ws: context === "feint" ? 10 : maneuver === "lunge" ? 0 : -10,
        damage: base === "full" && maneuver === "lunge" ? { bonusHalfStrength: true } : { halfStrengthBonus: true } };
    case "close":
      return { reach: -2, fixedBalance: -2, forbidsGrapple: true, damage: { precise: true } };
    case "fist":
      return { fixedReach: 0, type: "fist", damage: { flatAdjustment: -2 } };
    case "mordhau":
      return { ws: -5, type: "mace", maneuverBonus: maneuver === "stun" ? 10 : 0,
        damage: { profileGrip: "twoHands", flatAdjustment: 3 } };
    case "tail":
      return { minimumReach: 0, fixedBalance: -2, damage: { cheapShot: true } };
    default:
      return {};
  }
}
