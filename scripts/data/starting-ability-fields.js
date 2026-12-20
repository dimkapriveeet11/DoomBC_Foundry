const { ArrayField, NumberField, SchemaField, StringField } = foundry.data.fields;

export function startingAbilitiesField(initial = []) {
  return new ArrayField(new SchemaField({
    type: new StringField({ required: true, nullable: false, choices: ["skill", "talent", "trait"] }),
    key: new StringField({ required: true, nullable: false }),
    name: new StringField({ required: true, nullable: false, initial: "" }),
    specialization: new StringField({ required: true, nullable: false, initial: "" }),
    value: new NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
    count: new NumberField({ required: true, nullable: false, integer: true, min: 1, initial: 1 })
  }), { required: true, nullable: initial === null, initial });
}
