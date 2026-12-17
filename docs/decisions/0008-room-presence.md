# 0008. Track presence and settle eliminations per pilot

- Status: proposed
- Date: 2026-12-17
- Scope: surge-louis

## Context

A seat can outlive the browser connection. Closing a tab previously left an unattended match running. Losing a headquarters could leave a pilot waiting for the two survivors to finish.

## Decision

Track room connections privately at join and resume. Stop the clock when no connected pilot is still playing. Schedule a departure 15 seconds after the last connection for a seat closes. Resume cancels that departure and restarts the clock if needed. Explicit leave skips the delay.

Credit the loss on the tick a headquarters falls. The eliminated pilot receives a finished arena view even if the remaining players keep playing. The winner field uses -2 when the individual result is known before a winner is available. The final tick and leave only score pilots who were still alive.

## Alternatives considered

Immediate forfeiture on disconnect would penalize a page reload. Counting browser connections to the database alone would let an unrelated lobby tab keep a game alive.

## Consequences

The client must resume its seat after reconnecting. A match with no surviving human ends without simulating a bot-only contest. The final explicit departure or expired seat removes the room and terrain.
