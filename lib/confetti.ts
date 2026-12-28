/** Neon confetti for the thank-you: the site's accent colours, fanned out
 *  from the ring. Positions are fixed per index so every burst looks the same. */
const CONFETTI_COLOURS = ['#5ce0ff', '#bc6fff', '#ff6bd5', '#6dff8a', '#ffd166'];
export const CONFETTI = Array.from({ length: 28 }, (_, i) => {
  const angle = (i / 28) * Math.PI * 2 + (i % 2 ? 0.11 : -0.07);
  const dist = 90 + ((i * 37) % 70);
  return {
    x: Math.round(Math.cos(angle) * dist),
    y: Math.round(Math.sin(angle) * dist * 0.8 - 20),
    r: (i * 53) % 360,
    c: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
    d: (i % 7) * 25,
    round: i % 3 === 0,
  };
});
