#!/usr/bin/env python3
"""
Builds a standalone static GitHub Pages bundle from workbench/static + workspace SSOT.
Output directory default: /tmp/motoz_site (or pass --out <dir>).
"""
from __future__ import annotations
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

ALLOWED_DOCS = {
    "docs/01_SPEC_ANALYSIS_AND_AUDIT.md": "01 · Аудит мануала и фото",
    "docs/02_VENDOR_RFI_CHECKLIST.md": "02 · RFI-лист производителю",
    "docs/03_BRINGUP_SAFETY_PROCEDURE.md": "03 · Безопасный запуск (Bring-Up)",
    "docs/04_ARCHITECTURE_ADR.md": "04 · Архитектура и ADR",
    "docs/05_CUSTOMER_SPEC_DRAFT.md": "05 · Черновик ТЗ нашего блока",
    "docs/06_CUSTOMER_BRIEF_TRACTOR.md": "06 · Бриф заказчика (Трактор)",
    "can/ecore_hpc.dbc": "CAN 2.0B база (ecore_hpc.dbc)",
    "iec61131/GVL_eCoreHPC.st": "CODESYS / ST (GVL_eCoreHPC.st)",
    "firmware/include/ecore_bsp.h": "C99 BSP (ecore_bsp.h)",
    "hardware/connector_bom.csv": "BOM разъёмов (CSV)",
    "hardware/pinout_master.csv": "Распиновка 124 пина (CSV)",
}


def build(out_dir: Path) -> None:
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True)

    # 1. Static frontend assets
    for name in ("index.html", "styles.css", "app.js"):
        shutil.copy2(ROOT / "workbench" / "static" / name, out_dir / name)

    # 2. Prevent Jekyll from touching anything on GitHub Pages
    (out_dir / ".nojekyll").write_text("", encoding="utf-8")

    # 3. Hardware photos & rendered manual figures
    media_out = out_dir / "media"
    media_out.mkdir()
    for fp in sorted((ROOT / "hardware" / "media").iterdir()):
        if fp.is_file():
            shutil.copy2(fp, media_out / fp.name)

    # 4. Downloadable blank Word brief (.docx) + DBC + CSV
    files_out = out_dir / "files"
    files_out.mkdir()
    docx_src = ROOT / "docs" / "06_CUSTOMER_BRIEF_TRACTOR.docx"
    if docx_src.is_file():
        shutil.copy2(docx_src, files_out / "Brief_Tractor_PDM_Blank.docx")

    # 5. Capture fresh real gen_bsp.py & gcc C99 unit-test logs
    p_bsp = subprocess.run([sys.executable, str(ROOT / "tools" / "gen_bsp.py")],
                           cwd=str(ROOT), capture_output=True, text=True, timeout=20)
    p_tst = subprocess.run(["make", "-C", str(ROOT / "firmware"), "test"],
                           cwd=str(ROOT), capture_output=True, text=True, timeout=30)

    # 6. Bundle bootstrap.json with all JSON SSOT + docs + CI logs
    read_json = lambda rel: json.loads((ROOT / rel).read_text(encoding="utf-8"))
    doc_contents = {}
    docs_meta = []
    for rel, lbl in ALLOWED_DOCS.items():
        fp = ROOT / rel
        exists = fp.is_file()
        docs_meta.append({"path": rel, "label": lbl, "exists": exists})
        if exists:
            doc_contents[rel] = fp.read_text(encoding="utf-8-sig")

    bundle = {
        "pinout": read_json("hardware/pinout_master.json"),
        "power": read_json("hardware/power_distribution.json"),
        "findings": read_json("hardware/audit_findings.json"),
        "backlog": read_json("tasks/backlog.json"),
        "spec": read_json("tasks/customer_spec.json"),
        "brief": read_json("tasks/tractor_brief.json"),
        "docs": docs_meta,
        "doc_contents": doc_contents,
        "ci_logs": {
            "gen_bsp": p_bsp.stdout.strip(),
            "tests": p_tst.stdout.strip(),
        },
    }
    data_out = out_dir / "data"
    data_out.mkdir()
    (data_out / "bootstrap.json").write_text(json.dumps(bundle, ensure_ascii=False), encoding="utf-8")

    # Stats
    total_bytes = sum(p.stat().st_size for p in out_dir.rglob("*") if p.is_file())
    print(f"Static GitHub Pages site built at {out_dir} ({total_bytes / 1024:.1f} KB)")
    assert p_bsp.returncode == 0, "gen_bsp.py failed!"
    assert p_tst.returncode == 0, "firmware unit tests failed!"


if __name__ == "__main__":
    out = Path("/tmp/motoz_site")
    if "--out" in sys.argv:
        out = Path(sys.argv[sys.argv.index("--out") + 1])
    build(out)
