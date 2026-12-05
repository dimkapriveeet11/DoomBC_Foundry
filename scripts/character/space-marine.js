// Older race Items predate the explicit flag. Unknown names remain unclassified.
export function getSpaceMarineFlag(race) {
  const flag = race.system.isSpaceMarine;
  if (typeof flag === "boolean") return flag;
  const name = String(race.name ?? "").trim().toLowerCase();
  if (["человек", "human"].includes(name)) return false;
  if (["космодесантник", "space marine", "астартес", "astartes"].includes(name)) return true;
  return null;
}
