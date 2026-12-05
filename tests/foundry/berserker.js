// Run from the Foundry console. Importing the module does not change the world.
const sourceName = "DoomBC Pugilist Test";
const testName = "DoomBC Berserker Test";
const initialXP = 15000;
const purchases = [
  ["frenzy", 1], ["berserkCharge", 1], ["coldFury", 1], ["fireInBlood", 1],
  ["hatred", 1, "Bloodletters"], ["focusedWrath", 1], ["hatred", 2, "Daemons"],
  ["battleRage", 2], ["furiousAssault", 2], ["mentalRage", 2], ["oneWillGoDown", 2],
  ["recklessCharge", 2], ["reprise", 2], ["ridingTheBeast", 2], ["killingStrike", 2],
  ["vengeance", 2], ["woundedBeast", 2], ["hammerBlow", 3], ["overpower", 3]
];
const neutralCost = { 1: 250, 2: 500, 3: 750 };

function expect(condition, message) {
  if (!condition) throw new Error("DoomBC | " + message);
}

function findSource() {
  const source = game.actors.getName(sourceName);
  expect(source?.type === "character", "Не найден персонаж " + sourceName);
  expect(source.system.patronage === "tzeentch", "Сценарий рассчитан на Покровительство Тзинча.");
  return source;
}

export function preview() {
  const source = findSource();
  const api = game.doombc.character;
  const keys = [...new Set(purchases.map(([key]) => key))];
  const rows = keys.map(key => {
    const req = api.checkTalentPrerequisites(source, key);
    return { talent: req.talentName, met: req.met, missing: req.missing.map(r => r.label).join(", "),
      cost: api.getTalentPurchaseDetails(source, key).cost };
  });
  console.table(rows);
  return { talents: rows.length, catalog: Object.keys(game.doombc.talents.definitions).length,
    sourceXP: api.getAvailableExperience(source),
    hatredBroad: api.getTalentPurchaseDetails(source, "hatred").cost,
    hatredNarrow: api.getTalentPurchaseDetails(source, "hatred", { hatredScope: "narrow" }).cost };
}

export async function run() {
  const source = findSource();
  expect(!game.actors.getName(testName), "Копия уже существует. Для проверки сохранения вызовите verify().");
  const keys = new Set(purchases.map(([key]) => key));
  expect(!source.items.some(i => i.type === "talent" && keys.has(i.system.key)), "Исходник уже имеет Таланты группы.");
  expect(!source.system.experience.purchases.some(p => p.type === "talent" && keys.has(p.key.split(":")[0])),
    "У исходника уже есть покупки этой группы.");
  for (const [stat, min] of Object.entries({ strength: 50, willpower: 50, weaponSkill: 50, agility: 50 })) {
    const c = source.system.characteristics[stat];
    const total = ["base", "creation", "shift", "advances", "modifier"].reduce((sum, k) => sum + (c[k] ?? 0), 0);
    expect(total >= min, "Для сценария требуется " + stat + " " + min);
  }
  const sourceBefore = JSON.stringify(source.toObject());
  const data = source.toObject();
  delete data._id;
  for (const item of data.items) delete item._id;
  data.name = testName;
  data.system.experience.total = data.system.experience.spent + initialXP;
  data.system.infamy.value = 39;
  const actor = await Actor.create(data);
  const api = game.doombc.character;

  async function rejected(args, message) {
    const before = JSON.stringify(actor.toObject());
    let reason = "";
    try { await api.purchaseTalent(actor, ...args); }
    catch (error) { reason = error.message; }
    expect(reason.includes(message), args[0] + " — ожидался отказ: " + message);
    expect(JSON.stringify(actor.toObject()) === before, args[0] + " — данные изменились при отказе");
  }
  for (const key of ["coldFury", "focusedWrath", "reprise"]) {
    await rejected([key], "Не выполнены требования");
  }
  for (const [key, tier, spec = ""] of purchases) {
    if (key === "vengeance") {
      await rejected([key], "Inf 40");
      await actor.update({ "system.infamy.value": 40 });
    }
    const options = key === "hatred" && tier === 1 ? { hatredScope: "narrow" } : {};
    const result = await api.purchaseTalent(actor, key, spec, options);
    expect(result.cost === neutralCost[tier] && result.tier === tier, key + " — неверная цена или Tier");
    await rejected([key, spec, options], "уже приобретён");
  }
  expect(JSON.stringify(source.toObject()) === sourceBefore, "Исходный персонаж изменился.");
  return verify();
}

export function verify() {
  const actor = game.actors.getName(testName);
  expect(actor, "Не найдена тестовая копия " + testName);
  const rows = purchases.map(([key, tier, spec = ""]) => {
    const items = actor.items.filter(i => i.type === "talent" && i.system.key === key && i.system.specialization === spec);
    const historyKey = spec ? key + ":" + spec : key;
    const history = actor.system.experience.purchases.filter(p => p.type === "talent" && p.key === historyKey);
    const ok = items.length === 1 && history.length === 1 && items[0].system.tier === tier &&
      items[0].system.repeatable === false && history[0].level === tier &&
      history[0].cost === neutralCost[tier] && history[0].relation === "neutral";
    return { talent: historyKey, ok, items: items.length, purchases: history.length, cost: history[0]?.cost };
  });
  console.table(rows);
  const availableXP = game.doombc.character.getAvailableExperience(actor);
  expect(rows.every(r => r.ok) && availableXP === 6500, "Проверьте таблицу и остаток XP (" + availableXP + ").");
  return { checked: rows.length, passed: rows.length, availableXP };
}
