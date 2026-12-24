# PORT NEXUS

**Connecting Systems. Moving Information.**

Port Nexus is a 3D ICT landscape drawn as a stylised Singapore. Buildings are ICT systems, districts are organisational divisions, and moving cargo stands for information flowing between systems. Container ports at Tuas and Queenstown, Changi Airport and the expressways run on a simulated timetable. The world is drawn from data, so zones, systems and integrations added in Admin appear straight away.

> **Status: Phase 1 complete, plus parts of Phases 2 and 5.** See [Roadmap](#roadmap) for what is done and what is next.

## Quick start

```sh
npm install
npm run dev          # http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | TypeScript only |
| `npm run sim:check` | Run the shipping, road and airport simulations headlessly for 20 simulated minutes and print a summary |
| `npm run layout:check` | Check the map: plots on land and clear of roads, ports and the airport; ship waypoints in water |
| `npm run gen:seed-sql` | Regenerate `supabase/seed.sql` from the demo seed |

### Publishing on GitHub Pages

This is a Vite app, so GitHub Pages must serve the **built** files, not the repository itself. Serving the repo as-is gives a blank page, because the browser cannot run `src/main.tsx`.

1. In the repository go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
2. Push to `main` or `claude/nifty-brahmagupta-u20t59`, or run **Actions → Deploy to GitHub Pages → Run workflow**.
3. The site is published at `https://<owner>.github.io/<repo>/`.

`.github/workflows/deploy-pages.yml` builds with `VITE_BASE=/<repo>/`, so asset paths and routes work under the repository path. It also copies `index.html` to `404.html`, so refreshing a page such as `/systems` works.

### Password (login page)

When the site is built with a password, visitors see a login page first. The app's code is only downloaded after the right password is entered. **Keep me signed in on this device** remembers the login; otherwise it lasts until the tab is closed. The header gets a **Sign out** button. Changing the password signs everyone out.

1. In the repository go to **Settings → Secrets and variables → Actions → New repository secret**.
2. Name: `SITE_PASSWORD`. Secret: the password. Save.
3. Run **Actions → Deploy to GitHub Pages → Run workflow** (or push a commit).

The build stores only a salted PBKDF2 hash of the password, never the password itself. Without the secret, the site opens with no login. To try it locally: `SITE_PASSWORD='…' node scripts/hash-password.mjs >> .env.local`, then `npm run dev`.

**Limits:** GitHub Pages cannot check passwords on a server, so this gate runs in the browser. It keeps casual visitors out, but the built files are still publicly downloadable, and someone with technical skill can read the data in them without the password. Do not put confidential data on the site behind this gate. For real protection use a host with server-side access control (for example Cloudflare Access, Netlify or Vercel password protection, or private GitHub Pages on GitHub Enterprise Cloud).

### Demo Mode vs shared data

With no Supabase credentials the app runs in **Demo Mode**. It uses the built-in starting data (6 zones, 10 systems, 6 ships, 4 berths) and saves every change to **this browser's localStorage only**. Integrations, data flows and journeys start empty until the real links are recorded. A badge in the header says so. Demo Mode is for trying things out; it is not a multi-user backend.

To prepare for the shared database, copy `.env.example` to `.env` and set the project URL and **anon** key:

```
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<public anon key>
```

Never put the `service_role` key in the frontend. In Phase 1 the app detects these values but still reads and writes the demo store; the Supabase adapter and administrator sign-in are Phase 4.

### Database (Supabase)

```sh
supabase db reset        # applies supabase/migrations and supabase/seed.sql
```

Then make yourself an administrator (SQL editor, after signing up through Supabase Auth):

```sql
insert into public.admins (user_id) values ('<your auth.users id>');
```

The migration and seed were checked against PostgreSQL 16:
- Anonymous reads work.
- Anonymous and non-admin writes are refused.
- Admin edits are written to `audit_logs`.
- Two active zones cannot share a plot.
- `20261027000000_system_lifecycle_and_data_flows.sql` adds the product team, year originated, decommission year, revamps and input / output data, and the `data_flow_tally` view (one row per sender → receiver pair with `ok`, `missing-output` or `missing-input`). Upgrading moves a built system's go-live year into `year_originated`. Only one revamp per system can be ticked for the age, a Decommission status needs a year, and a system cannot send data to itself.
- `20261220000000_module_data_flows.sql` adds module descriptions, optional module columns on input and output data, and `system_module_flows` for data between a system's own modules. Triggers check that every module named on a row belongs to the right system; deleting a module clears it from data rows and removes its module flows.

## Port Nexus Overview and the theme

The app opens on the **Port Nexus Overview**: totals (including **broken data links**, which links to the Systems page) and the ICT dashboard charts. **Port World** is opened from its button at the right of the header, beside Sign out. Content pages use about 80% of the screen width on large screens.

The **Dark mode / Light mode** button at the right of the header switches the whole app. The choice is remembered in this browser; until one is made, the system setting is used.

## Using the Port World

- **Navigate:** grab and drag the map to move it (open-hand cursor; one finger on touch screens), right-drag to rotate (two fingers on touch), scroll or pinch to zoom. The toolbar has **Home view**, **Reset**, **Labels**, **Integration lines**, **Ambient animations** and **Fullscreen**.
- **Search** for a zone, system acronym, ship or place (Jurong Port, PSA, Changi Airport) to fly the camera to it.
- **Operations schedule** (right-hand panel, calendar button in the toolbar): flight arrivals and aircraft at gates, each port's berths, ships waiting at anchorage, inbound ships and ships at sea, and the next truck departures. It is a simulated timetable, not live data.
- **Click a zone** to focus it. Other zones are subdued and the panel lists its systems, with **Add system**.
- **Click a building** to open its system panel: purpose, owner, incoming and outgoing integrations, **View data flow** and **View impact**. Connected systems light up and their integration arcs appear. **Double-click** to fly in.
- **Click a ship** to see its voyage state, berth and cargo counts. **Follow vessel** keeps the camera on it.
- **Simulation speed:** Pause, 1×, 2×, 4× (bottom left). Shipping is labelled as simulated activity.
- **Dashboard strip** across the top shows totals and systems by status. **Expand dashboard** opens the full charts and the impact analysis.

- **Data deliveries:** for every pair of systems whose input / output data tallies (see [Systems and the data tally](#systems-and-the-data-tally)), one white delivery van carries a folder of documents from the sending system's building to the receiving one, hands it over and drives back. Several data items between the same two systems still use one van. A **broken link** shows a broken-down van halfway along the route: bonnet up, a flat tyre, smoke, red beacons and a flashing red alarm sign. The schedule panel lists every delivery; clicking a broken link flies to its van and opens the system that needs fixing.

Deep links: `/world?focus=system:<id>`, `/world?focus=zone:<id>`, `/world?focus=ship:<id>`. Older `/?focus=…` links still open the Port World.

## Systems and the data tally

The **Systems** page lists every system in two groups, **Fully developed** and **Still developing** (Planned or In Development). Select a row to see the system, then **Edit system** to change it; `/systems?system=<id>` links straight to one system. Each system records:

| Field | Notes |
| --- | --- |
| Project / Product Team | Free text |
| System originated | Year, from 1970 to this year |
| System revamped | Add any number: the year, the areas where maintenance was done, and a tick to use that year for the system's age (only one can be ticked) |
| Years of the system | Worked out, not entered: this year minus the originated year or the ticked revamp year, whichever is more recent (the younger age) |
| Status | Planned, In Development, Live, Enhancement, Sunsetting, **Decommission** or Retired. The **Decommission** tick box sets the status and asks for the year of decommission |
| Input data · from which system | Data the system receives and where it comes from |
| Output data · to which system | Data the system sends and where it goes |

**Tally check.** If System A lists input data from System B, System B must list output data to System A, and the other way round. A pair where only one side lists the flow is a **broken link**. Broken links are flagged on the Systems page, in the system's details, in the edit form (live, as you type), on the Port Nexus Overview and in the Port World. The check works on the pair of systems, so the data names do not have to match exactly.

**Modules.** Any system can be split into modules with **Add modules**: the system is the overall name, and its modules are the parts that send and receive information. Each module has a name, an optional description and the divisions that use it. Then:
- Each input or output row can name the modules involved: which module of this system receives or sends it, and which module of the other system it comes from or goes to. "Any module" is fine when it is not known.
- **Data between modules** (shown once a system has two or more modules) records information passed from one module to another inside the same system.
- In the Port World a system with modules is a campus with one pod per module. For each pair of modules that pass data, a small trolley in the system's colour carries documents round the campus from one pod to the other and back.
- The tally check stays per pair of systems, and one van still covers all data between two systems, whichever modules send it.

**Starting data.** The seed is the starting point for development:

- 11 of the agency's systems (including DAGS in the Trade zone, built and live since 2017) and 7 external systems in four **external zones** on the outer plots of the map: *Other Ministry / Agency* (MAS, AGD, MOF), *Banks* (DBS, UOB), *AXS* and *ACCESS*. External zones are not divisions, so their systems have no owning or using division; they are listed separately on the Systems page and have no officers on patrol.
- eCustoms with its 12 modules (CAR, CLR, Common Services, eDW, ICS, IGH/IGB, PCL, RGI, RMS, SPU, TCMS, TNI). Which divisions use each one is still to be recorded.
- POLARIS with the six modules of its functional specification. **Debt Management** and **Fees & Maintenance** are built; Billing, Payment, Reconciliation and Report Dashboard are not yet. Its data is in `src/data/polarisInterfaces.ts`: 10 flows between its modules (built only when both modules are) and 22 interfaces with other systems, recorded on both systems and marked **not built yet**. Customs eServices goes by its acronym CES. Traders and "other systems" are not recorded.

**Not built yet.** Modules have a "Module is built" tick and each input or output row an "Interface not built yet" tick. A built module lists the data it needs that is not available yet (from interfaces or modules not built). In the Port World a system in development with some built modules shows those as finished pods, around a ghost core and fenced pods still to be built; trolleys and delivery vans run only once both ends are built. Database: `built` columns on `system_data_inputs`, `system_data_outputs` and `system_modules`, and `zones.kind = 'external'` (migrations `20261224…` and `20261225…`). Browsers holding older demo data get these additions on their next visit; records already there are kept.

**Users and teams.** Admin › User management adds people with a name, email and role: *Admin* (sees and manages everything) or *Team mate* (sees the whole Port Nexus, but only the details and interfaces of the systems whose team they are in). On a system's edit page, Project / Product Team has an **Add** button that picks users from User management; a team can have several members (no free-text team name). In Demo Mode there is no per-person sign-in, so **View as** in the header previews what each user sees. It is not access control. Enforcing roles needs the shared Supabase database with Supabase Auth: migration `20261227…` adds `app_users` and `system_team_members`, which only admins can write and which a signed-in user reads only for themselves (names and emails are not public). The same migration adds a small plot beside Banks (Sembawang Annex) and moves AXS onto it.

## Cross-division shared systems

Each system has three separate zone fields:

| Field | Meaning |
| --- | --- |
| **Owning division** | The one accountable division. It can be **Unassigned** while ownership is unconfirmed. |
| **Using divisions** | Any number of divisions that use the system. These can differ from the owner. |
| **Display zone** | Where the building stands. It defaults to the owner and can be any zone, including a shared services zone. |

**Shared system** is calculated, never stored: a system is shared when two or more divisions use it. Having several users never moves a system automatically.

**Modules:** a system can be split into modules, each with its own using divisions (for example eCustoms' 13 modules). It is still one record and one building, drawn as a campus with a pod per module. Clicking a pod, or a module in the side panel, highlights only that module's divisions. The system's users are everyone who uses any module.

- **Shared Services Hub:** an ordinary zone whose kind is *shared services*, beside the Trade zone. It is edited, moved or archived in **Admin → Zones**, and any zone can be marked as shared services. A shared zone displays systems but cannot own or use them.
- **In the Port World:** selecting a system lights its building and every zone that uses it, and draws **flowing dashed lines in each division's colour** to those zones. Unrelated zones dim. These usage lines are deliberately different from integration arcs (solid, coloured by data type). A division using a system is not shown as an integration unless one is configured.
- **Systems view filter** (bottom of the Port World): All, Division-owned, Shared or Unassigned. It has an optional **Show cross-division relationships** toggle.
- **Dashboard:**
  - figures for total shared systems, systems used across multiple divisions, and cross-division usage
  - systems by owning division, and cross-division usage by division
  - a shared systems table (click a system to fly to it)
- **Existing data:**
  - **Saved demo data** from before the Singapore layout restarts from the new seed, because the old plots no longer exist (branding settings are kept). JSON imports from older versions are normalised to the current model.
  - **Database:** `supabase/migrations/20261025000000_shared_systems.sql` renames `systems.zone_id` to `display_zone_id`, keeping its values, foreign key and policies. It adds `owning_zone_id` (filled from the current zone only where no owner is set), `zones.kind`, and the `system_division_usage` table. That table has a unique key on (system, zone), triggers that allow only divisions to own or use systems, row-level security and audit logging. The migration is idempotent. It was tested on PostgreSQL 16 both upgrading a Phase 1 database (all system IDs and integrations kept) and on a fresh database.
  - **Database (Singapore update):** `supabase/migrations/20261026000000_singapore_layout_and_modules.sql` adds `systems.year_introduced` and `build_progress`, the `system_modules` and `system_module_usage` tables (division-only, row-level security, audit), and `port_id` on berths and ships. It also allows acronyms such as `TradeNet5.0` and `Customs@SG`, unique regardless of case. It is idempotent and keeps existing rows. It was tested on PostgreSQL 16 on an upgraded database and on a fresh one.

## The Singapore layout

The map is traced from a reference map of Singapore (`src/data/layout.ts`): map pixels convert to world units, north is up (−z) and the Singapore Strait faces the camera.

| Where | What |
| --- | --- |
| Tuas (west) and Queenstown / Pasir Panjang (south) | The two container ports, **Jurong Port** and **PSA**. Each has 2 berths, quay cranes, a yard and 3 ships. |
| Jurong Port → Pioneer → Jurong → PSA | Port highway with container shuttles between the two ports |
| Pioneer | Compliance Centre and Enforcement HQ |
| Between Bukit Timah and Serangoon | Trade Gateway, with the Shared Services Hub (eCustoms) beside it |
| Marina / CBD | Finance Treasury (location not given in the brief; easy to move in Admin → Zones) |
| Changi | Changi Airport and the Traveller Checkpoint |

Spare plots open with **Expand port map**: Jurong West, Sembawang, Ang Mo Kio and Pasir Ris.

### Timetabled activity (simulated)

- **Ships:** each port has 2 berths and 3 ships, so at busy times one waits at anchorage. Ships approach from the strait, berth, unload and load, then leave.
- **Port shuttles:** a container truck leaves every 9 seconds, alternating Jurong Port → PSA and PSA → Jurong Port. The container moves from one yard to the other.
- **Deliveries:** a truck leaves a port every 4.5 seconds for a town (Woodlands, Punggol, Bedok, CBD and others), unloads and drives back. Trucks keep left.
- **Officers:** officers in navy blue uniforms with peaked caps patrol each zone, walking its edge and the walkway in front of the buildings, pausing now and then.
- **Flights:** an arrival every 22 seconds lands on the western runway, taxis to one of 4 gates and stays about 28 seconds. Ten passengers walk from the gate through the Traveller Checkpoint counters, then the aircraft departs from the eastern runway.

### System age and build progress

A built system's look follows its **years of the system** (from the year it originated or its ticked revamp). A system in development has a **target go-live year** and a **build progress**:

| State | How the building looks |
| --- | --- |
| Built and older than 5 years, or Decommission | Old infrastructure, fully built: weathered brick and concrete, grimy windows with rust streaks, a rusty corrugated roof patch, a water tank on stilts, drainpipes, an old satellite dish and wall air-conditioners |
| Built and 5 years old or less (counting from a ticked revamp) | Modern: bright glass, glowing trim, rooftop solar panels |
| Planned / In Development, 0% | Fenced empty site with a sign |
| 1–10% | Foundation slab with rebar |
| Over 10% | Built up to that share of its height, with scaffolding, a ghost of the finished volume and a tower crane |

The demo's originated years and the eCustoms module names and usage are **placeholders** to confirm in the System Registry.

## Routes

| Route | Page |
| --- | --- |
| `/` | Port Nexus Overview (landing page): totals, broken data links and the ICT dashboard |
| `/world` | Port World (3D) |
| `/systems` | Systems: fully developed and still developing, with view and edit (`?system=<id>`) |
| `/journeys` | Data Journey Explorer (`?system=<id>` filters to one system) |
| `/admin` | Admin overview |
| `/admin/zones` | Zone Management |
| `/admin/systems` | System Registry |
| `/admin/users` | User management (name, email, role) |
| `/admin/integrations` | Integration Manager (view only in Phase 1) |
| `/admin/journeys` | Journey Builder (view only in Phase 1) |
| `/admin/maritime` | Maritime Simulation (ambient toggle; view only otherwise) |
| `/admin/settings` | Branding, graphics quality, JSON export/import, demo reset |

The admin pages and the 3D world are lazy-loaded, so Admin does not download Three.js.

## Architecture

```
src/
  types/domain.ts          Records shared by the demo store and the database
  data/
    seed.ts                Demo zones, systems, eCustoms modules, ships, berths
    layout.ts              Singapore outline, ports, airport, expressway graph, plots, shipping lanes
    upgrade.ts             Normalises imported landscapes to the current model
    themes.ts              Zone facility-type labels
  lib/
    datasource.ts          Demo Mode / Supabase detection (anon client only)
    placement.ts           Zone layouts and building slots (pure functions)
    metrics.ts             Dashboard figures, ownership/usage and impact analysis, all from stored records
    systemAge.ts           Years of the system (originated or ticked revamp), legacy / modern / under-construction state
    dataFlows.ts           Input / output tally: sender -> receiver pairs and broken links
    theme.ts               Light / dark theme, remembered in this browser
  store/
    landscape.ts           Zustand store for records + actions, persisted in Demo Mode
    world.ts               UI state: selection, camera focus, toggles, speed, quality
  sim/
    maritime.ts            Shipping at both ports (plain TypeScript, no React)
    logistics.ts           Timetabled port shuttles and town deliveries on the expressways
    airport.ts             Timetabled flights and travellers through the checkpoint
  world/                   React Three Fiber scene
    PortScene.tsx          Canvas, lights, sky, adaptive quality
    Ocean.tsx              Wave shader (+ matching JS wave function for bobbing)
    Terrain.tsx            Island, port terminals, expressways, town blocks, trees, buoys
    airport/               Changi runways, terminal, aircraft and travellers
    ZoneDistrict.tsx       Zone slab, landmark, buildings, label
    zoneThemes.tsx         Landmarks: entry gates, scanning gantry, secure compound, plaza, canopy, conveyor
    buildings/             Building type per category; legacy, modern and construction looks; module campus
    maritime/              Ships, quay cranes, apron, container yard, trucks, sim context
    CameraRig.tsx          Smooth flights and ship following
    IntegrationLines.tsx   Arcs between buildings coloured by data type
    DataVans.tsx           Delivery vans for matched data flows, broken-down vans for broken links
    buildings/ModuleCouriers.tsx  Trolleys carrying data between a system's modules
    Officers.tsx           Officers in navy uniforms patrolling the zones
  components/              App shell, dashboard, world overlays, forms, UI primitives
  pages/                   Routes, including admin/*
supabase/
  migrations/              Schema, constraints, indexes, triggers, RLS, storage bucket
  seed.sql                 Generated from src/data/seed.ts
scripts/                   Seed SQL generator, headless simulation check, layout check
```

### Maritime simulation

`sim/maritime.ts` is a self-contained state machine stepped once per frame and sub-stepped at high speed. The 3D components only read from it.

- **Ships:** each ship moves through `APPROACHING → WAITING → BERTHING → DOCKED → UNLOADING → LOADING → DEPARTING → AT_SEA`.
  - It reserves a free berth before berthing, so two ships never share one.
  - Ships slow down as they near their goal and give way to moving ships ahead.
  - Each waits at its own anchorage.
- **Quay cranes:** each container move is a real sequence:
  1. Gantry travels along the rail and the trolley runs out along the boom.
  2. The spreader lowers and locks on, and the container leaves the ship's deck.
  3. The crane hoists, travels and lowers the container onto the apron.
  4. It releases the container and raises the spreader.
  
  Loading runs the same sequence in reverse.
- **Trucks:** they collect unloaded containers from the apron and drive them to the yard. During loading they bring export containers from the yard. The yard's instanced stacks grow and shrink with these moves.
- **Ports:** each berth, ship and yard belongs to Tuas or Queenstown; ships only use their own port's berths.
- **Road logistics and the airport** run on their own timetables (`sim/logistics.ts`, `sim/airport.ts`). Port shuttles move containers between the two yards.

ICT data flows (Phase 3) will be a separate layer and do not touch this simulation.

### Performance

- Repeated objects use instanced meshes: yard containers, ship cargo, trees, bollards, road markings and breakwater blocks.
- Geometries, materials and textures are cached and shared.
- One shadow-casting light. Ocean resolution, shadow map size and pixel ratio follow the quality level.
- Quality **Auto** starts high on desktops and low on phones, then steps down if the frame rate drops (`PerformanceMonitor`).
- Labels are canvas sprites (no font downloads). System labels hide when the camera is far away.
- The simulation mutates plain objects instead of React state, so it causes no re-renders.

## Roadmap

### Phase 1: Working 3D port (done)
- [x] Vite + React + TypeScript + R3F + drei + Zustand + Tailwind + Recharts + React Router + Lucide
- [x] Ocean with animated waves, land, quay, roads, breakwater, lighthouse, navigation buoys
- [x] Six configurable zones, each with its own landmark
- [x] Camera navigation: orbit, zoom, pan, home, reset, zone, system and ship focus, fullscreen
- [x] Procedural buildings for all 10 system categories, with acronym labels
- [x] Three ships of different sizes, full voyage state machine, berth reservation, docking
- [x] Quay cranes doing multi-step unloading and loading; trucks; container yard; yard gantries
- [x] Pause, 1×, 2× and 4× speed controls; ambient on/off
- [x] Expandable dashboard strip and full dashboard, all figures from stored records
- [x] Demo Mode with seed data and browser persistence, clearly labelled
- [x] SQL migration with RLS, plus generated seed

### Phase 2: Dynamic landscape (mostly done)
- [x] Add, edit, recolour, move between plots, resize, hide, reorder and archive zones
- [x] Port map expansion (plot rings 1 and 2)
- [x] Add, edit, relocate and archive systems; empty zones show an **Add system** placeholder
- [x] System, zone and ship information panels; search and filtering
- [ ] Drag-to-place buildings within a zone (slots are automatic today)

### Phase 3: Integration and journey animation
- [x] Integration data model, static arcs coloured by data type, incoming and outgoing lists
- [ ] Add and edit integrations in Admin
- [ ] Animated data containers along routes, with click-for-details
- [ ] Journey playback (sequential steps, branches, one-to-many, many-to-one, bidirectional)
- [ ] Journey Builder (ordered steps, branches, speed, preview, publish)

### Phase 4: Management Studio and persistence
- [ ] Supabase adapter replacing the demo store (read published data publicly; admin writes)
- [ ] Supabase Auth sign-in for `/admin`
- [ ] Supabase Storage uploads (bucket and policies already in the migration)
- [ ] Dashboard Manager (show, hide and reorder widgets)

### Phase 5: Advanced capabilities
- [x] Impact analysis (upstream and downstream, highlighted in the world)
- [x] Cross-division shared systems: ownership vs usage, Shared Services Hub, filter, dashboard, migration
- [x] Singapore layout: two ports, port highway, Changi Airport, timetabled ships, trucks, flights and travellers
- [x] System go-live year and build progress (legacy, modern and under-construction looks); system modules
- [ ] Conditional journey builder UI
- [ ] Expanded analytics
- [ ] Editable vessels, routes, berth assignments and cargo operations
- [ ] Further performance work (per-zone instancing of building parts, LOD meshes)
