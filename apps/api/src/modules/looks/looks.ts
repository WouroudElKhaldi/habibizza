import { Controller, Header, Inject } from '@nestjs/common'
import { Database } from '../../database.ts'
import { route } from '../../http.ts'

/** Colours and corners of the website and the apps. */
export class Looks {
  private readonly db: Database
  constructor(db: Database) { this.db = db }
  /** The base seed publishes one, and the database allows only one at a time. */
  async published() {
    const { id, name, status, version, tokens } = await this.db.q.theme.findFirstOrThrow({ where: { status: 'PUBLISHED' } })
    return { id, name, status, version, tokens }
  }
}
Inject(Database)(Looks, undefined, 0)
Controller()(Looks)
// May be kept for a minute: AC-22 allows that much.
route(Looks, 'published', 'GET /theme', Header('Cache-Control', 'public, max-age=60'))
