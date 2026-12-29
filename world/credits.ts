/** Everybody whose work is in the 3D world. Shown under About; CREDITS.md lists the same. */
export interface Credit { what: string; who: string; how: string; url: string }
const O = 'https://opengameart.org/content/', cc0 = 'CC0, public domain';
const sound = (what: string, who: string, slug: string): Credit => ({ what, who, how: cc0, url: O + slug });
export const CREDITS: { title: string; note?: string; list: Credit[] }[] = [
  { title: 'People and models', list: [
    { what: 'KayKit Adventurers, the bodies everybody here is made from', who: 'Kay Lousberg', how: cc0, url: 'https://kaylousberg.itch.io/kaykit-adventurers' },
    { what: 'KayKit Character Animations, for walking, running, waving and sitting', who: 'Kay Lousberg', how: cc0, url: 'https://kaylousberg.itch.io/kaykit-character-animations' },
    { what: 'Furniture, plants, rocks and props', who: 'Poly Haven', how: cc0, url: 'https://polyhaven.com/models' },
    { what: 'Every animal, everybody’s faces, hair and clothes, the space suit, the visitors from other worlds, Cobble, Bolt, vehicles, buildings and scenery', who: 'Ruchira Edirisinghe', how: 'Made for this site', url: '' },
  ] },
  { title: 'Skies and surfaces', list: [
    { what: 'Sky photographs that light every world', who: 'Poly Haven', how: cc0, url: 'https://polyhaven.com/hdris' },
    { what: 'Stone, wood, sand, metal and plaster surfaces', who: 'Poly Haven', how: cc0, url: 'https://polyhaven.com/textures' },
    { what: 'CGI Moon Kit, the moon over the court', who: 'NASA’s Scientific Visualization Studio', how: 'Public domain', url: 'https://svs.gsfc.nasa.gov/4720' },
    { what: 'Saturn, across from that moon, as the Cassini spacecraft saw it', who: 'NASA/JPL/Space Science Institute', how: 'Public domain', url: 'https://science.nasa.gov/photojournal/saturn-four-years-on/' },
    { what: 'Deep Star Maps, the stars around the station', who: 'NASA Goddard Space Flight Center, Scientific Visualization Studio', how: 'Public domain', url: 'https://svs.gsfc.nasa.gov/4851' },
  ] },
  { title: 'Sound', note: 'The music for each world was written for this site.', list: [
    sound('Interface Sounds', 'Kenney', 'interface-sounds'), sound('CC0 effects: metal, wood, magic and sci-fi packs', 'rubberduck', '100-cc0-sfx'), sound('Fantozzi’s Footsteps', 'Fantozzi', 'fantozzis-footsteps-grasssand-stone'), sound('42 Snow and Gravel Footsteps', 'Corsica_S', '42-snow-and-gravel-footsteps'), sound('Water splash and sand footsteps', 'Peludo', 'water-splash-and-sand-footsteps'),
    sound('Cure Magic', 'Someoneman', 'cure-magic'), sound('Magic words and healing', 'Spring Spring', 'magic-words-healing-sound-effect'), sound('Teleport Spell', 'Ogrebane', 'teleport-spell'), sound('Bell dings and chimes', 'PWL', 'bell-dingschimes'), sound('10 Book Page Flips', 'StarNinjas', '10-book-page-flips'),
    sound('Dog sounds', 'pauliuw', 'dog-sounds'), sound('Cat Purr and Meow', 'Kerzoven', 'cat-purr-meow'), sound('Meow', 'IgnasD', 'meow'), sound('Solo Seagull', 'Rango Mango', 'solo-seagull-sound-effects'), sound('Park ambiences', 'Thimras', 'park-ambiences'),
    sound('Beach Ocean Waves', 'jasinski', 'beach-ocean-waves'), sound('Windy ambient noise', 'Some Weirdo', 'windy-ambient-noise'), sound('Space Winds', 'aquinn', 'space-winds'), sound('Fireplace Sound loop', 'PagDev', 'fireplace-sound-loop'), sound('Fire Crackling and Bicycle Horn', 'AntumDeluge', 'fire-crackling'),
    sound('Racing car engine sound loops', 'domasx2', 'racing-car-engine-sound-loops'), sound('Typewriter sounds', 'Cassie-OrbitGames', 'typewriter-sounds'),
  ] },
  { title: 'Games on the walls', note: 'The covers in the gaming room are there because I like the games. None of their makers had a part in this site.', list: [
    { what: 'Cover art of the games on the posters and boxes', who: 'Their publishers, among them Rockstar Games, Riot Games, NetEase Games and Marvel, IO Interactive and Sony Interactive Entertainment', how: 'All rights reserved', url: '' },
  ] },
  { title: 'Lettering', list: [
    { what: 'GC Epic Pro', who: 'Glyphonic', how: 'All rights reserved', url: '' },
    { what: 'Burgundia', who: 'Måns Grebäck', how: 'Personal use version', url: 'https://www.mansgreback.com' },
    { what: 'Montserrat', who: 'The Montserrat Project Authors', how: 'SIL Open Font License', url: 'https://github.com/JulietaUla/Montserrat' },
    { what: 'Gemunu Libre, for Sinhala', who: 'Mooniak', how: 'SIL Open Font License', url: 'https://github.com/mooniak/gemunu-libre-font' },
  ] },
  { title: 'Code it stands on', list: [
    { what: 'three.js', who: 'three.js authors', how: 'MIT licence', url: 'https://threejs.org' },
    { what: 'postprocessing', who: 'Raoul van Rüschen', how: 'Zlib licence', url: 'https://github.com/pmndrs/postprocessing' },
    { what: 'N8AO', who: 'N8python', how: cc0, url: 'https://github.com/N8python/n8ao' },
    { what: 'Rapier physics', who: 'Dimforge', how: 'Apache 2.0 licence', url: 'https://rapier.rs' },
    { what: 'GSAP', who: 'GreenSock', how: 'Standard licence, free to use', url: 'https://gsap.com' },
    { what: 'Lucide icons', who: 'Lucide contributors', how: 'ISC licence', url: 'https://lucide.dev' },
  ] },
];
