// input.js — mouse, touch and keyboard, all feeding the same tile/button actions.
// Tap a blue tile to move, tap a foe in red range to preview, tap STRIKE to commit.
// Big canvas buttons keep every control thumb-sized on a phone.

import { BOARD_COLS, BOARD_ROWS, TILE, BOARD_X, BOARD_Y } from './config.js';

export function canvasPoint(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left) * (canvas.width / rect.width),
    y: (clientY - rect.top) * (canvas.height / rect.height),
  };
}

export function tileAtPoint(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= BOARD_COLS || y >= BOARD_ROWS) return null;
  return { x, y };
}

export function buttonAtPoint(ui, px, py) {
  // Later buttons are drawn on top, so search in reverse.
  for (let i = ui.buttons.length - 1; i >= 0; i--) {
    const b = ui.buttons[i];
    if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b.id;
  }
  return null;
}

export function bindInput(canvas, ui, handlers) {
  const onTap = (clientX, clientY) => {
    const p = canvasPoint(canvas, clientX, clientY);
    const buttonId = buttonAtPoint(ui, p.x, p.y);
    if (buttonId) { handlers.onButton(buttonId); return; }
    const tile = tileAtPoint(p.x, p.y);
    if (tile) handlers.onTile(tile.x, tile.y);
  };
  canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); onTap(e.clientX, e.clientY); });
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const t = e.changedTouches[0];
    if (t) onTap(t.clientX, t.clientY);
  }, { passive: false });
  window.addEventListener('keydown', (e) => {
    const handled = handlers.onKey(e.key);
    if (handled) e.preventDefault();
  });
}
