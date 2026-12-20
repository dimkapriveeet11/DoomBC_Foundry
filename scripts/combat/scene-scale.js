export function metresPerUnit(token) {
  const units = token?.parent?.grid?.units?.trim().toLowerCase();
  return /^(?:ft\.?|feet|foot|фут(?:а|ов)?|['′])$/.test(units) ? 0.3048 : 1;
}
