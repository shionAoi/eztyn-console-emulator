<div align="center">

<img src="client/src/console-logo.svg" alt="EZTYN Console Simulator logo" width="84" height="84" />

<h1>EZTYN Console Simulator</h1>

<p>
  <strong>An independent local AWS-style web console compatible with AWS Emulator (<code>aws-emulator</code>).</strong><br />
  Browse, inspect, and manage 95 AWS services locally through a lightweight Node.js BFF that signs requests with AWS SDK v3 and trusts your emulator's self-signed CA — zero browser credentials, zero CORS or TLS friction.
</p>

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/AWS%20Emulator-aws--emulator%20compatible-22C55E?style=flat-square&logo=amazonaws&logoColor=white" alt="AWS Emulator compatible" />
  <img src="https://img.shields.io/badge/Catalog-95%20Services%20%C2%B7%20160%20Resources-0EA5E9?style=flat-square" alt="95 Services and 160 Resources" />
  <img src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 18" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Fastify-5-000000?style=flat-square&logo=fastify&logoColor=white" alt="Fastify 5" />
  <img src="https://img.shields.io/badge/UI-Cloudscape%20Design-232F3E?style=flat-square" alt="Cloudscape Design System" />
  <img src="https://img.shields.io/badge/AWS%20SDK-v3-FF9900?style=flat-square&logo=amazonaws&logoColor=white" alt="AWS SDK v3" />
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Compose" />
</p>

<p>
  <a href="#quick-start">Quick Start</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#features">Features</a> ·
  <a href="#configuration-bff">Configuration</a> ·
  <a href="#extending-the-catalog--bff-api">API</a> ·
  <a href="#verification--checks">Development</a>
</p>

<br />

<img src="docs/assets/dashboard.png" alt="EZTYN Console Simulator Dashboard showing Emulator health, regional resource overview, and recently visited services" width="100%" />

</div>

---

## At a Glance

- **Broad Service Coverage:** 95 installed AWS SDK v3 services, 160 catalog resource types, 102 create templates, and 87 actions — plus an API Explorer fallback for any operation.
- **Zero Browser Credentials:** The browser only communicates with the local Fastify BFF (`/server`), which reads `ca.pem` and `emulator_credentials` on disk and signs requests via SigV4.
- **Auto-Reloading Trust & Auth:** Automatically reloads `ca.pem` and `emulator_credentials` whenever their `mtime` changes (such as on emulator restart) or after any auth/TLS error, with fallback when `--auth off` is active.
- **Native Cloudscape Experience:** Built with `@cloudscape-design/components` for familiar tables, split panels, dark/light modes, density toggles, favorites, and `Alt+S` global search.
- **Flexible Deployment:** Connect to an already-running emulator container, auto-detect with `npm run up`, run an isolated managed stack, or develop natively without Docker.

---

## Screenshots

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/lambda-functions.png" alt="Lambda Functions list view in EZTYN Console Simulator" width="100%" />
      <br />
      <sub><strong>Lambda Functions</strong> — inspect configurations, environment variables, versions, and invoke test events</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/eventbridge-buses.png" alt="EventBridge Event buses list view in EZTYN Console Simulator" width="100%" />
      <br />
      <sub><strong>EventBridge</strong> — browse event buses, rules, archives, connections, and jump to Service API Explorer</sub>
    </td>
  </tr>
</table>

---

## Architecture

```mermaid
flowchart LR
  Browser["Browser<br/>React 18 + Cloudscape UI"] -->|"HTTP :4057 (or Vite :5173)"| BFF["Node.js Fastify BFF (/server)<br/>AWS SDK v3 + SigV4 Signing"]
  BFF -->|"HTTPS :9297 (CA-verified)"| Emulator["aws-emulator<br/>Local AWS Emulation"]
  Shared["~/.aws/emulator/&lt;port&gt;/<br/>ca.pem &amp; emulator_credentials"] -.->|"Read-only mount (/emulator-data:ro)<br/>auto-reloaded on mtime / auth / TLS error"| BFF
```

---

## Quick Start

**Already running an emulator on `127.0.0.1:9297` with files in `~/.aws/emulator`?**
Run this from the repository root, then open [http://127.0.0.1:4057](http://127.0.0.1:4057):

```sh
docker compose up --build -d
```

No `.env` file or image name is needed. The base Compose file defines **only the console**. `--build` builds EZTYN, not the emulator. Closing the console with `docker compose down console` leaves the external emulator running.

| What you want | What to run | What selects the emulator |
| --- | --- | --- |
| Connect to an existing instance | `docker compose up --build -d` | Host port and shared files, regardless of container name |
| Reuse it if present, otherwise build both | `npm run up` | Exact container name `aws-emulator` |
| Explicitly create a separate emulator and console | Use both Compose files as shown below | Managed configuration, optionally a prebuilt image |

<details>
<summary><strong>Connect to an existing emulator</strong></summary>

The console uses host networking to reach `https://127.0.0.1:9297`. It reads the CA and credentials through a read-only mount. It does not start, restart, or reconfigure the emulator. Use Linux or enable host networking in Docker Desktop. Resource operations in the UI still affect the emulator you connect to.

If your settings differ, put **only the values you need to change** in `.env`:

```dotenv
EMULATOR_PORT=9297
EMULATOR_HOST_DIR=~/.aws/emulator
```

Use the published host port and the directory **above** the port folder. For example, the console must be able to read `~/.aws/emulator/9297/ca.pem` and, when authentication is enabled, `emulator_credentials` beside it. Check the connection at [http://127.0.0.1:4057/api/health](http://127.0.0.1:4057/api/health). If no emulator is listening, this command does **not** create one.

</details>

<details>
<summary><strong>Automatically choose which containers to start (<code>npm run up</code> / <code>npm run down</code>)</strong></summary>

With Node.js and Docker Compose v2.24.6 or later, run `npm run up`. Leave `EMULATOR_IMAGE` unset or empty for the default build. The launcher checks for a **container**, not a downloaded image:

- **`aws-emulator` is running:** start only the console using the connection settings above.
- **It exists but is stopped or paused:** exit without changing it. Start or resume it yourself first.
- **No container has that name:** create the host directory and start both services. The console waits for the project-managed emulator to pass its health check.
- **Docker lookup fails:** stop without starting either service.

Use `npm run down` with the same project and settings. It checks the name again and targets only the console if the external container exists; otherwise it tears down the managed stack. If your emulator has a different name, use the console-only command instead.

</details>

<details>
<summary><strong>Explicitly create both containers (including prebuilt image mode)</strong></summary>

You do **not** need to remove your existing container or image. Adding the second Compose file selects managed mode. Clearing `EMULATOR_IMAGE` alone does not switch modes.

This example keeps an existing emulator on port 9297 untouched by using a **different port and data directory**. Only one console can listen on port 4057 at a time. Stop the console-only service first if it is running. Run these commands in the same shell:

```sh
export EMULATOR_PORT=9298
export EMULATOR_HOST_DIR="$HOME/.aws/eztyn-lab"
export EMULATOR_IMAGE=
mkdir -p "$EMULATOR_HOST_DIR"
docker compose -p eztyn-lab -f docker-compose.yml -f docker-compose.managed.yml up --build -d
```

If no other emulator uses the default port or directory, you can omit the first two exports and use `mkdir -p "$HOME/.aws/emulator"` with the defaults. Never share a writable data directory between running emulators.

**Use a prebuilt image instead of building the emulator:** keep the port and directory setup above, but replace the final `up --build` command with the following. Set `EMULATOR_IMAGE` to a compatible local image tag. For a registry image, pull it first. This creates a **new container** from the image; it does not connect to an existing instance or copy its resources.

```sh
export EMULATOR_IMAGE=aws-emulator:latest
docker compose -p eztyn-lab -f docker-compose.yml -f docker-compose.managed.yml build console
docker compose -p eztyn-lab -f docker-compose.yml -f docker-compose.managed.yml up --no-build --pull never -d
```

Do not use `npm run up` or managed `up --build` to preserve a prebuilt tag: they can rebuild the emulator under that tag. The image must support the managed service's startup arguments, TLS settings, and health check.

To remove only the example stack and return to your usual shell settings:

```sh
docker compose -p eztyn-lab -f docker-compose.yml -f docker-compose.managed.yml down
unset EMULATOR_PORT EMULATOR_HOST_DIR EMULATOR_IMAGE
```

</details>

<details>
<summary><strong>Develop without Docker</strong></summary>

With the emulator already running on the host:

```sh
npm install
npm run dev        # BFF on :4057, Vite on http://localhost:5173
```

Production build without Docker: `npm run build && npm start` (the BFF serves `client/dist`).

</details>

---

## Features

| Area | Capabilities |
| --- | --- |
| **Console Home** | Regional counts with a customizable overview, recently visited services, favorites, connection details, and the actual local STS identity when available. Region, visual mode, density, favorites, and overview choices are stored in the browser. |
| **Search (`Alt+S`)** | Press `Alt+S` for services and features. Enter a resource name or identifier and press Enter to search the selected region. Resource search lists catalog sources through the BFF (up to four at a time); limit it to one service with the selector. Failed sources are reported separately. |
| **Service Catalog** | 95 services, 160 catalog resource types, 102 create templates, and 87 actions. List pages follow common continuation tokens. Use table preferences to choose columns, page size, and density, and review the selected resource and request before applying a change. |
| **S3** | Browse prefixes, create folders, upload, preview, download, copy, inspect bucket properties, manage versioning, and browse or delete specific versions. Deleting a specific version is permanent. |
| **Lambda** | See triggers and destinations in a function overview, and add or remove them. Create functions from a ZIP or S3, update code and configuration, manage environment variables, publish versions, and invoke functions with a JSON test event. Wait for the function to become active before applying more changes. |
| **DynamoDB** | Manage tables, scan or query a table or index, filter, page through results, and edit items. Use DynamoDB JSON for binary values, sets, and precise numbers. Keys cannot be changed in place. |
| **SQS & SNS** | Standard and FIFO options, queue configuration, polling and message deletion, publishing, and subscriptions. For SNS delivery to SQS, grant the topic permission to send to the target queue in its queue policy; creating a subscription does not grant this permission. |
| **IAM, STS, SSM & Secrets** | Inspect caller identity, access key metadata, and policies; create and delete users, roles, and customer-managed policies. Parameter Store and Secrets Manager support text CRUD. |
| **CloudWatch Logs** | Log groups, streams, event paging, live tail refresh, filters, configuration, tags, log events, and Logs Insights queries. |
| **API Explorer** | Select an installed SDK client and operation, use guided fields or JSON, then choose Execute. Nested inputs use JSON. Top-level field names are case-sensitive; unrecognized fields are rejected. Deep links such as `/explorer?service=s3&operation=ListBuckets` select the operation without executing it. |

> [!NOTE]
> This is a local console, not the hosted AWS console. The SDK catalog describes request shapes, not which operations your emulator implements. Unsupported operations can return HTTP 501 or `NotImplemented`. Some resource links open the service list rather than a dedicated detail page. The app does not simulate successful responses. Keep the BFF on loopback: it can read or modify local resources, including secret values.

---

## Configuration (BFF)

| Variable | Default | Notes |
| --- | --- | --- |
| `EMULATOR_ENDPOINT` | `https://127.0.0.1:9297` | `https://aws-emulator:9297` in managed mode only |
| `EMULATOR_PORT` | `9297` | Selects `<EMULATOR_DATA_DIR>/<port>/` |
| `EMULATOR_DATA_DIR` | `~/.aws/emulator` | `/emulator-data` (read-only) in Compose |
| `PORT` / `HOST` | `4057` / `127.0.0.1` | BFF listen address |

`ca.pem` and `emulator_credentials` are reloaded whenever their `mtime` changes (the emulator rewrites them on every restart) and after any auth or TLS error. If `emulator_credentials` is missing (`--auth off`), dummy keys are used.

---

## Extending the Catalog & BFF API

### Adding a service or resource type

1. Install the SDK package in the server workspace: `npm i -w server @aws-sdk/client-<name>` (the BFF allows exactly the installed `@aws-sdk/client-*` packages).
2. Add a `ServiceDef` / `r(...)` entry to [`client/src/catalog.ts`](client/src/catalog.ts); add console actions to `RESOURCE_ACTIONS` (`"{id}"` in the request template becomes the selected item's id).
3. Run `npm run check:catalog` with the BFF running; it calls every list operation against the emulator and checks the item paths and that every action names a real SDK operation.

### Refreshing emulator limits

Options and operations that `aws-emulator` cannot run appear in red with a `?` that gives the reason. They are recorded in [`client/src/limits.json`](client/src/limits.json). After updating the emulator or the SDK packages, run `npm run probe:limits` (about a minute, needs Docker; `EMULATOR_IMAGE` selects the image, default `aws-emulator:latest`). It starts a disposable emulator, sends every operation and predefined option to it, and removes it afterwards. Your own emulator is not used.

If a newer SDK release moves a service to a wire protocol the emulator does not speak (as happened with Athena), add it to `PROTOCOL_OVERRIDES` in [`server/src/emulator.ts`](server/src/emulator.ts).

### BFF Endpoints

| Method & Path | Description |
| --- | --- |
| `POST /api/call` | `{ service, operation, input, region }` runs `<operation>Command` from `@aws-sdk/client-<service>` |
| `GET /api/services` | Lists installed SDK clients |
| `GET /api/services/:service` | Lists a client's operations |
| `GET /api/services/:service/:operation` | Lists top-level input fields, required flags, and predefined values for enum fields |
| `GET\|PUT /api/s3/object?bucket=&key=` | Object downloads and uploads (`GET` accepts `versionId`; `PUT` accepts `ifNoneMatch=1` to reject an existing key) |
| `GET /api/health` | Reports BFF and emulator health status |

DynamoDB `B`/`BS` attributes and Lambda deployment `ZipFile` fields use standard base64 in JSON. Other top-level blob strings use UTF-8; top-level timestamp fields accept ISO dates or milliseconds.

---

## Verification & Checks

```sh
npm test               # deterministic checks, no emulator needed
npm run typecheck      # TypeScript strict checks across server and client
npm run build          # production client + server build
npm run check:catalog  # needs the BFF (npm run dev) and the emulator running
docker compose config -q
```

---

## License & Notices

Released under the [MIT License](LICENSE). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for third-party license attributions.
