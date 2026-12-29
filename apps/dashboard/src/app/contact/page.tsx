import type { Metadata } from 'next'
import { Contact } from '@/site/Contact'

export const metadata: Metadata = { title: 'Habibizza · Contact us', description: 'Where we are, when we are open and how to reach us.' }
export default function Page() { return <Contact /> }
