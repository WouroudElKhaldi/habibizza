import type { ErrorCode } from '@hbz/fixtures'
import type { Text } from '@hbz/shared'

const texts: Partial<Record<ErrorCode, Text>> = {
  ITEM_UNAVAILABLE: ['We just ran out of something in this basket. Please choose another.', 'نفد أحد مكونات هذه السلة للتو. اختر غيره من فضلك.'],
  CART_EMPTY: ['The basket is empty. Add something first.', 'السلة فارغة. أضف شيئًا أولًا.'],
  CART_VERSION_CONFLICT: ['Someone just changed the basket. Look again, then send.', 'غيّر أحدهم السلة للتو. راجعها ثم أرسلها.'],
  OPTION_RULE_VIOLATED: ['This choice is not possible. Please check the toppings.', 'هذا الاختيار غير ممكن. راجع الإضافات من فضلك.'],
  BRANCH_CLOSED: ['The kitchen is closed now.', 'المطبخ مغلق الآن.'],
  TABLE_INACTIVE: ['This QR code is no longer used. Please scan the one on your table.', 'لم يعد هذا الرمز مستخدمًا. امسح الرمز الموجود على طاولتك.'],
  JOIN_CODE_REQUIRED: ['Type the 4-digit code from the first phone.', 'أدخل الرمز المكوّن من 4 أرقام من الهاتف الأول.'],
  JOIN_CODE_INVALID: ['That code is not right. Look at the first phone at your table.', 'الرمز غير صحيح. انظر إلى الهاتف الأول على طاولتك.'],
  SESSION_CLOSED: ['This table is closed. Thank you!', 'أُغلقت الطاولة. شكرًا لكم!'],
  ITEM_ALREADY_CLAIMED: ['Someone is already paying for this dish.', 'هناك من يدفع ثمن هذا الطبق.'],
  NOTHING_LEFT_TO_PAY: ['There is nothing left to pay.', 'لم يبقَ شيء للدفع.'],
  SHARE_LOCKED: ['This payment has already started. Finish or cancel it first.', 'بدأت عملية الدفع هذه. أكملها أو ألغها أولًا.'],
  AMOUNT_TOO_LOW: ['This amount is too low.', 'هذا المبلغ قليل جدًا.'],
  WRONG_AMOUNT: ['A wrong amount came in for this. Please call the staff.', 'وصل مبلغ غير صحيح لهذه الدفعة. يرجى مناداة الموظفين.'],
  ALREADY_PAID: ['This is already paid.', 'هذا مدفوع بالفعل.'],
}
export const errorText = (code: ErrorCode): Text => texts[code] ?? ['Something went wrong on our side. Please try again.', 'حدث خطأ من جهتنا. حاول مرة أخرى.']
