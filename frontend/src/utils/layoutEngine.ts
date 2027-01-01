import type { LayoutFitEngine, LayoutTileGeometry } from '../types';

export interface GridTemplate {
  rows: number;
  cols: number;
  tiles: Array<{ row: number; col: number; rowSpan: number; colSpan: number }>;
}

/**
 * Compute optimal CSS grid template matching the 8 approved UI references.
 * Uses a 12-column base for asymmetric layouts (e.g., 8-view with 3 equal bottom tiles)
 * so every tile aligns with pixel-accurate proportions.
 */
export function computeGridTemplate(count: number, engine: LayoutFitEngine = 'focus'): GridTemplate {
  const n = Math.max(1, Math.min(64, Math.floor(count)));

  // Exact match for the approved 8-view screenshot:
  // Top 2 rows: 2x2 big left tile (colSpan 6, rowSpan 2) + 4 small tiles on right (each colSpan 3, rowSpan 1)
  // Bottom row: 3 equal tiles (each colSpan 4, rowSpan 1)
  if (n === 8 && (engine === 'focus' || engine === 'smart')) {
    return {
      rows: 3,
      cols: 12,
      tiles: [
        { row: 0, col: 0, rowSpan: 2, colSpan: 6 },
        { row: 0, col: 6, rowSpan: 1, colSpan: 3 },
        { row: 0, col: 9, rowSpan: 1, colSpan: 3 },
        { row: 1, col: 6, rowSpan: 1, colSpan: 3 },
        { row: 1, col: 9, rowSpan: 1, colSpan: 3 },
        { row: 2, col: 0, rowSpan: 1, colSpan: 4 },
        { row: 2, col: 4, rowSpan: 1, colSpan: 4 },
        { row: 2, col: 8, rowSpan: 1, colSpan: 4 },
      ],
    };
  }

  if (n === 1) {
    return { rows: 1, cols: 1, tiles: [{ row: 0, col: 0, rowSpan: 1, colSpan: 1 }] };
  }
  if (n === 2) {
    return {
      rows: 1,
      cols: 2,
      tiles: [
        { row: 0, col: 0, rowSpan: 1, colSpan: 1 },
        { row: 0, col: 1, rowSpan: 1, colSpan: 1 },
      ],
    };
  }
  if (n === 3) {
    if (engine === 'equal') {
      return {
        rows: 1,
        cols: 3,
        tiles: [
          { row: 0, col: 0, rowSpan: 1, colSpan: 1 },
          { row: 0, col: 1, rowSpan: 1, colSpan: 1 },
          { row: 0, col: 2, rowSpan: 1, colSpan: 1 },
        ],
      };
    }
    return {
      rows: 2,
      cols: 3,
      tiles: [
        { row: 0, col: 0, rowSpan: 2, colSpan: 2 },
        { row: 0, col: 2, rowSpan: 1, colSpan: 1 },
        { row: 1, col: 2, rowSpan: 1, colSpan: 1 },
      ],
    };
  }
  if (n === 4) {
    if (engine === 'focus') {
      return {
        rows: 3,
        cols: 4,
        tiles: [
          { row: 0, col: 0, rowSpan: 3, colSpan: 3 },
          { row: 0, col: 3, rowSpan: 1, colSpan: 1 },
          { row: 1, col: 3, rowSpan: 1, colSpan: 1 },
          { row: 2, col: 3, rowSpan: 1, colSpan: 1 },
        ],
      };
    }
    return {
      rows: 2,
      cols: 2,
      tiles: [
        { row: 0, col: 0, rowSpan: 1, colSpan: 1 },
        { row: 0, col: 1, rowSpan: 1, colSpan: 1 },
        { row: 1, col: 0, rowSpan: 1, colSpan: 1 },
        { row: 1, col: 1, rowSpan: 1, colSpan: 1 },
      ],
    };
  }
  if (n === 5) {
    if (engine === 'equal') {
      return {
        rows: 2,
        cols: 6,
        tiles: [
          { row: 0, col: 0, rowSpan: 1, colSpan: 2 },
          { row: 0, col: 2, rowSpan: 1, colSpan: 2 },
          { row: 0, col: 4, rowSpan: 1, colSpan: 2 },
          { row: 1, col: 0, rowSpan: 1, colSpan: 3 },
          { row: 1, col: 3, rowSpan: 1, colSpan: 3 },
        ],
      };
    }
    return {
      rows: 2,
      cols: 4,
      tiles: [
        { row: 0, col: 0, rowSpan: 2, colSpan: 2 },
        { row: 0, col: 2, rowSpan: 1, colSpan: 1 },
        { row: 0, col: 3, rowSpan: 1, colSpan: 1 },
        { row: 1, col: 2, rowSpan: 1, colSpan: 1 },
        { row: 1, col: 3, rowSpan: 1, colSpan: 1 },
      ],
    };
  }
  if (n === 6) {
    if (engine === 'focus') {
      return {
        rows: 3,
        cols: 3,
        tiles: [
          { row: 0, col: 0, rowSpan: 2, colSpan: 2 },
          { row: 0, col: 2, rowSpan: 1, colSpan: 1 },
          { row: 1, col: 2, rowSpan: 1, colSpan: 1 },
          { row: 2, col: 0, rowSpan: 1, colSpan: 1 },
          { row: 2, col: 1, rowSpan: 1, colSpan: 1 },
          { row: 2, col: 2, rowSpan: 1, colSpan: 1 },
        ],
      };
    }
    return {
      rows: 2,
      cols: 3,
      tiles: Array.from({ length: 6 }, (_, i) => ({
        row: Math.floor(i / 3),
        col: i % 3,
        rowSpan: 1,
        colSpan: 1,
      })),
    };
  }
  if (n === 7) {
    return {
      rows: 2,
      cols: 12,
      tiles: [
        { row: 0, col: 0, rowSpan: 1, colSpan: 3 },
        { row: 0, col: 3, rowSpan: 1, colSpan: 3 },
        { row: 0, col: 6, rowSpan: 1, colSpan: 3 },
        { row: 0, col: 9, rowSpan: 1, colSpan: 3 },
        { row: 1, col: 0, rowSpan: 1, colSpan: 4 },
        { row: 1, col: 4, rowSpan: 1, colSpan: 4 },
        { row: 1, col: 8, rowSpan: 1, colSpan: 4 },
      ],
    };
  }
  if (n === 9) {
    return {
      rows: 3,
      cols: 3,
      tiles: Array.from({ length: 9 }, (_, i) => ({
        row: Math.floor(i / 3),
        col: i % 3,
        rowSpan: 1,
        colSpan: 1,
      })),
    };
  }
  if (n === 10) {
    return {
      rows: 2,
      cols: 5,
      tiles: Array.from({ length: 10 }, (_, i) => ({
        row: Math.floor(i / 5),
        col: i % 5,
        rowSpan: 1,
        colSpan: 1,
      })),
    };
  }
  if (n === 12) {
    return {
      rows: 3,
      cols: 4,
      tiles: Array.from({ length: 12 }, (_, i) => ({
        row: Math.floor(i / 4),
        col: i % 4,
        rowSpan: 1,
        colSpan: 1,
      })),
    };
  }
  if (n === 16) {
    return {
      rows: 4,
      cols: 4,
      tiles: Array.from({ length: 16 }, (_, i) => ({
        row: Math.floor(i / 4),
        col: i % 4,
        rowSpan: 1,
        colSpan: 1,
      })),
    };
  }

  // Generic smart grid calculation for arbitrary counts (11, 13, 14, 15, 20, 24, 25, 32, 36, 49, 64, etc.)
  const cols = Math.ceil(Math.sqrt(n * 1.35));
  const rows = Math.ceil(n / cols);
  const tiles = Array.from({ length: n }, (_, i) => ({
    row: Math.floor(i / cols),
    col: i % cols,
    rowSpan: 1,
    colSpan: 1,
  }));
  return { rows, cols, tiles };
}

export function createDefaultCustomTiles(rows: number, cols: number): LayoutTileGeometry[] {
  const tiles: LayoutTileGeometry[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      tiles.push({
        id: `t-${r}-${c}-${Math.random().toString(36).slice(2, 6)}`,
        row: r,
        col: c,
        rowSpan: 1,
        colSpan: 1,
        cameraId: null,
        pinned: false,
      });
    }
  }
  return tiles;
}

export function createGateOverviewTemplate(): {
  rows: number;
  cols: number;
  tiles: LayoutTileGeometry[];
} {
  return {
    rows: 3,
    cols: 4,
    tiles: [
      { id: 't-hero', row: 0, col: 0, rowSpan: 2, colSpan: 2, pinned: true },
      { id: 't-r0c2', row: 0, col: 2, rowSpan: 1, colSpan: 1 },
      { id: 't-r0c3', row: 0, col: 3, rowSpan: 1, colSpan: 1 },
      { id: 't-r1c2', row: 1, col: 2, rowSpan: 1, colSpan: 1 },
      { id: 't-r1c3', row: 1, col: 3, rowSpan: 1, colSpan: 1 },
      { id: 't-r2c0', row: 2, col: 0, rowSpan: 1, colSpan: 1 },
      { id: 't-r2c1', row: 2, col: 1, rowSpan: 1, colSpan: 1 },
      { id: 't-r2c2', row: 2, col: 2, rowSpan: 1, colSpan: 1 },
      { id: 't-r2c3', row: 2, col: 3, rowSpan: 1, colSpan: 1 },
    ],
  };
}
