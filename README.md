# octopus-hackathon

**Surge** — *Unplug your enemies.* An isometric, Age-of-Empires-style real-time strategy game built for the Octopus hackathon.
<!-- TODO(owner): pitch, screenshots, demo date. -->

## Start here

| I want to… | Go to |
| --- | --- |
| Contribute (branching, PRs, worktrees) | [CONTRIBUTING.md](CONTRIBUTING.md) |
| Brief an AI agent / know the agent rules | [AGENTS.md](AGENTS.md) |
| Know the game (rules, factions, events) | [docs/game-design.md](docs/game-design.md) |
| Understand the system | [docs/architecture.md](docs/architecture.md) |
| Know why we decided X | [docs/decisions/](docs/decisions/) |
| Run parallel agents safely | [docs/agent-workflow.md](docs/agent-workflow.md) |

## Setup

```sh
scripts/setup.sh
docker compose up --build   # → http://localhost:8080
```

Stack, run and test commands are listed in [AGENTS.md](AGENTS.md#commands) (single source of truth).
