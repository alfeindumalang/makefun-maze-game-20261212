// Everything the eye sees: the lantern-lit maze, the fog of war, the HUD,
// the minimap that fills as the bearer explores, the side panel with the
// level's goal, and the title, pause, level-clear, victory and defeat screens.
// The renderer never changes the world; it only paints it.
import { BOARD, FIELD, FONT, MAP, PALETTE } from './config.js';
import { cellKey, isOpen } from './maze.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_LEVEL = 'level';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    canvas.width = FIELD.width;
    canvas.height = FIELD.height;
    canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
    canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
  }

  function drawMaze(state) {
    const layout = state.layout;
    const maze = layout.maze;
    const cellW = BOARD.width / maze.cols;
    const cellH = BOARD.height / maze.rows;
    const size = Math.min(cellW, cellH);
    const ox = BOARD.x + (BOARD.width - size * maze.cols) / 2;
    const oy = BOARD.y + (BOARD.height - size * maze.rows) / 2;
    const px = state.px;
    const py = state.py;

    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, BOARD.x - 8, BOARD.y - 8, BOARD.width + 16, BOARD.height + 16, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Floor first: explored cells dim, lit cells bright, the rest black.
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const key = cellKey(x, y);
        const explored = state.explored.has(key);
        const dx = x + 0.5 - px;
        const dy = y + 0.5 - py;
        const lit = dx * dx + dy * dy <= state.light * state.light;
        const sx = ox + x * size;
        const sy = oy + y * size;
        if (maze.grid[y][x] === 1) {
          if (!explored && !lit) continue;
          ctx.fillStyle = lit ? PALETTE.wall : '#2e3550';
          ctx.fillRect(sx, sy, size, size);
          ctx.fillStyle = lit ? PALETTE.wallTop : '#3a4260';
          ctx.fillRect(sx, sy, size, Math.max(2, size * 0.12));
        } else {
          ctx.fillStyle = lit ? PALETTE.floor : explored ? PALETTE.floorSeen : '#0a0c12';
          ctx.fillRect(sx, sy, size, size);
        }
      }
    }

    function cellCentre(cell) {
      return { x: ox + (cell.x + 0.5) * size, y: oy + (cell.y + 0.5) * size };
    }
    const inLight = (cell) => {
      const dx = cell.x + 0.5 - px;
      const dy = cell.y + 0.5 - py;
      return dx * dx + dy * dy <= (state.light + 0.6) * (state.light + 0.6);
    };

    // Coins and lanterns, only where the light reaches.
    for (const coin of layout.coins) {
      if (coin.taken || !inLight(coin)) continue;
      const c = cellCentre(coin);
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(c.x, c.y, size * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a6d1f';
      ctx.font = `bold ${Math.round(size * 0.3)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('¢', c.x, c.y + 1);
    }
    for (const lantern of layout.lanterns) {
      if (lantern.taken || !inLight(lantern)) continue;
      const c = cellCentre(lantern);
      ctx.fillStyle = PALETTE.lantern;
      ctx.beginPath();
      ctx.arc(c.x, c.y, size * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7a4a00';
      ctx.fillRect(c.x - size * 0.08, c.y - size * 0.05, size * 0.16, size * 0.1);
    }
    // Spike traps: visible only in the light, so a dark corridor stays risky.
    for (const trap of layout.traps) {
      if (!trap.armed || !inLight(trap)) continue;
      const c = cellCentre(trap);
      ctx.fillStyle = PALETTE.trap;
      ctx.beginPath();
      for (let i = 0; i < 3; i += 1) {
        const bx = c.x + (i - 1) * size * 0.22;
        ctx.moveTo(bx - size * 0.09, c.y + size * 0.18);
        ctx.lineTo(bx, c.y - size * 0.2);
        ctx.lineTo(bx + size * 0.09, c.y + size * 0.18);
      }
      ctx.fill();
    }
    // The key, glowing gold.
    if (!layout.key.taken && inLight(layout.key)) {
      const c = cellCentre(layout.key);
      ctx.save();
      ctx.shadowColor = PALETTE.key;
      ctx.shadowBlur = 14;
      ctx.fillStyle = PALETTE.key;
      ctx.beginPath();
      ctx.arc(c.x - size * 0.08, c.y, size * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(c.x + size * 0.02, c.y - size * 0.04, size * 0.3, size * 0.08);
      ctx.fillRect(c.x + size * 0.2, c.y + size * 0.02, size * 0.07, size * 0.12);
      ctx.restore();
    }
    // The locked door: a barred gate until the key opens it.
    {
      const c = cellCentre(layout.door);
      if (layout.door.open) {
        ctx.fillStyle = '#3a2c1c';
        ctx.fillRect(c.x - size * 0.32, c.y - size * 0.32, size * 0.64, size * 0.64);
      } else {
        ctx.fillStyle = PALETTE.door;
        ctx.fillRect(c.x - size * 0.36, c.y - size * 0.36, size * 0.72, size * 0.72);
        ctx.fillStyle = '#5d3a17';
        for (let i = -1; i <= 1; i += 1) ctx.fillRect(c.x + i * size * 0.22 - size * 0.04, c.y - size * 0.36, size * 0.08, size * 0.72);
        if (inLight(layout.door)) {
          ctx.fillStyle = PALETTE.key;
          ctx.beginPath();
          ctx.arc(c.x, c.y, size * 0.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // The exit: a green doorway that pulses, always findable once seen.
    {
      const c = cellCentre(layout.exit);
      const pulse = 0.75 + 0.25 * Math.sin(state.elapsed * 3);
      ctx.save();
      ctx.shadowColor = PALETTE.exitGlow;
      ctx.shadowBlur = 18 * pulse;
      ctx.fillStyle = PALETTE.exit;
      roundRect(ctx, c.x - size * 0.34, c.y - size * 0.34, size * 0.68, size * 0.68, size * 0.12);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#0b3d24';
      ctx.font = `bold ${Math.round(size * 0.42)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('➤', c.x, c.y + 1);
    }
    // Guardians patrol their corridor.
    for (const guardian of state.guardians) {
      const cell = guardian.cells[guardian.at];
      const next = guardian.cells[Math.min(guardian.cells.length - 1, Math.max(0, guardian.at + guardian.dir))];
      const gx = ox + ((cell.x + (next.x - cell.x) * guardian.progress) + 0.5) * size;
      const gy = oy + ((cell.y + (next.y - cell.y) * guardian.progress) + 0.5) * size;
      ctx.fillStyle = '#b06ee8';
      ctx.beginPath();
      ctx.arc(gx, gy, size * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2a1040';
      ctx.beginPath();
      ctx.arc(gx - size * 0.1, gy - size * 0.05, size * 0.05, 0, Math.PI * 2);
      ctx.arc(gx + size * 0.1, gy - size * 0.05, size * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
    // The lantern-bearer, a warm glow with a flickering halo.
    {
      const cx = ox + px * size;
      const cy = oy + py * size;
      const flicker = 0.85 + 0.15 * Math.sin(state.elapsed * 7) * Math.sin(state.elapsed * 3.1);
      const halo = ctx.createRadialGradient(cx, cy, size * 0.2, cx, cy, size * state.light * 0.9 * flicker);
      halo.addColorStop(0, 'rgba(255, 190, 90, 0.20)');
      halo.addColorStop(1, 'rgba(255, 190, 90, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(ox, oy, size * maze.cols, size * maze.rows);
      ctx.save();
      if (state.invulnerable > 0 && Math.floor(state.elapsed * 10) % 2 === 0) ctx.globalAlpha = 0.35;
      ctx.shadowColor = PALETTE.lantern;
      ctx.shadowBlur = 16;
      ctx.fillStyle = PALETTE.player;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#7a4a00';
      ctx.beginPath();
      ctx.arc(cx - size * 0.1, cy - size * 0.04, size * 0.05, 0, Math.PI * 2);
      ctx.arc(cx + size * 0.1, cy - size * 0.04, size * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
    // The click route, drawn faintly so the plan is visible.
    if (state.path.length > 0) {
      ctx.strokeStyle = 'rgba(242, 201, 76, 0.55)';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(ox + px * size, oy + py * size);
      for (const cell of state.path) ctx.lineTo(ox + (cell.x + 0.5) * size, oy + (cell.y + 0.5) * size);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Darkness beyond the light: unexplored floor stays hidden.
    ctx.fillStyle = PALETTE.fog;
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const key = cellKey(x, y);
        if (state.explored.has(key) || maze.grid[y][x] === 1) continue;
        ctx.fillRect(ox + x * size, oy + y * size, size, size);
      }
    }
  }

  function drawMinimap(state) {
    const maze = state.layout.maze;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, MAP.x, MAP.y, MAP.width, MAP.height, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 17px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('PETA — terisi saat kau menjelajah', MAP.x + 14, MAP.y + 28);
    const inner = { x: MAP.x + 14, y: MAP.y + 40, w: MAP.width - 28, h: MAP.height - 54 };
    const s = Math.min(inner.w / maze.cols, inner.h / maze.rows);
    const ox = inner.x + (inner.w - s * maze.cols) / 2;
    const oy = inner.y + (inner.h - s * maze.rows) / 2;
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const key = cellKey(x, y);
        if (!state.explored.has(key)) continue;
        ctx.fillStyle = maze.grid[y][x] === 1 ? PALETTE.wall : PALETTE.floor;
        ctx.fillRect(ox + x * s, oy + y * s, Math.ceil(s), Math.ceil(s));
      }
    }
    const exit = state.layout.exit;
    if (state.explored.has(cellKey(exit.x, exit.y))) {
      ctx.fillStyle = PALETTE.exit;
      ctx.fillRect(ox + exit.x * s, oy + exit.y * s, Math.ceil(s), Math.ceil(s));
    }
    ctx.fillStyle = PALETTE.player;
    ctx.beginPath();
    ctx.arc(ox + state.px * s, oy + state.py * s, Math.max(4, s * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawHud(state, best) {
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('🏮 Labirin Lentera', 24, 44);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Level ${state.levelIndex + 1}/${5} — ${state.level.name}`, 24, 68);
    ctx.textAlign = 'right';
    ctx.fillStyle = state.timeLeft <= 10 ? PALETTE.trap : PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`⏱ ${formatTime(state.timeLeft)}`, 900, 40);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(`Skor ${state.score}   Terbaik ${best}`, 900, 72);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.heart;
    ctx.font = `24px ${FONT}`;
    let hearts = '';
    for (let i = 0; i < state.hearts; i += 1) hearts += '♥ ';
    ctx.fillText(hearts || '—', 928, 40);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText(`Langkah ${state.steps}   Kunci ${state.keys ? '🔑' : '–'}   Cahaya ${state.light.toFixed(1)}`, 928, 72);
  }

  function drawSidePanel(state) {
    const x = MAP.x;
    const y = MAP.y + MAP.height + 16;
    const w = MAP.width;
    const h = BOARD.y + BOARD.height - y;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 17px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('Tujuan', x + 14, y + 28);
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    const lines = [
      state.layout.key.taken ? '✓ Kunci ditemukan' : '• Cari kunci emas 🔑',
      state.layout.door.open ? '✓ Pintu terbuka' : '• Buka pintu terkunci 🚪',
      '• Capai pintu hijau ➤',
      `• Koin ${state.layout.coins.filter((c) => c.taken).length}/${state.layout.coins.length}   Lentera ${state.layout.lanterns.filter((l) => l.taken).length}/${state.layout.lanterns.length}`,
    ];
    lines.forEach((line, i) => ctx.fillText(line, x + 14, y + 54 + i * 24));
    if (state.elapsed < state.messageUntil) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `15px ${FONT}`;
      wrapText(state.message, x + 14, y + 54 + lines.length * 24 + 8, w - 28, 20);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('WASD / panah bergerak • klik tile untuk berjalan', x + 14, y + h - 30);
    ctx.fillText('P jeda • M suara • R ulang', x + 14, y + h - 12);
  }

  function wrapText(text, x, y, maxWidth, lineHeight) {
    const words = text.split(' ');
    let line = '';
    let cy = y;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, cy);
        line = word;
        cy += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, x, cy);
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(8, 10, 16, 0.78)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 340, 170, 600, 380, 16);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = `bold 40px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(title, 640, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `19px ${FONT}`;
    lines.forEach((line, i) => ctx.fillText(line, 640, 300 + i * 34));
  }

  function draw(state, screen, best) {
    fit();
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    if (screen === SCREEN_TITLE) {
      drawMaze(state);
      drawMinimap(state);
      drawSidePanel(state);
      overlay('🏮 LABIRIN LENTERA', [
        'Sebuah labirin yang hanya diterangi lenteramu.',
        'Cari kunci, buka pintu, hindari duri dan penjaga,',
        'dan capai pintu hijau sebelum waktumu habis.',
        '',
        'Tekan Spasi / klik untuk mulai • WASD atau panah bergerak',
      ], PALETTE.lantern);
      return;
    }
    drawHud(state, best);
    drawMaze(state);
    drawMinimap(state);
    drawSidePanel(state);
    if (screen === SCREEN_PAUSED) {
      overlay('JEDA', ['Istirahat sejenak. Lenteramu tetap menyala.', '', 'Tekan P / Spasi untuk lanjut'], PALETTE.muted);
    } else if (screen === SCREEN_LEVEL) {
      overlay('LEVEL SELESAI!', [
        `${state.clearedName ?? state.level.name} terlewati.`,
        `Skor ${state.score} • ${state.levelsCleared} level selesai`,
        '',
        'Tekan Spasi untuk level berikutnya',
      ], PALETTE.exit);
    } else if (screen === SCREEN_WIN) {
      overlay('🎉 KAU MENANG!', [
        `Semua ${5} level terlewati. Skor akhir ${state.score}.`,
        `Langkah ${state.steps} • Terbaik ${best}`,
        '',
        'Tekan R untuk bermain lagi',
      ], PALETTE.gold);
    } else if (screen === SCREEN_OVER) {
      overlay('KEHABISAN CAHAYA…', [
        state.loseReason,
        `Skor ${state.score} • Level ${state.levelIndex + 1} • Terbaik ${best}`,
        '',
        'Tekan R atau Spasi untuk mencoba lagi',
      ], PALETTE.trap);
    }
  }

  return { draw, fit };
}
