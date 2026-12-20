import { getCharacteristicValue } from "../character/talent-prerequisites.js";
import { getUnnaturalCharacteristicRating } from "../character/traits.js";
import { logger } from "../core/logger.js";
import { refreshTurnResources, settleAggressiveStance } from "./action-economy.js";
import { tickCombatStatuses } from "./status-effects.js";
import { finishBleedingTurn } from "./bleeding.js";
import { finishScheduledDeath } from "./critical-effects.js";

export const combatRoundSeconds = 5;
const initiativeAgilityPath = "flags.doombc.initiativeAgility";

function getAgility(actor) {
  if (!actor?.system?.characteristics?.agility) return 0;
  const value = getCharacteristicValue(actor, "agility");
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
}

// DoomBC Core, pp. 32, 56 and 110.
export function getInitiativeDetails(actor) {
  const agility = getAgility(actor);
  const unnaturalAgility = actor ? getUnnaturalCharacteristicRating(actor, "unnaturalAgility") : 0;
  const agilityBonus = Math.floor(agility / 10) + unnaturalAgility;
  return { agility, agilityBonus, unnaturalAgility, formula: `1d10 + ${agilityBonus}` };
}

function getTieAgility(combatant) {
  const value = combatant.flags?.doombc?.initiativeAgility;
  return Number.isFinite(value) ? value : getAgility(combatant.actor);
}

export function registerCombatInitiative() {
  const starting = new WeakMap();
  const Combatant = CONFIG.Combatant.documentClass;
  const Combat = CONFIG.Combat.documentClass;

  CONFIG.Combatant.documentClass = class DoomBCCombatant extends Combatant {
    _getInitiativeFormula() {
      return getInitiativeDetails(this.actor).formula;
    }

    async _preCreate(data, options, user) {
      if (await super._preCreate(data, options, user) === false) return false;
      if (Number.isFinite(this.initiative) && !Number.isFinite(this.flags?.doombc?.initiativeAgility)) {
        this.updateSource({ [initiativeAgilityPath]: getAgility(this.actor) });
      }
    }

    async _preUpdate(changes, options, user) {
      if (await super._preUpdate(changes, options, user) === false) return false;
      if (Object.hasOwn(changes, "initiative")) {
        const agility = Number.isFinite(changes.initiative) ? getAgility(this.actor) : null;
        foundry.utils.setProperty(changes, initiativeAgilityPath, agility);
      }
    }
  };

  CONFIG.Combat.documentClass = class DoomBCCombat extends Combat {
    async _onEndTurn(combatant, context) {
      await super._onEndTurn(combatant, context);
      await settleAggressiveStance(combatant, context);
      try {
        await finishBleedingTurn(combatant, context);
      } catch (error) {
        logger.warn("Unable to resolve end-of-turn bleeding", error);
        globalThis.ui?.notifications?.warn(game.i18n.localize("DOOMBC.Bleeding.TurnFailed"));
      }
      await finishScheduledDeath(combatant, context).catch(error => logger.warn("Unable to resolve scheduled death", error));
      await tickCombatStatuses(this, combatant, context);
    }

    async _onStartTurn(combatant, context) {
      await super._onStartTurn(combatant, context);
      await refreshTurnResources(combatant, context);
    }

    async startCombat() {
      const active = starting.get(this);
      if (active) return active;
      if (this.round > 0) return this;

      const launch = (async () => {
        await this.rollAll({ updateTurn: false });
        return super.startCombat();
      })();
      starting.set(this, launch);
      try {
        return await launch;
      } finally {
        starting.delete(this);
      }
    }

    _sortCombatants(first, second) {
      if (Number.isFinite(first.initiative) && first.initiative === second.initiative) {
        const agilityDifference = getTieAgility(second) - getTieAgility(first);
        if (agilityDifference) return agilityDifference;
      }
      return super._sortCombatants(first, second);
    }
  };

  CONFIG.Combat.initiative.formula = "1d10";
  CONFIG.Combat.initiative.decimals = 0;
  CONFIG.time.roundTime = combatRoundSeconds;
  CONFIG.time.turnTime = 0;
}
