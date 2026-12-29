# Animation specifications

26 animations. Times are in milliseconds, ±33. "Response" and "damping" are the two numbers of a spring; [motion system](../03-design-system/motion-system.md) turns them into Flutter values. Frame sheets for each ID are in the [image index](image-index.md).

**Interruption, reverse and repeat behaviour cannot be seen in a video.** Those rows are our own decisions **[P]**.

| ID | Animation | Total | Evidence |
|---|---|---|---|
| [A01](#a01) | App opens from its icon | 400 | Verified |
| [A02](#a02) | Wordmark and dough appear | wordmark 130, dough 330 | Verified |
| [A03](#a03) | Sauce spreads | 400 to 600 | Verified |
| [A04](#a04) | Cheese falls | 400 | Verified |
| [A05](#a05) | Toppings fly in | 300 each | Verified |
| [A06](#a06) | Pizza bakes | 300 | Verified |
| [A07](#a07) | Splash becomes the menu | 600 | Verified |
| [A08](#a08) | Swipe to another pizza | 400 | Verified |
| [A09](#a09) | Price rolls | 200 | Verified |
| [A10](#a10) | Size changes | pill 170; pizza 300 | Verified |
| [A11](#a11) | Extra lands on the pizza | 250 total | Verified |
| [A12](#a12) | Press feedback | 100 | Inferred |
| [A13](#a13) | Order sheet opens, pizza flies in | 600 | Verified |
| [A14](#a14) | Payment sheet opens | 500 | Verified |
| [A15](#a15) | Approval | 450 | Verified |
| [A16](#a16) | Night curtain | 350 | Verified |
| [A17](#a17) | Ticket prints | 1,650 | Verified |
| [A18](#a18) | Tear off | falls in 400 | Verified |
| [A19](#a19) | Oven lights up | 400 | Verified |
| [A20](#a20) | Baking | real time | Verified |
| [A21](#a21) | Cutting | 400 per cut, 480 apart | Verified |
| [A22](#a22) | Box closes | fade 100, lid 200 | Verified |
| [A23](#a23) | Box moves up | 350 | Verified |
| [A24](#a24) | Route | 2,300 in the video | Verified |
| [A25](#a25) | Pin becomes seal | 550 | Verified |
| [A26](#a26) | Tick and confetti | confetti 1,400 | Verified |

## Measured springs

| Movement | Response | Damping | Average error |
|---|---|---|---|
| Order sheet (A13) | 0.49 s | 0.92 | 0.7 px |
| Payment sheet (A14) | 0.44 s | 0.96 | 0.6 px |
| Pizza size while docking (A07) | 0.61 s | 0.94 | 0.4 px |
| Box size (A23) | 0.31 s | 0.96 | 3.5 px |
| Dark page (A16) | 0.30 s | 0.99 | 14 px, treat as approximate |

Nothing in the video bounces much. Damping stays above 0.9. That is why it feels heavy and expensive, not playful.

### A01
**App opens from its icon** (verified)

| | |
|---|---|
| Trigger | Tap the icon |
| Start | Cream rounded card grows from the icon position |
| End | Full screen |
| What moves | size, position, corner radius |
| Duration | 400 |
| Easing | fast out, long settle; 90 % done after 200 ms |
| Delay | 0 |
| Direction | from top-left |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

System behaviour. In Flutter only match the native splash colour to the cream background.

### A02
**Wordmark and dough appear** (verified)

| | |
|---|---|
| Trigger | After A01 |
| Start | Wordmark invisible; dough scale 0.3, turned about −250° |
| End | Wordmark solid; dough 294 wide, 0° |
| What moves | opacity, scale, rotation |
| Duration | wordmark 130, dough 330 |
| Easing | spring, no visible bounce |
| Delay | dough starts with the wordmark |
| Direction | spins while growing |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

The rotation start and 0.3 scale are partly readable in the on-screen code. Rotation itself is hard to see on plain dough.

### A03
**Sauce spreads** (verified)

| | |
|---|---|
| Trigger | Dough landed |
| Start | Red dot, 13 wide, in the centre |
| End | Sauce covers all but the rim |
| What moves | radius of a round reveal mask |
| Duration | 400 to 600 |
| Easing | ease out |
| Delay | 100 after dough |
| Direction | centre outwards |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

Code beside the phone shows a 0.6 s tween.

### A04
**Cheese falls** (verified)

| | |
|---|---|
| Trigger | Sauce about 60 % spread |
| Start | Few shreds in the middle |
| End | Even cover |
| What moves | reveal of many shreds, centre first |
| Duration | 400 |
| Easing | linear stagger |
| Delay | overlaps A03 |
| Direction | centre outwards |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

### A05
**Toppings fly in** (verified)

| | |
|---|---|
| Trigger | t ≈ 0.84 s after the build starts |
| Start | Pieces outside the phone, 1.4 times larger, with long shadow |
| End | 14 pieces at fixed places |
| What moves | position, scale, shadow distance |
| Duration | 300 each |
| Easing | ease out |
| Delay | ≤ 24 per piece |
| Direction | from both sides |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

The shadow gets shorter as a piece lands. That is what makes it feel physical. Ingredient word darkens at the same time.

### A06
**Pizza bakes** (verified)

| | |
|---|---|
| Trigger | All toppings landed |
| Start | Raw art |
| End | Baked art |
| What moves | cross-fade of two aligned pictures |
| Duration | 300 |
| Easing | ease in out |
| Delay | 100 |
| Direction | none |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

Raw and baked images must line up exactly.

### A07
**Splash becomes the menu** (verified)

| | |
|---|---|
| Trigger | Overlaps the end of A06 |
| Start | Pizza 272 wide at top y 268; wordmark 188 wide, centred |
| End | Pizza 221 wide at top y 150; wordmark 62 wide, top-left |
| What moves | size, position |
| Duration | 600 |
| Easing | measured spring: response 0.61, damping 0.94 |
| Delay | 0 |
| Direction | up; wordmark up and left |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

Order: pizza and wordmark, then card fades in (+230 ms), filters (+430), tab bar (+430, unblurs). One movement, not a page change.

### A08
**Swipe to another pizza** (verified)

| | |
|---|---|
| Trigger | Drag the hero |
| Start | Old pizza, 0° |
| End | New pizza, 0° |
| What moves | rotation, cross-fade, slight shrink to about 0.97 |
| Duration | 400 |
| Easing | follows the finger, then ease out |
| Delay | 0 |
| Direction | pizza turns like a wheel in place; text slides left |
| If interrupted [P] | The finger takes over from the current angle |
| Reverse [P] | Swipe back: same motion, mirrored |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

The pizza does **not** slide sideways. Title and chips slide left and fade while dragging, new text comes in from the right. Card, sizes and extras stay still. Badge and dots change half-way.

### A09
**Price rolls** (verified)

| | |
|---|---|
| Trigger | Any price change |
| Start | $15.00 |
| End | $16.00 |
| What moves | each changed digit moves and blurs |
| Duration | 200 |
| Easing | ease out |
| Delay | 0 |
| Direction | vertical |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Same motion, other way |
| Repeated quickly [P] | Rolls straight to the newest price, no queue |
| Reduced motion [P] | 150 ms cross-fade |

Only the digits that differ move. Both prices roll together.

### A10
**Size changes** (verified)

| | |
|---|---|
| Trigger | Tap S, M or L |
| Start | White pill on M; pizza 224 |
| End | White pill on L; pizza 250 |
| What moves | pill x, pizza scale |
| Duration | pill 170; pizza 300 |
| Easing | ease out; spring with tiny overshoot |
| Delay | 0 |
| Direction | horizontal |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Same motion to the smaller size |
| Repeated quickly [P] | Last tap wins |
| Reduced motion [P] | 150 ms cross-fade |

Pizza really grows. The scale of L to M is 1.12.

### A11
**Extra lands on the pizza** (verified)

| | |
|---|---|
| Trigger | Tap an extra |
| Start | Leaves above the pizza, large and blurred |
| End | 5 leaves on the pizza |
| What moves | position, scale, blur |
| Duration | 250 total |
| Easing | ease out |
| Delay | about 33 per leaf |
| Direction | falls onto the pizza, centre first |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Leaves lift, fade and shrink in 160 ms |
| Repeated quickly [P] | Each extra has its own drop; at most 3 at a time |
| Reduced motion [P] | 150 ms cross-fade |

Button turns white with a dark tick. "Tap to add" becomes "1 added · +$1".

### A12
**Press feedback** (inferred)

| | |
|---|---|
| Trigger | Finger down |
| Start | Scale 1 |
| End | Scale about 0.97, slightly darker |
| What moves | scale, tint |
| Duration | 100 |
| Easing | ease out |
| Delay | 0 |
| Direction | none |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Same motion, other way |
| Repeated quickly [P] | Every tap answers |
| Reduced motion [P] | 150 ms cross-fade |

Seen only on "Add to order" at 10.67 s. We use it on every button.

### A13
**Order sheet opens, pizza flies in** (verified)

| | |
|---|---|
| Trigger | Tap "Add to order" |
| Start | Sheet below the screen; pizza 250 wide on the menu |
| End | Sheet top at y 313; pizza 84 wide in the line |
| What moves | sheet y; pizza size and position along a curve; dimming |
| Duration | 600 |
| Easing | measured spring: response 0.49, damping 0.92 |
| Delay | 0 |
| Direction | sheet up; pizza down and left |
| If interrupted [P] | A drag takes over the sheet with its current speed; the pizza jumps into the line |
| Reverse [P] | Sheet drops in 300 ms; pizza flies back |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

The pizza lands inside a moving sheet, so its target moves. A soft placeholder waits in the line until it lands.

### A14
**Payment sheet opens** (verified)

| | |
|---|---|
| Trigger | Tap pay |
| Start | Below the screen |
| End | Top at y 408 |
| What moves | y; extra dimming; side hint slides in |
| Duration | 500 |
| Easing | measured spring: response 0.44, damping 0.96 |
| Delay | 0 |
| Direction | up |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

System sheet. Not ours to build.

### A15
**Approval** (verified)

| | |
|---|---|
| Trigger | Approved |
| Start | Face icon |
| End | Blue ring, then tick |
| What moves | cross-fade, ring sweep, tick draw |
| Duration | 450 |
| Easing | ease out |
| Delay | 0 |
| Direction | clockwise |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

We use the same ring-to-tick on our own "payment confirmed" state.

### A16
**Night curtain** (verified)

| | |
|---|---|
| Trigger | Payment sheet closed |
| Start | Dark page below the screen |
| End | Dark page covers all |
| What moves | y |
| Duration | 350 |
| Easing | fast spring, no bounce: response about 0.30 |
| Delay | sheet leaves first, 200 |
| Direction | up |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

Light menu to dark kitchen. Fit is rough (±14 px).

### A17
**Ticket prints** (verified)

| | |
|---|---|
| Trigger | Printer visible |
| Start | No paper |
| End | Paper 397 long |
| What moves | height in small steps |
| Duration | 1,650 |
| Easing | stepped: about 16 px every 67 ms |
| Delay | 300 |
| Direction | down |
| If interrupted [P] | A tap finishes printing at once |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | Full ticket fades in |

Steps, not smooth. The bottom of the ticket comes out first. Add a light tick vibration per step.

### A18
**Tear off** (verified)

| | |
|---|---|
| Trigger | Drag down |
| Start | Paper straight |
| End | Paper loose, turned about 5°, falls away |
| What moves | y with resistance, rotation; then free fall |
| Duration | falls in 400 |
| Easing | finger with resistance, then gravity |
| Delay | 0 |
| Direction | down; pivots at top-left |
| If interrupted [P] | Released before tearing: paper springs back in 250 ms |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | A "Continue" button replaces the pull |

Zigzag top edge appears when it tears at about 15 px of travel. Printer fades. The oven appears behind the falling paper.

### A19
**Oven lights up** (verified)

| | |
|---|---|
| Trigger | Ticket falling |
| Start | Black |
| End | Glow, tracker, pizza, tick ring, timer |
| What moves | opacity; title cross-fades with blur |
| Duration | 400 |
| Easing | ease out |
| Delay | pizza, then ring, then timer |
| Direction | none |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

### A20
**Baking** (verified)

| | |
|---|---|
| Trigger | In the oven |
| Start | Raw pizza, dim ticks |
| End | Baked pizza, all ticks orange |
| What moves | raw to baked blend, tick fill, countdown, two turns, glow flicker |
| Duration | real time |
| Easing | linear; each turn about 300 ease in out |
| Delay | turns at about 1/4 and 2/3 |
| Direction | clockwise |
| If interrupted [P] | New server status jumps to that stage with a 300 ms blend |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

The pizza is turned in quick steps, as a pizza maker does. The tracker line fills to the next step at the same time.

### A21
**Cutting** (verified)

| | |
|---|---|
| Trigger | Stage becomes Slice |
| Start | Whole |
| End | Ten slices |
| What moves | cutter position; cut line grows behind it; counter blurs |
| Duration | 400 per cut, 480 apart |
| Easing | ease in out |
| Delay | 0 |
| Direction | each cut 36° further |
| If interrupted [P] | New server status finishes the current cut, then moves on |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | Slices appear, no cutter |

Five cuts.

### A22
**Box closes** (verified)

| | |
|---|---|
| Trigger | Slicing done |
| Start | Pizza on dark |
| End | Closed box with stamp |
| What moves | box fade 100; lid turns about its back edge with perspective |
| Duration | fade 100, lid 200 |
| Easing | ease out |
| Delay | lid waits 130 |
| Direction | lid falls towards the viewer |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

Tick ring and glow fade as the box appears.

### A23
**Box moves up** (verified)

| | |
|---|---|
| Trigger | Stage becomes Ride |
| Start | Box 262 wide, centred |
| End | Box 162 wide under the tracker |
| What moves | size, y |
| Duration | 350 |
| Easing | measured spring: response 0.31, damping 0.96 |
| Delay | title first |
| Direction | up |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

Cards fade in from +200 ms, top to bottom.

### A24
**Route** (verified)

| | |
|---|---|
| Trigger | On its way |
| Start | Scooter at the start |
| End | Scooter at the house |
| What moves | distance along a curve; line drawn behind; minutes roll |
| Duration | 2,300 in the video |
| Easing | cubic (0.37, 0.09, 0.20, 1.0) |
| Delay | 300 |
| Direction | left to right |
| If interrupted [P] | New position: move there over 1 s |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

In our app the real rider position drives this.

### A25
**Pin becomes seal** (verified)

| | |
|---|---|
| Trigger | Arrived |
| Start | Orange scooter pin |
| End | Green scalloped seal on the box |
| What moves | position along an arc, size, colour orange → yellow → green, outline round → scalloped |
| Duration | 550 |
| Easing | ease out, small drop at the end |
| Delay | cards fade 100 |
| Direction | up and over, then down onto the box |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | 150 ms cross-fade |

The best detail in the video. The box grows to 248 and moves to the centre at the same time.

### A26
**Tick and confetti** (verified)

| | |
|---|---|
| Trigger | Seal landed |
| Start | Plain seal |
| End | Tick, title, paper bits |
| What moves | tick path draw 150; title unblurs; about 50 bits with gravity |
| Duration | confetti 1,400 |
| Easing | physics |
| Delay | 0 |
| Direction | out from the box, then down |
| If interrupted [P] | Continues from the current value to the new target. Never restarts from zero |
| Reverse [P] | Not used |
| Repeated quickly [P] | Ignored while running |
| Reduced motion [P] | No confetti |

Runs once.
