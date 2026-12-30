/** A role somebody has, in one branch or (null) in every branch. */
export type Held = { roleId: string; branchId: string | null }
const every = [null]
export const rolesOf = (held: Held[]) => [...new Set(held.map((h) => h.roleId))]
/** Empty: every branch. */
export const placesOf = (held: Held[]) => (held.some((h) => h.branchId === null) ? [] : [...new Set(held.map((h) => h.branchId as string))])
const same = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x) => b.includes(x))
export const unchanged = (held: Held[], roleIds: string[], branches: string[]) => same(rolesOf(held), roleIds) && same(placesOf(held), branches)

/**
 * The screen chooses roles and branches apart, the server keeps them in pairs. Somebody can be a waiter in Beirut and a manager in Jbeil:
 * what was not touched stays such a pair, so nobody gets more than was ticked.
 */
export function held(before: Held[], roleIds: string[], branches: string[]): Held[] {
  const hadRole = rolesOf(before), hadPlace = placesOf(before), places: (string | null)[] = branches.length ? branches : every, old: (string | null)[] = before.length ? (hadPlace.length ? hadPlace : every) : []
  const kept = before.filter((h) => roleIds.includes(h.roleId) && (same(hadPlace, branches) || places.includes(h.branchId)))
  return roleIds.flatMap((roleId) => {
    const mine = kept.filter((h) => h.roleId === roleId), more = places.filter((p) => !(hadRole.includes(roleId) && old.includes(p))).map((branchId) => ({ roleId, branchId }))
    // A role that was only in a branch that is gone moves to the branches that are left.
    return mine.length + more.length ? [...mine, ...more] : places.map((branchId) => ({ roleId, branchId }))
  })
}
