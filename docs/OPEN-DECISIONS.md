# Open decisions

Only you can answer these. Write the answer in the last column. Claude Code reads this file first.

## Now, before Phase 1
| # | Question | Our suggestion | Your answer |
|---|---|---|---|
| 1 | Is this for a real restaurant, or a portfolio project? | If portfolio: use fake payments, skip phases 16 and 19 | |
- it is just a portfolio project so i do not have real whish payment
| 2 | Name and logo? "forno" belongs to the video's creator | Own name; "Pizzeria" until then | |
- name: Habibizza 
logo : Habibizza Mascot Logo.png
Habibizza Lebanese Pizza Brand Board.png

| 3 | Which country and main currency? **Cannot change after the first order** | Lebanon, USD, cash also in LBP | |
- lebanon mainly, could be some other country later, main currencies now are usd and lbp, but if we put more countries we might have their own currencies
| 4 | Halal kitchen? | Yes. Leave out pork and alcohol | |
- not really, if there are some reciepies that includes pork or alcohol let it but i need a mark for all HALAL food and to make it very clear for non halal types and what they contains
| 5 | Who makes the pizza pictures in layers? | 5 pizzas first, photographed or drawn | |
u have to make everything idk , they should not be photos

## Before Phase 11 and 12 (ask early, it can take weeks)
| # | Question | Our suggestion | Your answer |
|---|---|---|---|
| 6 | Tax rate, and is it inside the prices? | Ask the accountant | |
give the 2 options as settings in dashboard
| 7 | Whish merchant account and official API document? | Ask Whish now. It can take time | |
i have the documentation somewhere in my downloads or desktop folder, for now make it simulate a whish api but let the integration be ready to switch in dashboard setting from simulation to demo api or real api 
| 8 | Card payments? | Not at first. Later through a local gateway | |
yes not at first for now but the owner could put for example whish QR code for payment if they scan it they pay without the integration of whish
| 9 | SMS or WhatsApp for codes? | WhatsApp first, SMS as backup | |
i do not have its api, i want something free, we could use email for first option and if we have a free option related to phone numbers it is good

## At your design review, Phase 6
| # | Question | Our suggestion | Your answer |
|---|---|---|---|
| 10 | Waiter approves the first round at a table? | Yes | |
| 11 | Service charge at tables? | 0 % | |
| 12 | Do customers pay before the kitchen starts, at the table? | No, at the end | | at the end bcz they can order multiple times at the same table and someone can join them later like a late friend or something
| 13 | Kitchen printer or screen? | Screen; printer later | | do not print until the end when they need to pay 
| 14 | Map provider? | Compare prices first | |
| 15 | Own riders? | Yes | |

## Before launch
| # | Question | Our suggestion | Your answer |
|---|---|---|---|
| 16 | Hosting and region? | One server plus managed database, Frankfurt or Gulf | |
| 17 | How long to keep invoices? | Ask the accountant | |
| 18 | Terms and privacy text? | Ask a lawyer | |

If a question has no answer, Claude Code uses the suggestion, says so, and keeps it easy to change. Questions 3, 7 and 17 are the exceptions: it must ask.

remember this is a portfolio app so i want everything free for now including hosting and so on 