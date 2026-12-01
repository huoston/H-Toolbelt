<!--
  Operator guide for the H-Toolbelt anonymous daily-usage telemetry Worker:
  what it collects, what it never collects, deploy, migrations and queries.

  Author: Dr. Huoston Rodrigues
  Website: https://huoston.art/
  Email: hello@huoston.art
  Version: 0.3.0
  Created: 2026-12-01
  Modified: 2026-12-01
  License: GPL-3.0-or-later
  SPDX-License-Identifier: GPL-3.0-or-later
-->

# htb-telemetry

A Cloudflare Worker with D1 storage. It receives one anonymous, aggregated usage
package per H-Toolbelt install per day at `POST /v1/daily`. The contract lives
in [`../src/shared/telemetry.ts`](../src/shared/telemetry.ts) and is shared with
the panel.

## What is collected

Only these fields. Any other field makes the server answer `400`.

| Field | Meaning |
|---|---|
| `schema` | Payload version (`1`) |
| `install_id` | Random UUID v4 created by the panel on first run; not derived from hardware or user |
| `day` | UTC day the counts refer to |
| `first_run_day` | UTC day the panel first opened on this install |
| `class_code` | Optional class code the student typed (e.g. `VC2-07`), or `null` |
| `panel_version` | H-Toolbelt version, e.g. `0.3.0` |
| `ae_version` | After Effects version, e.g. `25.2` |
| `os` | `win` or `mac` |
| `events[]` | Per tool and outcome (`applied` / `refused` / `error`), the day's count |

The server also stores `received_day`, the UTC day the upload arrived.

## What is never collected

IP addresses, names, emails, user accounts, file paths, project, comp or layer
names, user agents, hardware IDs, or anything else outside the list above. The
Worker does not read connection metadata or client headers, has no logging, and
Workers observability is disabled in `wrangler.toml`.
`src/shared/telemetry-privacy.test.ts` enforces this.

## Deploy

```powershell
yarn --cwd telemetry install
$env:CI = "true"
yarn --cwd telemetry wrangler login      # once, interactive
yarn --cwd telemetry typecheck
yarn --cwd telemetry deploy
```

## Migrations

```powershell
yarn --cwd telemetry wrangler d1 migrations apply htb-telemetry --remote
```

Migrations that have already been applied are skipped.

## Testing without writing

Send the header `X-HTB-Dry-Run: 1`. The payload is fully validated and the
Worker answers `204` without storing anything. The install ID
`00000000-0000-4000-8000-000000000000` is reserved for smoke tests and is
excluded from every query below.

## Example queries

Run these from the repo root.

**(a) Distinct installs per class whose first run falls in a date range** (new
installs in a semester):

```powershell
yarn --cwd telemetry wrangler d1 execute htb-telemetry --remote --command "SELECT class_code, COUNT(DISTINCT install_id) AS installs FROM install_days WHERE first_run_day BETWEEN '2027-02-01' AND '2027-07-31' AND install_id <> '00000000-0000-4000-8000-000000000000' GROUP BY class_code ORDER BY installs DESC"
```

**(b) Active installs per ISO week** (the week starts on a Monday; `week_start` is that Monday):

```powershell
yarn --cwd telemetry wrangler d1 execute htb-telemetry --remote --command "SELECT date(day, 'weekday 0', '-6 days') AS week_start, COUNT(DISTINCT install_id) AS active FROM install_days WHERE install_id <> '00000000-0000-4000-8000-000000000000' GROUP BY week_start ORDER BY week_start"
```

**(c) Totals per tool and outcome:**

```powershell
yarn --cwd telemetry wrangler d1 execute htb-telemetry --remote --command "SELECT tool, outcome, SUM(count) AS total FROM tool_counts WHERE install_id <> '00000000-0000-4000-8000-000000000000' GROUP BY tool, outcome ORDER BY tool, outcome"
```
