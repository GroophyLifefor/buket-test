import { BouquetApp } from './app.js';
import { BuilderUI } from './ui.js';
import * as THREE from 'three';

async function boot() {
  const viewport = document.getElementById('viewport');
  const app = new BouquetApp(viewport, viewport);

  // Show the studio backdrop immediately; models fade in as they load.
  try {
    await app.loadModels();
  } catch (err) {
    console.error('Failed to load models', err);
    const chip = document.querySelector('.studio-chip');
    if (chip) chip.textContent = 'Models failed to load — refresh';
  }

  const ui = new BuilderUI(app);
  app.onChange = (total) => {
    ui.els.liveLabel.textContent = total > 0 ? 'Studio composition' : 'Composing…';
    ui._updateSummary();
  };
  ui._updateSummary();
  await ui.buildFlowers();
  ui._renderRecent();
  ui._updateSummary();

  window.__app = app;
  window.__ui = ui;
  window.__THREE = THREE;
}

boot();
