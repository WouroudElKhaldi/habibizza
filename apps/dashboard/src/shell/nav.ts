import type { ScreenKey, Text } from '@/lib/api'
import { fromServer } from '@/lib/server'
import type { IconName } from '@/ui/icons'

export type Page = { path: string; name: Text; icon: IconName; needs: string[]; area: 'floor' | 'office' }
/** The menu and the page guard read the same list, so a hidden page is also a closed page. */
export const pages: Page[] = [
  { path: '/dashboard/kitchen', name: ['Kitchen', 'المطبخ'], icon: 'flame', needs: ['kitchen.read'], area: 'floor' },
  { path: '/dashboard/waiter', name: ['Tables', 'الطاولات'], icon: 'table', needs: ['tables.serve'], area: 'floor' },
  { path: '/dashboard/till', name: ['Till', 'الصندوق'], icon: 'till', needs: ['cash.shift'], area: 'floor' },
  { path: '/dashboard/desk', name: ['Online orders', 'طلبات الإنترنت'], icon: 'bag', needs: ['orders.accept'], area: 'floor' },
  { path: '/dashboard/rider', name: ['Deliveries', 'التوصيل'], icon: 'scooter', needs: ['deliveries.progress'], area: 'floor' },
  { path: '/dashboard/overview', name: ['Overview', 'نظرة عامة'], icon: 'chart', needs: ['reports.read'], area: 'office' },
  { path: '/dashboard/branches', name: ['Branches', 'الفروع'], icon: 'pin', needs: ['branches.manage'], area: 'office' },
  { path: '/dashboard/menu', name: ['Menu', 'القائمة'], icon: 'slice', needs: ['menu.manage'], area: 'office' },
  { path: '/dashboard/looks', name: ['Looks', 'المظهر'], icon: 'palette', needs: ['looks.manage'], area: 'office' },
  { path: '/dashboard/promotions', name: ['Promotions', 'العروض'], icon: 'tag', needs: ['promotions.manage'], area: 'office' },
  { path: '/dashboard/floor-plan', name: ['Floor plan', 'مخطط المطعم'], icon: 'plan', needs: ['tables.manage'], area: 'office' },
  { path: '/dashboard/tables', name: ['Tables and QR', 'الطاولات والرموز'], icon: 'qr', needs: ['tables.manage'], area: 'office' },
  { path: '/dashboard/money', name: ['Money', 'المال'], icon: 'money', needs: ['payments.read'], area: 'office' },
  ...(fromServer ? [
    { path: '/dashboard/support', name: ['Messages and reviews', 'الرسائل والتقييمات'], icon: 'chat', needs: ['support.manage'], area: 'office' } satisfies Page,
    { path: '/dashboard/customers', name: ['Customers', 'الزبائن'], icon: 'user', needs: ['customers.read'], area: 'office' } satisfies Page,
  ] : []),
  { path: '/dashboard/staff', name: ['Staff', 'الموظفون'], icon: 'people', needs: ['staff.manage'], area: 'office' },
  { path: '/dashboard/roles', name: ['Roles', 'الأدوار'], icon: 'key', needs: ['roles.manage'], area: 'office' },
  ...(fromServer ? [{ path: '/dashboard/tablets', name: ['Tablets', 'الأجهزة اللوحية'], icon: 'mobile', needs: ['devices.manage'], area: 'office' } satisfies Page] : []),
  { path: '/dashboard/settings', name: ['Settings', 'الإعدادات'], icon: 'gear', needs: ['settings.manage', 'branches.manage'], area: 'office' },
  { path: '/dashboard/audit', name: ['Audit', 'سجل التغييرات'], icon: 'list', needs: ['audit.read'], area: 'office' },
]
export const homeOf: Record<ScreenKey, string> = { ADMIN: '/dashboard/overview', CASHIER: '/dashboard/till', WAITER: '/dashboard/waiter', KITCHEN: '/dashboard/kitchen', RIDER: '/dashboard/rider', ORDER_BOARD: '/dashboard/desk' }
/** The public website is these three pages and nothing else. Everything for staff lives under /dashboard. */
export const isSite = (path: string) => ['/', '/about', '/contact'].includes(path)
