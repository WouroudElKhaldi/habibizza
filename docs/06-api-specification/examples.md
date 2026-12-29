# Request and response examples

Generated from the contract, so field names are always right. Values are samples.

## POST /auth/register

Create a customer account.

Request:

```json
{
  "fullName": "Lina Haddad",
  "email": "lina@example.com",
  "phone": "+96170000000",
  "password": "correct-horse-battery",
  "acceptedTerms": true,
  "marketingOptIn": true
}
```

Response:

```json
{
  "status": "VERIFICATION_SENT"
}
```

## POST /auth/login

Sign in with email or phone.

Request:

```json
{
  "identifier": "identifier",
  "password": "correct-horse-battery"
}
```

Response:

```json
{
  "accessToken": "accessToken",
  "expiresInSec": 1,
  "refreshToken": "refreshToken"
}
```

## POST /carts/current/items

Add an item.

Request:

```json
{
  "variantId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
  "quantity": 1,
  "choices": [
    {
      "optionId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
      "quantity": 1,
      "portion": "WHOLE",
      "intensity": "LIGHT"
    }
  ],
  "note": "note",
  "cartVersion": 1
}
```

Response:

```json
{
  "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
  "version": 1,
  "branchId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
  "fulfilment": "DELIVERY",
  "items": [
    {
      "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
      "productId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
      "variantId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
      "name": "Funghi",
      "variantName": "variantName",
      "choices": [
        {
          "optionId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
          "name": "Funghi",
          "portion": "WHOLE",
          "intensity": "LIGHT",
          "quantity": 1,
          "priceDeltaMinor": 1500
        }
      ],
      "quantity": 1,
      "unitPriceMinor": 1500,
      "lineTotalMinor": 1500,
      "isAvailable": true,
      "note": "note",
      "guestName": "guestName"
    }
  ],
  "couponCode": "couponCode",
  "quote": {
    "subtotalMinor": 1500,
    "discountMinor": 1500,
    "deliveryFeeMinor": 1500,
    "serviceChargeMinor": 1500,
    "taxMinor": 1500,
    "taxIncludedMinor": 1500,
    "tipMinor": 1500,
    "totalMinor": 1500,
    "currency": "USD"
  },
  "guestToken": "guestToken"
}
```

## POST /delivery/quote

Check a location and get fee and time.

Request:

```json
{
  "latitude": 34.4367,
  "longitude": 35.8497
}
```

Response:

```json
{
  "branchId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
  "feeMinor": 1500,
  "minOrderMinor": 1500,
  "etaMinMinutes": 1,
  "etaMaxMinutes": 1
}
```

## POST /orders

Place an order from my cart.

Request:

```json
{
  "cartVersion": 1,
  "expectedTotalMinor": 1500,
  "paymentMethod": "CASH_ON_DELIVERY",
  "addressId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
  "address": {
    "label": "label",
    "line1": "line1",
    "line2": "line2",
    "area": "area",
    "city": "city",
    "countryCode": "LB",
    "latitude": 34.4367,
    "longitude": 35.8497,
    "instructions": "instructions",
    "isDefault": true
  },
  "deliveryNote": "deliveryNote",
  "scheduledFor": "2026-12-29T18:30:00.000Z",
  "contact": {
    "name": "Funghi",
    "phone": "+96170000000",
    "email": "lina@example.com"
  },
  "guestTicket": "guestTicket"
}
```

Response:

```json
{
  "order": {
    "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
    "orderNumber": "434",
    "status": "PENDING",
    "fulfilment": "DELIVERY",
    "items": [
      {
        "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
        "productName": "productName",
        "variantName": "variantName",
        "choices": [
          "choices"
        ],
        "quantity": 1,
        "unitPriceMinor": 1500,
        "lineTotalMinor": 1500,
        "guestName": "guestName",
        "kitchenStage": "QUEUED"
      }
    ],
    "totals": {
      "subtotalMinor": 1500,
      "discountMinor": 1500,
      "deliveryFeeMinor": 1500,
      "serviceChargeMinor": 1500,
      "taxMinor": 1500,
      "taxIncludedMinor": 1500,
      "tipMinor": 1500,
      "totalMinor": 1500,
      "currency": "USD"
    },
    "tracking": {
      "stage": "QUEUED",
      "stageStartedAt": "2026-12-29T18:30:00.000Z",
      "stageExpectedSec": 1,
      "etaAt": "2026-12-29T18:30:00.000Z",
      "rider": {
        "name": "Funghi",
        "phoneProxy": "phoneProxy",
        "latitude": 34.4367,
        "longitude": 35.8497,
        "locatedAt": "2026-12-29T18:30:00.000Z"
      },
      "handoverCode": "4821"
    },
    "timeline": [
      {
        "status": "PENDING",
        "at": "2026-12-29T18:30:00.000Z"
      }
    ],
    "canCancel": true,
    "createdAt": "2026-12-29T18:30:00.000Z"
  },
  "payment": {
    "paymentId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
    "status": "PENDING",
    "redirectUrl": "https://cdn.example.com/x"
  },
  "trackingToken": "trackingToken"
}
```

## POST /tables/{qrToken}/join

Scan a table QR code and join.

Request:

```json
{
  "displayName": "Lina",
  "joinCode": "4821"
}
```

Response:

```json
{
  "guestToken": "guestToken",
  "session": {
    "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
    "tableNumber": "7",
    "status": "OPEN",
    "joinCode": "4821",
    "approved": true,
    "guests": [
      {
        "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
        "displayName": "Lina",
        "colorIndex": 1,
        "isMe": true
      }
    ],
    "cart": {
      "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
      "version": 1,
      "branchId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
      "fulfilment": "DELIVERY",
      "items": [
        {
          "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
          "productId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
          "variantId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
          "name": "Funghi",
          "variantName": "variantName",
          "choices": [
            {
              "optionId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
              "name": "Funghi",
              "portion": "WHOLE",
              "intensity": "LIGHT",
              "quantity": 1,
              "priceDeltaMinor": 1500
            }
          ],
          "quantity": 1,
          "unitPriceMinor": 1500,
          "lineTotalMinor": 1500,
          "isAvailable": true,
          "note": "note",
          "guestName": "guestName"
        }
      ],
      "couponCode": "couponCode",
      "quote": {
        "subtotalMinor": 1500,
        "discountMinor": 1500,
        "deliveryFeeMinor": 1500,
        "serviceChargeMinor": 1500,
        "taxMinor": 1500,
        "taxIncludedMinor": 1500,
        "tipMinor": 1500,
        "totalMinor": 1500,
        "currency": "USD"
      },
      "guestToken": "guestToken"
    },
    "rounds": [
      {
        "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
        "orderNumber": "434",
        "status": "PENDING",
        "fulfilment": "DELIVERY",
        "items": [
          {
            "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
            "productName": "productName",
            "variantName": "variantName",
            "choices": [
              "choices"
            ],
            "quantity": 1,
            "unitPriceMinor": 1500,
            "lineTotalMinor": 1500,
            "guestName": "guestName",
            "kitchenStage": "QUEUED"
          }
        ],
        "totals": {
          "subtotalMinor": 1500,
          "discountMinor": 1500,
          "deliveryFeeMinor": 1500,
          "serviceChargeMinor": 1500,
          "taxMinor": 1500,
          "taxIncludedMinor": 1500,
          "tipMinor": 1500,
          "totalMinor": 1500,
          "currency": "USD"
        },
        "tracking": {
          "stage": "QUEUED",
          "stageStartedAt": "2026-12-29T18:30:00.000Z",
          "stageExpectedSec": 1,
          "etaAt": "2026-12-29T18:30:00.000Z",
          "rider": {
            "name": "Funghi",
            "phoneProxy": "phoneProxy",
            "latitude": 34.4367,
            "longitude": 35.8497,
            "locatedAt": "2026-12-29T18:30:00.000Z"
          },
          "handoverCode": "4821"
        },
        "timeline": [
          {
            "status": "PENDING",
            "at": "2026-12-29T18:30:00.000Z"
          }
        ],
        "canCancel": true,
        "createdAt": "2026-12-29T18:30:00.000Z"
      }
    ],
    "bill": {
      "currency": "USD",
      "items": [
        {
          "orderItemId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
          "name": "Funghi",
          "guestName": "guestName",
          "lineTotalMinor": 1500,
          "coveredMinor": 1500
        }
      ],
      "totals": {
        "subtotalMinor": 1500,
        "discountMinor": 1500,
        "deliveryFeeMinor": 1500,
        "serviceChargeMinor": 1500,
        "taxMinor": 1500,
        "taxIncludedMinor": 1500,
        "tipMinor": 1500,
        "totalMinor": 1500,
        "currency": "USD"
      },
      "adjustmentsMinor": 1500,
      "paidMinor": 1500,
      "remainingMinor": 1500,
      "shares": [
        {
          "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
          "label": "label",
          "mode": "FULL",
          "status": "DRAFT",
          "amountMinor": 1500,
          "tipMinor": 1500,
          "items": [
            {
              "orderItemId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
              "allocatedMinor": 1500
            }
          ]
        }
      ]
    }
  }
}
```

## POST /table-session/rounds

Send the whole basket to the kitchen as one table order.

Request:

```json
{
  "cartVersion": 1
}
```

Response:

```json
{
  "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
  "orderNumber": "434",
  "status": "PENDING",
  "fulfilment": "DELIVERY",
  "items": [
    {
      "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
      "productName": "productName",
      "variantName": "variantName",
      "choices": [
        "choices"
      ],
      "quantity": 1,
      "unitPriceMinor": 1500,
      "lineTotalMinor": 1500,
      "guestName": "guestName",
      "kitchenStage": "QUEUED"
    }
  ],
  "totals": {
    "subtotalMinor": 1500,
    "discountMinor": 1500,
    "deliveryFeeMinor": 1500,
    "serviceChargeMinor": 1500,
    "taxMinor": 1500,
    "taxIncludedMinor": 1500,
    "tipMinor": 1500,
    "totalMinor": 1500,
    "currency": "USD"
  },
  "tracking": {
    "stage": "QUEUED",
    "stageStartedAt": "2026-12-29T18:30:00.000Z",
    "stageExpectedSec": 1,
    "etaAt": "2026-12-29T18:30:00.000Z",
    "rider": {
      "name": "Funghi",
      "phoneProxy": "phoneProxy",
      "latitude": 34.4367,
      "longitude": 35.8497,
      "locatedAt": "2026-12-29T18:30:00.000Z"
    },
    "handoverCode": "4821"
  },
  "timeline": [
    {
      "status": "PENDING",
      "at": "2026-12-29T18:30:00.000Z"
    }
  ],
  "canCancel": true,
  "createdAt": "2026-12-29T18:30:00.000Z"
}
```

## POST /table-session/shares

Choose what I pay: everything, my items, equal part or an amount.

Request:

```json
{
  "mode": "FULL",
  "orderItems": [
    {
      "orderItemId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
      "splitWith": 1
    }
  ],
  "people": 2,
  "amountMinor": 1500,
  "guestId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01"
}
```

Response:

```json
{
  "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
  "label": "label",
  "mode": "FULL",
  "status": "DRAFT",
  "amountMinor": 1500,
  "tipMinor": 1500,
  "items": [
    {
      "orderItemId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
      "allocatedMinor": 1500
    }
  ]
}
```

## POST /table-session/shares/{id}/pay

Pay by Whish or card, or ask for cash.

Request:

```json
{
  "method": "WHISH",
  "tipMinor": 1500
}
```

Response:

```json
{
  "paymentId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
  "status": "PENDING",
  "redirectUrl": "https://cdn.example.com/x"
}
```

## POST /staff/orders/{id}/accept

Accept.

Request:

```json
{
  "prepMinutes": 1
}
```

Response:

```json
{
  "order": {
    "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
    "orderNumber": "434",
    "status": "PENDING",
    "fulfilment": "DELIVERY",
    "items": [
      {
        "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
        "productName": "productName",
        "variantName": "variantName",
        "choices": [
          "choices"
        ],
        "quantity": 1,
        "unitPriceMinor": 1500,
        "lineTotalMinor": 1500,
        "guestName": "guestName",
        "kitchenStage": "QUEUED"
      }
    ],
    "totals": {
      "subtotalMinor": 1500,
      "discountMinor": 1500,
      "deliveryFeeMinor": 1500,
      "serviceChargeMinor": 1500,
      "taxMinor": 1500,
      "taxIncludedMinor": 1500,
      "tipMinor": 1500,
      "totalMinor": 1500,
      "currency": "USD"
    },
    "tracking": {
      "stage": "QUEUED",
      "stageStartedAt": "2026-12-29T18:30:00.000Z",
      "stageExpectedSec": 1,
      "etaAt": "2026-12-29T18:30:00.000Z",
      "rider": {
        "name": "Funghi",
        "phoneProxy": "phoneProxy",
        "latitude": 34.4367,
        "longitude": 35.8497,
        "locatedAt": "2026-12-29T18:30:00.000Z"
      },
      "handoverCode": "4821"
    },
    "timeline": [
      {
        "status": "PENDING",
        "at": "2026-12-29T18:30:00.000Z"
      }
    ],
    "canCancel": true,
    "createdAt": "2026-12-29T18:30:00.000Z"
  },
  "source": "APP",
  "tableNumber": "7",
  "contactName": "contactName",
  "contactPhone": "contactPhone",
  "deliveryAddress": {},
  "payments": [
    {
      "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
      "status": "PENDING",
      "method": "CASH_ON_DELIVERY",
      "amountMinor": 1500,
      "currency": "USD"
    }
  ],
  "version": 1,
  "history": [
    {
      "toStatus": "PENDING",
      "actor": "actor",
      "reason": "reason",
      "at": "2026-12-29T18:30:00.000Z"
    }
  ]
}
```

## POST /staff/kitchen/items/{id}/stage

Move a dish: oven, slice, pack, ready.

Request:

```json
{
  "stage": "QUEUED"
}
```

Response:

```json
{
  "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
  "orderNumber": "434",
  "tableNumber": "7",
  "fulfilment": "DELIVERY",
  "name": "Funghi",
  "variantName": "variantName",
  "choices": [
    {
      "name": "Funghi",
      "portion": "WHOLE",
      "intensity": "LIGHT",
      "isRemoval": true
    }
  ],
  "note": "note",
  "quantity": 1,
  "stage": "QUEUED",
  "stageChangedAt": "2026-12-29T18:30:00.000Z",
  "dueAt": "2026-12-29T18:30:00.000Z",
  "allergens": [
    "allergens"
  ]
}
```

## POST /staff/payments/cash

Take cash for an order or a share.

Request:

```json
{
  "orderId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
  "billShareId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
  "tendered": [
    {
      "currency": "USD",
      "amountMinor": 1500
    }
  ],
  "changeCurrency": "changeCurrency",
  "tipMinor": 1500
}
```

Response:

```json
{
  "payment": {
    "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
    "status": "PENDING",
    "method": "CASH_ON_DELIVERY",
    "amountMinor": 1500,
    "currency": "USD"
  },
  "change": [
    {
      "currency": "USD",
      "amountMinor": 1500
    }
  ]
}
```

## PUT /staff/people/{id}/access

Set roles and personal exceptions.

Request:

```json
{
  "roles": [
    {
      "roleId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
      "branchId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01"
    }
  ],
  "overrides": [
    {
      "permission": "permission",
      "effect": "ALLOW",
      "expiresAt": "2026-12-29T18:30:00.000Z"
    }
  ]
}
```

Response:

```json
{
  "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
  "fullName": "Lina Haddad",
  "email": "email",
  "jobTitle": "jobTitle",
  "status": "ACTIVE",
  "roles": [
    {
      "roleId": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
      "name": "Funghi",
      "branchId": "branchId"
    }
  ],
  "overrides": [
    {
      "permission": "permission",
      "effect": "ALLOW",
      "expiresAt": "2026-12-29T18:30:00.000Z"
    }
  ]
}
```

## POST /staff/roles

Create a role.

Request:

```json
{
  "name": "Funghi",
  "homeScreen": "ADMIN",
  "permissions": [
    "permissions"
  ]
}
```

Response:

```json
{
  "id": "019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01",
  "key": "key",
  "name": "Funghi",
  "isSystem": true,
  "homeScreen": "ADMIN",
  "permissions": [
    "permissions"
  ],
  "memberCount": 1
}
```
