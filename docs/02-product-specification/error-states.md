# Error states

Tone: say what happened, then what to do. No codes, no blame. Codes and app reactions: [error codes](../06-api-specification/error-codes.md).

| Situation | English | Arabic (to be reviewed) | Button |
|---|---|---|---|
| Offline | You are offline. Your basket is safe. | أنت غير متصل. سلتك محفوظة. | Try again |
| Server problem | Something went wrong on our side. | حدث خطأ من جهتنا. | Try again |
| Sold out | We just ran out of {item}. | نفد {item} للتو. | Choose another |
| Price changed | The total is now {new}, not {old}. | المجموع الآن {new} بدل {old}. | Order for {new} |
| Out of area | We do not deliver there yet. | لا نوصل إلى هذا العنوان بعد. | Pick it up |
| Below minimum | Add {amount} more for delivery. | أضف {amount} للتوصيل. | Back to menu |
| Closed | We open at {time}. | نفتح الساعة {time}. | Schedule |
| Payment failed | The payment did not go through. You were not charged. | لم تتم عملية الدفع ولم يُخصم أي مبلغ. | Try again / Pay cash |
| Payment unknown | We are checking your payment. Please do not pay again. | نتحقق من الدفع. لا تدفع مرة أخرى. | none |
| Order rejected | The kitchen could not take your order: {reason}. | تعذّر على المطبخ قبول طلبك: {reason}. | Back to menu |
| Dish already claimed | {name} is paying for this one. | {name} يدفع ثمن هذا الطبق. | See the bill |
| Table closed | This table is closed. Thank you! | أُغلقت الطاولة. شكرًا لكم! | See receipt |

"You were not charged" may only be shown when the provider has confirmed failure.
