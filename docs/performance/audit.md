# Performance audit of the 3D world

Taken on 30 December 2026 at commit 3240566, before anything was changed.

## How it was measured

Windows 11, RTX 3060, Edge with ANGLE on Direct3D 11, 1280x720. Every world was
looked at from up to 10 places a visitor can stand in, in 6 directions each.
Draws, triangles and bytes are counted at WebGL itself, so they are exact. The
computer was busy with other work, so times are rough and frame rates are not
quoted: they would say more about the other work than about the site. No phone,
Mac or old laptop was available.

## Where it stands

Median and 95th percentile of one frame; memory is what one world holds.

| World | Tier | Draws | Triangles (thousand) | Textures | Textures, number | Shapes |
| --- | --- | --- | --- | --- | --- | --- |
| Library | High | 216 / 386 | 1143 / 1979 | 432 MB | 155 | 332 |
| Colombo | High | 272 / 517 | 1061 / 1659 | 592 MB | 234 | 419 |
| Ice | High | 204 / 336 | 766 / 1301 | 231 MB | 111 | 253 |
| Sea | High | 153 / 292 | 584 / 1214 | 455 MB | 98 | 193 |
| Gallery | High | 182 / 414 | 518 / 851 | 343 MB | 140 | 306 |
| Signal | High | 194 / 311 | 452 / 672 | 345 MB | 107 | 301 |
| Station | High | 160 / 346 | 348 / 640 | 421 MB | 151 | 288 |
| Library | Lite | 138 / 264 | 779 / 1174 | 258 MB | 98 | 310 |
| Colombo | Lite | 240 / 454 | 799 / 1340 | 264 MB | 148 | 402 |
| Ice | Lite | 149 / 269 | 412 / 689 | 104 MB | 84 | 238 |
| Sea | Lite | 97 / 173 | 399 / 649 | 189 MB | 51 | 178 |
| Gallery | Lite | 138 / 272 | 335 / 523 | 219 MB | 117 | 291 |
| Signal | Lite | 145 / 277 | 346 / 538 | 138 MB | 60 | 302 |
| Station | Lite | 139 / 282 | 297 / 547 | 176 MB | 85 | 259 |

On disk the world is 69 MB: 22 MB of film for one room (fetched only there),
18 MB of models, 25 MB of pictures, 3 MB of sound.

## What already works

Shadows baked once, trees that become pictures far away, copies drawn as one,
patches of joined scenery, questions to the graphics card about what is hidden,
simpler shapes far away made in workers, rooms left out when they cannot be
seen, shaders built ahead, worlds prepared and dropped again, quality measured
rather than guessed. None of that needs replacing. What follows is where it
has gaps.

## What costs the most, and why

1. **The library's books.** 23,060 books are one draw. It is never left out,
   never simplified, and drawn again in the floor's reflection: 367 thousand
   triangles a frame, more than a third of everything. Nobody can touch them.
2. **Hard-edged shapes are never simplified.** The simplifier may not cross a
   seam in the normals or the picture coordinates, and on boxes, letters,
   rocks, dunes and buildings every edge is one, so it returns nothing and the
   shape is drawn in full from any distance. The 3D logo (57 thousand
   triangles, in five worlds, also in the shadows), every sea rock (16
   thousand each), the dunes and the city's houses are all in this group.
3. **Joined shapes are not cut up again.** Pieces of one material are joined
   over the whole world; the result surrounds the camera, so it can be neither
   left out nor simplified. The library's is 157 thousand triangles.
4. **Mountains nobody can reach.** The range round the Ice Archive draws all
   its 156,800 triangles in every direction, and again in the lake. The sea of clouds (80 thousand) and two
   oceans (58 thousand each) are drawn the same way.
5. **People and animals cast shadows in full detail.** The visitor alone is 36
   thousand triangles in the shadow map each frame, and none of them gets
   simpler far away.
6. **Pictures lie uncompressed on the graphics card.** 230 to 590 MB for each
   world, and two to four worlds are kept. This is what fills the memory of a
   laptop that shares it.
7. **Things loaded that are not used:** `m/fort.glb` (2.1 MB) is asked for by
   nothing. `img/games.webp` takes 47 MB of graphics memory as soon as the
   library opens, for a room most visitors have not entered yet.

## What each kind of thing is

| Kind | Examples | What to do |
| --- | --- | --- |
| Can be used or reached | lecterns, telescope, chess, boards, toys, people | keep, simpler only when small on the screen |
| Seen, still, near | tables, statues, lower shelves | keep, cut into patches |
| Seen, still, never touched | books, upper shelves, ribs, dome | patches, only the sides that can be seen |
| Always far away | ice range, dunes, sea of clouds, wave wall, skyline | only what can be seen, simplified once for good |
| Never seen | backs of books | leave out |
| Not used | `fort.glb` | remove from what is published |

## Pictures or shapes for what is far away

The skies already are pictures, and so are the trees. For the ranges a picture
would be the worse choice: to stay as sharp as the rest on a 2560 pixel wide
view it would have to be about 15,000 pixels round, 60 MB and more, and
it could not follow the light or the reflection. The same range simplified to
what a screen can show is some ten thousand triangles.

## Limits kept

The picture is never made less sharp to gain speed, in any quality. The brief
asked for a rendering resolution that adapts; that goes against a standing rule
of this site and is left out on purpose.
