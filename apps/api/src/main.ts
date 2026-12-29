import { createApp } from './app.ts'

try {
  const { app, fakes } = await createApp(process.env), port = Number(process.env.PORT ?? 3001)
  await app.listen(port, process.env.HOST ?? '127.0.0.1')
  console.log(`API: http://localhost:${port}/health${fakes.length ? ` (pretend: ${fakes.join(', ')})` : ''}`)
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
}
