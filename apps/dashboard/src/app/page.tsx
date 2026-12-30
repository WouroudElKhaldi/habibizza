import type { Metadata } from 'next'
import { Home } from '@/home/Home'

export const metadata: Metadata = { title: 'Habibizza · Half Naples, half Beirut · نصف نابولي، نصف بيروت', description: 'Italian classics and Lebanese favourites, even on the same pizza. Order for delivery or pickup, or from your table. · كلاسيكيات إيطالية ونكهات لبنانية، حتى على البيتزا نفسها. اطلب للتوصيل أو الاستلام أو من طاولتك.' }
export default function Page() { return <Home /> }
