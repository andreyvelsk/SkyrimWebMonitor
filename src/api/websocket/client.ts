import { WebSocketClient } from './websocket';
import { DroidDeckClient } from './droiddeckClient';
import type { WebSocketClientLike } from './lib/types';
import { isDroidDeckBuild, hasDroidDeckBridge } from '@/shared/lib/droiddeck';

// Singleton instance. In `.ddcompanion` builds (VITE_DROIDDECK=true, with the
// host-provided /droiddeck/bridge.js loaded) the DroidDeck bridge transport
// is used; every other build keeps the browser WebSocket client.
let instance: WebSocketClientLike | null = null;

export function getWebSocketClient(): WebSocketClientLike {
  if (!instance) {
    instance =
      isDroidDeckBuild() && hasDroidDeckBridge()
        ? new DroidDeckClient()
        : new WebSocketClient();
  }
  return instance;
}
