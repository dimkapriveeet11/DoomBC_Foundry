export const deepContactFlag = "deepContact";
export const deepContactKinds = Object.freeze({ grapple: "Grapple", carry: "Carry" });

export function getDeepContactLink(token) {
  const link = token?.getFlag?.("doombc", deepContactFlag);
  return link?.controllerId && Object.hasOwn(deepContactKinds, link.kind) ? link : null;
}

export function getDeepContact(token) {
  const scene = token?.parent;
  if (!token?.id || !scene?.tokens) return null;
  const link = getDeepContactLink(token);
  const controller = link && scene.tokens.get(link.controllerId);
  if (controller && controller !== token) return { controller, subject: token, kind: link.kind };
  const subject = scene.tokens.find(other => other !== token && getDeepContactLink(other)?.controllerId === token.id);
  return subject ? { controller: token, subject, kind: getDeepContactLink(subject).kind } : null;
}

export function isDeepContactSubject(token) {
  const link = getDeepContactLink(token);
  return Boolean(link && link.controllerId !== token.id && token.parent?.tokens?.has(link.controllerId));
}
