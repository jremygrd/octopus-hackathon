# octopus-hackathon

**Surge**: an isometric, Age-of-Empires-style real-time strategy game built for the Octopus hackathon.
<!-- TODO(owner): pitch, screenshots, demo date. -->

## Start here

| I want to… | Go to |
| --- | --- |
| Contribute (branching, PRs, worktrees) | [CONTRIBUTING.md](CONTRIBUTING.md) |
| Brief an AI agent / know the agent rules | [AGENTS.md](AGENTS.md) |
| Understand the system | [docs/architecture.md](docs/architecture.md) |
| Know why we decided X | [docs/decisions/](docs/decisions/) |
| Run parallel agents safely | [docs/agent-workflow.md](docs/agent-workflow.md) |

## Setup

```sh
scripts/setup.sh
docker compose up --build   # → http://localhost:8080
```

Stack, run and test commands are listed in [AGENTS.md](AGENTS.md#commands) (single source of truth).

## Jouer sur surge-louis

Ouvre [Surge](https://surge-louis.unergie.com), choisis une compagnie et crée un salon.
Partage le code ou le lien, puis lance la partie. Les places libres sont confiées à l’IA.
Consulte le [guide du jeu](docs/jeu.md) pour les commandes, les bâtiments et les coûts.

Un push sur `surge-louis` déclenche le déploiement de cet environnement via GitHub Actions.
Le client utilise la même origine HTTPS/WSS et la base `surge-frontier`.
Les instructions AWS figurent dans [le guide de déploiement](docs/deploy.md).

Avec Chrome installé et Docker Compose lancé, teste trois joueurs depuis la racine du dépôt.

```sh
SURGE_URL=http://127.0.0.1:8080/ npm --prefix client run test:local
```
