import catalogue from '../../../docs/10-pizza-catalogue/catalogue.json' with { type: 'json' }
import { halves, hash, rng, type PizzaScene, type Side } from '@hbz/pizza'
import { halalOf, type Halal, type Text } from '@hbz/shared'

/** Stable fake ids in UUID form, so fixtures pass the contract and never change between runs. */
export function uid(name: string) {
  const r = rng(hash(name))
  const h = Array.from({ length: 32 }, () => Math.floor(r() * 16).toString(16))
  h[12] = '7'
  h[16] = '89ab'[Math.floor(r() * 4)] ?? '8'
  const s = h.join('')
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`
}

export type Ingredient = { key: string; name: string; nameAr: string; kind: string; tags: string[]; allergens: string[] }
const extra: Ingredient[] = [
  { key: 'toum-drizzle', name: 'Toum drizzle', nameAr: 'خيط ثوم', kind: 'finish', tags: ['halal-possible', 'vegetarian'], allergens: [] },
  { key: 'pomegranate-drizzle', name: 'Pomegranate molasses', nameAr: 'دبس رمان', kind: 'finish', tags: ['halal-possible', 'vegan'], allergens: [] },
]
export const ingredients = new Map<string, Ingredient>([...(catalogue.ingredients as Ingredient[]), ...extra].map((i) => [i.key, i]))
export function ingredient(key: string): Ingredient {
  const i = ingredients.get(key)
  if (!i) throw new Error('Unknown ingredient ' + key)
  return i
}

export type Variant = { id: string; code: 'S' | 'M' | 'L' | 'ONE'; name: Text; sizeLabel: string | null; priceMinor: number; visualScale: number; isDefault: boolean }
export type Option = { id: string; key: string; name: Text; priceMinor: number; isDefault: boolean }
export type GroupKey = 'crust' | 'sauce' | 'cheese' | 'topping' | 'extra'
export type Group = { id: string; key: GroupKey; name: Text; display: 'single' | 'multiple'; min: number; max: number; halves: boolean; options: Option[] }
export type Kind = 'PIZZA' | 'SIDE' | 'DRINK' | 'DESSERT' | 'DIP'
export type Product = {
  id: string; slug: string; name: Text; description: Text; kind: Kind; category: string; region: string
  base: { crust: string; sauce: string; cheese: string[]; toppings: string[]; split?: { left: string[]; right: string[] } }
  tags: string[]; allergens: string[]; spice: number; kcal: number; rating: number | null; ratings: number; badge: Text | null
  variants: Variant[]; groups: Group[]; popularExtras: string[]
  /** Only from the server: which copy the staff are looking at, so that nobody overwrites a newer one unseen. */
  version?: string
  /** Only from the server: what may be taken off, and what it is called there. */
  offIds?: Record<string, string>
}

const option = (key: string, priceMinor: number, isDefault = false): Option => { const i = ingredient(key); return { id: uid('opt:' + key), key, name: [i.name, i.nameAr], priceMinor, isDefault } }
const short: Record<string, Text> = { 'classic-hand-tossed': ['Classic', 'كلاسيك'], 'thin-and-crispy': ['Thin & crispy', 'رقيقة ومقرمشة'], 'neapolitan-soft': ['Neapolitan', 'نابولي'], 'manakish-dough': ['Manakish', 'عجينة مناقيش'] }
const crustPrices: [string, number][] = [['classic-hand-tossed', 0], ['thin-and-crispy', 0], ['neapolitan-soft', 100], ['manakish-dough', 0], ['whole-wheat', 100], ['gluten-free', 250], ['charcoal-black-dough', 150]]
const sauceKeys: [string, number][] = [['tomato-sauce', 0], ['san-marzano-crushed', 100], ['spicy-arrabbiata', 0], ['garlic-olive-oil', 0], ['toum-garlic-sauce', 0], ['white-cream-sauce', 100], ['barbecue', 0], ['basil-pesto', 150], ['muhammara', 100], ['zaatar-and-olive-oil', 0], ['pomegranate-molasses', 100], ['vodka-sauce', 150]]
const cheeseKeys: [string, number][] = [['mozzarella', 200], ['fior-di-latte', 250], ['akkawi', 200], ['halloumi', 250], ['cheddar', 200], ['fontina', 250], ['feta', 200], ['gorgonzola', 250], ['parmesan', 200], ['vegan-mozzarella', 250]]
const toppingKeys: [string, number][] = [
  ['beef-pepperoni', 300], ['sujuk', 300], ['shish-taouk', 350], ['chicken-shawarma', 350], ['grilled-chicken', 300], ['barbecue-chicken', 300], ['lahm-bi-ajin-mince', 300], ['turkey-ham', 250],
  ['mushrooms', 200], ['green-pepper', 150], ['red-onion', 100], ['caramelised-onion', 150], ['black-olives', 150], ['green-olives', 150], ['cherry-tomato', 150], ['fresh-tomato', 150], ['jalapeno', 150], ['sweetcorn', 150], ['artichoke', 200], ['pineapple', 200], ['pickles', 100], ['french-fries', 200], ['egg', 150],
  ['spicy-salami', 300], ['pork-pepperoni', 300], ['prosciutto-crudo', 400], ['cooked-ham', 250], ['pork-bacon', 300],
]
const extraKeys: [string, number][] = [['fresh-basil', 100], ['rocket', 150], ['mint', 100], ['parsley', 50], ['oregano', 0], ['chili-flakes', 0], ['sumac', 50], ['sesame-seeds', 50], ['pine-nuts', 200], ['walnuts', 150], ['almonds', 150], ['hot-honey', 150], ['toum-drizzle', 100], ['pomegranate-drizzle', 100], ['coriander', 50], ['banana', 100], ['icing-sugar', 0]]
/** Only for the sweet ones. */
const sweetOnly = ['banana', 'icing-sugar'], neverSweet = ['rocket', 'parsley', 'coriander', 'oregano', 'chili-flakes', 'sumac', 'toum-drizzle']

export const optionCatalog: Record<GroupKey, [string, number][]> = { crust: crustPrices, sauce: sauceKeys, cheese: cheeseKeys, topping: toppingKeys, extra: extraKeys }
export function buildGroups(b: Product['base']): Group[] {
  const inBase = (k: string) => b.sauce === k || b.crust === k || b.cheese.includes(k) || b.toppings.includes(k)
  const make = (key: GroupKey, name: Text, display: Group['display'], min: number, max: number, halvesOk: boolean): Group => ({
    id: uid('group:' + key), key, name, display, min, max, halves: halvesOk,
    options: optionCatalog[key].map(([k, p]) => { const o = option(k, p, display === 'single' && inBase(k)); return key === 'crust' && short[k] ? { ...o, name: short[k] } : o }),
  })
  return [
    make('crust', ['Crust', 'العجينة'], 'single', 1, 1, false),
    make('sauce', ['Sauce', 'الصلصة'], 'single', 1, 1, false),
    make('cheese', ['Extra cheese', 'جبنة إضافية'], 'multiple', 0, 3, true),
    make('topping', ['Toppings', 'الإضافات'], 'multiple', 0, 6, true),
    make('extra', ['Finishing touches', 'اللمسة الأخيرة'], 'multiple', 0, 4, true),
  ]
}

const sizes = (slug: string, medium: number): Variant[] => [
  { id: uid(slug + ':S'), code: 'S', name: ['Small', 'صغير'], sizeLabel: '10"', priceMinor: medium - 300, visualScale: 0.88, isDefault: false },
  { id: uid(slug + ':M'), code: 'M', name: ['Medium', 'وسط'], sizeLabel: '12"', priceMinor: medium, visualScale: 1, isDefault: true },
  { id: uid(slug + ':L'), code: 'L', name: ['Large', 'كبير'], sizeLabel: '14"', priceMinor: medium + 400, visualScale: 1.12, isDefault: false },
]

type Seed = { slug: string; from: string; name?: Text; cat: string; price: number; desc: Text; crust?: string; sauce?: string; cheese?: string[]; add?: string[]; drop?: string[]; extras: string[]; kcal: number; rating: number; n: number; badge?: Text; split?: { left: string[]; right: string[] }; kind?: Kind }
const seeds: Seed[] = [
  { slug: 'margherita', from: 'Margherita', cat: 'classic', price: 1300, crust: 'neapolitan-soft', extras: ['fresh-basil', 'cherry-tomato', 'rocket', 'chili-flakes'], kcal: 214, rating: 4.8, n: 1240, desc: ['Crushed San Marzano tomato, fior di latte and basil. Nothing to hide behind.', 'طماطم سان مارزانو وفيور دي لاتيه وريحان. بسيطة ولا تخفي شيئًا.'] },
  { slug: 'shish-taouk-toum', from: 'Shish taouk with toum', cat: 'lebanese', price: 1600, add: ['toum-drizzle'], extras: ['pickles', 'french-fries', 'chili-flakes', 'red-onion'], kcal: 262, rating: 4.9, n: 986, badge: ['Best seller', 'الأكثر طلبًا'], desc: ['Lemon and garlic chicken off the grill, pickles, and a proper swirl of toum.', 'دجاج مشوي بالليمون والثوم مع كبيس وخيط ثوم على الأصول.'] },
  { slug: 'pepperoni', from: 'Pepperoni', cat: 'meat', price: 1500, extras: ['hot-honey', 'jalapeno', 'black-olives', 'fresh-basil'], kcal: 276, rating: 4.7, n: 1105, desc: ['Beef pepperoni that curls and crisps at the edge.', 'بيبروني لحم بقري يلتف ويقرمش عند الأطراف.'] },
  { slug: 'sujuk-cheese', from: 'Sujuk and cheese', cat: 'lebanese', price: 1550, extras: ['egg', 'jalapeno', 'pickles', 'parsley'], kcal: 284, rating: 4.8, n: 742, desc: ['Spiced Armenian sujuk, mozzarella and fresh tomato, the Bourj Hammoud way.', 'سجق أرمني متبل مع موزاريلا وطماطم طازجة على طريقة برج حمود.'] },
  { slug: 'diavola', from: 'Diavola', cat: 'meat', price: 1600, crust: 'neapolitan-soft', extras: ['jalapeno', 'hot-honey', 'fresh-basil', 'black-olives'], kcal: 281, rating: 4.7, n: 634, desc: ['Spicy pork salami, chili oil and mozzarella. Loud on purpose.', 'سلامي خنزير حار وزيت الفلفل وموزاريلا. نكهتها عالية عن قصد.'] },
  { slug: 'lahm-bi-ajin', from: 'Lahm bi ajin', cat: 'lebanese', price: 1350, crust: 'manakish-dough', add: ['parsley'], drop: ['lemon'], extras: ['pine-nuts', 'chili-flakes', 'pomegranate-drizzle', 'mint'], kcal: 233, rating: 4.9, n: 871, desc: ['Thin spiced meat, pomegranate molasses and pine nuts. Squeeze the lemon yourself.', 'لحم متبل رقيق مع دبس الرمان والصنوبر. والليمونة عليك.'] },
  { slug: 'funghi', from: 'Funghi', cat: 'veggie', price: 1450, extras: ['fresh-basil', 'parmesan', 'rocket', 'parsley'], kcal: 214, rating: 4.7, n: 1203, desc: ['Roasted mushrooms, oregano and mozzarella.', 'فطر محمص مع أوريغانو وموزاريلا.'] },
  { slug: 'cocktail-manoushe', from: 'Cocktail: half zaatar, half cheese', name: ['Cocktail manoushe', 'منقوشة كوكتيل'], cat: 'lebanese', price: 1100, crust: 'manakish-dough', cheese: [], split: { left: ['zaatar-and-olive-oil', 'sesame-seeds'], right: ['garlic-olive-oil', 'akkawi'] }, extras: ['cherry-tomato', 'mint', 'green-olives', 'sesame-seeds'], kcal: 208, rating: 4.8, n: 1420, badge: ['Two in one', 'نصف ونصف'], desc: ['Half zaatar, half akkawi. For everyone who can never choose at the bakery.', 'نصف زعتر ونصف عكاوي. لكل من يحتار أمام الفرن.'] },
  { slug: 'quattro-formaggi', from: 'Quattro formaggi', cat: 'classic', price: 1650, extras: ['hot-honey', 'walnuts', 'rocket', 'fresh-basil'], kcal: 312, rating: 4.6, n: 512, desc: ['Mozzarella, gorgonzola, fontina and parmesan on garlic oil.', 'موزاريلا وغورغونزولا وفونتينا وبارميزان على زيت الثوم.'] },
  { slug: 'chicken-shawarma', from: 'Chicken shawarma', cat: 'lebanese', price: 1600, extras: ['pickles', 'french-fries', 'toum-drizzle', 'chili-flakes'], kcal: 295, rating: 4.8, n: 933, desc: ['Everything from the wrap: chicken, toum, pickles, and yes, the fries.', 'كل ما في السندويش: دجاج وثوم وكبيس، ونعم، البطاطا أيضًا.'] },
  { slug: 'prosciutto-rucola', from: 'Prosciutto e rucola', cat: 'meat', price: 1750, extras: ['parmesan', 'cherry-tomato', 'hot-honey', 'fresh-basil'], kcal: 248, rating: 4.6, n: 388, desc: ['Cured pork ham and rocket added after the oven, with shaved parmesan.', 'لحم خنزير مقدد وجرجير بعد الفرن مع رقائق بارميزان.'] },
  { slug: 'muhammara-cheese', from: 'Muhammara and cheese', cat: 'lebanese', price: 1450, crust: 'manakish-dough', add: ['pomegranate-drizzle'], drop: ['pomegranate-molasses'], extras: ['walnuts', 'mint', 'chili-flakes', 'pomegranate-drizzle'], kcal: 259, rating: 4.7, n: 455, badge: ['New', 'جديد'], desc: ['Red pepper and walnut muhammara under melted akkawi.', 'محمرة بالجوز تحت جبنة عكاوي ذائبة.'] },
  { slug: 'bbq-chicken', from: 'BBQ chicken', cat: 'meat', price: 1600, extras: ['sweetcorn', 'jalapeno', 'red-onion', 'coriander'], kcal: 288, rating: 4.5, n: 690, desc: ['Smoky chicken, red onion and coriander on barbecue sauce.', 'دجاج مدخن وبصل أحمر وكزبرة على صلصة الباربكيو.'] },
  { slug: 'halloumi-mint', from: 'Halloumi, tomato and mint', cat: 'lebanese', price: 1500, crust: 'manakish-dough', cheese: ['mozzarella', 'halloumi'], extras: ['mint', 'green-olives', 'rocket', 'pomegranate-drizzle'], kcal: 241, rating: 4.7, n: 518, desc: ['Grilled halloumi, sweet tomato and mint. Tastes like a village breakfast.', 'حلوم مشوي وطماطم حلوة ونعنع. طعمها فطور الضيعة.'] },
  { slug: 'vodka-pie', from: 'Vodka sauce pie', name: ['Vodka sauce pie', 'صلصة الفودكا'], cat: 'veggie', price: 1500, extras: ['fresh-basil', 'chili-flakes', 'parmesan', 'cherry-tomato'], kcal: 266, rating: 4.4, n: 207, desc: ['Creamy tomato sauce finished with vodka, fior di latte and basil.', 'صلصة طماطم كريمية بالفودكا مع فيور دي لاتيه وريحان.'] },
  { slug: 'musakhan', from: 'Musakhan', cat: 'lebanese', price: 1650, crust: 'manakish-dough', extras: ['sumac', 'almonds', 'pine-nuts', 'parsley'], kcal: 271, rating: 4.8, n: 603, desc: ['Sumac chicken, slow onions and toasted almonds.', 'دجاج بالسماق وبصل مطهو على مهل ولوز محمص.'] },
  { slug: 'nutella-strawberry', from: 'Nutella and strawberry', name: ['Chocolate & strawberry', 'شوكولا وفراولة'], cat: 'sweet', kind: 'DESSERT', price: 1200, extras: ['banana', 'almonds', 'walnuts', 'icing-sugar'], kcal: 342, rating: 4.9, n: 811, desc: ['Warm chocolate hazelnut spread and cold strawberries.', 'كريما الشوكولا والبندق الدافئة مع فراولة باردة.'] },
]
/** What the filters go by, worked out from everything that is on it. One slice of meat and it is no longer vegetarian. */
export function tagsOf(base: Product['base']): string[] {
  const parts = [base.crust, ...(base.split ? [...base.split.left, ...base.split.right] : [base.sauce, ...base.cheese, ...base.toppings])].filter(Boolean).map(ingredient), all = (...of: string[]) => parts.every((p) => of.some((t) => p.tags.includes(t)))
  return [...new Set([...parts.flatMap((p) => p.tags).filter((t) => t.startsWith('contains-')), ...(all('vegetarian', 'vegan') ? ['vegetarian'] : []), ...(all('vegan') ? ['vegan'] : [])])]
}
type RawPizza = { name: string; nameAr: string; region: string; sauce: string; toppings: string[]; spice: number; tags: string[]; allergens: string[] }
export const cataloguePizzas = catalogue.pizzas as RawPizza[]
const cheeseSet = new Set(cheeseKeys.map(([k]) => k))

function pizza(s: Seed): Product {
  const raw = cataloguePizzas.find((p) => p.name === s.from)
  if (!raw) throw new Error('Not in the catalogue: ' + s.from)
  const tops = [...raw.toppings, ...(s.add ?? [])].filter((t) => !s.drop?.includes(t))
  const base: Product['base'] = {
    crust: s.crust ?? 'classic-hand-tossed', sauce: s.sauce ?? raw.sauce,
    cheese: s.split ? [] : s.cheese ?? tops.filter((t) => cheeseSet.has(t)),
    toppings: s.split ? [] : tops.filter((t) => !cheeseSet.has(t)), ...(s.split ? { split: s.split } : {}),
  }
  const parts = [base.crust, ...(s.split ? [...s.split.left, ...s.split.right] : [base.sauce, ...base.cheese, ...base.toppings])].map(ingredient)
  const tags = tagsOf(base)
  const groups = buildGroups(base)
  return {
    id: uid('product:' + s.slug), slug: s.slug, name: s.name ?? [raw.name, raw.nameAr], description: s.desc, kind: s.kind ?? 'PIZZA', category: s.cat, region: raw.region, base, tags,
    allergens: [...new Set([...raw.allergens, ...parts.flatMap((p) => p.allergens)])].sort(), spice: raw.spice, kcal: s.kcal, rating: s.rating, ratings: s.n, badge: s.badge ?? null,
    variants: sizes(s.slug, s.price), groups: (s.kind === 'DESSERT' ? groups.filter((g) => g.key === 'crust' || g.key === 'extra') : groups).map((g) => (g.key === 'extra' ? { ...g, options: g.options.filter((o) => !(s.kind === 'DESSERT' ? neverSweet : sweetOnly).includes(o.key)) } : g)), popularExtras: s.extras,
  }
}
/** A pizza from the big catalogue, ready to be edited. The chef sets price and text, then switches it on. */
export function fromCatalogue(name: string): Product {
  const slug = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return { ...pizza({ slug, from: name, cat: 'classic', price: 1500, desc: ['', ''], extras: ['fresh-basil', 'chili-flakes', 'parmesan', 'rocket'], kcal: 0, rating: 0, n: 0 }), rating: null }
}
const simple = (slug: string, kind: Kind, name: Text, desc: Text, price: number, tags: string[], allergens: string[], kcal: number): Product => ({
  id: uid('product:' + slug), slug, name, description: desc, kind, category: 'sides', region: 'Arabic and Middle Eastern', base: { crust: '', sauce: '', cheese: [], toppings: [] }, tags, allergens, spice: 0, kcal, rating: null, ratings: 0, badge: null,
  variants: [{ id: uid(slug + ':ONE'), code: 'ONE', name: ['Regular', 'عادي'], sizeLabel: null, priceMinor: price, visualScale: 1, isDefault: true }], groups: [], popularExtras: [],
})
export const seedProducts: Product[] = [
  ...seeds.map(pizza),
  simple('fattoush', 'SIDE', ['Fattoush', 'فتوش'], ['Crisp bread, sumac and pomegranate.', 'خبز مقرمش وسماق ورمان.'], 650, ['vegetarian', 'vegan'], ['gluten'], 180),
  simple('toum-dip', 'DIP', ['Toum dip', 'ثوم'], ['The garlic one. Bring gum.', 'خلطة الثوم. لا تنسَ العلكة.'], 150, ['vegetarian', 'vegan'], [], 210),
  simple('french-fries', 'SIDE', ['French fries', 'بطاطا مقلية'], ['Thin, crisp and salted while hot.', 'رفيعة ومقرمشة، تُملّح وهي ساخنة.'], 400, ['vegetarian', 'vegan'], [], 312),
  simple('batata-harra', 'SIDE', ['Batata harra', 'بطاطا حرّة'], ['Potato cubes with garlic, chili and coriander.', 'مكعبات بطاطا بالثوم والفلفل والكزبرة.'], 500, ['vegetarian', 'vegan'], [], 240),
  simple('water', 'DRINK', ['Water', 'ماء'], ['Half a litre, cold.', 'نصف لتر، باردة.'], 100, ['vegetarian', 'vegan'], [], 0),
  simple('cola', 'DRINK', ['Cola', 'كولا'], ['A cold glass with ice.', 'كوب بارد مع الثلج.'], 250, ['vegetarian', 'vegan'], [], 42),
  simple('orange-juice', 'DRINK', ['Orange juice', 'عصير برتقال'], ['Pressed when you order it.', 'يُعصر عند الطلب.'], 400, ['vegetarian', 'vegan'], [], 45),
  simple('mint-lemonade', 'DRINK', ['Mint lemonade', 'ليموناضة بالنعنع'], ['Batroun style, not too sweet.', 'على طريقة البترون، حلاوتها خفيفة.'], 350, ['vegetarian', 'vegan'], [], 95),
  simple('ayran', 'DRINK', ['Ayran', 'عيران'], ['Cold salted yoghurt.', 'لبن بارد مملح.'], 250, ['vegetarian'], ['dairy'], 70),
]
export const categoryIcons = ['cedar', 'slice', 'flame', 'leaf', 'heart', 'cup'] as const
/** Those of the example. With a server they are replaced by its own: read them while drawing, never keep them. */
export const categories: { slug: string; name: Text; icon: string }[] = [
  { slug: 'lebanese', name: ['Lebanese', 'لبناني'], icon: 'cedar' }, { slug: 'classic', name: ['Classic', 'كلاسيك'], icon: 'slice' }, { slug: 'meat', name: ['Meat', 'لحوم'], icon: 'flame' },
  { slug: 'veggie', name: ['Veggie', 'نباتي'], icon: 'leaf' }, { slug: 'sweet', name: ['Sweet', 'حلو'], icon: 'heart' }, { slug: 'sides', name: ['Sides & drinks', 'مقبلات ومشروبات'], icon: 'cup' },
]

// ---- choices -----------------------------------------------------------------
export type Amount = 'LIGHT' | 'NORMAL' | 'EXTRA'
export type Choice = { key: string; portion: Side; intensity: Amount }
/** What a person picked. Prices are never stored here (BR-24). `other` is the second pizza of a half-and-half. */
export type Pick = { productId: string; size: Variant['code']; crust?: string; sauce?: string; choices: Choice[]; removed: string[]; other?: string }

export function baseKeys(p: Product) {
  return p.base.split ? [...new Set([...p.base.split.left, ...p.base.split.right])] : [p.base.sauce, ...p.base.cheese, ...p.base.toppings].filter(Boolean)
}
/** Two halves keep their own sauces, so another one can only be chosen for a pizza that is the same all over. */
export const ownSauce = (p: Product, pick?: Pick) => !pick?.other && !p.base.split
/** Things a guest may take off. */
export const removable = (p: Product) => baseKeys(p).filter((k) => (k !== p.base.sauce || p.base.split) && (!p.offIds || k in p.offIds))

export function sceneOf(p: Product, pick?: Pick, other?: Product): PizzaScene {
  const off = new Set(pick?.removed ?? [])
  const keep = <T extends { key: string }>(l: T[]) => l.filter((x) => !off.has(x.key))
  const own = (q: Product): PizzaScene => {
    const s = q.base.split
    if (!s) return { id: q.slug, crust: q.base.crust, sauce: [{ key: q.base.sauce, side: 'WHOLE' }], cheese: keep(q.base.cheese.map((key) => ({ key, side: 'WHOLE' as Side }))), toppings: keep(q.base.toppings.map((key) => ({ key, side: 'WHOLE' as Side }))) }
    const parts = (['LEFT', 'RIGHT'] as const).flatMap((side) => (side === 'LEFT' ? s.left : s.right).map((key) => ({ key, side, kind: ingredient(key).kind })))
    return { id: q.slug, crust: q.base.crust, sauce: keep(parts.filter((x) => x.kind === 'sauce')), cheese: keep(parts.filter((x) => x.kind === 'cheese')), toppings: keep(parts.filter((x) => x.kind !== 'sauce' && x.kind !== 'cheese')) }
  }
  const start = other ? halves(p.slug + '+' + other.slug, own(p), own(other), pick?.crust) : own(p)
  const picked = pick?.choices ?? []
  const add = (kind: 'cheese' | 'rest') => picked.filter((c) => (ingredient(c.key).kind === 'cheese') === (kind === 'cheese')).map((c) => ({ key: c.key, side: c.portion, amount: c.intensity }))
  return {
    ...start, crust: pick?.crust ?? start.crust, sauce: pick?.sauce && !other && ownSauce(p, pick) ? [{ key: pick.sauce, side: 'WHOLE' }] : start.sauce,
    cheese: [...start.cheese, ...add('cheese')], toppings: [...start.toppings, ...add('rest')],
  }
}
/** Every ingredient on the pizza as chosen now: drives halal, allergens and stock. */
export function contentsOf(p: Product, pick?: Pick, other?: Product): string[] {
  if (!p.base.crust) return []
  const off = new Set(pick?.removed ?? [])
  const sauceOut = pick?.sauce && !other && ownSauce(p, pick) ? p.base.sauce : ''
  return [...new Set([pick?.crust ?? p.base.crust, ...(sauceOut ? [pick?.sauce ?? ''] : []), ...[...baseKeys(p), ...(other ? baseKeys(other) : [])].filter((k) => k !== sauceOut && !off.has(k)), ...(pick?.choices.map((c) => c.key) ?? [])])].filter(Boolean)
}
export function halalFor(p: Product, pick?: Pick, other?: Product): Halal {
  return p.base.crust ? halalOf(contentsOf(p, pick, other).map((k) => ingredient(k).tags)) : halalOf([p.tags])
}
export function allergensFor(p: Product, pick?: Pick, other?: Product) {
  return p.base.crust ? [...new Set(contentsOf(p, pick, other).flatMap((k) => ingredient(k).allergens))].sort() : p.allergens
}

/** The pizza and what belongs next to it: first its own category, closest first, then others that share much of the topping. Never the whole menu. */
export function relatedTo(all: Product[], product: Product, max = 6): Product[] {
  const own = new Set(contentsOf(product))
  const near = (p: Product) => { const c = contentsOf(p); return c.filter((k) => own.has(k)).length / new Set([...own, ...c]).size }
  const others = all.filter((p) => p.id !== product.id && p.base.crust && p.category !== 'sides').map((p) => ({ p, same: p.category === product.category, near: near(p) })).filter((x) => x.same || x.near >= 0.4)
  return [product, ...others.sort((a, b) => Number(b.same) - Number(a.same) || b.near - a.near).map((x) => x.p)].slice(0, max)
}
