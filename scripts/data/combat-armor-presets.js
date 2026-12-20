export const warpforgedArmorAP = 12;

// DoomBC Core, pp. 228–230 and 233–234. Values are head, body, arms and legs.
export const armorPresets = Object.freeze({
  "jack chains": [[0, 0, 4, 4], ["conductive", "hard", "primitive", "rods"]],
  "full plate": [[6, 6, 5, 5], ["conductive", "hard", "primitive"]],
  "flak uniform": [[0, 3, 3, 3], ["flak", "soft"]],
  "flak vest": [[0, 4, 0, 0], ["flak", "hard"]],
  "full flak armour": [[4, 4, 4, 4], ["flak", "hard"]],
  "reinforced flak": [[5, 6, 5, 5], ["flak", "hard"]],
  "carapace helm": [[6, 0, 0, 0], ["conductive", "hard"]],
  "light carapace": [[0, 6, 5, 5], ["conductive", "hard"]],
  "enforcer carapace": [[6, 6, 6, 6], ["conductive", "hard"]],
  "void carapace": [[6, 6, 5, 5], ["conductive", "hard"]],
  "arbites carapace": [[6, 6, 6, 6], ["conductive", "hard"]],
  "tempestus carapace": [[6, 7, 6, 6], ["conductive", "hard"]],
  "mesh armour": [[4, 4, 4, 4], []],
  "heavy mesh armour": [[5, 6, 5, 5], []],
  "xeno mesh": [[4, 5, 4, 4], []],
  "light power armour": [[7, 8, 7, 7], ["hard"]],
  "dragon scale": [[8, 9, 8, 8], ["hard"]],
  "power armour mk iii": [[9, 12, 9, 9], ["hard"]],
  "power armour mk iv": [[8, 9, 8, 8], ["hard"]],
  "power armour mk v": [[8, 8, 8, 8], ["hard"]],
  "power armour mk vi": [[8, 9, 8, 8], ["hard"]],
  "power armour mk vii": [[8, 10, 8, 8], ["hard"]]
});
