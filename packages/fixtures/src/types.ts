import type { Text } from '@hbz/shared'
import type { Floor, Plan, PlanTable } from './floor'
import type { Pick, Product } from './menu'

export type Fulfilment = 'DELIVERY' | 'PICKUP' | 'DINE_IN'
export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'PAYMENT_FAILED' | 'REJECTED' | 'CANCELLED' | 'REFUNDED'
export type Stage = 'QUEUED' | 'OVEN' | 'SLICE' | 'PACK' | 'READY' | 'SERVED'
export type Method = 'WHISH' | 'WHISH_QR' | 'CASH_ON_DELIVERY' | 'CASH_ON_PICKUP' | 'CASH_AT_TABLE'
export type PayStatus = 'UNPAID' | 'PENDING' | 'CAPTURED' | 'FAILED' | 'REFUNDED'
export type Source = 'APP' | 'QR_TABLE' | 'WAITER' | 'CASHIER'

/** A basket line stores choices, never prices (BR-24). */
export type Line = { id: string; pick: Pick; qty: number; note?: string; guestId?: string }
export type Quote = { subtotalMinor: number; discountMinor: number; deliveryFeeMinor: number; serviceChargeMinor: number; taxMinor: number; taxIncludedMinor: number; tipMinor: number; totalMinor: number; currency: string }

export type OrderLine = Line & {
  name: Text; variantName: Text; labels: Text[]; removed: Text[]
  unitMinor: number; totalMinor: number; stage: Stage; stageAt: number
  guestName?: string; allergens: string[]; halal: boolean; haram: ('pork' | 'alcohol')[]; voided?: boolean; /** On the house: it is made, and costs nothing. */ gift?: boolean
  /** From the server: where one tap moves it. Null: nowhere. */
  next?: Stage | null
}
export type Address = { id: string; label: string; line1: string; area: string; city: string; instructions?: string; inZone: boolean; /** The exact spot from the map. Older addresses have none yet. */ latitude?: number; longitude?: number }
export type Order = {
  id: string; number: number; status: OrderStatus; fulfilment: Fulfilment; source: Source
  tableNumber?: string; sessionId?: string; round?: number
  contact: { name: string; phone: string }; address?: Address; note?: string
  lines: OrderLine[]; quote: Quote; /** Taken off afterwards, already out of the total. */ adjustedMinor?: number
  payment: { method: Method; status: PayStatus }
  createdAt: number; dueAt: number; etaMin: number; scheduledFor?: number
  /** Current picture for the customer: when it started and how long it should take (already divided by the demo speed). */
  stageStartedAt: number; stageExpectedSec: number
  history: { status: OrderStatus; at: number; by: string; reason?: string }[]
  delivery?: { status: 'UNASSIGNED' | 'ASSIGNED' | 'PICKED_UP' | 'ARRIVED' | 'DELIVERED' | 'FAILED'; riderId?: string; code: string; /** From the server. */ id?: string; riderName?: string }
  rating?: { stars: number; comment?: string }
  auto: boolean
  /** From the server: a change is refused when somebody else was quicker. */
  version?: number
}

export type Guest = { id: string; name: string; color: number; byStaff?: boolean }
export type ShareMode = 'FULL' | 'BY_ITEM' | 'EQUAL' | 'AMOUNT'
export type Share = { id: string; guestId: string; label: string; mode: ShareMode; status: 'LOCKED' | 'PAID'; method: Method; amountMinor: number; tipMinor: number; items: { lineId: string; minor: number }[]; at: number }
export type Session = { id: string; tableId: string; status: 'OPEN' | 'CLOSED'; code: string; approved: boolean; guests: Guest[]; basket: Line[]; basketVersion: number; rounds: number; shares: Share[]; openedAt: number; closedAt?: number; /** From the server: it has done the sums already. */ bill?: Bill }
export type Table = { id: string; number: string; seats: number; token: string; sessionId?: string; /** From the server: the address in the code, and how it goes there. */ url?: string; state?: TableState }
export type TableState = 'FREE' | 'ORDERING' | 'WAITING' | 'EATING' | 'BILL' | 'NEEDS_HELP'
export type Call = { id: string; sessionId: string; tableNumber: string; guestName: string; kind: 'WAITER' | 'WATER' | 'BILL' | 'CASH' | 'CLEAN' | 'OTHER'; /** What the guest typed. */ note?: string; shareId?: string; at: number; done?: boolean }

export type BillItem = { lineId: string; name: Text; variantName: Text; guestId?: string; guestName?: string; dueMinor: number; coveredMinor: number; paidMinor: number }
export type Bill = { items: BillItem[]; totals: Quote; dueMinor: number; paidMinor: number; reservedMinor: number; remainingMinor: number; /** Dishes taken off, gifts and discounts. Already out of `dueMinor`. */ adjustedMinor?: number }

export type ScreenKey = 'ADMIN' | 'CASHIER' | 'WAITER' | 'KITCHEN' | 'RIDER' | 'ORDER_BOARD'
export type Role = { id: string; key: string; name: string; home: ScreenKey; permissions: string[]; system: boolean; /** How many people have it, when that is known without the list of people. */ members?: number }
export type Staff = { id: string; name: string; email: string; title: string; status: 'ACTIVE' | 'SUSPENDED'; roleIds: string[]; overrides: { permission: string; effect: 'ALLOW' | 'DENY'; until?: number }[]; onShift: boolean; /** Where this person works. None: in every branch. */ branches?: string[] }
export type Cash = { USD: number; LBP: number }
export type Drawer = { id: string; staffId: string; openedAt: number; closedAt?: number; float: Cash; moves: { at: number; kind: 'IN' | 'OUT' | 'SALE'; cash: Cash; note: string }[]; counted?: Cash; /** From the server, instead of the moves. Null: this person must not know it while the drawer is open. */ expected?: Cash | null }
export type Payment = { id: string; at: number; orderId?: string; sessionId?: string; shareId?: string; label: string; method: Method; status: PayStatus; amountMinor: number; tipMinor: number; tendered?: Cash; change?: Cash; rate?: number; by: string; refundedMinor: number; /** From the server: what can still be given back. */ leftMinor?: number }
export type Refund = { id: string; paymentId: string; amountMinor: number; reason: string; status: 'REQUESTED' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED' | 'DENIED'; requestedBy: string; decidedBy?: string; at: number; /** From the server: what it was for. */ label?: string; /** A person has to send this money back. */ byHand?: boolean }
export type Audit = { id: string; at: number; by: string; what: string; detail: string; branch?: string; /** The same in Arabic, when it comes from the server. */ ar?: { by: string; what: string; detail: string } }
export type Promo = { id: string; name: string; type: 'PERCENTAGE' | 'FIXED_AMOUNT' | 'FREE_DELIVERY'; value: number; code?: string; minSubtotalMinor: number; active: boolean; /** Not known for an automatic offer on the server. */ used?: number; /** Other codes of the same offer that work too. */ moreCodes?: number; limit?: number; endsAt?: number }
export type LookTokens = { brand: string; tomato: string; ember: string; bg: string; surface: string }
export type HomeSection = { type: 'hero' | 'reorder' | 'categories' | 'best' | 'banner' | 'collection' | 'builder'; on: boolean; title: Text; /** From the server: which one it is, and the dishes it leads to. */ id?: string; config?: Record<string, unknown> }
export type Look = { tokens: LookTokens; corners: 'round' | 'soft'; sections: HomeSection[] }

/** Minutes from midnight; a closing time after 1440 is in the next night. 0 is Sunday. */
export type Hours = { dayOfWeek: number; opensMin: number; closesMin: number }
export type SpecialDay = { date: string; isClosed: boolean; opensMin?: number; closesMin?: number; reason?: string }
export type Settings = {
  currency: string; secondCurrency: string; rate: number
  /** Owner's choice: tax already inside menu prices, or added at the end. */
  taxMode: 'INCLUDED' | 'ADDED'; taxPercent: number; servicePercent: number
  autoRejectMin: number; approveFirstRound: boolean; codLimitMinor: number
  deliveryFeeMinor: number; minOrderMinor: number; prepMin: number; /** Where the restaurant is, and how far it delivers in a straight line. */ latitude: number; longitude: number; deliveryKm: number
  whishMode: 'SIMULATION' | 'DEMO_API' | 'LIVE'; whishQr: boolean; whishQrText: string
  payTable: 'END' | 'BEFORE'; printAt: 'PAYMENT' | 'ORDER'; loginCode: 'EMAIL' | 'PHONE'
  openHour: number; closeHour: number; paused: boolean; /** Only from the server: every day its own hours, and holidays. */ week?: Hours[]; special?: SpecialDay[]
  /** What the website shows under Contact us. An empty one is left out. */
  contactPhone: string; contactEmail: string; addressEn: string; addressAr: string
}
/** Everything the demo panel can force. */
export type Demo = {
  screen: 'normal' | 'loading' | 'empty' | 'offline' | 'error' | 'soldout' | 'closed'
  payment: 'paid' | 'failed' | 'slow' | 'unknown'
  /** AUTO: orders from the app cook themselves. STAFF: the dashboard moves them. */
  kitchen: 'AUTO' | 'STAFF'; speed: 1 | 5 | 20; late: boolean; rejectNext: boolean
}
export type Branch = { id: string; name: Text; /** Off: not on the website or in the app, and no new orders. Staff still see it. */ active: boolean }
type Only<T, K extends keyof T> = { [P in K]: T[P] }
export type BranchPart = Only<World, 'soldOut' | 'soldOutProducts' | 'tables' | 'plan' | 'sessions' | 'orders' | 'calls' | 'drawers' | 'payments' | 'refunds'> & { settings: Only<Settings, 'latitude' | 'longitude' | 'deliveryKm' | 'deliveryFeeMinor' | 'minOrderMinor' | 'codLimitMinor' | 'autoRejectMin' | 'prepMin' | 'openHour' | 'closeHour' | 'paused' | 'contactPhone' | 'contactEmail' | 'addressEn' | 'addressAr'> }
export type World = {
  /** From the server: what this rider delivered today, and the cash they still carry. */
  carried?: { delivered: number; cashMinor: number }
  /** Which branch this is, all branches, and what belongs to the ones that are not the main one (branches.ts). */
  branch: string; branches: Branch[]; parts: Record<string, BranchPart>
  schema: number; seq: number; products: Product[]; hidden: string[]; soldOut: string[]; soldOutProducts: string[]
  settings: Settings; demo: Demo; tables: Table[]; plan: Plan; sessions: Record<string, Session>; orders: Order[]; calls: Call[]
  roles: Role[]; staff: Staff[]; drawers: Drawer[]; payments: Payment[]; refunds: Refund[]; audit: Audit[]; promos: Promo[]
  look: { draft: Look; live: Look; past: { at: number; by: string; look: Look }[] }
  /** Only from the server, which also knows holidays. Minutes from midnight; later than 1440 is after midnight. */
  hours?: { openNow: boolean; today: [number, number][]; everyDay: boolean }
}

/** Every change to the fake restaurant. `by` is a staff id for staff actions; the reducer checks that person's permission. */
export type Action =
  // customer
  | { type: 'order.place'; id: string; lines: Line[]; fulfilment: 'DELIVERY' | 'PICKUP'; contact: Order['contact']; address?: Address; note?: string; method: Method; tipMinor: number; code?: string; expectedTotalMinor: number; scheduledFor?: number }
  | { type: 'order.pay'; id: string; result: 'CAPTURED' | 'FAILED' } | { type: 'order.payWith'; id: string; method: Method }
  | { type: 'order.cancel'; id: string } | { type: 'order.tip'; id: string; tipMinor: number } | { type: 'order.rate'; id: string; stars: number; comment?: string }
  // table guests
  | { type: 'table.join'; token: string; guestId: string; name: string; code?: string }
  | { type: 'basket.add'; sessionId: string; line: Line } | { type: 'basket.set'; sessionId: string; guestId: string; lineId: string; qty: number } | { type: 'basket.edit'; sessionId: string; guestId: string; line: Line }
  | { type: 'round.send'; sessionId: string; guestId: string; basketVersion: number }
  | { type: 'call.add'; sessionId: string; guestId: string; kind: Call['kind']; shareId?: string }
  | { type: 'share.make'; sessionId: string; guestId: string; shareId: string; mode: ShareMode; items?: { lineId: string; splitWith: number }[]; people?: number; amountMinor?: number; method: Method; tipMinor: number }
  | { type: 'share.paid'; sessionId: string; shareId: string } | { type: 'share.drop'; sessionId: string; shareId: string }
  // staff
  | { type: 'staff.order'; by: string; id: string; lines: Line[]; fulfilment: Fulfilment; contact: Order['contact']; sessionId?: string; address?: Address }
  | { type: 'order.accept'; by: string; id: string; minutes: number } | { type: 'order.reject'; by: string; id: string; reason: string } | { type: 'order.stop'; by: string; id: string; reason: string }
  | { type: 'order.handover'; by: string; id: string } | { type: 'line.void'; by: string; orderId: string; lineId: string; reason: string; gift?: boolean } | { type: 'order.discount'; by: string; orderId: string; amountMinor: number; reason: string }
  | { type: 'line.stage'; by: string; orderId: string; lineId: string; stage: Stage }
  | { type: 'stock.set'; by: string; key: string; off: boolean } | { type: 'product.stock'; by: string; productId: string; off: boolean }
  | { type: 'party.open'; by: string; tableId: string; name: string } | { type: 'party.approve'; by: string; sessionId: string } | { type: 'party.move'; by: string; sessionId: string; tableId: string } | { type: 'party.close'; by: string; sessionId: string; reason?: string }
  | { type: 'guest.add'; by: string; sessionId: string; name: string } | { type: 'call.done'; by: string; id: string }
  | { type: 'cash.take'; by: string; orderId?: string; sessionId?: string; shareId?: string; tendered: Cash; changeIn: 'USD' | 'LBP' }
  | { type: 'qr.confirm'; by: string; orderId?: string; sessionId?: string; shareId?: string }
  | { type: 'drawer.open'; by: string; float: Cash } | { type: 'drawer.move'; by: string; kind: 'IN' | 'OUT'; cash: Cash; note: string } | { type: 'drawer.close'; by: string; counted: Cash } | { type: 'drawer.closeFor'; by: string; id: string; counted: Cash; reason: string }
  | { type: 'delivery.assign'; by: string; orderId: string; riderId: string } | { type: 'delivery.step'; by: string; orderId: string; step: 'PICKED_UP' | 'ARRIVED' | 'DELIVERED' | 'FAILED'; code?: string; reason?: string }
  | { type: 'product.save'; by: string; product: Product } | { type: 'product.show'; by: string; productId: string; on: boolean } | { type: 'catalogue.import'; by: string; names: string[] }
  | { type: 'promo.save'; by: string; promo: Promo } | { type: 'settings.save'; by: string; patch: Partial<Settings> }
  | { type: 'look.draft'; by: string; look: Look } | { type: 'look.publish'; by: string } | { type: 'look.back'; by: string }
  | { type: 'role.save'; by: string; role: Role } | { type: 'role.delete'; by: string; id: string } | { type: 'staff.save'; by: string; staff: Staff } | { type: 'staff.shift'; by: string; on: boolean }
  /** A new branch starts with the hours and prices of delivery of the one it is made from, and with a small floor plan. */
  | { type: 'branch.save'; by: string; branch: Branch }
  | { type: 'table.save'; by: string; table: Table } | { type: 'table.newQr'; by: string; tableId: string }
  /** The whole plan at once, with the numbers and seats of its tables. A table that is not in the list is taken away. */
  | { type: 'plan.save'; by: string; version: number; floors: Floor[]; tables: PlanTable[] }
  | { type: 'refund.ask'; by: string; paymentId: string; amountMinor: number; reason: string } | { type: 'refund.decide'; by: string; id: string; ok: boolean; /** Why not. */ reason?: string } | { type: 'refund.done'; by: string; id: string; /** The number of the transfer. */ reference: string }
  // demo
  | { type: 'demo.set'; patch: Partial<Demo> } | { type: 'demo.tick' } | { type: 'demo.reset' }

/** Same codes as docs/06-api-specification/error-codes.md. Screens switch on these, never on text. */
export type ErrorCode = 'FORBIDDEN' | 'NOT_FOUND' | 'CART_VERSION_CONFLICT' | 'CART_EMPTY' | 'OPTION_RULE_VIOLATED' | 'ITEM_UNAVAILABLE' | 'COUPON_INVALID' | 'OUT_OF_ZONE' | 'BELOW_MINIMUM' | 'BRANCH_CLOSED' | 'PRICE_CHANGED'
  | 'ORDER_NOT_CANCELLABLE' | 'ORDER_STATE_INVALID' | 'TABLE_INACTIVE' | 'TABLE_OCCUPIED' | 'JOIN_CODE_REQUIRED' | 'JOIN_CODE_INVALID' | 'SESSION_CLOSED' | 'ITEM_ALREADY_CLAIMED' | 'NOTHING_LEFT_TO_PAY' | 'SHARE_LOCKED' | 'WRONG_AMOUNT' | 'BILL_NOT_SETTLED'
  | 'SHIFT_ALREADY_OPEN' | 'NO_OPEN_SHIFT' | 'AMOUNT_TOO_LOW' | 'ALREADY_PAID' | 'HANDOVER_CODE_INVALID' | 'CONTRAST_TOO_LOW' | 'LAST_OWNER' | 'PRIVILEGE_ESCALATION' | 'ROLE_IN_USE' | 'REFUND_TOO_LARGE' | 'SAME_PERSON' | 'VERSION_CONFLICT' | 'VALIDATION_FAILED'
export type Result = { ok: true } | { ok: false; code: ErrorCode; detail?: Record<string, string | number> }
