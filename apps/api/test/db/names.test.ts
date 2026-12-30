import { readFileSync } from 'node:fs'
import { Client } from 'pg'
import { expect, inject, it } from 'vitest'
import { localUrl } from '../../prisma/server.ts'
import { catalogueIngredients } from '../../src/modules/catalog/catalogue.ts'

const sql = readFileSync(new URL('../../prisma/migrations/20261230070000_names_that_say_pork/migration.sql', import.meta.url), 'utf8')

it('the migration gives old names the text of the catalogue, and leaves what the chef has written', async () => {
  const db = new Client({ connectionString: localUrl('migrate', inject('port'), 'rules') })
  await db.connect()
  try {
    await db.query('BEGIN')
    await db.query(`INSERT INTO ingredients (id, key, name, name_ar, kind, updated_at) VALUES
      ('00000000-0000-7000-8000-0000000000a1', 'spicy-salami', 'Spicy salami', 'سلامي حار', 'meat', now()), ('00000000-0000-7000-8000-0000000000a2', 'speck', 'Smoked ham', 'سبيك', 'meat', now())`)
    await db.query(`INSERT INTO customization_groups (id, key, name, display, updated_at) VALUES ('00000000-0000-7000-8000-0000000000b1', 'names-test', 'Test', 'MULTIPLE', now())`)
    await db.query(`INSERT INTO customization_options (id, group_id, name, name_ar, ingredient_id, updated_at) VALUES
      ('00000000-0000-7000-8000-0000000000c1', '00000000-0000-7000-8000-0000000000b1', 'Spicy salami', 'سلامي الشيف', '00000000-0000-7000-8000-0000000000a1', now())`)
    await db.query(`INSERT INTO products (id, slug, name, name_ar, description, updated_at) VALUES ('00000000-0000-7000-8000-0000000000d1', 'algerian-carre', 'Algerian carré', 'كاري جزائرية', '', now())`)
    await db.query(sql)
    await db.query(sql) // A second time changes nothing.
    const { rows } = await db.query('SELECT name, name_ar FROM ingredients UNION ALL SELECT name, name_ar FROM customization_options UNION ALL SELECT name, name_ar FROM products')
    const salami = catalogueIngredients.find((i) => i.key === 'spicy-salami')
    expect(rows).toEqual(expect.arrayContaining([
      { name: salami?.name, name_ar: salami?.nameAr }, { name: 'Smoked ham', name_ar: 'سبيك (خنزير)' },
      { name: 'Spicy salami (pork)', name_ar: 'سلامي الشيف' }, { name: 'Algerian carré', name_ar: 'كاريه جزائرية' },
    ]))
  } finally { await db.query('ROLLBACK'); await db.end() }
})
