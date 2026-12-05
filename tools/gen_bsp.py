#!/usr/bin/env python3
"""
eCore-HPC (Controller-0921A01) Single-Source-of-Truth Validator & Code Generator.
Reads:
  - hardware/pinout_master.json
  - hardware/power_distribution.json
Generates:
  - hardware/pinout_master.csv
  - firmware/include/ecore_bsp.h
  - iec61131/GVL_eCoreHPC.st
"""
from __future__ import annotations
import csv
import json
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PINOUT_JSON = ROOT / "hardware" / "pinout_master.json"
POWER_JSON = ROOT / "hardware" / "power_distribution.json"
OUT_CSV = ROOT / "hardware" / "pinout_master.csv"
OUT_BSP_H = ROOT / "firmware" / "include" / "ecore_bsp.h"
OUT_ST = ROOT / "iec61131" / "GVL_eCoreHPC.st"


def validate(master: dict, power: dict) -> tuple[list[str], list[str], dict]:
    errors: list[str] = []
    warnings: list[str] = []

    connectors = {c["id"]: c for c in master["connectors"]}
    pins = master["pins"]

    # 1. Duplicate pin check
    pin_ids = [p["pin"] for p in pins]
    dups = [k for k, v in Counter(pin_ids).items() if v > 1]
    if dups:
        errors.append(f"Duplicate pin IDs detected: {dups}")

    # 2. Per-connector pin count check
    counts = Counter(p["connector"] for p in pins)
    for cid, c in connectors.items():
        if counts[cid] != c["pins"]:
            errors.append(f"Connector {cid}: expected {c['pins']} pins, found {counts[cid]}")

    # 3. Missing from table check
    diag_only = [p["pin"] for p in pins if p["source"] == "diagram_only"]
    undoc = [p["pin"] for p in pins if p["source"] == "none"]
    if diag_only:
        warnings.append(f"{len(diag_only)} pins exist ONLY on block diagram p.8 (missing in table pp.5-7): {', '.join(diag_only)}")
    if undoc:
        warnings.append(f"{len(undoc)} pins undocumented anywhere: {', '.join(undoc)}")

    # 4. Fuse / Relay coordination check
    fuses = {f["id"]: f for f in power["fuses"]}
    for r in power["relays"]:
        fid = r["fuse"]
        if fid in fuses and fid != "FU":
            fa = fuses[fid]["rating_a"]
            ca = r["contact_a"]
            if fa > ca:
                warnings.append(f"PROTECTION VIOLATION: Fuse {fid} ({fa}A) > Relay {r['id']} contact ({ca}A)!")
        if r["shared_with"]:
            if r["id"] < r["shared_with"]:
                warnings.append(f"SHARED COIL: Relays {r['id']} & {r['shared_with']} share one MCU control signal on p.8 diagram.")

    for f in power["fuses"]:
        if f["table_rating_a"] is not None and f["table_rating_a"] != f["rating_a"]:
            warnings.append(f"FUSE MISMATCH: {f['id']} is {f['table_rating_a']}A in table vs {f['rating_a']}A on diagram.")

    # 5. Power rail totals
    sum_f_all = sum(f["rating_a"] for f in power["fuses"] if f["id"] != "FU")
    sum_sw = sum(f["rating_a"] for f in power["fuses"] if f["rail"] == "VCC_SW")
    sum_const = sum(f["rating_a"] for f in power["fuses"] if f["rail"] == "VCC_CONST")
    fu_a = fuses["FU"]["rating_a"]
    if sum_f_all > fu_a:
        warnings.append(f"MAIN FUSE BUDGET: Sum of branch fuses F1..F19 = {sum_f_all}A vs FU = {fu_a}A (verify concurrent load & real FU value).")
    if sum_sw > 20:
        warnings.append(f"SW RAIL BUDGET: Switched fuses F12..F18 sum = {sum_sw}A (> single K1A/K1B relay 20A, > parallel 40A!).")

    # 6. Category summary
    cats = dict(Counter(p["category"] for p in pins))
    summary = {
        "total_pins": len(pins),
        "total_connectors": len(connectors),
        "total_fuses": len(power["fuses"]),
        "total_relays": len(power["relays"]),
        "diagram_only_pins": len(diag_only),
        "undocumented_pins": len(undoc),
        "sum_branch_fuses_a": sum_f_all,
        "sum_const_fuses_a": sum_const,
        "sum_sw_fuses_a": sum_sw,
        "categories": cats,
        "errors": len(errors),
        "warnings": len(warnings),
    }
    return errors, warnings, summary


def export_csv(master: dict) -> None:
    cols = [
        "pin", "connector", "pin_num", "port_def", "category", "modes",
        "diag_index", "max_current_a", "threshold", "power_rail", "fuse",
        "relay", "source", "reserved", "app_signal", "anomaly", "desc_ru"
    ]
    with OUT_CSV.open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(cols)
        for p in master["pins"]:
            row = []
            for c in cols:
                v = p.get(c, "")
                if isinstance(v, list):
                    v = "/".join(v)
                elif v is None:
                    v = ""
                row.append(v)
            w.writerow(row)


def c_ident(s: str) -> str:
    out = "".join(ch if ch.isalnum() else "_" for ch in s.upper())
    while "__" in out:
        out = out.replace("__", "_")
    return out.strip("_")


def export_bsp_h(master: dict, power: dict) -> None:
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    doh_pins = [p for p in master["pins"] if p["category"] == "DOH"]
    pwmi_pins = [p for p in master["pins"] if p["category"] == "PWMI"]
    hbr_pins = [p for p in master["pins"] if p["category"] == "HBRIDGE"]
    bidir_pins = [p for p in master["pins"] if p["category"] == "BIDIR"]
    di_pins = [p for p in master["pins"] if p["category"] == "DI"]
    ai_pins = [p for p in master["pins"] if p["category"] == "AI"]
    pi_pins = [p for p in master["pins"] if p["category"] == "PI"]

    lines = [
        "/**",
        " * @file ecore_bsp.h",
        " * @brief AUTO-GENERATED Board Support Package for eCore-HPC (Controller-0921A01).",
        f" * @note Generated by tools/gen_bsp.py on {ts} from hardware/pinout_master.json.",
        " *       DO NOT EDIT MANUALLY — modify JSON SSOT and re-run tools/gen_bsp.py.",
        " *",
        " * SAFETY NOTICE (S/N 0010637A0310):",
        " *   - No reverse-polarity protection on E1/E3!",
        " *   - Real unit photo shows 12V coil relays (HFV16 12-H1TY-R). Set ECORE_BOARD_NOMINAL_MV",
        " *     appropriately AFTER bench verification.",
        " */",
        "#ifndef ECORE_BSP_H",
        "#define ECORE_BSP_H",
        "",
        "#include <stdint.h>",
        "#include <stdbool.h>",
        "",
        "/* Hardware memory & timing parameters (Manual p. 3) */",
        "#define ECORE_FLASH_SIZE_BYTES      (1024U * 1024U)",
        "#define ECORE_RAM_SIZE_BYTES        (256U * 1024U)",
        "#define ECORE_FRAM_SIZE_BYTES       (8U * 1024U)",
        "#define ECORE_CYCLE_MAX_MS          (20U)",
        "#define ECORE_CYCLE_TARGET_MS       (10U)",
        "",
        "/* Electrical limits */",
        "#define ECORE_VBAT_ABS_MIN_MV       (9000U)",
        "#define ECORE_VBAT_ABS_MAX_MV       (36000U)",
        "#ifndef ECORE_BOARD_VARIANT_24V",
        "  /* Conservative default until S/N 0010637A0310 12V relays are confirmed/replaced! */",
        "  #define ECORE_VBAT_NOMINAL_MV     (12000U)",
        "  #define ECORE_VBAT_OV_TRIP_MV     (16000U)",
        "  #define ECORE_VBAT_UV_TRIP_MV     (9500U)",
        "#else",
        "  #define ECORE_VBAT_NOMINAL_MV     (24000U)",
        "  #define ECORE_VBAT_OV_TRIP_MV     (32500U)",
        "  #define ECORE_VBAT_UV_TRIP_MV     (18000U)",
        "#endif",
        "",
        "/* Current & protection budgets (mA) */",
        "#define ECORE_MAIN_FUSE_FU_MA       (50000U)  /* FU-50A per diagram p.8 — verify on PCB */",
        "#define ECORE_K1_SINGLE_MAX_MA      (20000U)  /* Single K1A or K1B relay limit */",
        "#define ECORE_K1_PARALLEL_MAX_MA    (40000U)  /* K1A + K1B combined limit */",
        "#define ECORE_DOH_MAX_MA            (4000U)",
        "#define ECORE_DOL_MAX_MA            (3600U)",
        "#define ECORE_PWM_MAX_MA            (4000U)",
        "#define ECORE_PWMI_MIN_MA           (100U)",
        "#define ECORE_PWMI_MAX_MA           (1000U)",
        "#define ECORE_VREF_MAX_MA           (3000U)   /* C11 5V/10V_OUT */",
        "#define ECORE_ADC_MAX_RAW           (4095U)   /* 12-bit resolution */",
        "#define ECORE_PI_MAX_HZ             (1000U)",
        "",
        "/* CAN defaults (Manual p.3 typo '250 bit/s' corrected to 250 kbps) */",
        "#define ECORE_CAN_DEFAULT_BAUD_BPS  (250000U)",
        "#define ECORE_CAN_MIN_BAUD_BPS      (125000U)",
        "#define ECORE_CAN_MAX_BAUD_BPS      (1000000U)",
        "",
        "/* Channel counts */",
        f"#define ECORE_TOTAL_PINS            ({len(master['pins'])}U)",
        f"#define ECORE_NUM_DI                ({len(di_pins)}U)",
        f"#define ECORE_NUM_PI                ({len(pi_pins)}U)",
        f"#define ECORE_NUM_AI                ({len(ai_pins)}U)",
        f"#define ECORE_NUM_BIDIR             ({len(bidir_pins)}U)",
        f"#define ECORE_NUM_DOH               ({len(doh_pins)}U)",
        f"#define ECORE_NUM_PWMI              ({len(pwmi_pins)}U)",
        f"#define ECORE_NUM_HBRIDGE_HALF      ({len(hbr_pins)}U)",
        f"#define ECORE_NUM_HBRIDGE_FULL      ({len(hbr_pins)//2}U)",
        f"#define ECORE_NUM_FUSES             ({len(power['fuses'])}U)",
        f"#define ECORE_NUM_RELAYS            ({len(power['relays'])}U)",
        "",
        "typedef enum {",
        "    ECORE_CONN_A = 0, ECORE_CONN_B, ECORE_CONN_C, ECORE_CONN_D, ECORE_CONN_E,",
        "    ECORE_CONN_F, ECORE_CONN_G, ECORE_CONN_H, ECORE_CONN_K, ECORE_CONN_P,",
        "    ECORE_CONN_COUNT",
        "} ecore_conn_t;",
        "",
        "/* Digital Inputs (12 dedicated channels; C2/C7/C9 are DIH-only!) */",
        "typedef enum {",
    ]
    for idx, p in enumerate(di_pins):
        lines.append(f"    ECORE_DI_{p['pin']}_{c_ident(p['port_def'])} = {idx}, /* {p['diag_index']} | {p['threshold']} */")
    lines += ["    ECORE_DI_COUNT", "} ecore_di_ch_t;", ""]

    lines += ["/* Analog Inputs (10 channels, 12-bit) */", "typedef enum {"]
    for idx, p in enumerate(ai_pins):
        res = " [RESERVED]" if p["reserved"] else ""
        lines.append(f"    ECORE_AI_{p['pin']}_{c_ident(p['port_def'])} = {idx}, /* {p['diag_index']} | {'/'.join(p['modes'])}{res} */")
    lines += ["    ECORE_AI_COUNT", "} ecore_ai_ch_t;", ""]

    lines += ["/* Bidirectional IO channels (4 channels: DIH/DIL/PI/DOH) */", "typedef enum {"]
    for idx, p in enumerate(bidir_pins):
        res = " [RESERVED]" if p["reserved"] else ""
        lines.append(f"    ECORE_IO_{p['pin']}_{c_ident(p['port_def'])} = {idx}, /* {p['diag_index']}{res} */")
    lines += ["    ECORE_IO_COUNT", "} ecore_bidir_ch_t;", ""]

    lines += ["/* Dedicated High-Side Outputs DOH (27 channels, 4A each; note table skips DOH---23) */", "typedef enum {"]
    for idx, p in enumerate(doh_pins):
        lines.append(f"    ECORE_DOH_{p['pin']}_{c_ident(p['port_def'])} = {idx}, /* {p['diag_index']} */")
    lines += ["    ECORE_DOH_COUNT", "} ecore_doh_ch_t;", ""]

    lines += ["/* Current-Controlled Proportional Outputs PWMI (8 channels, note port_def vs index remap!) */", "typedef enum {"]
    for idx, p in enumerate(pwmi_pins):
        lines.append(f"    ECORE_PWMI_{p['pin']}_{c_ident(p['port_def'])} = {idx}, /* {p['diag_index']} */")
    lines += ["    ECORE_PWMI_COUNT", "} ecore_pwmi_ch_t;", ""]

    lines += [
        "/* Full H-Bridge pairs (4 bridges on connector G — note interleaved wiring!) */",
        "typedef enum {",
        "    ECORE_HBRIDGE_1 = 0, /* H1_A = G11, H1_B = G12 */",
        "    ECORE_HBRIDGE_2 = 1, /* H2_A = G10, H2_B = G13 (wraps around H1!) */",
        "    ECORE_HBRIDGE_3 = 2, /* H3_A = G23, H3_B = G25 (interleaved!) */",
        "    ECORE_HBRIDGE_4 = 3, /* H4_A = G24, H4_B = G26 (interleaved!) */",
        "    ECORE_HBRIDGE_COUNT",
        "} ecore_hbridge_id_t;",
        "",
        "/* MCU-controllable internal relays (per diagram p.8) */",
        "typedef enum {",
        "    ECORE_RELAY_K1B_HOLD = 0, /* Main switched rail self-latch (20A) */",
        "    ECORE_RELAY_K2       = 1, /* Out C10, fuse F2-30A, 40A relay */",
        "    ECORE_RELAY_K4_K5    = 2, /* WARNING: K4(H10) & K5(H1) share coil line on diagram p.8! */",
        "    ECORE_RELAY_K6       = 3, /* Out H6, fuse F6-30A, 40A relay */",
        "    ECORE_RELAY_K10      = 4, /* Out C3, fuse F19-5A, 20A relay */",
        "    ECORE_RELAY_MCU_COUNT",
        "} ecore_mcu_relay_t;",
        "",
        "/* Key hardware pins for reference */",
        "#define ECORE_PIN_WAKE_KL15         \"F4\"   /* -> F1-5A -> K1A-20A coil (missing in table!) */",
        "#define ECORE_PIN_VREF_OUT          \"C11\"  /* 5V/10V_OUT, Imax=3A */",
        "#define ECORE_PIN_RS232_TX          \"K19\"  /* Diagram only */",
        "#define ECORE_PIN_RS232_RX          \"K20\"  /* Diagram only */",
        "#define ECORE_PIN_AGND              \"A5\"   /* Diagram only */",
        "",
        "#endif /* ECORE_BSP_H */",
        ""
    ]
    OUT_BSP_H.write_text("\n".join(lines), encoding="utf-8")


def export_iec61131(master: dict) -> None:
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    lines = [
        "(*",
        "  AUTO-GENERATED IEC 61131-3 / CODESYS Global Variable List",
        "  Target: eCore-HPC (Controller-0921A01) — Shanghai Smart Control (HYTOP)",
        f"  Generated: {ts} by tools/gen_bsp.py",
        "  NOTE: Replace AT bindings once vendor Device Description (.devdesc.xml) is provided.",
        "*)",
        "{attribute 'qualified_only'}",
        "VAR_GLOBAL",
        "    (* === Power & System === *)",
        "    xWake_KL15_F4       : BOOL;  (* Input F4 -> F1-5A -> K1A-20A coil *)",
        "    xCmd_K1B_PowerHold  : BOOL;  (* Internal MCU coil — keeps 24V_SW alive *)",
        "    uiVbat_mV           : UINT;  (* E3 supply voltage in mV — verify 12V vs 24V! *)",
        "    xVref_Select10V_C11 : BOOL;  (* FALSE = 5V, TRUE = 10V on C11 (Imax=3A) *)",
        "",
        "    (* === MCU-Controlled Relays === *)",
        "    xRelay_K2_C10       : BOOL;  (* F2-30A -> K2-40A -> C10 *)",
        "    xRelay_K4K5_H10_H1  : BOOL;  (* WARNING: K4 & K5 coils shared on p.8 diagram! *)",
        "    xRelay_K6_H6        : BOOL;  (* F6-30A -> K6-40A -> H6 *)",
        "    xRelay_K10_C3       : BOOL;  (* F19-5A -> K10-20A -> C3 *)",
        "",
        "    (* === Dedicated Digital Inputs (12 ch) === *)",
    ]
    for p in master["pins"]:
        if p["category"] == "DI":
            lines.append(f"    xDI_{p['pin']}_{c_ident(p['port_def']):<10} : BOOL;  (* {p['diag_index']} | {p['threshold']} *)")
    lines += ["", "    (* === Pulse Input (1 ch, 0-1kHz) === *)"]
    lines.append("    uiPI_C4_Hz          : UINT;  (* C4: DIH/DIL/PI 0..1000 Hz *)")
    lines += ["", "    (* === Analog Inputs (10 ch, 12-bit raw 0..4095) === *)"]
    for p in master["pins"]:
        if p["category"] == "AI":
            res = " [RESERVED]" if p["reserved"] else ""
            lines.append(f"    uiAI_{p['pin']}_{c_ident(p['port_def']):<9} : UINT;  (* {p['diag_index']} | {'/'.join(p['modes'])}{res} *)")
    lines += ["", "    (* === Bidirectional IO (4 ch) === *)"]
    for p in master["pins"]:
        if p["category"] == "BIDIR":
            res = " [RESERVED]" if p["reserved"] else ""
            lines.append(f"    xIO_{p['pin']}_{c_ident(p['port_def']):<10} : BOOL;  (* {p['diag_index']} | DIH/DIL/PI/DOH 4A{res} *)")
    lines += ["", "    (* === High-Side Outputs DOH (27 ch, 4A max) === *)"]
    for p in master["pins"]:
        if p["category"] == "DOH":
            lines.append(f"    xDOH_{p['pin']}_{c_ident(p['port_def']):<9} : BOOL;  (* {p['diag_index']} *)")
    lines += ["", "    (* === Proportional Current Outputs PWMI (8 ch, 100..1000 mA) === *)"]
    for p in master["pins"]:
        if p["category"] == "PWMI":
            lines.append(f"    uiPWMI_{p['pin']}_{c_ident(p['port_def']):<9} : UINT;  (* {p['diag_index']} | mA *)")
    lines += ["", "    (* === H-Bridge Outputs (4 full bridges, -1000..+1000 promille) === *)"]
    lines += [
        "    iHBR_1_G11_G12      : INT;   (* H1_A=G11, H1_B=G12 *)",
        "    iHBR_2_G10_G13      : INT;   (* H2_A=G10, H2_B=G13 *)",
        "    iHBR_3_G23_G25      : INT;   (* H3_A=G23, H3_B=G25 *)",
        "    iHBR_4_G24_G26      : INT;   (* H4_A=G24, H4_B=G26 *)",
        "END_VAR",
        ""
    ]
    OUT_ST.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    json_mode = "--json" in sys.argv
    master = json.loads(PINOUT_JSON.read_text(encoding="utf-8"))
    power = json.loads(POWER_JSON.read_text(encoding="utf-8"))

    errors, warnings, summary = validate(master, power)
    export_csv(master)
    export_bsp_h(master, power)
    export_iec61131(master)

    if json_mode:
        print(json.dumps({"ok": len(errors) == 0, "summary": summary, "errors": errors, "warnings": warnings}, ensure_ascii=False, indent=2))
    else:
        print("=== eCore-HPC SSOT Validator & Code Generator ===")
        print(f"Pins: {summary['total_pins']} | Connectors: {summary['total_connectors']} | Fuses: {summary['total_fuses']} | Relays: {summary['total_relays']}")
        print(f"Generated: {OUT_CSV.relative_to(ROOT)}, {OUT_BSP_H.relative_to(ROOT)}, {OUT_ST.relative_to(ROOT)}")
        print(f"Errors: {len(errors)} | Engineering Warnings: {len(warnings)}")
        for e in errors:
            print(f"  [ERROR] {e}")
        for w in warnings:
            print(f"  [WARN]  {w}")
    return 0 if not errors else 1


if __name__ == "__main__":
    raise SystemExit(main())
