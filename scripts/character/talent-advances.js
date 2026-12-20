// Imported Items count towards advancement, and deleting an Item does not erase its purchase.
export function countTalentAdvances(actor, key) {
  const itemCount = actor.items.filter(item => item.type === "talent" && item.system.key === key).length;
  const purchaseCount = (actor.system.experience?.purchases ?? [])
    .filter(purchase => purchase.type === "talent" && purchase.key === key).length;
  return Math.max(itemCount, purchaseCount);
}
