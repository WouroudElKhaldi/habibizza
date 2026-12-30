import type { Schemas } from '@hbz/contracts'
import { builtInLook, type HomeSection, type Look } from '@hbz/fixtures'

type Theme = Pick<Schemas['Theme'], 'tokens' | 'sections'>
const section = (s: Schemas['HomeSection']): HomeSection => {
  const usual = builtInLook.sections.find((x) => x.type === s.type)?.title ?? ['', '']
  return { type: s.type, on: s.isActive, title: s.title ? [s.title, s.titleAr ?? s.title] : usual, ...(s.id ? { id: s.id } : {}), config: s.config }
}
/** A look without its own first page keeps the one that guests see now. */
export function lookFromServer(t: Theme, live?: Theme): Look {
  const { corners, ...colors } = t.tokens
  return { tokens: { ...builtInLook.tokens, ...colors }, corners: corners === 'soft' ? 'soft' : 'round', sections: (t.sections ?? live?.sections ?? []).map(section) }
}
/** What a section leads to is not changed on this page, but it goes along: without it the section would be empty. */
export function lookToServer(l: Look, name: string): Schemas['ThemeInput'] {
  return { name, tokens: { ...l.tokens, corners: l.corners }, sections: l.sections.map((s) => ({ type: s.type, isActive: s.on, config: s.config ?? {}, ...(s.id ? { id: s.id } : {}), ...(s.title[0] ? { title: s.title[0] } : {}), ...(s.title[1] ? { titleAr: s.title[1] } : {}) })) }
}
