#!/usr/bin/env python3
"""
eCore-HPC Lead Developer Workbench Server.
Zero external dependencies (Python 3 stdlib only). Binds to 0.0.0.0:8080.
Iframe-preview friendly for Arena Agent Mode.
"""
from __future__ import annotations
import json
import mimetypes
import os
import subprocess
import sys
import urllib.parse
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STATIC_DIR = Path(__file__).resolve().parent / "static"
MEDIA_DIR = ROOT / "hardware" / "media"

sys.path.insert(0, str(ROOT / "tools"))
from load_budget import evaluate_budget  # noqa: E402

PORT = int(os.environ.get("PORT", "8080"))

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


def read_json(rel: str):
    return json.loads((ROOT / rel).read_text(encoding="utf-8"))


def write_json(rel: str, data) -> None:
    (ROOT / rel).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def generate_customer_spec_md(spec: dict) -> str:
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    ch = spec.get("channels", {})
    volt_map = {
        "12v": "12 В DC (диапазон 9–16 В)",
        "24v": "24 В DC (диапазон 18–32 В)",
        "dual_12_24v": "Универсальное 12 / 24 В DC (9–36 В, auto)"
    }
    topo_map = {
        "classic_relays": "Классическая (сменные реле + плавкие предохранители, как eCore-HPC)",
        "hybrid_relays_efuse": "Гибридная (силовые реле + Smart High-Side eFuse)",
        "full_solid_state": "Полностью твердотельная (Smart PDM / PROFET / VIPower, без мех. реле)"
    }
    conn_map = {
        "te_unsealed": "TE AMP MCP 2.8 / Multi-Lock (негерметичные, как эталон eCore-HPC)",
        "deutsch_ampseal": "TE AMPSEAL / Deutsch DT-DTM (герметичные IP67)",
        "superseal_molex": "AMP Superseal / Molex MX150 (герметичные компактные)"
    }
    mcu_map = {
        "stm32h7_freertos": "STM32H7 / G4 (C/C++, FreeRTOS)",
        "nxp_s32k3": "NXP S32K3 (Automotive Cortex-M7)",
        "infineon_aurix": "Infineon AURIX TC3xx (Automotive / ASIL-B..D)",
        "codesys_plc": "MCU + CODESYS PLC Runtime (IEC 61131-3)"
    }
    ref = {"di": 12, "pi": 1, "ai": 10, "bidir": 4, "doh_4a": 27, "doh_10a": 0, "pwmi": 8,
           "hbridge": 4, "relays": 10, "fuses": 22, "vref_5_10v": 1, "can2b": 2, "can_fd": 0,
           "lin": 0, "rs232": 1, "rs485": 0, "ethernet": 0, "usb_service": 0}
    labels = [
        ("di", "Дискретные входы (DI)"),
        ("pi", "Частотные входы (PI)"),
        ("ai", "Аналоговые входы (AI)"),
        ("bidir", "Универсальные IO (DI/PI/DOH)"),
        ("doh_4a", "Силовые выходы DOH до 4А"),
        ("doh_10a", "Силовые выходы DOH 10–15А"),
        ("pwmi", "Пропорциональные PWMI (ток)"),
        ("hbridge", "Полные H-мосты (реверс)"),
        ("relays", "Механические реле"),
        ("fuses", "Плавкие предохранители"),
        ("vref_5_10v", "Опорное питание датчиков 5/10В"),
        ("can2b", "CAN 2.0B"),
        ("can_fd", "CAN-FD"),
        ("lin", "LIN"),
        ("rs232", "RS232"),
        ("rs485", "RS485 (Modbus)"),
        ("ethernet", "Ethernet / DoIP"),
        ("usb_service", "USB-C сервисный"),
    ]
    rows = []
    for k, lbl in labels:
        nv = int(ch.get(k, 0))
        rv = ref[k]
        diff = nv - rv
        dstr = "без изм." if diff == 0 else (f"+{diff}" if diff > 0 else f"{diff}")
        rows.append(f"| {lbl} | {rv} | **{nv}** | {dstr} |")

    md = [
        f"# 05. Черновик ТЗ: {spec.get('project_name', 'Custom PDM')}",
        f"*Обновлено: {ts} (через Конструктор блока)*",
        "",
        f"- **Эталон:** {spec.get('reference_model', 'eCore-HPC 0921A01')}",
        f"- **Применение / машина:** {spec.get('customer_domain', '—')}",
        f"- **Ожидаемый тираж:** {spec.get('annual_volume', '—')}",
        f"- **Целевой BOM:** {spec.get('target_bom_usd', '—')}",
        f"- **Температурный диапазон:** {spec.get('temp_range', '-40..+85 °C')}",
        "",
        "## Ключевые архитектурные отличия от эталона",
        f"- **Напряжение питания:** {volt_map.get(spec.get('target_voltage'), spec.get('target_voltage'))}",
        f"- **Топология коммутации:** {topo_map.get(spec.get('switching_topology'), spec.get('switching_topology'))}",
        f"- **Защита корпуса:** **{spec.get('ip_rating', 'IP67')}** (эталон: IP54)",
        f"- **Разъёмы:** {conn_map.get(spec.get('connector_family'), spec.get('connector_family'))}",
        f"- **Платформа MCU / ПО:** {mcu_map.get(spec.get('mcu_platform'), spec.get('mcu_platform'))}",
        f"- **Основной протокол CAN:** `{str(spec.get('can_protocol', 'j1939')).upper()}`",
        "",
        "## Исправляемые дефекты эталона",
        f"- [{'x' if spec.get('reverse_polarity_protection') else ' '}] Защита от переполюсовки питания (Ideal Diode — закрывает `AUD-002`)",
        f"- [{'x' if spec.get('load_dump_protection') else ' '}] Защита Load Dump ISO 16750-2 / TVS",
        f"- [{'x' if spec.get('fix_k4_k5_independent') else ' '}] Независимое управление всеми реле (закрывает `AUD-007` K4/K5)",
        f"- [{'x' if spec.get('fix_f3_k3_coordination') else ' '}] Корректная координация предохранитель ≤ реле (закрывает `AUD-005` F3>K3)",
        f"- [{'x' if spec.get('fix_main_bus_rating') else ' '}] Усиленная главная шина и шина K1 (закрывает `AUD-006` FU-50A)",
        "",
        "## Сравнение каналов (Эталон vs Наш блок)",
        "| Канал / Интерфейс | eCore-HPC | Наш блок | Дельта |",
        "|---|---:|---:|---:|",
        *rows,
        "",
        "## Комментарии и особые требования заказчика",
        spec.get("notes", "—") or "—",
        ""
    ]
    return "\n".join(md)


# Ensure initial 05_CUSTOMER_SPEC_DRAFT.md exists on startup
try:
    _init_spec = read_json("tasks/customer_spec.json")
    (ROOT / "docs" / "05_CUSTOMER_SPEC_DRAFT.md").write_text(
        generate_customer_spec_md(_init_spec), encoding="utf-8"
    )
except Exception:
    pass


class WorkbenchHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args) -> None:
        # Keep logs compact
        sys.stderr.write(f"[http] {self.address_string()} - {fmt % args}\n")

    def _send_bytes(self, code: int, data: bytes, ctype: str) -> None:
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(data)

    def _send_json(self, code: int, obj) -> None:
        raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self._send_bytes(code, raw, "application/json; charset=utf-8")

    def _read_body_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 2_000_000:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_OPTIONS(self) -> None:
        self._send_bytes(204, b"", "text/plain")

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            self._send_json(200, {"status": "ok", "service": "ecore-hpc-workbench"})
            return

        if path == "/api/bootstrap":
            docs_meta = [
                {"path": k, "label": v, "exists": (ROOT / k).exists()}
                for k, v in ALLOWED_DOCS.items()
            ]
            payload = {
                "pinout": read_json("hardware/pinout_master.json"),
                "power": read_json("hardware/power_distribution.json"),
                "findings": read_json("hardware/audit_findings.json"),
                "backlog": read_json("tasks/backlog.json"),
                "spec": read_json("tasks/customer_spec.json"),
                "brief": read_json("tasks/tractor_brief.json"),
                "docs": docs_meta,
            }
            self._send_json(200, payload)
            return

        if path == "/api/download/brief-docx":
            qs = urllib.parse.parse_qs(parsed.query)
            mode = (qs.get("mode") or ["blank"])[0]
            tmp_out = Path("/tmp/brief_export.docx")
            cmd = [sys.executable, str(ROOT / "tools" / "gen_brief_docx.py"), "--out", str(tmp_out)]
            if mode == "blank":
                cmd.append("--blank")
            proc = subprocess.run(cmd, cwd=str(ROOT), capture_output=True, text=True, timeout=20)
            if proc.returncode != 0 or not tmp_out.is_file():
                self._send_json(500, {"error": proc.stderr or "DOCX generation failed"})
                return
            data = tmp_out.read_bytes()
            fname = "Brief_Tractor_PDM_Blank.docx" if mode == "blank" else "Brief_Tractor_PDM_Filled.docx"
            self.send_response(200)
            self.send_header("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
            self.send_header("Content-Disposition", f'attachment; filename="{fname}"')
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(data)
            return

        if path == "/api/doc":
            qs = urllib.parse.parse_qs(parsed.query)
            rel = (qs.get("file") or [""])[0]
            if rel not in ALLOWED_DOCS:
                self._send_json(404, {"error": "Document not allowed or not found"})
                return
            fp = ROOT / rel
            if not fp.exists():
                self._send_json(404, {"error": "File does not exist yet"})
                return
            self._send_json(200, {
                "path": rel,
                "label": ALLOWED_DOCS[rel],
                "content": fp.read_text(encoding="utf-8-sig"),
            })
            return

        if path.startswith("/media/"):
            fname = os.path.basename(urllib.parse.unquote(path[len("/media/"):]))
            fp = MEDIA_DIR / fname
            if fp.is_file() and fp.resolve().parent == MEDIA_DIR.resolve():
                ctype, _ = mimetypes.guess_type(str(fp))
                self._send_bytes(200, fp.read_bytes(), ctype or "application/octet-stream")
                return
            self._send_json(404, {"error": "Media not found"})
            return

        # Static assets
        if path == "/" or path == "":
            rel_static = "index.html"
        else:
            rel_static = path.lstrip("/")
        fp = (STATIC_DIR / rel_static).resolve()
        if fp.is_file() and str(fp).startswith(str(STATIC_DIR.resolve())):
            ctype, _ = mimetypes.guess_type(str(fp))
            if ctype and (ctype.startswith("text/") or "javascript" in ctype or "json" in ctype):
                ctype += "; charset=utf-8"
            self._send_bytes(200, fp.read_bytes(), ctype or "application/octet-stream")
            return

        # SPA fallback
        idx = STATIC_DIR / "index.html"
        if idx.is_file():
            self._send_bytes(200, idx.read_bytes(), "text/html; charset=utf-8")
        else:
            self._send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        try:
            body = self._read_body_json()
        except Exception as exc:
            self._send_json(400, {"error": f"Invalid JSON: {exc}"})
            return

        if path == "/api/pin-signal":
            pin_id = str(body.get("pin", "")).strip().upper()
            sig = str(body.get("app_signal", "")).strip()[:80]
            master = read_json("hardware/pinout_master.json")
            found = False
            for p in master["pins"]:
                if p["pin"] == pin_id:
                    p["app_signal"] = sig
                    found = True
                    break
            if not found:
                self._send_json(404, {"error": f"Pin {pin_id} not found"})
                return
            write_json("hardware/pinout_master.json", master)
            self._send_json(200, {"ok": True, "pin": pin_id, "app_signal": sig})
            return

        if path == "/api/spec":
            write_json("tasks/customer_spec.json", body)
            md = generate_customer_spec_md(body)
            (ROOT / "docs" / "05_CUSTOMER_SPEC_DRAFT.md").write_text(md, encoding="utf-8")
            self._send_json(200, {"ok": True, "saved": "tasks/customer_spec.json", "md_saved": "docs/05_CUSTOMER_SPEC_DRAFT.md"})
            return

        if path == "/api/brief":
            write_json("tasks/tractor_brief.json", body)
            # Also update saved filled docx copy if any answers are present
            filled_out = ROOT / "docs" / "06_CUSTOMER_BRIEF_TRACTOR_FILLED.docx"
            subprocess.run(
                [sys.executable, str(ROOT / "tools" / "gen_brief_docx.py"), "--out", str(filled_out)],
                cwd=str(ROOT), capture_output=True, text=True, timeout=20
            )
            self._send_json(200, {"ok": True, "saved": "tasks/tractor_brief.json", "docx": "docs/06_CUSTOMER_BRIEF_TRACTOR_FILLED.docx"})
            return

        if path == "/api/backlog":
            action = body.get("action", "update")
            tasks = read_json("tasks/backlog.json")
            if action == "add":
                next_num = len(tasks) + 1
                new_task = {
                    "id": f"TASK-{next_num:02d}",
                    "sprint": str(body.get("sprint") or "Sprint 1 · Custom Spec")[:60],
                    "priority": str(body.get("priority") or "P1")[:4],
                    "status": "READY",
                    "owner": str(body.get("owner") or "User + Lead Dev")[:40],
                    "title": str(body.get("title") or "Новая задача")[:140],
                    "detail": str(body.get("detail") or "")[:400],
                }
                tasks.append(new_task)
                write_json("tasks/backlog.json", tasks)
                self._send_json(200, {"ok": True, "tasks": tasks})
                return
            elif action == "status":
                tid = body.get("id")
                st = body.get("status")
                if st not in {"READY", "IN_PROGRESS", "DONE", "BLOCKED"}:
                    self._send_json(400, {"error": "Invalid status"})
                    return
                for t in tasks:
                    if t["id"] == tid:
                        t["status"] = st
                        break
                write_json("tasks/backlog.json", tasks)
                self._send_json(200, {"ok": True, "tasks": tasks})
                return
            self._send_json(400, {"error": "Unknown backlog action"})
            return

        if path == "/api/load-budget":
            loads = body.get("loads", {})
            k1a = bool(body.get("k1a_closed", True))
            k1b = bool(body.get("k1b_closed", True))
            volt = float(body.get("voltage_v", 12.0))
            res = evaluate_budget(loads, k1a_closed=k1a, k1b_closed=k1b, voltage_v=volt)
            self._send_json(200, res)
            return

        if path == "/api/run/gen-bsp":
            proc = subprocess.run(
                [sys.executable, str(ROOT / "tools" / "gen_bsp.py")],
                cwd=str(ROOT), capture_output=True, text=True, timeout=20
            )
            self._send_json(200, {
                "ok": proc.returncode == 0,
                "exit_code": proc.returncode,
                "stdout": proc.stdout,
                "stderr": proc.stderr,
                "cmd": "python3 tools/gen_bsp.py"
            })
            return

        if path == "/api/run/tests":
            proc = subprocess.run(
                ["make", "-C", str(ROOT / "firmware"), "test"],
                cwd=str(ROOT), capture_output=True, text=True, timeout=30
            )
            self._send_json(200, {
                "ok": proc.returncode == 0,
                "exit_code": proc.returncode,
                "stdout": proc.stdout,
                "stderr": proc.stderr,
                "cmd": "make -C firmware test"
            })
            return

        self._send_json(404, {"error": "Unknown API endpoint"})


def main() -> None:
    srv = ThreadingHTTPServer(("0.0.0.0", PORT), WorkbenchHandler)
    print(f"eCore-HPC Lead Dev Workbench listening on http://0.0.0.0:{PORT}", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()


if __name__ == "__main__":
    main()
