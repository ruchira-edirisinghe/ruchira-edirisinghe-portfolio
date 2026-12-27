import { Whirl, type Go } from './whirl.gl';
let w: Whirl; addEventListener('message', ({ data }: MessageEvent<{ canvas?: OffscreenCanvas; go?: Go; end?: true }>) => { if (data.canvas) w = new Whirl(data.canvas, (m) => postMessage(m)); if (data.go) w.go(data.go); if (data.end) w.end(); });
