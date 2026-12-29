import type { Role } from './api'

const arabic: Record<string, string> = { owner: 'المالك', manager: 'المدير', cashier: 'أمين الصندوق', waiter: 'النادل', chef: 'الطاهي', 'order-desk': 'مكتب الطلبات', rider: 'السائق', marketing: 'التسويق' }
/** The roles that come with the system have both languages. A role that somebody made or renamed keeps its own name. */
export const roleName = (r: Role, lang: string) => { const ar = arabic[r.key]; return lang === 'ar' && ar && r.name.toLowerCase().replace(' ', '-') === r.key ? ar : r.name }
