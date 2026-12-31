# Faster crossings, a richer Lite, and what is far away

The third part of the work begun in [audit.md](audit.md), [shapes.md](shapes.md)
and [pictures.md](pictures.md). Everything here was measured on one computer
(RTX 3060, Edge). It was not tried on an old laptop, a Mac or a phone.

## Going from world to world

| | Before | After |
| --- | --- | --- |
| Straight into Colombo, High | 4.2 s | 3.6 s |
| Library, after 2.5 s in front of its gate, High | 3.0 s | 2.1 s |
| Library, after 2.5 s in front of its gate, Lite | 2.9 s | 2.1 s |
| Back to a world still kept | | 1.2 s |
| Waiting for nothing during a crossing | 1.0 s | 0.15 s |
| Longest frame on arrival, library, High | 113 ms | 45 ms |
| Longest frame on arrival, Colombo, High | 110 ms | 81 ms |
| Longest frame on arrival, Colombo, Lite | 105 ms | 78 ms |

Straight into the library (2.8 s) and into Colombo in Lite (3.1 s) take as long
as before.

- The parts of a world are made without pauses in between, and in smaller parts.
- A world is made while the visitor stands at its gate. About one frame in fifty
  takes longer than 34 ms while that happens.
- Three worlds are kept at once instead of two, four on strong computers. Phones
  and graphics cards that cannot hold packed pictures keep what they had.
- Shaders of boards, tree pictures and the sky are ready before a world opens.
- Baking the shadows no longer makes shaders for what it does not draw.

After two rounds through all the worlds the memory is the same as before.

## Fetched

| | Before | After |
| --- | --- | --- |
| Star sky (station, library, ice, signal) | 1500 KB | 555 KB |
| Figures on About | 3366 KB | 1241 KB |
| Figures on Contact | 3467 KB | 1546 KB |
| Colombo's ship | 2506 KB | 213 KB |

The star sky was twice as large as the picture it is drawn into. The figures are
packed (`art/figures.mjs`); every part keeps its name and its place.

## Lite looks like the full picture

Same light, same number of draws: the sun shines on polished things the way it
does in High, metal is dark where it mirrors nothing, leaves and grass let light
through and shade each other, every world has its own tints and darker corners,
light beams and the aurora no longer burn out, and the library has the light from
its windows. One picture at 4K in Lite: station 16.4 ms before, 15.5 ms after;
gallery 15.3 and 14.3; sea 9.0 and 9.3.

Still only in the full picture: glow around lamps, reflections in the floor and
the sea, soft contact shadows, and shadows cut into the mist.

## What became of things

| Things | What was done | Why nobody sees it |
| --- | --- | --- |
| Colombo's ship at anchor | twelve pictures from the sides it can be seen from, one draw (`world/engine/afar.ts`, `art/afar.mjs`) | never nearer than 146 m; compared at four times the size |
| Trees and palms | pictures of themselves beyond the distance where they cover a card's pixels (from before) | real ones take over when one comes near |
| Skies | pictures (from before) | |
| Ice range, dunes, clouds, wave wall, skyline | kept as shapes, simplified (from before) | see audit.md: a picture sharp enough would take more memory |
| Signal's rock walls | kept as shapes | they stand 50 m from where one walks, over a stretch of 80 m; a flat picture would slide against the ground |
| Books, shelves, ribs | joined and cut into patches (from before) | |
| Anything that can be used, ridden or stood on | kept | |
| People | tubes on their suits face outwards, helmet rims closed | this was a fault |

Pictures only used by things far away in Colombo, High: 134 MB before, 17 MB
after (counted unpacked).

## Faults put right

- Pieces of the suits were inside out and showed holes; the helmet rim had a gap.
- On About and Contact a logo that could not be made into a bitmap stopped its
  worker with an error.
- An address asking for a quality that does not exist never finished loading.

## Left out on purpose

- A rendering resolution that adapts: the picture is never made less sharp here.
- Making the next world while flying to it: frames went from 6 to 29 ms.
- Making worlds whenever the visitor stands still: frames were lost for nothing.

## What to try by hand

An old laptop with shared graphics, a Mac with Safari, an Android phone and an
iPhone: opening the site, crossing between worlds, and the figures on About and
Contact.
