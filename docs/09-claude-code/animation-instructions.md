# Animation instructions

Read: [animation specifications](../01-reference-analysis/animation-specifications.md), [motion system](../03-design-system/motion-system.md). Look at the frame sheet of an animation before writing it.

## Method for each animation
1. Write down start, end and what moves, from its table.
2. Build it alone in the motion lab (`/dev/motion`) with a slow-motion slider (1×, 0.25×) and a scrubber.
3. Put it beside the frame sheet at the same timestamps. Position within 4 % of the pizza's width, timing within 50 ms.
4. Interrupt it at 25, 50 and 75 %. Nothing may jump.
5. Reduced motion.
6. Profile on the baseline phone.

## Springs
```dart
SpringDescription springOf({required double response, required double damping}) {
  final stiffness = math.pow(2 * math.pi / response, 2).toDouble();
  return SpringDescription(mass: 1, stiffness: stiffness, damping: 4 * math.pi * damping / response);
}
```
Drive an unbounded `AnimationController` with `animateWith(SpringSimulation(spring, controller.value, target, controller.velocity))`. That keeps the speed when the target changes. (Snippet not compiled here. Test it first.)

## The hard ones
- **A05, A11 toppings:** one `CustomPainter`, `canvas.drawAtlas` for the pieces. Shadow distance follows height, so the piece seems to fall.
- **A07 dock:** splash and menu are one route with one pizza and a 0 to 1 value. Not a `Hero` and not a new page.
- **A08 swipe:** drag distance to angle, about 0.35° per point. Let go beyond 25 % of the width or fast enough: next. Text follows the finger, card stays.
- **A13 fly:** an overlay reads the target's real position every frame, because the sheet moves.
- **A17 print:** `ClipRect` with a stepped height. Text is laid out once.
- **A18 tear:** resistance `y = 60 · (1 − e^(−d/60))`; tears when d passes 48 points or speed 700. Then gravity.
- **A20 bake:** cross-fade of raw and baked picture by progress. Glow is one image with changing opacity.
- **A21 cut:** `clipPath` per cut line, 5 cuts for 10 slices; small pizzas 3 cuts, 6 slices.
- **A22 lid:** `Matrix4` with perspective 0.0012, turning about the top edge; inside and outside are two pictures.
- **A25 seal:** a path with 18 waves; wave height 0 is a circle. Colour goes through yellow, in three steps.

## No Rive or Lottie to begin with
The pizza depends on live choices. Code draws it better than a finished film.
