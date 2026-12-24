# Port Nexus → Databricks Lakebase: set-up instructions

These instructions are for Claude (or any developer) setting up the Port Nexus tables in a
Postgres database: Databricks Lakebase, reached through `DATABASE_URL`.

## Files in this folder

| File | What it is |
|---|---|
| `index.html` | The Port Nexus app as one self-contained file (sent separately; rebuild with `npm run build:standalone`). Open it in Chrome or Edge. |
| `port-nexus-starting-data.json` | The starting data, in the app's own export format. |
| `port_nexus_schema.sql` | Postgres table definitions (schema `port_nexus`). Safe to run more than once. |
| `load_port_nexus.py` | Creates the tables and loads a JSON export into them, in one transaction. |

## Where the data lives

The starting data is **built into `index.html`** (compiled into its JavaScript). It is not
fetched from anywhere. The first time the page opens, it copies that data into the browser's
local storage (key `port-nexus.demo.v1`). From then on the page reads and saves there, so edits
stay in that browser only.

**Do not try to parse the data out of the minified JavaScript.** Use one of these instead:

1. **`port-nexus-starting-data.json`** (in this folder): exactly the data the file starts with.
2. **The app's Export:** open `index.html` and go to **Admin → Settings → Export JSON**. This
   includes any edits made in that browser (new users, teams, systems, ...). It is the same format.

## Steps

1. Check that Python 3.9+ is available, then install the driver:
   ```bash
   pip install "psycopg[binary]>=3.1"
   ```
2. Set the connection string in the environment. Never write it into a file that is committed
   or shared, and never into `index.html`:
   ```bash
   export DATABASE_URL='postgresql://<user>:<password-or-token>@<host>:5432/<database>?sslmode=require'
   ```
   For Lakebase:
   - Take host, database and user from the Lakebase instance's connection details in Databricks.
   - The password is usually a short-lived OAuth token, so get a fresh one if the login fails.
   - `sslmode=require` is needed.
   - If the app runs as a Databricks App with the Lakebase database added as a resource, the app
     environment provides the connection settings (`PGHOST`, `PGUSER`, `PGDATABASE`, ...). Build
     `DATABASE_URL` from those, or adapt `psycopg.connect(...)`.
3. Create the tables and load the data:
   ```bash
   python load_port_nexus.py port-nexus-starting-data.json
   ```
   - To reload after changes, run it with an exported file and `--replace`. That wipes only the
     `port_nexus` tables, then loads them again:
     ```bash
     python load_port_nexus.py port-nexus-2026-12-24.json --replace
     ```
   - Without `--replace`, the script refuses to load into tables that already hold systems.
   - Everything runs in one transaction, so on any error nothing is written.
4. Check the result. The starting data should print:
   ```
          zones: 10
        systems: 18
        modules: 18
    data inputs: 22
   data outputs: 22
   module flows: 10
          users: 0
   ```
   Spot checks:
   ```sql
   -- POLARIS modules: Debt Management and Fees & Maintenance built, the other four not.
   select m.name, m.built
   from port_nexus.system_modules m join port_nexus.systems s on s.id = m.system_id
   where s.acronym = 'POLARIS' order by m.position;

   -- Interfaces not built yet, per system.
   select s.acronym, count(*) filter (where not i.built) as not_built_inputs
   from port_nexus.systems s left join port_nexus.system_data_inputs i on i.system_id = s.id
   group by s.acronym order by 2 desc;
   ```

## How the JSON maps to the tables

The export is one object: `version`, `users`, `zones`, `plots`, `systems`, `integrations`,
`journeys`, `ships`, `berths`, `simulation`, `platform`.

| JSON | Table(s) |
|---|---|
| `plots[]` | `zone_plots` |
| `zones[]` (`plotId` → `plot_id`) | `zones`. `kind` is `division`, `shared` or `external` (other agencies, banks, AXS, ACCESS). |
| `systems[]` (`zoneId` → `display_zone_id`, `owningZoneId` → `owning_zone_id`) | `systems` |
| `systems[].usingZoneIds` | `system_division_usage` |
| `systems[].docs` | `system_docs` |
| `systems[].modules[]` (+ `usingZoneIds`) | `system_modules`, `system_module_usage`. A missing `built` means built. |
| `systems[].moduleFlows[]` | `system_module_flows` (data passed between two modules of one system) |
| `systems[].revamps[]` | `system_revamps` |
| `systems[].inputs[]` / `outputs[]` | `system_data_inputs` / `system_data_outputs`. `built: false` means the interface is not built yet. |
| `users[]` | `app_users` (role `Admin` or `Team mate`) |
| `systems[].teamUserIds` | `system_team_members` |
| `integrations[]`, `journeys[]` (+ `steps`, `branches`) | `integrations`, `journeys`, `journey_steps`, `journey_branches` (empty in the starting data) |
| `berths[]`, `ships[]` | `berths`, `ships` (port animation) |
| `version`, `platform`, `simulation` | the single row of `settings` |

Field names change from camelCase to snake_case. All ids are UUIDs and are kept as they are, so
links between rows survive.

A data flow is recorded on both sides: an output row on the sender and an input row on the
receiver. The app's "Data tally" compares the two sides, so keep both rows when editing.

## What this does and does not do

- **It does:** create the tables and copy the data into Lakebase, ready for reporting, SQL, or
  a backend to use.
- **It does not:** make `index.html` read from or write to Lakebase. The page keeps its data in
  the browser. A web page cannot open a Postgres connection, and a `DATABASE_URL` inside a page
  would expose the password to everyone who gets the file.
- **To make the app use the database live:** run a small server, for example as a Databricks App.
  - It reads `DATABASE_URL` from its environment and serves `index.html`.
  - It offers API endpoints that read and write these tables.
  - The app would then need a data adapter that calls those endpoints instead of local storage.
- **Security:**
  - Use a database role with only the rights the app needs.
  - Keep credentials in Databricks secrets or the app's resources, never in the HTML.
  - Roles in the app (Admin / Team mate) are not enforced by these tables. Enforce them in the
    server, or with Postgres row-level security, if needed.
