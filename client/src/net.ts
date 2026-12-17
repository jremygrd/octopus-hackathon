// Connection to the SpacetimeDB module. The browser always talks to its own origin:
// nginx (Docker/AWS) or the Vite proxy (dev) forwards /v1/* to SpacetimeDB.
import type { Identity } from 'spacetimedb';
import type { MessageKey } from './i18n';
import { DbConnection, tables } from './module_bindings';

const DB_NAME = import.meta.env.VITE_SPACETIME_DB ?? 'octopus';
const TOKEN_KEY = `spacetime-token:${DB_NAME}`;

export interface ConnectHandlers {
  onReady(conn: DbConnection, identity: Identity): void;
  /** A translation key plus its params, so the HUD can re-render it when the language changes. */
  onStatus(key: MessageKey, params?: Record<string, string>): void;
}

export function connect({ onReady, onStatus }: ConnectHandlers): DbConnection {
  const wsUri = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
  return DbConnection.builder()
    .withUri(wsUri)
    .withDatabaseName(DB_NAME)
    .withToken(localStorage.getItem(TOKEN_KEY) ?? undefined)
    .withAutomaticReconnect()
    .onConnect((conn, identity, token) => {
      localStorage.setItem(TOKEN_KEY, token);
      onStatus('status.connected');
      conn
        .subscriptionBuilder()
        .onApplied(() => onReady(conn, identity))
        .subscribe([tables.player, tables.unit]);
    })
    .onAutomaticReconnect((_conn, _identity, token) => {
      localStorage.setItem(TOKEN_KEY, token);
      onStatus('status.reconnected');
    })
    .onDisconnect(() => onStatus('status.disconnected'))
    .onConnectError((_ctx, err) => {
      // A token from a wiped server is rejected: forget it so the next load gets a fresh identity.
      localStorage.removeItem(TOKEN_KEY);
      onStatus('status.connectError', { error: err.message });
    })
    .build();
}
