const pending = new WeakSet();

export async function withAdvancementUpdate(actor, update) {
  if (pending.has(actor)) throw new Error("DoomBC | Дождитесь завершения предыдущей операции с XP.");
  pending.add(actor);
  try {
    return await update();
  } finally {
    pending.delete(actor);
  }
}
