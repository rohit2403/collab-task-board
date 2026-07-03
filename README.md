# Real-Time Collaborative Task Board

A "mini-Trello with live sync" — boards → lists → cards, edited by multiple users
simultaneously, with changes appearing instantly for everyone via WebSockets.

> Built to demonstrate backend depth: relational schema design, JWT auth with
> refresh-token rotation, real-time architecture, Redis pub/sub, role-based access
> control, rate limiting, input validation, tests, and containerized deployment.

---

## Tech Stack

| Layer      | Technology                                        |
| ---------- | ------------------------------------------------- |
| Backend    | Node.js + Express (ESM)                           |
| Database   | PostgreSQL + Prisma ORM                           |
| Real-time  | Socket.io (room-per-board) + Redis adapter        |
| Cache/PubSub | Redis (Socket.io fan-out + refresh-token store) |
| Auth       | JWT access + refresh tokens (bcrypt hashing)      |
| Frontend   | React + Vite, @dnd-kit drag-and-drop              |
| Tests      | Jest + Supertest                                  |
| Deploy     | Docker + docker-compose                           |

---

## Architecture

```
                    ┌────────────┐        WebSocket + REST        ┌──────────────┐
   Browser (React)  │  Vite SPA  │ ─────────────────────────────▶│              │
   drag & drop UI   └────────────┘                                │  Express +   │
        ▲   ▲                                                     │  Socket.io   │
        │   │  live events (card:moved, card:created, presence…)  │   server     │
        │   └─────────────────────────────────────────────────── │              │
        │                                                         └───┬─────┬────┘
        │                                                             │     │
        │                                       Prisma ORM            │     │  Redis adapter
        │                                            ▼                │     ▼  (pub/sub + tokens)
        │                                      ┌──────────┐           │  ┌──────────┐
        └───────────── optimistic UI ───────── │ Postgres │◀──────────┘  │  Redis   │
                                               └──────────┘              └──────────┘
```

- **Room-per-board:** each board is a Socket.io room (`board:<id>`). Mutations made
  over REST are broadcast to everyone in that room.
- **Redis adapter:** lets events fan out correctly even when running multiple server
  instances (horizontal scaling).
- **Refresh-token rotation:** refresh tokens are stored (by `jti`) in Redis so they
  can be revoked; each refresh issues a new pair and invalidates the old one.

---

## Database Schema

```
users         → id, email, password_hash, name, created_at
boards        → id, owner_id, title, created_at
board_members → id, board_id, user_id, role (OWNER/EDITOR/VIEWER)
lists         → id, board_id, title, position
cards         → id, list_id, title, description, position, assigned_to, created_at
activity_log  → id, board_id, user_id, action, entity_id, metadata, created_at
```

`position` is a **float** so cards/lists can be reordered by inserting a value
*between* two neighbours (fractional indexing) — no need to renumber siblings on
every drag.

---

## Getting Started

### Option A — Everything in Docker (simplest)

```bash
# From the project root
docker compose up --build
```

- Frontend → http://localhost:8080
- API + WebSocket → http://localhost:4000
- Postgres → localhost:5432, Redis → localhost:6379

The server container runs `prisma migrate deploy` automatically on start.
To seed demo data once containers are up:

```bash
docker compose exec server npm run seed
```

### Option B — Local dev (Node on host, infra in Docker)

1. **Start Postgres + Redis only:**

   ```bash
   docker compose up postgres redis -d
   ```

2. **Backend:**

   ```bash
   cd server
   cp .env.example .env
   npm install
   npm run prisma:migrate      # creates tables
   npm run seed                # optional demo data
   npm run dev                 # http://localhost:4000
   ```

3. **Frontend:**

   ```bash
   cd client
   cp .env.example .env
   npm install
   npm run dev                 # http://localhost:5173
   ```

### Demo credentials (after seeding)

| Email               | Password    |
| ------------------- | ----------- |
| alice@example.com   | password123 |
| bob@example.com     | password123 |

---

## Running Tests

Tests run against a **separate** test database (`collab_board_test`) so they never
touch dev data. With Postgres + Redis running (via `docker compose up postgres redis -d`):

```bash
cd server
cp .env.test.example .env.test

# 1. Create the test database (once)
docker compose exec postgres createdb -U postgres collab_board_test

# 2. Push the schema into the test DB (reads DATABASE_URL from .env.test)
npx prisma db push --schema prisma/schema.prisma   # after: $env:DATABASE_URL from .env.test

# 3. Run the suite
npm test
```

> Tip (PowerShell): the test runner loads `.env.test` automatically via
> `tests/loadEnv.js`. For step 2 you can point Prisma at the test DB inline:
> `$env:DATABASE_URL="postgresql://postgres:postgres@localhost:5432/collab_board_test"; npx prisma db push`

The suite covers the auth flow (register/login/refresh rotation/`/me`) and the
board/list/card flow including role-based access control.

---

## API Overview

| Method | Endpoint                          | Auth | Notes                              |
| ------ | --------------------------------- | ---- | ---------------------------------- |
| POST   | `/api/auth/register`              | –    | Returns user + tokens              |
| POST   | `/api/auth/login`                 | –    | Returns user + tokens              |
| POST   | `/api/auth/refresh`               | –    | Rotates refresh token              |
| POST   | `/api/auth/logout`                | –    | Revokes refresh token              |
| GET    | `/api/auth/me`                    | ✔    | Current user                       |
| GET    | `/api/boards`                     | ✔    | Boards you own or belong to        |
| POST   | `/api/boards`                     | ✔    | Create board                       |
| GET    | `/api/boards/:id`                 | ✔    | Full board (lists + cards)         |
| PATCH  | `/api/boards/:id`                 | ✔    | Rename (EDITOR+)                   |
| DELETE | `/api/boards/:id`                 | ✔    | Delete (OWNER)                     |
| POST   | `/api/boards/:id/members`         | ✔    | Invite by email (OWNER)            |
| GET    | `/api/boards/:id/activity`        | ✔    | Recent activity feed               |
| POST   | `/api/lists`                      | ✔    | Create list (EDITOR+)              |
| PATCH  | `/api/lists/:id`                  | ✔    | Rename / reorder                   |
| DELETE | `/api/lists/:id`                  | ✔    | Delete                             |
| POST   | `/api/cards`                      | ✔    | Create card                        |
| PATCH  | `/api/cards/:id`                  | ✔    | Edit card                          |
| PATCH  | `/api/cards/:id/move`             | ✔    | Move to list + position            |
| DELETE | `/api/cards/:id`                  | ✔    | Delete card                        |

### WebSocket events

- Client → server: `board:join`, `board:leave`, `card:dragging`
- Server → clients: `list:created|updated|deleted`, `card:created|updated|moved|deleted`,
  `member:added|updated|removed`, `board:updated|deleted`, `presence:join|leave`

---

## Project Structure

```
server/
  prisma/schema.prisma        # DB schema + relations
  src/
    config/                   # env, prisma, redis clients
    middleware/               # auth, validation, rate limit, errors
    validators/               # Zod request schemas
    services/                 # access control, activity logging
    realtime/                 # Socket.io emitter helper
    sockets/                  # Socket.io server + auth + rooms
    controllers/              # auth, board, list, card
    routes/                   # Express routers
    app.js / index.js         # app wiring + HTTP/WS bootstrap
  tests/                      # Jest + Supertest integration tests

client/
  src/
    api/                      # axios client (+ refresh) & socket
    context/                  # AuthContext
    components/               # Navbar, List, Card
    pages/                    # Login, Register, Boards, Board
```

---

## Resume bullet

> Built a real-time collaborative task board (React, Node/Express, PostgreSQL,
> Redis, Socket.io) supporting live multi-user editing via WebSocket rooms,
> JWT-based auth with refresh-token rotation, and role-based access control;
> containerized with Docker and covered by Jest/Supertest integration tests.
