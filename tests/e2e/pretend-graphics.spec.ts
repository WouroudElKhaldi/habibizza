import { stillPizzas, test } from './help'

// Here the processor pretends to be a graphics card, as on GitHub's computers. A browser option belongs to a whole file, so this is not in no-graphics.spec.ts.
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } })

test('where the processor only pretends to be a graphics card, the app shows still pizzas too', async ({ page }) => {
  await stillPizzas(page)
})
