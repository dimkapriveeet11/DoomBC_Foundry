import assert from "node:assert/strict";
import { confirmStartingAbilities } from "../scripts/character/starting-abilities.js";
import {
  getStartingEquipment,
  planStartingEquipment,
  confirmStartingEquipment
} from "../scripts/character/starting-equipment.js";

const templates = new Map();
function template(key, type, equipment) {
  const uuid = `Item.${key}`;
  const source = { _id: key, folder: "templates", sort: 100, ownership: {}, name: key, type,
    system: { example: key }, flags: { doombc: { equipment } } };
  templates.set(uuid, { type, documentName: "Item", toObject: () => source });
  return uuid;
}
globalThis.foundry = { utils: { fromUuid: async uuid => templates.get(uuid) } };

function character(name, infamy = 60, race = {}) {
  return {
    documentName: "Actor", type: "character", flags: {},
    system: {
      infamy: { value: infamy, points: { value: 30 } },
      experience: { total: 3750, spent: 500, purchases: [] },
      creation: { active: true, step: "equipment", completed: { abilities: true, equipment: false } }
    },
    items: [{ id: "race", name, type: "race", system: race }],
    async update(changes) {
      for (const [path, value] of Object.entries(changes)) {
        const keys = path.split(".");
        const last = keys.pop();
        const parent = keys.reduce((object, key) => object[key] ??= {}, this);
        parent[last] = structuredClone(value);
      }
    },
    async createEmbeddedDocuments(type, documents) {
      assert.equal(type, "Item");
      this.items.push(...structuredClone(documents));
    }
  };
}

const equipment = item => item.flags.doombc.equipment;
const slot = (plan, key) => plan.items.find(item => item.flags.doombc.startingEquipmentSlot === key);
const emptyRace = () => character("Человек", 60, { useCoreStartingEquipment: false });
const human = character("Человек", 19);
const gear = [
  { uuid: "core:chrono", quality: "common" },
  { uuid: "core:dataslate", quality: "common" },
  { uuid: "core:medkit", quality: "good" },
  { uuid: "core:auspex", quality: "good" },
  { uuid: "core:combiTool", quality: "best" }
];
const raceChoices = getStartingEquipment(human);
assert.equal(raceChoices.raceKit, "human");
assert.equal(raceChoices.budget, 1);
assert.ok(raceChoices.humanGear.some(({ uuid }) => uuid === "core:combiTool"));
await assert.rejects(planStartingEquipment(human, { humanGear: gear.slice(1) }), /пять предметов/);
const invalidGear = [{ uuid: template("tooRare", "gear", { rarity: 2 }), quality: "common" }, ...gear.slice(1)];
await assert.rejects(confirmStartingEquipment(human, { humanGear: invalidGear }), /до R1/);
assert.equal(human.items.length, 1);
assert.deepEqual(human.flags, {});
const humanPlan = await planStartingEquipment(human, { humanGear: gear });
assert.deepEqual([humanPlan.budget, humanPlan.cost, humanPlan.remaining], [1, 0, 1]);
assert.equal(humanPlan.items.length, 6);
assert.equal(slot(humanPlan, "voxBead").name, "Vox-Bead");
assert.equal(equipment(slot(humanPlan, "raceGear5")).quality, "best");
assert.deepEqual(human.flags, {});

const marine = character("Custom Legion", 39, { isSpaceMarine: true });
marine.system.creation = { active: true, step: "abilities", completed: { patronage: true } };
const marineSelection = { marineArmor: "V", marineWeapon: "boltPistol" };
await assert.rejects(confirmStartingEquipment(marine, marineSelection), /после подтверждения стартовых способностей/);
await confirmStartingAbilities(marine, { commonLore: "Imperium", linguistics: "Battle Cant" });
assert.equal(marine.system.creation.step, "equipment");
assert.deepEqual(getStartingEquipment(marine).marineArmor, ["III", "IV", "V", "VI", "VII"]);
await assert.rejects(planStartingEquipment(marine, { ...marineSelection, marineArmor: "VIII" }), /Mk III–VII/);
const pistolPlan = await planStartingEquipment(marine, marineSelection);
assert.equal(slot(pistolPlan, "powerArmor").name, "Power Armour Mk V");
assert.equal(equipment(slot(pistolPlan, "powerArmor")).rarity, 2);
assert.equal(equipment(slot(pistolPlan, "ammo:legionWeapon")).quantity, 32);
assert.equal(slot(pistolPlan, "ammo:combatKnife"), undefined);
const bolterPlan = await planStartingEquipment(marine, { ...marineSelection, marineWeapon: "bolter" });
assert.equal(equipment(slot(bolterPlan, "ammo:legionWeapon")).quantity, 96);

const ranks = [-5, -1, 0, 1, 2, 3, 4].map(rarity => template(`R${rarity}`, "gear", { rarity, quality: "best" }));
const pricing = [
  { purchases: [{ uuid: ranks[0], quantity: 49 }, { uuid: ranks[1] }], cost: 1 },
  { purchases: [{ uuid: ranks[0], quantity: 50 }, { uuid: ranks[1] }], cost: 2 },
  ...[[2, 10, 1], [2, 11, 2], [3, 3, 1], [3, 4, 2], [4, 1, 1], [5, 1, 2], [6, 1, 5]]
    .map(([index, quantity, cost]) => ({ purchases: [{ uuid: ranks[index], quantity }], cost }))
];
for (const { purchases, cost } of pricing) {
  const plan = await planStartingEquipment(emptyRace(), { purchases });
  assert.equal(plan.cost, cost);
  assert.equal(equipment(slot(plan, "purchase1")).quality, "common");
  assert.equal(slot(plan, "purchase1")._id, undefined);
  assert.equal(slot(plan, "purchase1").folder, undefined);
  assert.equal(slot(plan, "purchase1").system.example, purchases[0].uuid.slice(5));
}
assert.equal(templates.get(ranks[0]).toObject().flags.doombc.equipment.quality, "best");
await assert.rejects(planStartingEquipment(emptyRace(), { purchases: [{ uuid: ranks[0], quantity: 0 }] }), /данные/);
await assert.rejects(planStartingEquipment(emptyRace(), { purchases: [{ uuid: "Item.missing" }] }), /не найден/);
const rarityFive = template("R5", "gear", { rarity: 5 });
const unranked = template("unranked", "gear", {});
for (const uuid of [rarityFive, unranked]) {
  await assert.rejects(planStartingEquipment(emptyRace(), { purchases: [{ uuid }] }), /нельзя купить/);
}
await assert.rejects(planStartingEquipment(human, {
  humanGear: gear, purchases: [{ uuid: ranks[5] }]
}), /Нужно 2 .* доступно 1/);

const compactWeapon = template("compactWeapon", "weapon", { rarity: 2, magazine: 3 });
const rareWeapon = template("rareWeapon", "weapon", { rarity: 3 });
const armor = template("armor", "armor", { rarity: 3 });
const cybernetic = template("cybernetic", "gear", { category: "cybernetic", rarity: 1 });
const modification = template("modification", "gear", { category: "modification", rarity: 2 });
const rareModification = template("rareModification", "gear", { category: "modification", rarity: 3 });
const traits = character("Custom", 60, { startingEquipment: [{ uuid: cybernetic, quantity: 2 }] });
traits.items.push(
  { id: "arch", type: "archetype", system: { startingEquipment: [{ uuid: compactWeapon }, { uuid: rareWeapon }] } },
  { id: "sub", type: "subrace", system: { startingEquipment: [{ uuid: armor }] } }
);
const exchange = { target: "origin:race:1", modifications: Array(3).fill(modification) };
const selection = {
  exchanges: [exchange],
  purchases: [{ uuid: ranks[2], quantity: 2 }, { uuid: "core:combiTool" }],
  upgrades: [{ target: "purchase1", steps: 1 }, { target: "purchase2", steps: 1 }, { target: "origin:sub:1", steps: 2 }],
  conversions: [{ target: "origin:arch:1", form: "legacy" }]
};
await assert.rejects(planStartingEquipment(traits, {
  ...selection, exchanges: [{ ...exchange, modifications: [modification, modification, rareModification] }]
}), /модификацией до R2/);
await assert.rejects(planStartingEquipment(traits, {
  conversions: [{ target: "origin:arch:2", form: "runic" }]
}), /форма оружия/);
await assert.rejects(planStartingEquipment(traits, {
  exchanges: [{ target: "purchase1", modifications: Array(3).fill(modification) }],
  purchases: [{ uuid: compactWeapon }]
}), /стартовый экземпляр/);
await assert.rejects(planStartingEquipment(traits, {
  upgrades: [{ target: "origin:sub:1", steps: 3 }]
}), /превышать Best/);
assert.equal((await planStartingEquipment(traits, {
  purchases: [{ uuid: ranks[0] }],
  upgrades: [{ target: "purchase1", steps: 2 }]
})).cost, 2);
assert.equal((await planStartingEquipment(traits, { conversions: [{ target: "origin:arch:1", form: "daemonic" }] })).cost, 4);
assert.equal((await planStartingEquipment(traits, { conversions: [{ target: "origin:arch:1", form: "runic" }] })).cost, 1);
const mixedPlan = await planStartingEquipment(traits, selection);
assert.deepEqual([mixedPlan.budget, mixedPlan.cost, mixedPlan.remaining], [6, 6, 0]);
assert.equal(equipment(slot(mixedPlan, "origin:race:1")).quantity, 1);
assert.equal(equipment(slot(mixedPlan, "ammo:origin:arch:1")).quantity, 20);
assert.equal(equipment(slot(mixedPlan, "origin:arch:1")).form, "legacy");
assert.equal(equipment(slot(mixedPlan, "origin:sub:1")).quality, "best");
assert.equal(equipment(slot(mixedPlan, "purchase1")).quality, "good");
assert.equal(mixedPlan.items.filter(item => equipment(item).category === "modification").length, 3);
const doubleExchange = await planStartingEquipment(traits, { exchanges: [exchange, exchange] });
assert.equal(slot(doubleExchange, "origin:race:1"), undefined);
assert.equal(doubleExchange.items.filter(item => equipment(item).category === "modification").length, 6);
await assert.rejects(planStartingEquipment(traits, { exchanges: [exchange, exchange, exchange] }), /стартовый экземпляр/);
const noBolter = await planStartingEquipment(marine, {
  ...marineSelection, exchanges: [{ target: "legionWeapon", modifications: Array(3).fill(modification) }]
});
assert.equal(slot(noBolter, "legionWeapon"), undefined);
assert.equal(slot(noBolter, "ammo:legionWeapon"), undefined);

const existing = { id: "loot", type: "weapon", name: "Legion Bolt Pistol" };
marine.items.push(existing);
const experience = structuredClone(marine.system.experience);
const create = marine.createEmbeddedDocuments.bind(marine);
marine.createEmbeddedDocuments = async (type, documents) => {
  await create(type, documents.slice(0, 1));
  throw new Error("Interrupted after one embedded Item");
};
const confirmation = confirmStartingEquipment(marine, marineSelection);
await assert.rejects(confirmStartingEquipment(marine, marineSelection), /Дождитесь/);
await assert.rejects(confirmation, /Interrupted/);
assert.equal(marine.system.creation.step, "equipment");
assert.equal(getStartingEquipment(marine).savedPlan.items.length, 4);
assert.deepEqual(marine.items.find(item => item.id === "loot"), existing);

marine.createEmbeddedDocuments = create;
const update = marine.update.bind(marine);
marine.update = async () => { throw new Error("Interrupted before finishing Actor update"); };
await assert.rejects(confirmStartingEquipment(marine, { marineArmor: "VII", marineWeapon: "bolter" }), /Actor update/);
const granted = marine.items.filter(item => item.flags?.doombc?.startingEquipmentSlot);
assert.equal(granted.length, 4);
assert.equal(granted.find(item => item.type === "armor").name, "Power Armour Mk V");
assert.ok(granted.some(item => item.name === "Legion Bolt Pistol"));
marine.update = update;
assert.equal(await confirmStartingEquipment(marine), marine);
assert.equal(await confirmStartingEquipment(marine), marine);
assert.deepEqual(marine.items.filter(item => item.flags?.doombc?.startingEquipmentSlot), granted);
assert.deepEqual(marine.system.experience, experience);
assert.equal(marine.system.creation.completed.equipment, true);
assert.equal(marine.system.creation.step, "complete");
assert.equal(marine.system.creation.active, false);
assert.equal(marine.flags.doombc.startingEquipmentPlan, null);

console.log("Starting equipment tests passed.");
