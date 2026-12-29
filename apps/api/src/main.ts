import { createApp } from './app.ts'

try {
  const { app, settings: { port, host, fakes } } = await createApp(process.env)
  await app.listen(port, host)
  console.log(`API: http://localhost:${port}/v1/health/live${fakes.length ? ` (pretend: ${fakes.join(', ')})` : ''}`)
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
}
