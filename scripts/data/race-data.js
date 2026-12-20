import { startingAbilitiesField } from "./starting-ability-fields.js";
import { startingEquipmentField } from "./starting-equipment-fields.js";

const {
  BooleanField,
  NumberField,
  SchemaField
} = foundry.data.fields;

function startingCharacteristic(initial = 0) {
  return new NumberField({
    required: true,
    nullable: false,
    integer: true,
    min: 0,
    initial
  });
}

export class DoomBCRaceData
  extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      useCoreStartingAbilities: new BooleanField({ required: true, nullable: false, initial: true }),
      startingAbilities: startingAbilitiesField(),
      useCoreStartingEquipment: new BooleanField({ required: true, nullable: false, initial: true }),
      startingEquipment: startingEquipmentField(),
      woundsBonus: new NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
      // Optional identity for custom or renamed Human race Items.
      isHuman: new BooleanField({ required: true, nullable: true, initial: null }),

      // null preserves legacy races; unknown names require an explicit choice.
      isSpaceMarine: new BooleanField({
        required: true,
        nullable: true,
        initial: null
      }),

      characteristics: new SchemaField({
        weaponSkill: startingCharacteristic(),
        ballisticSkill: startingCharacteristic(),
        strength: startingCharacteristic(),
        toughness: startingCharacteristic(),
        agility: startingCharacteristic(),
        intelligence: startingCharacteristic(),
        perception: startingCharacteristic(),
        willpower: startingCharacteristic(),
        fellowship: startingCharacteristic()
      }),

      corruption: new NumberField({
        required: true,
        nullable: false,
        integer: true,
        min: 0,
        initial: 0
      }),

      infamy: new NumberField({
        required: true,
        nullable: false,
        integer: true,
        min: 0,
        initial: 0
      }),

      bonusRolls: new NumberField({
        required: true,
        nullable: false,
        integer: true,
        min: 0,
        initial: 0
      }),

      bonusPoints: new NumberField({
        required: true,
        nullable: false,
        integer: true,
        min: 0,
        initial: 0
      }),

      characteristicShifts: new NumberField({
        required: true,
        nullable: false,
        integer: true,
        min: 0,
        initial: 0
      })
    };
  }
}
