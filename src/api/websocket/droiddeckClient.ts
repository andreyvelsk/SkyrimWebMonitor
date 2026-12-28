import type {
  ClientMessage,
  ServerMessage,
  SubscribeMessage,
  UnsubscribeMessage,
  UnsubscribeAllMessage,
  QueryMessage,
  CommandMessage,
  SendCommandOptions,
  MessageHandler,
  EventCallback,
  RegistrationCleanup,
} from './lib/types';
import { getDroidDeckBridge, isDroidDeckBuild, type DroidDeckBridge, type DroidDeckStatus } from '@/shared/lib/droiddeck';
import { logger } from '@/shared/lib/utils/logger';

/**
 * WebSocket-compatible client that talks through the DroidDeck companion
 * bridge (`window.droiddeck`) instead of opening a browser WebSocket.
 *
 * Differences from the browser `WebSocketClient`:
 *  - the connection is owned by DroidDeck, which reconnects natively
 *    (~every 3 s) — no client-side reconnect attempts or limits;
 *  - no client-side heartbeat: the native link is managed by the host;
 *  - status mapping:
 *      'connected'            → onOpen
 *      connected → 'waiting'  → onClose (server dropped all subscriptions;
 *                               the app re-arms them on the next onOpen)
 *      'port_busy'            → onError (something else holds port 8765)
 *
 * The JSON protocol (subscribe / query / command / data / commandResult)
 * is identical to the browser transport.
 */
export class DroidDeckClient {
  private bridge: DroidDeckBridge | null;
  private connected = false;
  private commandsEnabled: boolean = true;
  private messageHandlers: MessageHandler[] = [];
  private eventCallbacks: Map<string, EventCallback[]> = new Map();
  private pendingConnect: { resolve: () => void; reject: (_error: Error) => void } | null = null;

  constructor(bridge: DroidDeckBridge | null = isDroidDeckBuild() ? getDroidDeckBridge() : null) {
    this.bridge = bridge;

    this.eventCallbacks.set('onOpen', []);
    this.eventCallbacks.set('onClose', []);
    this.eventCallbacks.set('onError', []);
    this.eventCallbacks.set('onMessage', []);
    this.eventCallbacks.set('onReconnecting', []);
    this.eventCallbacks.set('onReconnectFailed', []);

    if (this.bridge) {
      this.bridge.onStatus((status) => this.handleStatus(status));
      this.bridge.onMessage((text) => this.handleMessage(text));
    }
  }

  getReconnectAttempts(): number {
    // Reconnection is handled natively by DroidDeck.
    return 0;
  }

  getMaxReconnectAttempts(): number {
    return 0;
  }

  getUrl(): string {
    // Diagnostic only — the page never connects to this URL itself;
    // the endpoint is declared in companion.json and owned by DroidDeck.
    return 'ws://127.0.0.1:8765';
  }

  private settlePendingConnect(): void {
    const pending = this.pendingConnect;
    this.pendingConnect = null;
    pending?.resolve();
  }

  private rejectPendingConnect(error: Error): void {
    const pending = this.pendingConnect;
    this.pendingConnect = null;
    pending?.reject(error);
  }

  private handleStatus(status: DroidDeckStatus): void {
    if (status === 'connected') {
      if (!this.connected) {
        logger.log('DroidDeck bridge connected');
        this.connected = true;
        this.settlePendingConnect();
        this.emit('onOpen');
      }
      return;
    }

    // 'waiting' or 'port_busy': the link to the game is down. If we were
    // connected, mirror it as a close so the app clears subscriptions and
    // fails pending commands; the next 'connected' triggers re-arming.
    if (this.connected) {
      logger.log(`DroidDeck bridge link lost (${status})`);
      this.connected = false;
      this.emit('onClose');
    }

    if (status === 'port_busy') {
      const error = new Error(
        'Port 8765 is already in use (port_busy). Another client may be connected to SkyrimWebSocket.'
      );
      this.emit('onError', error);
      this.rejectPendingConnect(error);
    }
    // 'waiting': keep the pending connect() promise unresolved — DroidDeck
    // retries natively and will report 'connected' once the game appears.
  }

  /**
   * Wait for the DroidDeck-managed connection. Unlike the browser client
   * this never times out or gives up: the host retries until the game's
   * WebSocket server shows up.
   */
  connect(): Promise<void> {
    if (this.isConnected()) return Promise.resolve();

    if (!this.bridge) {
      return Promise.reject(
        new Error('DroidDeck bridge (window.droiddeck) is not available — /droiddeck/bridge.js must load first')
      );
    }

    // Replace any pending connect from a previous call.
    this.rejectPendingConnect(new Error('Connection attempt superseded'));

    return new Promise((resolve, reject) => {
      this.pendingConnect = { resolve, reject };
    });
  }

  /**
   * Manual reconnect: DroidDeck owns the link, so this is just a wait for
   * the next native 'connected' status.
   */
  reconnect(): Promise<void> {
    return this.connect();
  }

  /**
   * Logically detach. The physical connection stays under DroidDeck's
   * control (it is shared with the companion panel itself).
   */
  disconnect(): void {
    this.connected = false;
    this.rejectPendingConnect(new Error('Connection attempt cancelled by disconnect'));
  }

  private send(message: ClientMessage): boolean {
    if (!this.bridge || !this.connected) {
      console.warn('DroidDeck bridge is not connected');
      return false;
    }

    try {
      const ok = this.bridge.send(JSON.stringify(message));
      if (!ok) {
        console.warn('DroidDeck bridge refused to send (not connected or no commands permission)');
      }
      return ok;
    } catch (error) {
      console.error('Failed to send message via DroidDeck bridge:', error);
      return false;
    }
  }

  subscribe(
    id: string,
    fields: Record<string, string>,
    frequency: number = 500,
    sendOnChange: boolean = true
  ): boolean {
    const message: SubscribeMessage = {
      type: 'subscribe',
      id,
      settings: {
        frequency: Math.max(50, frequency),
        sendOnChange,
      },
      fields,
    };
    return this.send(message);
  }

  unsubscribe(id?: string): boolean {
    const message: UnsubscribeMessage = {
      type: 'unsubscribe',
      ...(id && { id }),
    };
    return this.send(message);
  }

  unsubscribeAll(): boolean {
    const message: UnsubscribeAllMessage = {
      type: 'unsubscribe_all',
    };
    return this.send(message);
  }

  query(id: string, fields: Record<string, string>): boolean {
    const message: QueryMessage = {
      type: 'query',
      id,
      fields,
    };
    return this.send(message);
  }

  private handleMessage(rawData: string): void {
    try {
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
      const message: ServerMessage = JSON.parse(rawData) as ServerMessage;

      if (!message.type) {
        console.warn('Received message without type field:', message);
        return;
      }

      this.messageHandlers.forEach(handler => handler(message));
      this.emit('onMessage', message);
    } catch (error) {
      console.error('Failed to parse message:', error);
    }
  }

  setCommandsEnabled(enabled: boolean): void {
    this.commandsEnabled = enabled;
  }

  command(id: string, options: SendCommandOptions, respectCommandsGate: boolean = true): boolean {
    if (respectCommandsGate && !this.commandsEnabled) {
      console.warn('Commands are currently disabled (canAct=false), ignoring command');
      return false;
    }

    const { command, formId, active, hand, count, slot, x, y, z, path, maxSize } = options;
    const message: CommandMessage = {
      type: 'command',
      id,
      command,
      ...(formId !== undefined && { formId }),
      ...(active !== undefined && { active }),
      ...(hand !== undefined && { hand }),
      ...(count !== undefined && { count }),
      ...(slot !== undefined && { slot }),
      ...(x !== undefined && { x }),
      ...(y !== undefined && { y }),
      ...(z !== undefined && { z }),
      ...(path !== undefined && { path }),
      ...(maxSize !== undefined && { maxSize }),
    };
    return this.send(message);
  }

  isConnected(): boolean {
    return this.connected;
  }

  onMessage(handler: MessageHandler): RegistrationCleanup {
    this.messageHandlers.push(handler);
    return () => {
      this.messageHandlers = this.messageHandlers.filter(h => h !== handler);
    };
  }

  on(event: string, callback: EventCallback): RegistrationCleanup {
    if (!this.eventCallbacks.has(event)) {
      this.eventCallbacks.set(event, []);
    }

    const callbacks = this.eventCallbacks.get(event) ?? [];
    callbacks.push(callback);

    return () => {
      const index = callbacks.indexOf(callback);
      if (index > -1) {
        callbacks.splice(index, 1);
      }
    };
  }

  private emit(event: string, data?: unknown): void {
    const callbacks = this.eventCallbacks.get(event);
    if (callbacks) {
      callbacks.forEach(callback => callback(data));
    }
  }
}
