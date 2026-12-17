# 0005. Translate the client UI with typed in-repo dictionaries

- Status: proposed
- Date: 2026-12-17
- Deciders: Antoine Sopena

## Context

Surge must be playable in French, English, Spanish, German, Italian and Japanese. The UI is small and
written in plain DOM + TypeScript; more screens (lobby, missions, intro) are coming from parallel branches,
so adding a string must be cheap and a missing translation must be caught before review.

## Decision

A dependency-free module in `client/src/i18n/`: `fr.ts` is the source dictionary, `locales.ts` holds the
other languages typed as `Record<MessageKey, string>` so the compiler rejects a missing or unknown key.
Code calls `t('key', { param })`; static HTML uses `data-i18n="key"`. The language is the saved choice
(`localStorage` `surge-locale`), else the browser's, else French, and can be changed live from the HUD.

## Alternatives considered

- i18next / a library — more features (plurals, lazy loading) than six short dictionaries need, plus a dependency.
- JSON files per language — no compile-time check that every language has every key.
- Translating on the server — the module should stay language-agnostic; it sends keys/data, never UI text.

## Consequences

- New UI text goes in `fr.ts` first; `npm --prefix client run typecheck` then lists every locale to fill.
- Text that must change with the language at runtime re-renders through `onLocaleChange`.
- Phrase strings to avoid plurals (`Players online: {n}`); switch to `Intl.PluralRules` if that stops being enough.
