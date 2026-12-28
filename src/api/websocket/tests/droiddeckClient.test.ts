import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DroidDeckClient } from '../droiddeckClient';
import type { DroidDeckStatus } from '@/shared/lib/droiddeck';
import type { ServerMessage } from '../lib/types';

function parseJson(text: string): unknown {
  const parsed: unknown = JSON.parse(text);
  return parsed;
}

class FakeBridge {
  sent: string[] = [];
  sendResult = true;
  private messageListeners: Array<(text: string) => void> = [];
  private statusListeners: Array<(status: DroidDeckStatus) => void> = [];

  onMessage(fn: (text: string) => void): void {
    this.messageListeners.push(fn);
  }

  onStatus(fn: (status: DroidDeckStatus) => void): void {
    this.statusListeners.push(fn);
  }

  send(text: string): boolean {
    if (!this.sendResult) return false;
    this.sent.push(text);
    return true;
  }

  // Test helpers
  emitStatus(status: DroidDeckStatus): void {
    this.statusListeners.forEach(fn => fn(status));
  }

  emitMessage(message: unknown): void {
    const text = typeof message === 'string' ? message : JSON.stringify(message);
    this.messageListeners.forEach(fn => fn(text));
  }
}

describe('DroidDeckClient', () => {
  let bridge: FakeBridge;
  let client: DroidDeckClient;

  beforeEach(() => {
    bridge = new FakeBridge();
    client = new DroidDeckClient(bridge);
  });

  it('reports a fixed diagnostic URL and no reconnect limits', () => {
    expect(client.getUrl()).toBe('ws://127.0.0.1:8765');
    expect(client.getReconnectAttempts()).toBe(0);
    expect(client.getMaxReconnectAttempts()).toBe(0);
  });

  it('rejects connect when the bridge is missing', async () => {
    const bridgeless = new DroidDeckClient(null);
    await expect(bridgeless.connect()).rejects.toThrow(/window\.droiddeck/);
  });

  it('resolves connect and emits onOpen on the first connected status', async () => {
    const onOpen = vi.fn();
    client.on('onOpen', onOpen);

    const promise = client.connect();
    expect(client.isConnected()).toBe(false);

    bridge.emitStatus('connected');
    await expect(promise).resolves.toBeUndefined();

    expect(client.isConnected()).toBe(true);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('resolves connect immediately when already connected', async () => {
    bridge.emitStatus('connected');
    await expect(client.connect()).resolves.toBeUndefined();
  });

  it('emits onClose when the link drops and onOpen again on reconnect', async () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    client.on('onOpen', onOpen);
    client.on('onClose', onClose);

    bridge.emitStatus('connected');
    bridge.emitStatus('waiting');
    expect(client.isConnected()).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);

    // Second native connect — the app re-arms subscriptions on this.
    bridge.emitStatus('connected');
    expect(client.isConnected()).toBe(true);
    expect(onOpen).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('emits onError and rejects a pending connect on port_busy', async () => {
    const onError = vi.fn();
    client.on('onError', onError);

    const promise = client.connect();
    bridge.emitStatus('port_busy');

    await expect(promise).rejects.toThrow(/8765/);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(client.isConnected()).toBe(false);
  });

  it('keeps a pending connect while waiting for the game', async () => {
    const promise = client.connect();
    bridge.emitStatus('waiting');

    // Still pending — DroidDeck retries natively.
    let settled = false;
    void promise.then(() => { settled = true; });
    await Promise.resolve();
    expect(settled).toBe(false);

    bridge.emitStatus('connected');
    await expect(promise).resolves.toBeUndefined();
  });

  it('refuses to send while not connected', () => {
    expect(client.subscribe('sub', { a: 'b' })).toBe(false);
    expect(bridge.sent).toHaveLength(0);
  });

  it('serializes subscribe/query/command messages as JSON', () => {
    bridge.emitStatus('connected');

    expect(client.subscribe('player.stats', { health: 'player.health' }, 250, false)).toBe(true);
    expect(client.query('q1', { x: 'player.x' })).toBe(true);
    expect(client.command('cmd-1', { command: 'use', formId: '0x123' })).toBe(true);

    const sent: unknown[] = bridge.sent.map(s => parseJson(s));
    expect(sent[0]).toMatchObject({ type: 'subscribe', id: 'player.stats', settings: { frequency: 250, sendOnChange: false } });
    expect(sent[1]).toMatchObject({ type: 'query', id: 'q1' });
    expect(sent[2]).toMatchObject({ type: 'command', id: 'cmd-1', command: 'use', formId: '0x123' });
  });

  it('returns false and keeps state when bridge.send refuses', () => {
    bridge.emitStatus('connected');
    bridge.sendResult = false;

    expect(client.query('q1', { x: 'player.x' })).toBe(false);
    expect(bridge.sent).toHaveLength(0);
  });

  it('gates commands behind setCommandsEnabled', () => {
    bridge.emitStatus('connected');
    client.setCommandsEnabled(false);

    expect(client.command('cmd-1', { command: 'use' })).toBe(false);
    expect(bridge.sent).toHaveLength(0);

    // Background commands bypass the gate (respectCommandsGate=false).
    client.setCommandsEnabled(false);
    expect(client.command('cmd-2', { command: 'file_download', path: 'x.gfx' }, false)).toBe(true);
  });

  it('delivers parsed incoming messages to handlers', () => {
    const seen: ServerMessage[] = [];
    client.onMessage(msg => seen.push(msg));

    const data = { type: 'data', id: 'player.stats', ts: 123, fields: { health: 80 } };
    bridge.emitMessage(data);
    bridge.emitMessage({ type: 'heartbeat', ts: 124 });
    // Garbage and typeless messages must not throw or reach handlers.
    bridge.emitMessage('not json');
    bridge.emitMessage({ id: 'no-type' });

    expect(seen).toEqual([data, { type: 'heartbeat', ts: 124 }]);
  });

  it('delivers command results with unknown ids without error', () => {
    const seen: ServerMessage[] = [];
    client.onMessage(msg => seen.push(msg));

    bridge.emitMessage({ type: 'commandResult', id: 'cmd-unknown', success: false, error: 'nope' });
    expect(seen).toHaveLength(1);
  });

  it('disconnect clears connected state and rejects a pending connect', async () => {
    const promise = client.connect();
    bridge.emitStatus('connected');
    await promise;

    client.disconnect();
    expect(client.isConnected()).toBe(false);

    const pending = client.connect();
    client.disconnect();
    await expect(pending).rejects.toThrow(/disconnect/);
  });
});
