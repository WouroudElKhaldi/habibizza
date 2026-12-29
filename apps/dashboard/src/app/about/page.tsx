import type { Metadata } from 'next'
import { About } from '@/site/About'

export const metadata: Metadata = { title: 'Habibizza · About us', description: 'An Italian pizzeria and a Lebanese bakery with one oven.' }
export default function Page() { return <About /> }
