import assert from "node:assert/strict";
import { purchaseTalent } from "../../scripts/character/purchase-talent.js";

export function fixture(patronage = "tzeentch") {
  return {
    documentName: "Actor", type: "character", name: "Talent test", items: [],
    system: {
      patronage, creation: { completed: { patronage: true } },
      characteristics: Object.fromEntries(["willpower", "weaponSkill", "ballisticSkill", "strength", "agility", "perception", "intelligence"]
        .map(key => [key, { base: 50 }])),
      infamy: { value: 40, points: 100 }, experience: { total: 25000, spent: 0, purchases: [] }
    },
    async createEmbeddedDocuments(type, docs) {
      assert.equal(type, "Item");
      this.items.push(...structuredClone(docs));
      return this.items.slice(-docs.length);
    },
    async update(changes) {
      for (const [path, value] of Object.entries(changes)) {
        const [system, experience, field] = path.split(".");
        this[system][experience][field] = value;
      }
    }
  };
}

export async function rejected(actor, args, reason) {
  const before = JSON.stringify(actor);
  await assert.rejects(purchaseTalent(actor, ...args), reason);
  assert.equal(JSON.stringify(actor), before);
}
