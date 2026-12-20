import { startingAbilitiesField } from "./starting-ability-fields.js";
import { startingEquipmentField } from "./starting-equipment-fields.js";
import { psykerBindingField, startingCreditsField } from "./starting-profile-fields.js";

const {
  ArrayField,
  BooleanField,
  NumberField,
  SchemaField,
  StringField
} = foundry.data.fields;

function characteristicBonusField() {
  return new NumberField({
    required: true,
    nullable: false,
    integer: true,
    initial: 0
  });
}

export class DoomBCArchetypeData
  extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      startingAbilities: startingAbilitiesField(),
      startingEquipment: startingEquipmentField(),
      startingCredits: startingCreditsField(),
      psykerBinding: psykerBindingField(),
      corruptionBonus: new NumberField({ required: true, nullable: false, integer: true, min: 0, initial: 0 }),
      corruptionFormula: new StringField({ required: true, nullable: false, initial: "" }),
      randomStartingDisorder: new BooleanField({ required: true, nullable: false, initial: false }),
      allowedRaces: new ArrayField(
        new StringField({
          required: true,
          nullable: false
        }),
        {
          required: true,
          nullable: false,
          initial: []
        }
      ),

      characteristicBonuses: new SchemaField({
        weaponSkill: characteristicBonusField(),
        ballisticSkill: characteristicBonusField(),
        strength: characteristicBonusField(),
        toughness: characteristicBonusField(),
        agility: characteristicBonusField(),
        intelligence: characteristicBonusField(),
        perception: characteristicBonusField(),
        willpower: characteristicBonusField(),
        fellowship: characteristicBonusField()
      }),

      woundsFormula: new StringField({
        required: true,
        nullable: false,
        initial: ""
      })
    };
  }
}
