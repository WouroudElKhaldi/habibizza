import { mailJob, type Send } from './mail.ts'
import type { Keys } from './modules/auth/secrets.ts'
import { moneyBack, orderMessage, paymentFailed, paymentUnknown } from './modules/notifications/notifications.ts'
import type { Handler } from './outbox.ts'

/** What happens after an event, by its type. An event without an entry is only heard by the live screens. The modules of the next phases add theirs here. */
export const makeHandlers = (keys: Keys, send: Send): Record<string, Handler> => ({
  'mail.send': mailJob(keys, send), 'order.updated': orderMessage, 'payment.failed': paymentFailed, 'payment.alarm': paymentUnknown, 'refund.done': moneyBack,
})
