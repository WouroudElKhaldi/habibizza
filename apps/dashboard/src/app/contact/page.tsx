import type { Metadata } from 'next'
import { Contact } from '@/site/Contact'

export const metadata: Metadata = { title: 'Habibizza · Contact us · اتصل بنا', description: 'Where we are, when we are open and how to reach us. · أين نحن، ومتى نفتح، وكيف تصل إلينا.' }
export default function Page() { return <Contact /> }
