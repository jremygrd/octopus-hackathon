# 0007. Translate the client UI with typed in-repo dictionaries

- Status: proposed
- Date: 2026-12-17
- Deciders: Antoine Sopena

## Context

Surge must be playable in French, English, Spanish, German, Italian and Japanese. The client is plain DOM +
TypeScript; the SpacetimeDB module and the shared rules (`server/src/game.ts`, `equipment.ts`) produce
French names and error messages that the client shows as they are. Adding a string must stay cheap, and a
missing translation must be caught before review.

## Decision

A dependency-free module in `client/src/i18n/`: `fr.ts` is the source dictionary, every other language
(`en.ts`, `es.ts`, `de.ts`, `it.ts`, `ja.ts`) is typed `Messages`, so the compiler rejects a missing or
unknown key. Code calls `t('key', { param })`; static HTML uses `data-i18n="key"` for text and
`data-i18n-<attribute>="key"` for `title`, `aria-label`, `placeholder`… The language is the saved choice
(`localStorage` `surge-locale`), else the browser's, else French, and can be changed from the mode
selection screen and from the strategy and Power Rush lobbies. Power Rush texts live in `rush.fr.ts`,
spread into `fr.ts`, so one key set (and one compile-time check) covers both modes.

The module stays language-agnostic: faction names (`faction.N.*`) are translated on the client by team
index, and server messages are matched against the `server.*` keys, whose French text is the exact message
the module sends.

## Alternatives considered

- i18next / a library — plurals and lazy loading are not needed for six small dictionaries; adds a dependency.
- JSON files per language — no compile-time check that every language has every key.
- Sending message keys from the module — cleaner, but changes reducers and needs a coordinated deploy of
  server and client; the text match is enough while messages are few.

## Consequences

- New UI text goes in `fr.ts` first; `npm --prefix client run typecheck` then lists every language to fill.
- A server message whose French text changes must change in `fr.ts` too, or it shows untranslated (in French).
- Import the module as `./i18n/index.ts`: the client tests run under plain Node, which needs the extension.
  Outside a browser the language is always French.
- Phrase sentences so an inserted name reads correctly whatever its gender (`Build: {plant}`).
