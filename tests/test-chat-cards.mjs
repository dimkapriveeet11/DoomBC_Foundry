import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { getTestCard } from "../scripts/chat/test-card.js";
import {
  postTestResult, recordExtendedTestToChat, rollBasicTestToChat, rollCombinedTestToChat, rollExtendedTestToChat,
  rollOpposedTestToChat, settleExtendedCriticalFailureToChat
} from "../scripts/chat/test-chat.js";
import { resolveD100Test } from "../scripts/rules/basic-test.js";
import { startExtendedTest } from "../scripts/rules/extended-test.js";
import { resolveOpposedTest } from "../scripts/rules/opposed-test.js";

const english = JSON.parse(await readFile(new URL("../lang/en.json", import.meta.url), "utf8"));
const russian = JSON.parse(await readFile(new URL("../lang/ru.json", import.meta.url), "utf8"));
const cardKeys = locale => Object.keys(locale).filter(key => key.startsWith("DOOMBC.TestCard."));
assert.deepEqual(cardKeys(english), cardKeys(russian));
const published = [];
const rendered = [];
const alerts = [];
const remember = Object.fromEntries(["game", "CONFIG", "Roll", "foundry", "ui"].map(key => [key, globalThis[key]]));
globalThis.game = {
  user: { isGM: true },
  settings: { get: (scope, key) => scope === "core" && key === "messageMode" ? "gm" : undefined },
  i18n: { localize: key => english[key], format: (key, values) => english[key].replace(/\{(\w+)\}/g, (_, field) => values[field]) }
};
globalThis.ui = { notifications: { warn: issue => alerts.push(issue) } };
globalThis.foundry = { applications: { handlebars: { renderTemplate: async (path, data) => {
  assert.equal(path, "systems/doombc/templates/chat/test-result.hbs");
  rendered.push(data);
  return `<section>${data.kind}</section>`;
} } } };
globalThis.CONFIG = { ChatMessage: {
  modes: { public: {}, gm: {}, self: {}, blind: {}, ic: {} },
  documentClass: {
    getSpeaker: ({ actor }) => ({ actor: actor.id }),
    create: async (data, options) => { published.push({ data, options }); return { id: String(published.length) }; }
  }
} };
const dice = [35, 40, 35, 30, 70, 30];
let evaluated = 0;
globalThis.Roll = class {
  constructor(formula) { assert.equal(formula, "1d100"); }
  async evaluate() { evaluated++; return { total: dice.shift() }; }
};

function makeActor(id, name) {
  return {
    id, name, documentName: "Actor", flags: {},
    system: { characteristics: { intelligence: { base: 52 }, strength: { base: 50 } } },
    items: [{ type: "skill", system: { key: "techUse", advance: 20, specialization: "" } }],
    async update(changes) {
      for (const [path, value] of Object.entries(changes)) {
        const parts = path.split(".");
        const field = parts.pop();
        const container = parts.reduce((parent, segment) => parent[segment] ??= {}, this);
        container[field] = structuredClone(value);
      }
    }
  };
}

const actor = makeActor("lead", "Lead");
const opponent = makeActor("defender", "Defender [[1d100]] @UUID[Actor.example]");
try {
  const automatic = getTestCard(resolveD100Test(0));
  assert.equal(automatic.outcome, "Automatic failure");
  assert.deepEqual(automatic.metrics.map(({ value }) => value), [0, "No roll", 1]);
  const psychic = getTestCard(resolveOpposedTest(resolveD100Test(0), null, { psychic: true }), { actor, opponent });
  assert.equal(psychic.outcome, "Psychic test failed");
  assert.equal(psychic.sections[1].outcome, "Defense skipped");
  assert.ok(!psychic.sections[1].name.includes("[[") && !psychic.sections[1].name.includes("@UUID"));
  const tie = getTestCard(resolveOpposedTest(resolveD100Test(60, 55), resolveD100Test(60, 58)), { actor, opponent });
  assert.equal(tie.outcome, "Tie");

  const roll = await rollBasicTestToChat(actor, { skill: "techUse", modifiers: [-10] });
  assert.equal(roll.target, 62);
  assert.deepEqual(published.at(-1), { data: { speaker: { actor: "lead" }, content: "<section>basic</section>",
    flags: { doombc: { testCard: "basic" } } }, options: { messageMode: "gm" } });
  assert.deepEqual(rendered.at(-1).metrics.map(({ value }) => value), [62, 35, 3]);
  assert.deepEqual(rendered.at(-1).breakdown.map(({ value }) => value), [52, "+20", "-10"]);
  await rollBasicTestToChat(actor, { skill: "techUse", chat: false });
  assert.equal(published.length, 1);
  await assert.rejects(rollBasicTestToChat(actor, { skill: "techUse", messageMode: "unknown" }), /режим видимости/);
  assert.equal(evaluated, 2);

  await rollCombinedTestToChat(actor, [{ skill: "techUse" }, { characteristic: "strength" }], { messageMode: "blind" });
  assert.equal(published.at(-1).options.messageMode, "blind");
  assert.deepEqual(rendered.at(-1).components.map(({ target, limiting }) => [target, limiting]), [[72, false], [50, true]]);

  const opposed = await rollOpposedTestToChat({ actor, characteristic: "strength" },
    { actor: opponent, characteristic: "strength" }, { safe: true, messageMode: "public" });
  assert.equal(opposed.mode, "vss");
  assert.equal(rendered.at(-1).kind, "opposed");
  assert.equal(rendered.at(-1).sections[0].name, "Lead");
  await postTestResult(actor, roll, { messageMode: "ic" });
  assert.equal(published.at(-1).options.messageMode, "public");
  await assert.rejects(postTestResult(actor, { target: 20 }), /нужен результат/);

  await startExtendedTest(actor, "Workbench", 20);
  const bank = await rollExtendedTestToChat(actor, "Workbench", { characteristic: "strength" }, { attemptId: "first" });
  assert.equal(bank.bank, 3);
  const count = published.length;
  await rollExtendedTestToChat(actor, "Workbench", { characteristic: "strength" }, { attemptId: "first" });
  assert.equal(published.length, count);
  assert.equal(evaluated, 6);
  await recordExtendedTestToChat(actor, "Workbench", resolveD100Test(60, 98), { attemptId: "critical", messageMode: "self" });
  assert.equal(published.at(-1).options.messageMode, "self");
  assert.equal(rendered.at(-1).outcome, "Awaiting GM decision");
  await settleExtendedCriticalFailureToChat(actor, "Workbench", 5);
  assert.deepEqual(rendered.at(-1).metrics.map(({ value }) => value), ["0 / 20", "-5"]);

  const create = CONFIG.ChatMessage.documentClass.create;
  const warn = console.warn;
  CONFIG.ChatMessage.documentClass.create = async () => { throw new Error("Unavailable chat"); };
  console.warn = () => {};
  try {
    const saved = await recordExtendedTestToChat(actor, "Workbench", resolveD100Test(60, 20));
    assert.equal(saved.bank, 5);
    assert.deepEqual(alerts, [english["DOOMBC.TestCard.PostFailed"]]);
  } finally {
    CONFIG.ChatMessage.documentClass.create = create;
    console.warn = warn;
  }
} finally {
  for (const [key, value] of Object.entries(remember)) {
    if (value === undefined) delete globalThis[key];
    else globalThis[key] = value;
  }
}

console.log("Chat card formatting, visibility, silent mode, localization, and bank replay tests passed.");
