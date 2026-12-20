export const startingCreditTypes = ["psychicPowers", "technoMiracles"];

export function startingCreditsField() {
  const { NumberField, SchemaField } = foundry.data.fields;
  const fields = Object.fromEntries(startingCreditTypes.map(type => [
    type, new NumberField({ required: true, nullable: false, integer: true, min: 0, initial: 0 })
  ]));
  return new SchemaField(fields);
}

export function psykerBindingField() {
  const { StringField } = foundry.data.fields;
  return new StringField({
    required: true, nullable: false, blank: true, initial: "", choices: ["", "bound", "unbound", "daemonic"]
  });
}
