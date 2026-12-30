# Shapes: before and after

Taken on 30 December 2026, the same way for both: 1280x720, up to 10 places in
each world in 6 directions, after the plainer versions of the shapes had been
made. Counts are exact. The computer was in use, so no frame rates are given.
The first table of the audit was taken without waiting for those versions, which
is why its numbers differ a little.

Thousand triangles in a frame, median and 95th percentile, and draws (median).

| World | Tier | Before | After | Fewer | Draws before | Draws after |
| --- | --- | --- | --- | --- | --- | --- |
| Library | High | 1133 / 1840 | 456 / 961 | 60% | 208 | 238 |
| Ice | High | 698 / 1197 | 466 / 817 | 33% | 187 | 188 |
| Station | High | 491 / 884 | 298 / 586 | 39% | 222 | 213 |
| Sea | High | 605 / 1198 | 409 / 693 | 32% | 169 | 178 |
| Gallery | High | 529 / 816 | 394 / 571 | 26% | 186 | 185 |
| Signal | High | 461 / 668 | 370 / 481 | 20% | 195 | 186 |
| Colombo | High | 1176 / 2190 | 997 / 1715 | 15% | 279 | 293 |
| Library | Lite | 784 / 1086 | 341 / 575 | 57% | 148 | 164 |
| Ice | Lite | 423 / 688 | 239 / 351 | 43% | 149 | 101 |
| Station | Lite | 282 / 560 | 195 / 363 | 31% | 135 | 138 |
| Sea | Lite | 424 / 604 | 233 / 330 | 45% | 111 | 115 |
| Gallery | Lite | 332 / 571 | 249 / 376 | 25% | 132 | 144 |
| Signal | Lite | 344 / 538 | 277 / 407 | 19% | 145 | 125 |
| Colombo | Lite | 704 / 1109 | 572 / 798 | 19% | 191 | 213 |

Draws stay about the same: what was cut into patches adds a few, what is out of
sight takes a few away.

## What was changed, and why nobody can see it

| What | How it is drawn now | Why it looks the same |
| --- | --- | --- |
| Letters, rocks, dunes, houses, the 3D logo | Plainer versions far away, in up to four steps | A step is used only while it is less than one pixel off |
| Scenery joined into one shape | Cut into patches, so what is behind the visitor is left out | The same triangles |
| 23,060 books | In runs along the shelves, only the sides that face the visitor | Nobody can touch them, and the sides left out face away |
| Oceans, sea of clouds, ice range | In patches; the range also gets plainer versions | The same shape and the same waves |
| People and animals | Plainer when far away, with two and a half times the usual margin because they bend | Less than one pixel off |
| Shadows | Thrown by a version at most 1.2 cm off | A point of the shadow map is wider than that |
| Leaves and grass far away | Plainer blades | Less than one pixel off |

Nothing was removed, turned into a picture or made less sharp. Every shape is
still there in full and is drawn in full from close by.

## How it was checked

- 21 pictures in each world, before and after, High and Lite, with everything
  still standing. What differs is what moves by itself: buses, dolphins, sails,
  the staircases, the northern lights.
- The project's own tests in all seven worlds, High and Lite.
- Walking and riding every ramp and rail: 2,376 runs, nobody got stuck.
- Every shader of the light version builds.

Not tried on a phone, a Mac or an old laptop, because none was at hand.
