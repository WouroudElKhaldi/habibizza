import type { Metadata } from 'next'
import { About } from '@/site/About'

export const metadata: Metadata = { title: 'Habibizza · About us · من نحن', description: 'An Italian pizzeria and a Lebanese bakery with one oven. · مطعم بيتزا إيطالي وفرن لبناني بفرن واحد.' }
export default function Page() { return <About /> }
