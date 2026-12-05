#!/usr/bin/env python3
"""
eCore-HPC Electrical Load & Thermal Budget Analyzer.
Validates concurrent branch currents against:
  - Main fuse FU (50A per diagram p.8)
  - K1A/K1B switched bus relays (20A single / 40A parallel)
  - Individual fuse ratings and relay contact ratings
"""
from __future__ import annotations
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POWER_JSON = ROOT / "hardware" / "power_distribution.json"


def evaluate_budget(loads: dict[str, float], k1a_closed: bool = True, k1b_closed: bool = True, voltage_v: float = 12.0) -> dict:
    power = json.loads(POWER_JSON.read_text(encoding="utf-8"))
    fuses = {f["id"]: f for f in power["fuses"]}
    relays = {r["id"]: r for r in power["relays"]}

    alerts = []
    sw_fuses_a = 0.0
    const_fuses_a = 0.0
    ext_dry_a = 0.0

    for fid, amps in loads.items():
        if fid == "SOLID_STATE_IO":
            continue
        amps = max(0.0, float(amps))
        if fid not in fuses:
            continue
        f = fuses[fid]
        if amps > f["rating_a"]:
            alerts.append({"level": "CRITICAL", "item": fid, "msg": f"{fid}: {amps:.1f}A превышает номинал предохранителя {f['rating_a']}A!"})
        elif amps > f["rating_a"] * 0.8:
            alerts.append({"level": "WARN", "item": fid, "msg": f"{fid}: {amps:.1f}A > 80% от {f['rating_a']}A (рекомендуемый запас для длительной нагрузки)."})
        if f["rail"] == "VCC_SW":
            sw_fuses_a += amps
        elif f["rail"] == "VCC_CONST":
            const_fuses_a += amps
        elif f["rail"] == "EXT_DRY":
            ext_dry_a += amps

    # Relay contact check (notably K3=20A behind F3=30A!)
    relay_fuse_map = {"K2": "F2", "K3": "F3", "K4": "F4", "K5": "F5", "K6": "F6", "K7": "F7", "K8": "F8", "K10": "F19"}
    for rid, fid in relay_fuse_map.items():
        amps = max(0.0, float(loads.get(fid, 0.0)))
        ca = relays[rid]["contact_a"]
        if amps > ca:
            alerts.append({"level": "CRITICAL", "item": rid, "msg": f"Реле {rid}: {amps:.1f}A превышает контакт {ca}A (при предохранителе {fid}={fuses[fid]['rating_a']}A)!"})

    ss_io_a = max(0.0, float(loads.get("SOLID_STATE_IO", 0.0)))
    mcu_a = 0.35 if (k1a_closed or k1b_closed) else 0.0
    sw_total_a = sw_fuses_a + ss_io_a + mcu_a
    main_total_a = const_fuses_a + (sw_total_a if (k1a_closed or k1b_closed) else 0.0)

    k1_limit_a = (20.0 if k1a_closed else 0.0) + (20.0 if k1b_closed else 0.0)
    if (k1a_closed or k1b_closed) and sw_total_a > k1_limit_a:
        alerts.append({"level": "CRITICAL", "item": "K1A/K1B", "msg": f"Шина VCC_SW: {sw_total_a:.1f}A > лимита реле K1 ({k1_limit_a:.0f}A)!"})
    elif (k1a_closed or k1b_closed) and k1_limit_a > 0 and sw_total_a > k1_limit_a * 0.8:
        alerts.append({"level": "WARN", "item": "K1A/K1B", "msg": f"Шина VCC_SW: {sw_total_a:.1f}A > 80% от лимита K1 ({k1_limit_a:.0f}A)."})

    fu_limit_a = float(fuses["FU"]["rating_a"])
    if main_total_a > fu_limit_a:
        alerts.append({"level": "CRITICAL", "item": "FU", "msg": f"Общий ток E3: {main_total_a:.1f}A > FU-{fu_limit_a:.0f}A (проверьте реальный номинал FU на плате)!"})

    return {
        "voltage_v": voltage_v,
        "sw_fuses_a": round(sw_fuses_a, 2),
        "solid_state_io_a": round(ss_io_a, 2),
        "mcu_a": round(mcu_a, 2),
        "sw_total_a": round(sw_total_a, 2),
        "k1_limit_a": k1_limit_a,
        "const_total_a": round(const_fuses_a, 2),
        "ext_dry_a": round(ext_dry_a, 2),
        "main_total_a": round(main_total_a, 2),
        "fu_limit_a": fu_limit_a,
        "total_power_w": round(main_total_a * voltage_v, 1),
        "alerts": alerts,
        "status": "FAIL" if any(a["level"] == "CRITICAL" for a in alerts) else ("WARN" if alerts else "OK")
    }


if __name__ == "__main__":
    sample = {"F2": 12, "F3": 15, "F9": 2, "F12": 2, "F13": 6, "F16": 1.5, "SOLID_STATE_IO": 8.0}
    res = evaluate_budget(sample, k1a_closed=True, k1b_closed=True, voltage_v=12.0)
    print(json.dumps(res, ensure_ascii=False, indent=2))
