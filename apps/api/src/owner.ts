// Makes the one owner: node src/owner.ts owner@example.com "Full Name". Prints a link that works once, for a day. There is no default password.
import { record } from './audit.ts'
import { Database } from './database.ts'
import { newId } from './ids.ts'
import { welcomeLink } from './modules/access/people.ts'
import { readSettings, type Settings } from './settings.ts'

export async function createOwner(db: Database, { keys, dashboardOrigin }: Pick<Settings, 'keys' | 'dashboardOrigin'>, email: string, fullName: string) {
  const address = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || !fullName.trim()) throw new Error('Use: owner:create owner@example.com "Full Name"')
  return db.transaction(async (tx) => {
    const role = await tx.role.findUnique({ where: { key: 'owner' }, include: { users: { include: { user: true } } } })
    if (!role) throw new Error('The database has no roles yet. First: pnpm --filter @hbz/api db:seed')
    const old = role.users[0]?.user
    // The first link may have run out. After a password was chosen, "forgot password" is the only way.
    if (old && (old.email !== address || old.passwordHash)) throw new Error('There is an owner already')
    const user = old ?? await tx.user.create({ data: { id: newId(), kind: 'STAFF', email: address, fullName: fullName.trim(), staffProfile: { create: { jobTitle: 'Owner' } }, roles: { create: { id: newId(), roleId: role.id } } } })
    await record(db, { action: 'owner.link_made', entity: 'user', entityId: user.id, by: 'SYSTEM' })
    return welcomeLink(keys, dashboardOrigin, user)
  })
}

if (import.meta.main) {
  const settings = readSettings(process.env), db = new Database(settings.databaseUrl), [email = '', ...name] = process.argv.slice(2)
  try { console.log(`Open this within 24 hours and choose a password:\n${await createOwner(db, settings, email, name.join(' '))}`) } catch (e) { console.error(e instanceof Error ? e.message : e); process.exitCode = 1 } finally { await db.close() }
}
