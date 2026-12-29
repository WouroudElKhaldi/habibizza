import type { Metadata } from 'next'
import { Home } from '@/home/Home'

export const metadata: Metadata = { title: 'Habibizza · Half Naples, half Beirut', description: 'Italian classics and Lebanese favourites, even on the same pizza. Order for delivery or pickup, or from your table.' }
export default function Page() { return <Home /> }
