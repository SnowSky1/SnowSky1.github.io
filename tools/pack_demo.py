"""Build an offline HTML page from the same assets served by GitHub Pages."""

import argparse
import base64
import json
import math
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "open-source"
ARCHIVE = ROOT / "downloads" / "open-source.zip"
ENTRY = "SnowSky1-open-source.html"
METRICS = (
    "average_ticket",
    "daily_orders",
    "break_even_orders_per_day",
    "monthly_revenue",
    "monthly_profit",
)


def validate_scenarios(raw):
    data = json.loads(raw)
    cases = data["cases"]
    expected = {f"{ticket}/{cost}" for ticket in (28, 36, 44) for cost in range(300, 1001, 50)}
    if (
        data.get("mode") != "mock"
        or data.get("analysis_radius") != 800
        or data.get("seat_count") != 42
        or data.get("variable_cost_rate") != 0.36
        or set(cases) != expected
    ):
        raise ValueError("Expected all 45 offline cases with the displayed assumptions")
    for key, case in cases.items():
        rows = case["scenarios"]
        if [row["id"] for row in rows] != ["value", "balanced", "premium"]:
            raise ValueError(f"Unexpected strategies in {key}")
        for row in rows:
            for name in METRICS:
                if type(row[name]) not in (int, float) or not math.isfinite(row[name]):
                    raise ValueError(f"Invalid {name} in {key}")
        strategy = case["strategy"]
        if case["status"] == "viable":
            if not any(r["id"] == strategy and r["monthly_profit"] > 0 for r in rows):
                raise ValueError(f"Invalid qualifying strategy in {key}")
        elif case["status"] != "not_viable" or strategy is not None:
            raise ValueError(f"Unexpected outcome in {key}")


def build_page():
    html = (SOURCE / "index.html").read_text(encoding="utf-8")
    css = (SOURCE / "style.css").read_text(encoding="utf-8")
    js = (SOURCE / "demo.js").read_text(encoding="utf-8")
    raw = (SOURCE / "scenarios.json").read_text(encoding="utf-8").strip()
    validate_scenarios(raw)
    icon = base64.b64encode((ROOT / "favicon.svg").read_bytes()).decode("ascii")
    if "</script" in js.lower() or "</style" in css.lower():
        raise ValueError("Unexpected end tag in an embedded resource")
    replacements = {
        '<link rel="stylesheet" href="style.css">': f"<style>\n{css}</style>",
        '<script defer src="demo.js"></script>': "",
        "../favicon.svg": "data:image/svg+xml;base64," + icon,
        "</body>": (
            '<script type="application/json" id="embedded-scenarios">'
            + raw.replace("<", "\\u003c")
            + f"</script>\n<script>\n{js}</script>\n</body>"
        ),
    }
    for fragment, embedded in replacements.items():
        if html.count(fragment) != 1:
            raise ValueError(f"Check the page template for {fragment!r}")
        html = html.replace(fragment, embedded)
    return html.encode("utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Compare without writing the ZIP")
    args = parser.parse_args()
    page = build_page()
    if args.check:
        with ZipFile(ARCHIVE) as archive:
            if archive.namelist() != [ENTRY] or archive.read(ENTRY) != page:
                raise SystemExit("Offline demo is stale. Run python tools/pack_demo.py")
        print("Offline page matches all demo resources and 45 scenarios.")
        return

    ARCHIVE.parent.mkdir(exist_ok=True)
    # A fixed ZIP timestamp keeps repeated builds stable.
    entry = ZipInfo(ENTRY, date_time=(2026, 12, 23, 0, 0, 0))
    entry.create_system = 3
    entry.external_attr = 0o644 << 16
    with ZipFile(ARCHIVE, "w") as archive:
        archive.writestr(entry, page, compress_type=ZIP_DEFLATED, compresslevel=9)
    print(f"Built {ARCHIVE.name} with {ENTRY} ({len(page):,} bytes).")


if __name__ == "__main__":
    main()
