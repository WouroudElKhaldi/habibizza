# Phone: animated pizza and tracking show: apps/mobile/src/{pizza,motion,tracking}

react-native 0.88.2, reanimated 4.7.1, gesture-handler 3.3, @shopify/react-native-skia 2.14.0. Also runs on web.
Read `0-common.md`, then docs/01-reference-analysis/animation-specifications.md (A02-A08, A11, A15-A26), docs/03-design-system/motion-system.md, docs/09-claude-code/animation-instructions.md. Turn the Flutter advice into Skia and Reanimated. Frame sheets (timing only) are in the blueprint folder: ../01-reference-analysis/animation-frames.

Input: `layersOf(scene)` from @hbz/pizza gives vector layers; the pizza is a circle of radius 100 around 0,0; side LEFT or RIGHT means clip to that half. `packages/pizza/src/svg.ts` shows how to paint them.

Export exactly:
1. `src/pizza/PizzaCanvas.tsx`: `<PizzaCanvas scene size build? bake? cuts? rotation? shadow? />`; build, bake, cuts, rotation are SharedValue<number> (build 0 to 1 covers dough, sauce, cheese, toppings, bake; cuts 0 to 5). Record layers to pictures once per scene, animate only transform, opacity and clip. A topping added to the scene drops in within 250 ms (A11) and lifts off when removed.
2. `src/motion/`: `useSpringValue`, `RollingPrice {text, style}`, `BlurSwitcher`, `Confetti`, `useReducedMotion`, `haptic(kind)` (silent on web).
3. `src/tracking/TrackingScreen.tsx`: `<TrackingScreen order scene lang speed onBack onCancel onTip(minor) onRate(stars, comment) onReorder />`. Night page: ticket prints in steps and tears off by pull (button with reduced motion; continues alone after 6 s), oven with tick ring, countdown and glow, slicing, box with 3D lid and Habibizza stamp, ride with route, rider, tips, then pin becomes seal, tick, confetti, rating. Pickup ends in "Ready to collect"; dine-in uses a plate. Finished screens for PENDING, REJECTED, CANCELLED, REFUNDED, PAYMENT_FAILED. "Back to menu" always.
4. `src/tracking/timeline.ts`: pure, order + now to stage, progress, late. Opened late: no replay. Late: stops at 95 %. Early: rest in 400 ms. Vitest tests beside it.
5. `src/tracking/Lab.tsx`: every animation alone, 1x and 0.25x. The lead mounts it at /dev/motion.

Fonts registered by the lead: Jakarta-400, -500, -700, -800, PlexArabic-400, -700, Mono-400, -700. Pictures: apps/mobile/assets/mascot.png, wordmark.png, wordmark-light.png. Icons are drawn as Skia paths, no emoji. Everything interruptible and cleaned up on unmount. The order's real stage drives the show.

Done when: your folders typecheck, timeline tests pass, and you have seen it run on web once the lead says the app boots.
