import type { Schemas } from '@hbz/contracts'
import { ApiError } from '@hbz/contracts/src/client'
import { branchName, type Branch, type Role, type Staff, type World } from '@/lib/api'
import type { Source } from '@/lib/connect'
import { staffApi as api } from '@/lib/staff'
import { held, placesOf, rolesOf, unchanged } from './held-roles'

type Member = Schemas['StaffMember']
const time = (x: string | null) => (x ? { until: Date.parse(x) } : {})
const person = (m: Member): Staff => ({ id: m.id, name: m.fullName, email: m.email, title: m.jobTitle, status: m.status === 'ACTIVE' ? 'ACTIVE' : 'SUSPENDED', roleIds: rolesOf(m.roles), overrides: m.overrides.map((o) => ({ permission: o.permission, effect: o.effect, ...time(o.expiresAt) })), onShift: m.onShift ?? false, branches: placesOf(m.roles) })
const role = (r: Schemas['Role']): Role => ({ id: r.id, key: r.key, name: r.name, home: r.homeScreen, permissions: r.permissions, system: r.isSystem, members: r.memberCount })
/** For somebody who may see people but not what their roles allow: only the names. */
const named = (all: Member[]): Role[] => [...new Map(all.flatMap((m) => m.roles.map((r) => [r.roleId, { id: r.roleId, key: m.isOwner ? 'owner' : r.name.toLowerCase().replace(' ', '-'), name: r.name, home: 'WAITER' as const, permissions: [], system: true }]))).values()]
const input = (s: Staff): Schemas['StaffInput'] => ({ fullName: s.name.trim(), email: s.email.trim(), jobTitle: s.title.trim() })
const basics = (s: Staff) => JSON.stringify([input(s), s.status])

/** The branches of the server, and which of them this window stands in. */
export async function branchesNow(w: World, signal: AbortSignal): Promise<Pick<World, 'branches' | 'branch'>> {
  const branches: Branch[] = (await api.get('/staff/branches', { signal })).items.map((b) => ({ id: b.branch.id, name: [b.branch.name, b.branch.nameAr ?? b.branch.name], active: b.isActive }))
  return { branches, branch: (branches.find((b) => b.id === w.branch || b.name[0] === branchName(w)[0]) ?? branches[0])?.id ?? w.branch }
}

/** The pages for staff and for roles on the server. */
export function peopleSource(): Source {
  let rows = new Map<string, Member>(), known = new Set<string>()
  /** Somebody new is saved in two steps: this id on the screen, the person on the server. */
  const born = new Map<string, Member>()

  async function save(s: Staff) {
    let old = rows.get(s.id) ?? born.get(s.id)
    if (!old) { old = await api.post('/staff/people', { body: { ...input(s), ...(s.branches?.[0] ? { branchId: s.branches[0] } : {}) } }); born.set(s.id, old) }
    const path = { id: old.id }, before = person(old)
    if (basics(s) !== basics(before)) { old = await api.patch('/staff/people/{id}', { path, body: { ...input(s), status: s.status } }); if (born.has(s.id)) born.set(s.id, old) }
    const places = s.branches ?? []
    if (unchanged(old.roles, s.roleIds, places) && JSON.stringify(s.overrides) === JSON.stringify(before.overrides)) return
    if (!s.roleIds.length && !old.roles.length && !s.overrides.length) return // invited by somebody who may not give roles
    await api.put('/staff/people/{id}/access', { path, body: {
      roles: held(old.roles, s.roleIds, places).map(({ roleId, branchId }) => ({ roleId, ...(branchId ? { branchId } : {}) })),
      overrides: s.overrides.map(({ permission, effect, until }) => ({ permission, effect, ...(until ? { expiresAt: new Date(until).toISOString() } : {}) })),
    } })
  }
  return {
    async load(w, signal) {
      const me = await api.get('/staff/me', { signal }), may = (p: string) => me.permissions.includes(p), all: Member[] = []
      const page = async (cursor?: string): Promise<void> => { const r = await api.get('/staff/people', { query: { limit: 100, ...(cursor ? { cursor } : {}) }, signal }); all.push(...r.items); if (r.nextCursor) await page(r.nextCursor) }
      const [where, roles] = await Promise.all([branchesNow(w, signal), may('roles.manage') ? api.get('/staff/roles', { signal }) : undefined, may('staff.manage') ? page() : undefined])
      rows = new Map(all.map((m) => [m.id, m])); known = new Set(roles?.items.map((r) => r.id))
      return { ...where, staff: all.map(person).sort((a, b) => a.name.localeCompare(b.name)), roles: roles ? roles.items.map(role) : named(all) }
    },
    async change(a) {
      if (a.type === 'staff.save') return save(a.staff)
      if (a.type === 'role.save') {
        const { id, name, home, permissions } = a.role, body = { name: name.trim(), homeScreen: home, permissions }
        await (known.has(id) ? api.patch('/staff/roles/{id}', { path: { id }, body }) : api.post('/staff/roles', { body }))
        return
      }
      if (a.type === 'role.delete') { await api.delete('/staff/roles/{id}', { path: { id: a.id } }); return }
      throw new ApiError('FORBIDDEN', 403, `The staff pages cannot send ${a.type}`)
    },
  }
}
