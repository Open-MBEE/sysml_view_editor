// The engine lists every owned member of a symbol, not only the ones the
// source declares by name: unnamed members under positional ids
// (`Owner::@0`) and members it derives (connector ends, a transition's link
// features) under ids that are not qualified under their owner.
const positional = /^@\d+$/;

export function isDeclaredMemberId(id: string, ownerId: string | null) {
  if (ownerId === null) return !positional.test(id);
  const prefix = `${ownerId}::`;
  return id.startsWith(prefix) && !positional.test(id.slice(prefix.length));
}
