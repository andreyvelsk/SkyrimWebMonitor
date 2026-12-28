import type { EquippedHand } from '@/shared/lib/types';

// ============================================================================
// Shared Types (from protocol.ts)
// ============================================================================

export type CommandType =
  | 'equip'
  | 'unequip'
  | 'use'
  | 'drop'
  | 'favorite'
  | 'equip_spell'
  | 'unequip_spell'
  | 'favorite_spell'
  | 'equip_shout'
  | 'unequip_shout'
  | 'favorite_shout'
  | 'hotkey_set'
  | 'hotkey_clear'
  | 'hotkey_trigger'
  | 'quest_set_active'
  | 'player_marker_set'
  | 'player_marker_clear'
  | 'fast_travel'
  | 'read_book'
  | 'file_download'
  | 'texture_preview';

export type EquipHand = EquippedHand;

export type HotkeySlot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

// ============================================================================
// Client → Server Messages
// ============================================================================

interface BaseMessage {
  type: string;
}

export interface SubscribeMessage extends BaseMessage {
  type: 'subscribe';
  id: string;
  settings?: {
    frequency?: number;
    sendOnChange?: boolean;
  };
  fields: Record<string, string>;
}

export interface UnsubscribeMessage extends BaseMessage {
  type: 'unsubscribe';
  id?: string;
}

export interface QueryMessage extends BaseMessage {
  type: 'query';
  id: string;
  fields: Record<string, string>;
}

export interface UnsubscribeAllMessage extends BaseMessage {
  type: 'unsubscribe_all';
}

export interface HeartbeatMessage extends BaseMessage {
  type: 'heartbeat';
}

export interface CommandMessage extends BaseMessage {
  type: 'command';
  id: string;
  command: CommandType;
  formId?: string;
  hand?: EquipHand;
  count?: number;
  slot?: HotkeySlot;
  active?: boolean;
  x?: number;
  y?: number;
  z?: number;
  path?: string;
 maxSize?: number;
}

export interface SendCommandOptions {
  command: CommandType;
  formId?: string;
  active?: boolean;
  hand?: EquipHand;
  count?: number;
  slot?: HotkeySlot;
  x?: number;
  y?: number;
  z?: number;
  path?: string;
 /** texture_preview: cap the longest side of the returned image. */
 maxSize?: number;
}

export type ClientMessage =
  | SubscribeMessage
  | UnsubscribeMessage
  | UnsubscribeAllMessage
  | QueryMessage
  | HeartbeatMessage
  | CommandMessage;

// ============================================================================
// Server → Client Messages
// ============================================================================

export interface DataMessage extends BaseMessage {
  type: 'data';
  id: string;
  ts: number;
  fields: Record<string, unknown>;
}

export interface HeartbeatResponseMessage extends BaseMessage {
  type: 'heartbeat';
  ts: number;
}

export interface ErrorMessage extends BaseMessage {
  type: 'error';
  message: string;
}

export interface FileDownloadResultData {
  mimeType: string;
  size: number;
  dataBase64: string;
}

export interface TexturePreviewResultData {
 mimeType: string;
 width: number;
 height: number;
 imageBase64: string;
}

export interface CommandResultMessage extends BaseMessage {
  type: 'commandResult';
  id: string;
  success: boolean;
  error?: string;
  data?:
    | FileDownloadResultData
    | TexturePreviewResultData;
}

export type ServerMessage =
  | DataMessage
  | HeartbeatResponseMessage
  | ErrorMessage
  | CommandResultMessage;

// ============================================================================
// WebSocket client types (from types.ts)
// ============================================================================

export type MessageHandler = (_message: ServerMessage) => void;

/**
 * Public surface shared by the browser WebSocket client and the DroidDeck
 * bridge client, consumed by the websocket Pinia store.
 */
export interface WebSocketClientLike {
  getReconnectAttempts(): number;
  getMaxReconnectAttempts(): number;
  getUrl(): string;
  connect(): Promise<void>;
  reconnect(): Promise<void>;
  disconnect(): void;
  subscribe(
    _id: string,
    _fields: Record<string, string>,
    _frequency?: number,
    _sendOnChange?: boolean
  ): boolean;
  unsubscribe(_id?: string): boolean;
  unsubscribeAll(): boolean;
  query(_id: string, _fields: Record<string, string>): boolean;
  setCommandsEnabled(_enabled: boolean): void;
  command(_id: string, _options: SendCommandOptions, _respectCommandsGate?: boolean): boolean;
  isConnected(): boolean;
  onMessage(_handler: MessageHandler): RegistrationCleanup;
  on(_event: string, _callback: EventCallback): RegistrationCleanup;
}

export type EventCallback = (_data?: unknown) => void;

export interface RegistrationCleanup {
  (): void;
}