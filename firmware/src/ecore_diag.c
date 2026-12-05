/**
 * @file ecore_diag.c
 * @brief Diagnostics, SC/OC isolation, load-shedding, H-bridge dead-time guard, FRAM CRC16.
 */
#include "ecore_diag.h"
#include <string.h>

uint16_t ecore_crc16_ccitt(const uint8_t *data, uint16_t len) {
    uint16_t crc = 0xFFFFU;
    for (uint16_t i = 0; i < len; ++i) {
        crc ^= (uint16_t)((uint16_t)data[i] << 8U);
        for (uint8_t b = 0; b < 8U; ++b) {
            if ((crc & 0x8000U) != 0U) {
                crc = (uint16_t)((crc << 1U) ^ 0x1021U);
            } else {
                crc = (uint16_t)(crc << 1U);
            }
        }
    }
    return crc;
}

void ecore_diag_init(ecore_diag_ctx_t *ctx) {
    memset(ctx, 0, sizeof(*ctx));
    for (uint8_t i = 0; i < ECORE_HBRIDGE_COUNT; ++i) {
        ctx->hbr_last_dir[i] = ECORE_HBR_COAST;
        ctx->hbr_deadtime_ticks[i] = 0U;
    }
}

void ecore_diag_report(ecore_diag_ctx_t *ctx, ecore_dtc_code_t code, uint8_t channel, uint32_t now_ms) {
    if (code == DTC_NONE) {
        return;
    }
    for (uint8_t i = 0; i < ctx->active_count; ++i) {
        if (ctx->active[i].code == (uint16_t)code && ctx->active[i].channel == channel) {
            if (ctx->active[i].count < 255U) {
                ctx->active[i].count++;
            }
            ctx->active[i].last_seen_ms = now_ms;
            return;
        }
    }
    if (ctx->active_count < ECORE_DTC_MAX_ACTIVE) {
        ecore_dtc_entry_t *e = &ctx->active[ctx->active_count++];
        e->code = (uint16_t)code;
        e->channel = channel;
        e->count = 1U;
        e->last_seen_ms = now_ms;
    }
}

void ecore_diag_scan_io(ecore_diag_ctx_t *ctx, uint32_t now_ms, bool k1a_closed, bool k1b_closed) {
    uint32_t total_ma = 350U; /* MCU + transceiver baseline */

    for (uint8_t i = 0; i < ECORE_DOH_COUNT; ++i) {
        ecore_io_diag_t d = hal_doh_diag((ecore_doh_ch_t)i);
        if (d == ECORE_IO_DIAG_SHORT_GND) {
            hal_doh_set((ecore_doh_ch_t)i, false); /* Instant latch-off isolation */
            ecore_diag_report(ctx, DTC_DOH_SHORT_GND, i, now_ms);
        } else if (d == ECORE_IO_DIAG_SHORT_VBAT) {
            hal_doh_set((ecore_doh_ch_t)i, false);
            ecore_diag_report(ctx, DTC_DOH_SHORT_VBAT, i, now_ms);
        } else if (d == ECORE_IO_DIAG_OPEN_CIRCUIT && hal_doh_get((ecore_doh_ch_t)i)) {
            ecore_diag_report(ctx, DTC_DOH_OPEN_CIRCUIT, i, now_ms);
        } else if (d == ECORE_IO_DIAG_OVER_TEMP) {
            hal_doh_set((ecore_doh_ch_t)i, false);
            ecore_diag_report(ctx, DTC_DOH_OVER_TEMP, i, now_ms);
        }
        total_ma += hal_doh_read_ma((ecore_doh_ch_t)i);
    }

    for (uint8_t i = 0; i < ECORE_PWMI_COUNT; ++i) {
        ecore_io_diag_t d = hal_pwmi_diag((ecore_pwmi_ch_t)i);
        if (d != ECORE_IO_DIAG_OK) {
            if (d != ECORE_IO_DIAG_OPEN_CIRCUIT) {
                hal_pwmi_set_ma((ecore_pwmi_ch_t)i, 0U);
            }
            ecore_diag_report(ctx, DTC_PWMI_FAULT, i, now_ms);
        }
        total_ma += hal_pwmi_read_ma((ecore_pwmi_ch_t)i);
    }

    for (uint8_t i = 0; i < ECORE_HBRIDGE_COUNT; ++i) {
        total_ma += hal_hbridge_read_ma((ecore_hbridge_id_t)i);
        if (ctx->hbr_deadtime_ticks[i] > 0U) {
            ctx->hbr_deadtime_ticks[i]--;
        }
    }

    ctx->sw_bus_ma = total_ma;
    uint32_t k1_limit = (k1a_closed ? ECORE_K1_SINGLE_MAX_MA : 0U)
                      + (k1b_closed ? ECORE_K1_SINGLE_MAX_MA : 0U);
    if ((k1a_closed || k1b_closed) && total_ma > k1_limit) {
        ctx->sw_bus_shed_active = true;
        ecore_diag_report(ctx, DTC_K1_BUS_OVERLOAD, 0xFFU, now_ms);
    } else {
        ctx->sw_bus_shed_active = false;
    }
}

/**
 * Enforces a mandatory 2-tick (20 ms) COAST dead-time when reversing an H-bridge
 * direction (FWD <-> REV) to prevent mechanical/inductive surge and shoot-through.
 */
bool ecore_diag_hbridge_safe_cmd(ecore_diag_ctx_t *ctx, ecore_hbridge_id_t id,
                                 ecore_hbr_dir_t req_dir, uint16_t duty_permille, uint32_t now_ms) {
    if (id >= ECORE_HBRIDGE_COUNT) {
        return false;
    }
    if (duty_permille > 1000U) {
        duty_permille = 1000U;
    }
    ecore_hbr_dir_t prev = ctx->hbr_last_dir[id];
    bool reversing = (prev == ECORE_HBR_FWD && req_dir == ECORE_HBR_REV)
                  || (prev == ECORE_HBR_REV && req_dir == ECORE_HBR_FWD);
    if (reversing) {
        hal_hbridge_set(id, ECORE_HBR_COAST, 0U);
        ctx->hbr_last_dir[id] = ECORE_HBR_COAST;
        ctx->hbr_deadtime_ticks[id] = 2U; /* 2 * 10ms = 20ms */
        ecore_diag_report(ctx, DTC_HBR_DEADTIME_GUARD, (uint8_t)id, now_ms);
        return false;
    }
    if (ctx->hbr_deadtime_ticks[id] > 0U && (req_dir == ECORE_HBR_FWD || req_dir == ECORE_HBR_REV)) {
        hal_hbridge_set(id, ECORE_HBR_COAST, 0U);
        return false;
    }
    hal_hbridge_set(id, req_dir, duty_permille);
    ctx->hbr_last_dir[id] = req_dir;
    return true;
}

bool ecore_diag_fram_load_header(ecore_fram_header_t *hdr) {
    if (!hal_fram_read(ECORE_FRAM_HDR_OFFSET, (uint8_t *)hdr, (uint16_t)sizeof(*hdr))) {
        return false;
    }
    if (hdr->magic != ECORE_FRAM_MAGIC) {
        return false;
    }
    uint16_t calc = ecore_crc16_ccitt((const uint8_t *)hdr, (uint16_t)(sizeof(*hdr) - sizeof(uint16_t)));
    return (calc == hdr->crc16);
}

bool ecore_diag_fram_save_header(const ecore_fram_header_t *hdr_in) {
    ecore_fram_header_t tmp = *hdr_in;
    tmp.crc16 = ecore_crc16_ccitt((const uint8_t *)&tmp, (uint16_t)(sizeof(tmp) - sizeof(uint16_t)));
    return hal_fram_write(ECORE_FRAM_HDR_OFFSET, (const uint8_t *)&tmp, (uint16_t)sizeof(tmp));
}
