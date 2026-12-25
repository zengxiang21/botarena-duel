// Boot for BotArena. ?shot=arena|replay|leaderboard|compare sets a deterministic screenshot scene
// using the same engine and UI; ?seed=N picks the live duel seed.
import { createApp, stageShot } from './ui.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const root = document.getElementById('app');
const app = createApp(root);

if (shot) {
  const staged = stageShot(shot);
  Object.assign(app.state, staged);
  app.stopPlayback();
  app.paint();
} else {
  if (Number.isInteger(seedParam)) app.state.seed = seedParam;
  app.paint();
}
