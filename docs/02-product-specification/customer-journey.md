# Customer journey

## At home

```mermaid
flowchart TD
  A[Open app] --> B[Menu]
  B --> C{Know what you want?}
  C -- usual --> D[Your usual: 1 tap]
  C -- quick --> E[Size and add]
  C -- special --> F[Builder: halves, crust, toppings]
  D & E & F --> G[Basket]
  G --> H{Signed in?}
  H -- no --> I[Phone code]
  H -- yes --> J[Checkout, one page]
  I --> J
  J -- cash --> L[Order placed: ticket]
  J -- Whish or card --> K[Provider page]
  K -- paid --> L
  K -- failed --> J
  L --> M[Accepted] --> N[Oven] --> O[Slice] --> P[Box]
  P -- delivery --> Q[Rider on the map] --> S[Delivered, rate]
  P -- pickup --> R[Ready to collect] --> S
```

## In the restaurant

```mermaid
sequenceDiagram
  actor L as Lina
  actor O as Omar
  participant T as Table page
  participant W as Waiter
  participant K as Kitchen
  L->>T: Scan QR, type name
  T-->>L: Table 7, code 4821
  O->>T: Scan QR, name, 4821
  L->>T: Add Margherita
  O->>T: Add half Diavola, half Funghi
  L->>T: Send to kitchen
  T->>W: Approve table 7?
  W->>T: Yes
  T->>K: One ticket, 2 dishes, 2 names
  K-->>T: Oven, ready
  T-->>L: Live status for every dish
  W->>T: Served
  alt One pays
    L->>T: I pay for all, Whish
  else Split
    L->>T: Only mine, Whish
    O->>T: Only mine, cash
    W->>T: Cash received
  end
  T-->>W: Nothing left to pay, close
```
