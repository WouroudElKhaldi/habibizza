# Navigation flow in the reference

```mermaid
flowchart LR
  S00[Phone home] -- tap icon --> S01[Splash: pizza builds]
  S01 -- automatic, same pizza moves --> S02[Menu]
  S02 -- swipe pizza --> S02
  S02 -- tap size or extra --> S02
  S02 -- Add to order --> S03[Order sheet]
  S03 -- pay button --> S04[Payment sheet]
  S04 -- approved --> S05[Ticket prints]
  S05 -- pull to tear --> S06[In the oven]
  S06 -- automatic --> S07[Slicing]
  S07 -- automatic --> S08[Boxing]
  S08 -- automatic --> S09[On its way]
  S09 -- automatic --> S10[Delivered]
```

All arrows are **verified**. Two exits are visible but never used: the close button on S03 and "Back to menu" on S09. That they return to S02 is **inferred**.

The full flow for our app, with tables and staff, is in [customer journey](../02-product-specification/customer-journey.md).
