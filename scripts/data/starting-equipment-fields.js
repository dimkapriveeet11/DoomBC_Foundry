const { ArrayField, NumberField, SchemaField, StringField } = foundry.data.fields;

export function startingEquipmentField() {
  return new ArrayField(new SchemaField({
    uuid: new StringField({ required: true, nullable: false, blank: false }),
    quantity: new NumberField({ required: true, nullable: false, integer: true, min: 1, initial: 1 })
  }), { required: true, nullable: false, initial: [] });
}
