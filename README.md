<p align="center">
  <img src="frontend/public/logos/logo.svg" alt="IT Lab Resource Management" width="420">
</p>

# IT Lab Resource Management

A web application for managing the equipment of an IT laboratory. Keep an inventory of electronic components, development boards, tools and other equipment, track their availability, and consult their status history.

Built collaboratively as a Cloud Computing project and deployed on an **AWS EC2 Ubuntu server**.

**[Open the application](http://3.89.244.113)**

## Features

- Register equipment with a name, category, serial number, location and notes.
- Search by name, serial number or location.
- Filter by category and status, and sort the inventory table.
- Change equipment status and view its dated history.
- Delete equipment and its associated history.
- Export the full inventory as CSV.
- Refresh shared inventory and switch between light and dark themes.
- Keep data in SQLite across server restarts.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | HTML5, CSS3, vanilla JavaScript, Fetch API |
| Backend | Node.js, Express, REST API with JSON |
| Database | SQLite through Node's built-in `node:sqlite` |
| Tests | `node:test`, `node:assert` |
| Hosting | AWS EC2, Ubuntu, Nginx, systemd |

## Run locally

**Requirements:** Node.js **22.13 or newer**, with npm.

From the project root:

```sh
npm ci
npm start
```

Open **http://localhost:3000**. The Node server serves both the interface and the API; a separate frontend server is not required.

SQLite automatically creates the database and tables on first startup. A fresh checkout starts with an empty inventory because database files are excluded from Git.

### Optional configuration

Copy `.env.example` to `.env`:

```powershell
Copy-Item .env.example .env
```

On Linux or macOS, use `cp .env.example .env`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Application port |
| `HOST` | `0.0.0.0` | Address on which the Node server listens |
| `SQLITE_PATH` | `data/labinventory.db` | SQLite database location |

The server loads the root `.env` file at startup. Existing environment variables take precedence. Relative database paths are resolved from the working directory.

## Project structure

```text
frontend/
  index.html                       Interface, CSS and browser JavaScript
  public/logos/                    Logos, favicons and sharing images
backend/
  server.js                        Express server and API routes
  lib/validation.js                Equipment input validation
  test/                            API, validation and database tests
database/
  schema.sql                       SQLite tables, constraints and indexes
  sqlite-repository.js             Data access and transactions
  inventaire_laboratoire_photos.csv Source inventory
deployment/                       Server configuration and operations guide
data/                             Local database files, excluded from Git
.env.example                       Example configuration
package.json                       Dependencies and npm commands
package-lock.json                  Locked dependency versions
```

Public files are served from `frontend/public/`: for example, `/logos/logo.svg`. Backend source files and database files are not served as public assets.

## How it works

```mermaid
flowchart LR
    Browser[Browser interface] -->|JSON requests| API[Express API]
    API -->|Validated SQL operations| Database[(SQLite)]
    Database --> API
    API --> Browser
```

Each inventory record represents one equipment entry. SQLite stores its details and a separate history of status changes. Creation and status changes use transactions; deleting equipment also deletes its history through a foreign-key cascade.

| Field | Details |
| --- | --- |
| Name | Required, up to 80 characters |
| Category | Measurement, Computing, Optics, Chemistry, Safety or Other |
| Serial number | Optional, up to 40 characters |
| Location | Optional, up to 40 characters |
| Status | `available`, `in_use`, `maintenance` or `out` |
| Notes | Optional, up to 200 characters |

IDs and creation/update timestamps are generated automatically. API timestamps use Unix milliseconds.

### Source inventory

The [inventory CSV](database/inventaire_laboratoire_photos.csv) contains **178 products**. These products were imported into the current inventory. Missing categories were assigned `Other` and missing statuses `available`; other missing fields were left empty.

The CSV is a source document, not a database backup. It is **not automatically imported** when the application starts. Actual inventory changes are stored in SQLite.

## REST API

All API routes use `/api`. Write requests use `Content-Type: application/json`.

| Method | Endpoint | Result |
| --- | --- | --- |
| GET | `/api/health` | Checks the API and SQLite connection |
| GET | `/api/equipment` | Lists equipment with status history |
| POST | `/api/equipment` | Creates equipment; returns `201` |
| PATCH | `/api/equipment/:id` | Changes its status |
| DELETE | `/api/equipment/:id` | Deletes equipment and history; returns `204` |

Create requests require `name`, `category` and `status`; `serial`, `location` and `notes` are optional. Status updates accept a body such as `{ "status": "maintenance" }`.

Invalid input returns `400`, missing equipment returns `404`, oversized bodies return `413`, and unexpected server failures return `500`. JSON request bodies are limited to 16 KB.

## Tests

```sh
npm test
```

The test suite covers input validation, API responses, equipment creation, status changes, history, deletion, cascade behavior and persistence after reopening SQLite. Tests use isolated databases and preserve the actual inventory.

## AWS deployment

The application runs on Ubuntu in AWS EC2:

```text
Browser -> Nginx :80 -> Node.js 127.0.0.1:3000 -> SQLite
```

- **Application:** `/opt/it-lab-resource-management/current`, linked to a versioned release.
- **Persistent database:** `/var/lib/it-lab-resource-management/labinventory.db`.
- **Service:** `it-lab-resource-management`, enabled at boot with automatic restart.
- **Public endpoint:** http://3.89.244.113 (HTTP).

Application releases and persistent data are stored separately so updating the code does not replace the inventory. The current endpoint uses the instance's public IP; update the link if that address changes.

See the [deployment guide](deployment/README.md) for service commands and update instructions. A domain, HTTPS and off-server database backups remain to be configured.

## Current scope

This version manages equipment and status history. Quantities, user accounts, administrator/responsible/student roles, and borrowing requests are planned for a later version. Authentication is not implemented in the current application.

Keep `.env`, database files and `node_modules/` out of version control; `.gitignore` already excludes them.
