"""Load a PORT NEXUS export (JSON) into Postgres / Databricks Lakebase.

Usage:
    pip install "psycopg[binary]>=3.1"
    export DATABASE_URL='postgresql://USER:PASSWORD@HOST:5432/DBNAME?sslmode=require'
    python load_port_nexus.py port-nexus-starting-data.json            # create tables + load
    python load_port_nexus.py my-export.json --replace                  # wipe port_nexus tables first

The JSON is the app's own format: port-nexus-starting-data.json, or a file saved with
Admin > Settings > Export JSON. Tables are created from port_nexus_schema.sql (same folder).
Everything runs in one transaction: on any error nothing is written.
The connection string is read from the environment only; never hard-code it.
"""
import json
import os
import sys
from pathlib import Path

import psycopg
from psycopg.types.json import Jsonb

TABLES_IN_DELETE_ORDER = [
    "journey_branches", "journey_steps", "journeys", "integrations",
    "system_team_members", "app_users",
    "system_data_outputs", "system_data_inputs", "system_revamps", "system_module_flows",
    "system_module_usage", "system_modules", "system_docs", "system_division_usage",
    "systems", "zones", "zone_plots", "berths", "ships", "settings",
]


def ins(cur, table, row):
    cols = list(row)
    cur.execute(
        f"insert into port_nexus.{table} ({', '.join(cols)}) values ({', '.join(['%s'] * len(cols))})",
        [row[c] for c in cols],
    )


def load(cur, d):
    for p in d["plots"]:
        ins(cur, "zone_plots", dict(id=p["id"], label=p["label"], x=p["x"], z=p["z"], width=p["width"], depth=p["depth"], ring=p["ring"]))
    for z in d["zones"]:
        ins(cur, "zones", dict(
            id=z["id"], name=z["name"], description=z.get("description", ""), color=z["color"], theme=z["theme"],
            kind=z.get("kind", "division"), plot_id=z.get("plotId"), scale=z.get("scale", 1), visible=z.get("visible", True),
            sort_order=z.get("sortOrder", 0), archived=z.get("archived", False),
            created_at=z.get("createdAt"), updated_at=z.get("updatedAt"),
        ))
    systems = d["systems"]
    # Systems first (inputs/outputs reference other systems), then their child rows.
    for s in systems:
        ins(cur, "systems", dict(
            id=s["id"], name=s["name"], acronym=s["acronym"], description=s.get("description", ""),
            display_zone_id=s["zoneId"], owning_zone_id=s.get("owningZoneId"),
            business_purpose=s.get("businessPurpose", ""), category=s["category"], status=s["status"],
            criticality=s["criticality"], tech_stack=s.get("techStack"), owner=s.get("owner"), endpoints=s.get("endpoints"),
            slot=s.get("slot"), product_team=s.get("productTeam") or None, year_originated=s.get("yearOriginated"),
            year_introduced=s.get("yearIntroduced"), decommission_year=s.get("decommissionYear"),
            build_progress=s.get("buildProgress"), archived=s.get("archived", False),
            created_at=s.get("createdAt"), updated_at=s.get("updatedAt"),
        ))
    for s in systems:
        sid = s["id"]
        for zid in s.get("usingZoneIds", []):
            ins(cur, "system_division_usage", dict(system_id=sid, zone_id=zid))
        for i, doc in enumerate(s.get("docs", [])):
            ins(cur, "system_docs", dict(system_id=sid, position=i, label=doc["label"], url=doc["url"]))
        for i, m in enumerate(s.get("modules", []) or []):
            ins(cur, "system_modules", dict(id=m["id"], system_id=sid, position=i, name=m["name"],
                                            description=m.get("description"), built=m.get("built", True) is not False))
            for zid in m.get("usingZoneIds", []):
                ins(cur, "system_module_usage", dict(module_id=m["id"], zone_id=zid))
    for s in systems:
        sid = s["id"]
        for f in s.get("moduleFlows", []) or []:
            ins(cur, "system_module_flows", dict(id=f["id"], system_id=sid, data=f["data"],
                                                 from_module_id=f["fromModuleId"], to_module_id=f["toModuleId"]))
        for r in s.get("revamps", []) or []:
            ins(cur, "system_revamps", dict(id=r["id"], system_id=sid, year=r["year"], areas=r.get("areas", ""),
                                            use_for_age=r.get("useForAge", False)))
        for r in s.get("inputs", []) or []:
            ins(cur, "system_data_inputs", dict(id=r["id"], system_id=sid, data=r["data"], from_system_id=r["fromSystemId"],
                                                module_id=r.get("moduleId"), from_module_id=r.get("fromModuleId"),
                                                built=r.get("built", True) is not False))
        for r in s.get("outputs", []) or []:
            ins(cur, "system_data_outputs", dict(id=r["id"], system_id=sid, data=r["data"], to_system_id=r["toSystemId"],
                                                 module_id=r.get("moduleId"), to_module_id=r.get("toModuleId"),
                                                 built=r.get("built", True) is not False))
    for u in d.get("users", []):
        ins(cur, "app_users", dict(id=u["id"], name=u["name"], email=u["email"], role=u["role"],
                                   archived=u.get("archived", False), created_at=u.get("createdAt"), updated_at=u.get("updatedAt")))
    for s in systems:
        for uid in s.get("teamUserIds", []) or []:
            ins(cur, "system_team_members", dict(system_id=s["id"], user_id=uid))
    for g in d.get("integrations", []):
        ins(cur, "integrations", dict(
            id=g["id"], name=g["name"], source_id=g["sourceId"], destination_id=g["destinationId"], data_type=g["dataType"],
            mechanism=g["mechanism"], direction=g["direction"], description=g.get("description", ""),
            trigger=g.get("trigger", ""), status=g["status"], via=g.get("via", []), payload=g.get("payload"),
            archived=g.get("archived", False), created_at=g.get("createdAt"), updated_at=g.get("updatedAt"),
        ))
    for j in d.get("journeys", []):
        ins(cur, "journeys", dict(id=j["id"], name=j["name"], code=j["code"], description=j.get("description", ""),
                                  published=j.get("published", False), speed=j.get("speed", 1), archived=j.get("archived", False),
                                  created_at=j.get("createdAt"), updated_at=j.get("updatedAt")))
        for st in j.get("steps", []):
            ins(cur, "journey_steps", dict(id=st["id"], journey_id=j["id"], step_order=st["order"],
                                           integration_id=st["integrationId"], label=st.get("label", "")))
        for b in j.get("branches", []):
            ins(cur, "journey_branches", dict(id=b["id"], journey_id=j["id"], after_step_id=b["afterStepId"],
                                              condition=b["condition"], integration_id=b["integrationId"]))
    for b in d.get("berths", []):
        ins(cur, "berths", dict(id=b["id"], name=b["name"], port_id=b["portId"], x=b["x"]))
    for sh in d.get("ships", []):
        ins(cur, "ships", dict(id=sh["id"], name=sh["name"], port_id=sh["portId"], hull_color=sh["hullColor"], bays=sh["bays"],
                               rows=sh["rows"], tiers=sh["tiers"], unload_count=sh["unloadCount"], load_count=sh["loadCount"],
                               sea_time=sh["seaTime"]))
    ins(cur, "settings", dict(id=True, data_version=d["version"], platform=Jsonb(d["platform"]), simulation=Jsonb(d["simulation"])))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        sys.exit(__doc__)
    url = os.environ.get("DATABASE_URL")
    if not url:
        sys.exit("Set DATABASE_URL first (see the top of this file).")
    data = json.loads(Path(args[0]).read_text(encoding="utf-8"))
    for key in ("plots", "zones", "systems", "integrations", "journeys", "ships", "berths", "platform", "simulation", "version"):
        if key not in data:
            sys.exit(f'{args[0]} is not a Port Nexus export: "{key}" is missing.')
    schema = (Path(__file__).with_name("port_nexus_schema.sql")).read_text(encoding="utf-8")
    with psycopg.connect(url) as conn:  # one transaction; rolled back on error
        with conn.cursor() as cur:
            cur.execute(schema)
            if "--replace" in sys.argv:
                cur.execute("truncate " + ", ".join(f"port_nexus.{t}" for t in TABLES_IN_DELETE_ORDER))
            else:
                cur.execute("select count(*) from port_nexus.systems")
                if cur.fetchone()[0]:
                    sys.exit("port_nexus.systems already has rows. Re-run with --replace to wipe and reload.")
            load(cur, data)
            cur.execute("""
                select 'zones', count(*) from port_nexus.zones union all
                select 'systems', count(*) from port_nexus.systems union all
                select 'modules', count(*) from port_nexus.system_modules union all
                select 'data inputs', count(*) from port_nexus.system_data_inputs union all
                select 'data outputs', count(*) from port_nexus.system_data_outputs union all
                select 'module flows', count(*) from port_nexus.system_module_flows union all
                select 'users', count(*) from port_nexus.app_users""")
            for name, n in cur.fetchall():
                print(f"{name:>13}: {n}")
    print("Loaded.")


if __name__ == "__main__":
    main()
