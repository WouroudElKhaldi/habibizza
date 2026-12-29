// 326 ingredients and 195 pizzas, all switched off and without a price. The chef gives a price, then switches one on.
import { catalogueIngredients, cataloguePizzas, importPizzas } from '../src/modules/catalog/catalogue.ts'
import { seedId, type Db } from './db.ts'

export async function seedIngredients(db: Db) {
  await db.ingredient.createMany({ skipDuplicates: true, data: catalogueIngredients.map((i) => ({ id: seedId(`ingredient:${i.key}`), key: i.key, name: i.name, nameAr: i.nameAr, kind: i.kind, allergens: i.allergens, dietaryTags: i.tags })) })
}

export async function seedCatalogue(db: Db) {
  await seedIngredients(db)
  await db.$transaction((tx) => importPizzas(tx, cataloguePizzas, (slug) => seedId(`product:${slug}`)), { timeout: 60_000 })
}
