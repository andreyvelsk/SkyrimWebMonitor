/**
 * DroidDeck bottom-screen companion bridge.
 *
 * When the app is built as a `.ddcompanion` package (`VITE_DROIDDECK=true`),
 * DroidDeck serves the page and owns the WebSocket connection to the game
 * (SkyrimWebSocket on ws://127.0.0.1:8765). The page must NOT open sockets
 * itself (the host CSP blocks `connect-src` to anything but 'self'); instead
 * it talks through `window.droiddeck`, injected by `/droiddeck/bridge.js`.
 */

export type DroidDeckStatus = 'waiting' | 'connected' | 'port_busy';

export interface DroidDeckInfo {
  appId?: string;
  id?: string;
  version?: string;
  gameFiles?: boolean;
  commands?: boolean;
}

export interface DroidDeckBridge {
  info?: DroidDeckInfo;
  /** Registers a callback invoked with every raw message (string) from the mod. */
  onMessage(fn: (_text: string) => void): void;
  /** Registers a callback invoked with 'waiting' | 'connected' | 'port_busy'. */
  onStatus(fn: (_status: DroidDeckStatus) => void): void;
  /** Sends one message to the mod; false when not connected / no permission. */
  send(text: string): boolean;
  /** Reads a file from the game's folder (needs game-files:read). */
  readGameFile?(path: string): Promise<ArrayBuffer>;
  /** A URL for the game file, usable in <img> / fetch. */
  gameFileUrl?(path: string): string;
  /** A short vibration. */
  haptic?(ms: number): void;
}

declare global {
  interface Window {
    droiddeck?: DroidDeckBridge;
  }
}

/** True for `.ddcompanion` builds (compile-time constant per build profile). */
export function isDroidDeckBuild(): boolean {
  return import.meta.env.VITE_DROIDDECK === 'true';
}

/** The bridge injected by `/droiddeck/bridge.js`, or null outside DroidDeck. */
export function getDroidDeckBridge(): DroidDeckBridge | null {
  return typeof window !== 'undefined' && window.droiddeck ? window.droiddeck : null;
}

export function hasDroidDeckBridge(): boolean {
  return getDroidDeckBridge() !== null;
}
