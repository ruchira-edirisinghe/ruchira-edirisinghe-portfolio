# Shapes: before and after

Taken on 31 December 2026, the same way for both: 1280x720, up to 10 places in
each world in 6 directions, after the plainer versions of the shapes had been
made. Counts are exact.
The first table of the audit was taken without waiting for those versions, which
is why its numbers differ a little.

Thousand triangles in a frame, median and 95th percentile, and draws (median).

| World | Tier | Before | After | Fewer | Draws before | Draws after |
| --- | --- | --- | --- | --- | --- | --- |
| Library | High | 1133 / 1841 | 517 / 1081 | 54% | 205 | 213 |
| Ice | High | 737 / 1302 | 515 / 859 | 30% | 201 | 177 |
| Station | High | 489 / 886 | 321 / 552 | 34% | 207 | 204 |
| Sea | High | 607 / 1198 | 410 / 695 | 32% | 169 | 189 |
| Gallery | High | 518 / 802 | 404 / 570 | 22% | 184 | 192 |
| Signal | High | 452 / 668 | 392 / 499 | 13% | 192 | 183 |
| Colombo | High | 1143 / 2110 | 996 / 1876 | 13% | 314 | 290 |
| Library | Lite | 771 / 1092 | 412 / 640 | 47% | 139 | 142 |
| Ice | Lite | 387 / 646 | 262 / 367 | 32% | 136 | 105 |
| Station | Lite | 296 / 546 | 191 / 356 | 35% | 139 | 127 |
| Sea | Lite | 424 / 604 | 227 / 322 | 46% | 102 | 116 |
| Gallery | Lite | 349 / 531 | 260 / 375 | 26% | 139 | 130 |
| Signal | Lite | 346 / 550 | 309 / 422 | 11% | 133 | 123 |
| Colombo | Lite | 729 / 1192 | 580 / 843 | 20% | 223 | 200 |

Draws stay about the same: what was cut into patches adds a few, what is out of
sight takes a few away. Cutting finer saved more triangles but cost draws, and
the library opened more slowly for it, so the pieces were made larger again.

## Frames a second

Without a frame limit, 1280x720, High, RTX 3060, old and new in turns, median of
four. This was measured with all three changes together (shapes, pictures and the
air of the light version).

| World | First 2.5 s, before | After | Settled, before | After |
| --- | --- | --- | --- | --- |
| Library | 100 | 106 | 157 | 152 |
| Colombo | 43 | 74 | 115 | 114 |

Once settled nothing changes on this computer, because its processor sets the
pace and not its graphics card. Graphics time at 17 million points went down by
7 to 23% in two runs, taken before the pieces were made larger. Weaker graphics cards should gain more; that
has not been tried.

## Memory that stayed behind

A world that was left stayed in memory until all its shapes had been worked out,
and copies of them queued up. That work now stops when the world is dropped, and
only two shapes are handed over at a time. After every world twice, High, with
all three changes: page 3.1 to 1.9 GB, graphics process 1.9 to 1.3 GB.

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
