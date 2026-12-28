import { Whirl, type Go } from './whirl.gl';
let w: Whirl; addEventListener('message', ({ data }: MessageEvent<{ canvas?: OffscreenCanvas; go?: Go; stop?: true }>) => { if (data.canvas) w = new Whirl(data.canvas, (m) => postMessage(m)); if (data.go) w.go(data.go); if (data.stop) w.stop(); });
