# Pictures on the graphics card: before and after

Taken on 30 December 2026. Megabytes of pictures one world holds on the card,
counted at WebGL itself.

| World | High before | High after | Lite before | Lite after |
| --- | --- | --- | --- | --- |
| Colombo | 592 | 290 | 264 | 152 |
| Sea | 455 | 232 | 189 | 110 |
| Library | 432 | 312 | 258 | 213 |
| Station | 421 | 223 | 176 | 106 |
| Signal | 345 | 190 | 138 | 83 |
| Gallery | 343 | 280 | 219 | 193 |
| Ice | 231 | 170 | 104 | 83 |

The browser as a whole, all its processes together: Colombo 2.7 to 2.2 GB,
Station 1.9 to 1.5 GB.

## How

The surfaces (stone, wood, sand, metal, the pictures of the models, the plates
of the station) are packed on the visitor's own graphics card while a world is
being prepared: colours as BC7, slopes as BC5. Nothing more is downloaded, no
library was added and the files on the server are untouched. A card that cannot
read these formats, which means most phones, keeps the plain pictures.

Ready-made KTX2 files were the other way. They would have needed a decoder of
their own and larger downloads for the same quality.

## What it does to the picture

Measured against the originals, surface by surface, in decibels (from about 40 the
eye finds no difference): colours 44 to 53, slopes 39 to 67, roughness 39 to 51.

Posters, photographs, logos, covers and writing are left exactly as they were,
because people look at those closely.

## What it costs

Half a second to a second and a quarter while a world loads, next to the other
work of loading; 0.1 to 0.2 seconds of it go into reading the packed pictures back, in pieces of one or
two thousandths. The time until a world is ready did not change measurably.

## Also

`m/fort.glb` (2.1 MB) was asked for by nothing and is no longer published. It
stays in the history of the repository.

## What is still large

The big shadow picture (67 MB on High), the covers in the gaming room (47 MB),
the sails in the sea (48 MB) and the pictures in the gallery.
