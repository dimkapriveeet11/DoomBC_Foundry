import { coreArchetypeItems } from "../data/core-archetype-equipment.js";
import { coreGear, marineWeapons } from "../data/core-starting-equipment.js";
import { confirmStartingEquipment, getStartingEquipment, planStartingEquipment } from "./starting-equipment.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const equipmentCatalog = { ...coreArchetypeItems, ...coreGear };
const windows = new WeakMap();
const localize = key => game.i18n.localize("DOOMBC.StartingEquipment." + key);
const format = (key, values) => game.i18n.format("DOOMBC.StartingEquipment." + key, values);
const qualityLabel = quality => localize(quality);

function canChooseEquipment(actor) {
  const creation = actor?.system?.creation;
  return actor?.type === "character" && actor.isOwner && creation?.step === "equipment" &&
    creation.completed?.abilities && !creation.completed.equipment;
}

function option(value, label) {
  return { value, label };
}

function catalogOptions(filter) {
  return Object.entries(equipmentCatalog).filter(([, item]) => filter(item)).map(([key, item]) =>
    option("core:" + key, item.name + " (R" + item.rarity + ")"));
}

function groupSuggestions(suggestions = []) {
  return suggestions.map(({ uuid, name, rarity, quality }) =>
    option(uuid, [name, rarity === undefined ? "" : "R" + rarity, quality ? qualityLabel(quality) : ""]
      .filter(Boolean).join(" · ")));
}

function namedChoices(choices) {
  return Object.entries(choices).map(([name, grants]) => option(name, grants.map(({ uuid, quality, quantity = 1 }) => {
    const item = equipmentCatalog[uuid.slice(5)];
    return [quantity > 1 ? quantity + " ×" : "", item?.name ?? uuid, "(" + qualityLabel(quality) + ")"]
      .filter(Boolean).join(" ");
  }).join(" + ")));
}

function prepareChoices(kit, id) {
  return Object.entries(kit?.choices ?? {}).map(([key, choice]) => {
    if (choice.options) return { key, label: choice.label, options: namedChoices(choice.options) };
    const { count, distinctTopics, totalRarity } = choice;
    const qualities = [...new Set(choice.variants.map(variant => variant.quality ?? "common"))];
    return {
      key, label: choice.label, listId: id + "-archetype-" + key,
      hint: count === undefined ? format("TotalRarity", { total: totalRarity }) : format("Required", { count }),
      repeat: count !== 1, quantity: count !== 1 && !distinctTopics, topic: distinctTopics,
      qualityOptions: qualities.length > 1 && qualities.map(quality => option(quality, qualityLabel(quality))),
      suggestions: groupSuggestions(choice.suggestions), initialRows: [{}]
    };
  });
}

function field(row, name) {
  return row.querySelector("[data-field=" + name + "]")?.value.trim();
}

function groupRows(group) {
  return Array.from(group.querySelectorAll("[data-row]"));
}

function readItems(group) {
  return groupRows(group).map(row => {
    const uuid = field(row, "uuid");
    const quality = field(row, "quality");
    const quantity = field(row, "quantity");
    const topic = field(row, "topic");
    if (!uuid || (quantity !== undefined && !quantity)) throw new Error(localize("MissingItem"));
    return { uuid, ...(quality && { quality }), ...(quantity && { quantity: Number(quantity) }),
      ...(topic && { topic }) };
  });
}

function readKit(form) {
  const selection = {};
  const archetype = form.querySelector("[data-archetype]");
  if (archetype) selection.archetypeGear = {};
  for (const select of form.querySelectorAll("[data-selection]")) {
    const target = archetype?.contains(select) ? selection.archetypeGear : selection;
    target[select.dataset.selection] = select.value;
  }
  for (const group of form.querySelectorAll("[data-items]")) {
    const target = archetype?.contains(group) ? selection.archetypeGear : selection;
    target[group.dataset.items] = readItems(group);
  }
  return selection;
}

function readAdjustments(form) {
  const adjustments = {};
  for (const group of form.querySelectorAll("[data-adjustment]")) {
    const key = group.dataset.adjustment;
    if (!groupRows(group).length) continue;
    adjustments[key] = groupRows(group).map(row => {
      const target = field(row, "target");
      if (!target) throw new Error(localize("MissingTarget"));
      if (key === "freeUpgrades") return target;
      if (key === "upgrades") return { target, steps: Number(field(row, "steps")) };
      if (key === "conversions") return { target, form: field(row, "form") };
      const modifications = ["modification1", "modification2", "modification3"].map(name => field(row, name));
      if (modifications.some(uuid => !uuid)) throw new Error(localize("MissingItem"));
      return { target, modifications };
    });
  }
  return adjustments;
}

class StartingEquipmentWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    classes: ["doombc-starting-equipment"],
    position: { width: 660, height: "auto" },
    actions: {
      addRow(_event, button) { this.#addRow(button); },
      removeRow(_event, button) { button.closest("[data-row]").remove(); this.#invalidate(); },
      reviewKit() { return this.#run(() => this.#reviewKit()); },
      editKit() { this.#editKit(); },
      preview() { return this.#run(() => this.#preview()); },
      issue() { return this.#run(() => this.#issue()); }
    }
  };

  static PARTS = {
    form: { template: "systems/doombc/templates/character/starting-equipment.hbs" }
  };

  #actor;
  #busy = false;
  #kit;
  #basePlan;
  #selection;

  constructor(actor) {
    super({ id: "doombc-equipment-" + actor.id });
    this.#actor = actor;
  }

  get title() {
    return format("Title", { name: this.#actor.name });
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const { budget, raceGear, raceKit, marineArmor, marineWeapons: weaponKeys, archetypeGear, savedPlan } =
      getStartingEquipment(this.#actor);
    return {
      ...context, budget, savedPlan,
      raceGear: raceGear && {
        key: raceGear.key, label: localize("RaceGear"), listId: this.id + "-race",
        suggestions: groupSuggestions(raceGear.suggestions),
        initialRows: raceGear.qualities.map(quality => ({ quality, qualityLabel: qualityLabel(quality) }))
      },
      marine: raceKit === "spaceMarine" && [
        { key: "marineArmor", label: localize("MarineArmor"), options: marineArmor.map(mark =>
          option(mark, "Power Armour Mk " + mark)) },
        { key: "marineWeapon", label: localize("MarineWeapon"), options: weaponKeys.map(key =>
          option(key, marineWeapons[key].name)) }
      ],
      archetype: archetypeGear && prepareChoices(archetypeGear, this.id),
      purchases: {
        key: "purchases", label: localize("Purchases"), listId: this.id + "-purchases", repeat: true, quantity: true,
        suggestions: catalogOptions(item => item.rarity != null && item.rarity <= 4 && (!item.form || item.form === "standard"))
      },
      adjustments: [
        ...(archetypeGear?.freeQualityUpgrades ? [{ key: "freeUpgrades", label: format("FreeUpgrades",
          { count: archetypeGear.freeQualityUpgrades }) }] : []),
        { key: "upgrades", label: localize("Upgrades"), steps: true },
        { key: "conversions", label: localize("Conversions"), forms: true },
        { key: "exchanges", label: localize("Exchanges"), modifications: true }
      ],
      modifications: catalogOptions(item => item.category === "modification" && item.rarity <= 2),
      modificationsListId: this.id + "-modifications",
      modificationFields: [1, 2, 3].map(index => ({
        key: "modification" + index, label: format("Modification", { index })
      })),
      forms: ["runic", "legacy", "daemonic"].map(key => option(key, localize(key)))
    };
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    this.element.querySelector("[data-review]")?.addEventListener("input", () => this.#invalidate());
    if (context.savedPlan) this.#showPlan(context.savedPlan);
  }

  async _onClose(options) {
    windows.delete(this.#actor);
    await super._onClose(options);
  }

  #addRow(button) {
    const group = button.closest("fieldset");
    const row = group.querySelector("template").content.cloneNode(true);
    if (group.dataset.adjustment) {
      const select = row.querySelector("[data-field=target]");
      const kind = group.dataset.adjustment;
      for (const item of this.#basePlan.items) {
        const { equipment, startingEquipmentSlot: slot } = item.flags.doombc;
        if (equipment.category === "ammunition" && slot.startsWith("ammo:")) continue;
        if (kind === "conversions" && item.type !== "weapon") continue;
        if (kind === "exchanges" && (slot.startsWith("purchase") || equipment.exchangeable === false ||
            (item.type === "gear" && equipment.category !== "cybernetic"))) continue;
        select.add(new Option(item.name + " · " + slot, slot));
      }
    }
    const first = row.querySelector("input, select");
    group.querySelector("[data-rows]").append(row);
    first.focus();
    this.#invalidate();
  }

  #invalidate() {
    if (this.#busy || !this.#kit) return;
    this.#selection = undefined;
    this.element.querySelector("[data-action=issue]").disabled = true;
    this.element.querySelector("[data-plan]").hidden = true;
  }

  #error(message = "") {
    const error = this.element?.querySelector("[data-error]");
    if (!error) return;
    error.textContent = message;
    if (message) error.scrollIntoView({ block: "nearest" });
  }

  async #run(operation) {
    if (this.#busy) return;
    this.#busy = true;
    const content = this.element.querySelector(".equipment-content");
    content.inert = true;
    content.setAttribute("aria-busy", "true");
    this.#error();
    try {
      if (!canChooseEquipment(this.#actor)) throw new Error(localize("Unavailable"));
      const focus = await operation();
      content.inert = false;
      if (focus) this.element.querySelector("[data-action=" + focus + "]")?.focus();
    } catch (error) {
      this.#error(error.message);
    } finally {
      content.inert = false;
      content.removeAttribute("aria-busy");
      this.#busy = false;
    }
  }

  async #reviewKit() {
    const kit = readKit(this.element);
    this.#basePlan = await planStartingEquipment(this.#actor, kit);
    this.#kit = this.#selection = kit;
    this.element.querySelector("[data-kit]").hidden = true;
    this.element.querySelector("[data-review]").hidden = false;
    this.#showPlan(this.#basePlan);
    return "preview";
  }

  #editKit() {
    for (const group of this.element.querySelectorAll("[data-adjustment] [data-rows]")) group.replaceChildren();
    this.#invalidate();
    this.#kit = undefined;
    this.#error();
    this.element.querySelector("[data-review]").hidden = true;
    this.element.querySelector("[data-kit]").hidden = false;
    this.element.querySelector("[data-action=reviewKit]").focus();
  }

  async #preview() {
    const selection = { ...this.#kit, ...readAdjustments(this.element) };
    const plan = await planStartingEquipment(this.#actor, selection);
    this.#selection = selection;
    this.#showPlan(plan);
    return "issue";
  }

  #showPlan(plan) {
    const preview = this.element.querySelector("[data-plan]");
    preview.hidden = false;
    preview.querySelector("[data-total]").textContent = format("Total", plan);
    const rows = plan.items.map(item => {
      const row = document.createElement("li");
      const { quantity, quality, form } = item.flags.doombc.equipment;
      row.textContent = quantity + " × " + item.name + " · " + qualityLabel(quality) +
        (form && form !== "standard" ? " · " + localize(form) : "");
      return row;
    });
    preview.querySelector("ul").replaceChildren(...rows);
    this.element.querySelector("[data-action=issue]").disabled = false;
  }

  async #issue() {
    const savedPlan = this.#actor.flags?.doombc?.startingEquipmentPlan;
    if (!savedPlan && !this.#selection) return;
    try {
      await confirmStartingEquipment(this.#actor, this.#selection);
    } catch (error) {
      if (!savedPlan && this.#actor.flags?.doombc?.startingEquipmentPlan) await this.render();
      throw error;
    }
    ui.notifications.info(format("Issued", { name: this.#actor.name }));
    await this.close();
  }
}

export async function openStartingEquipment(actor) {
  if (!canChooseEquipment(actor)) throw new Error(localize("Unavailable"));
  let app = windows.get(actor);
  if (!app) {
    app = new StartingEquipmentWindow(actor);
    windows.set(actor, app);
  }
  if (app.rendered) app.bringToFront();
  else {
    try {
      await app.render({ force: true });
    } catch (error) {
      windows.delete(actor);
      throw error;
    }
  }
  return app;
}

export function registerStartingEquipmentMenu() {
  const getActor = element => game.actors.get(element.dataset.entryId);
  Hooks.on("getActorContextOptions", (_directory, options) => {
    options.push({
      name: "DOOMBC.StartingEquipment.Menu",
      icon: '<i class="fa-solid fa-box-open" aria-hidden="true"></i>',
      condition: element => canChooseEquipment(getActor(element)),
      callback: element => openStartingEquipment(getActor(element)).catch(error => ui.notifications.error(error.message))
    });
  });
}
