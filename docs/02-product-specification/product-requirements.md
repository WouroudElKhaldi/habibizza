# Product requirements

## What we build
One pizza restaurant, one system: people order at home, at the counter or at the table, and the whole team works from the same live orders.

| Part | For | Runs on |
|---|---|---|
| Customer app | Online orders, tracking, table orders | Flutter, iOS and Android |
| Table page | Guests who scan the QR code | Phone browser |
| Dashboard | Owner, manager, cashier, waiter, chef, order desk, rider | Browser: tablet, PC, phone |
| API | Everything above | Server |

## Goals
| Goal | Measure |
|---|---|
| Ordering is easy | New customer under 60 s from menu to placed order (median, 8 testers); returning in 3 taps |
| Tables move faster | Payment under 90 s from "Pay" to paid |
| Kitchen makes no mistakes | Wrong dishes under 1 % of tickets |
| Nobody calls to ask "where is my order" | Under 3 % of orders |
| Money is right | Zero double charges, zero double orders |

## In launch
All "Must" items in [functional requirements](functional-requirements.md).

## Optional later, not in the prompts
Loyalty points, group order from different homes, automatic rider dispatch, ingredient stock by weight, several restaurants, voice notes with addresses, fiscal printer integration.

## Assumptions
| Assumption | If wrong |
|---|---|
| One restaurant, one or more branches | Several brands need a tenant column on most tables |
| Prices in USD, cash also in LBP | Other currency: change settings before the first order. It cannot change after |
| Own riders | An outside delivery company needs another adapter |
| Browser dashboard is enough for the till | A cash drawer that opens by itself needs a small local print helper |
| Restaurant has internet and a backup phone line | Offline ordering is a much larger project |

Business questions still open: [OPEN-DECISIONS](../OPEN-DECISIONS.md).
