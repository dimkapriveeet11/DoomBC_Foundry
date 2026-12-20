export function hasTrait(actor, key, names = []) {
  return actor.items?.some(item => {
    if (item.type !== "trait") return false;
    const marked = item.flags?.doombc?.[key];
    if (typeof marked === "boolean") return marked;
    if (item.system?.key === key || item.flags?.doombc?.traitKey === key) return true;
    const name = String(item.name ?? "").trim().replace(/\s+/g, " ").toLowerCase()
      .replace(/\s*\(\d+\)$/, "");
    return names.includes(name);
  }) ?? false;
}

export function getRatedTrait(actor, traitKey, resolveRating = data => data.traitRating) {
  let base = null;
  const bonuses = new Map();
  for (const item of actor.items ?? []) {
    const data = item.flags?.doombc;
    if (item.type !== "trait" || data?.traitKey !== traitKey) continue;
    const rating = resolveRating(data);
    if (!Number.isSafeInteger(rating) || rating < 0) continue;
    if (data.traitAdditive) {
      const source = data.traitSpecialization;
      bonuses.set(source, Math.max(rating, bonuses.get(source) ?? 0));
    } else {
      base = Math.max(rating, base ?? 0);
    }
  }
  if (base === null && bonuses.size === 0) return null;
  return [...bonuses.values()].reduce((total, bonus) => total + bonus, base ?? 0);
}

export function getUnnaturalCharacteristicRating(actor, traitKey) {
  return getRatedTrait(actor, traitKey) ?? 0;
}

export function getUnnaturalWillpowerRating(actor) {
  return getUnnaturalCharacteristicRating(actor, "unnaturalWillpower");
}

export function getActorSize(actor) {
  const ratings = [];
  for (const item of actor?.items ?? []) {
    if (item.type !== "trait") continue;
    const data = item.flags?.doombc;
    const nameRating = /^(?:Size|Размер)\s*\(\s*([+\-−]?\d+)\s*\)$/i.exec(item.name?.trim());
    const key = data?.traitKey ?? item.system?.key;
    if (key !== "size" && (key || !nameRating)) continue;
    const rating = data?.traitRating ?? item.system?.rating ?? Number(nameRating?.[1].replace("−", "-"));
    if (Number.isSafeInteger(rating)) ratings.push(rating);
  }
  return ratings.length ? Math.max(...ratings) : 0;
}
