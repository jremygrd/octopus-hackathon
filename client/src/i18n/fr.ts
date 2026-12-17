// Source language: every other locale must provide exactly these keys (checked by the compiler).
export const fr = {
  'hud.language': 'Langue',
  'hud.help': 'Clic gauche : sélectionner tes unités (glisser pour une zone) · Clic droit : déplacer · Molette : zoom',
  'hud.playersOnline': 'Joueurs en ligne : {n}',
  'status.connecting': 'Connexion…',
  'status.connected': 'Connecté',
  'status.reconnected': 'Reconnecté',
  'status.disconnected': 'Déconnecté, nouvelle tentative…',
  'status.connectError': 'Connexion impossible : {error}',
} as const;

export type MessageKey = keyof typeof fr;
export type Messages = Record<MessageKey, string>;
