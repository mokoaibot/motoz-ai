/**
 * @file ecore_diag.h
 * @brief Diagnostics, DTC ring buffer (FRAM-backed), H-bridge interlocks, & load monitor.
 */
#ifndef ECORE_DIAG_H
#define ECORE_DIAG_H

#include "ecore_hal.h"
#include "ecore_power_sm.h"

#define ECORE_DTC_MAX_ACTIVE    (16U)
#define ECORE_FRAM_MAGIC        (0xEC0921A1UL)
#define ECORE_FRAM_HDR_OFFSET   (0x0000U)

typedef enum {
    DTC_NONE                = 0x0000,
    DTC_VBAT_OVERVOLTAGE    = 0x0101,
    DTC_VBAT_UNDERVOLTAGE   = 0x0102,
    DTC_K1_BUS_OVERLOAD     = 0x0103,
    DTC_FU_MAIN_OVERLOAD    = 0x0104,
    DTC_DOH_SHORT_GND       = 0x0201,
    DTC_DOH_SHORT_VBAT      = 0x0202,
    DTC_DOH_OPEN_CIRCUIT    = 0x0203,
    DTC_DOH_OVER_TEMP       = 0x0204,
    DTC_PWMI_FAULT          = 0x0301,
    DTC_HBR_DEADTIME_GUARD  = 0x0401,
    DTC_CYCLE_OVERRUN       = 0x0501,
} ecore_dtc_code_t;

typedef struct {
    uint16_t code;
    uint8_t  channel;
    uint8_t  count;
    uint32_t last_seen_ms;
} ecore_dtc_entry_t;

typedef struct {
    uint32_t magic;
    uint32_t boot_count;
    uint32_t total_uptime_s;
    uint16_t dtc_count;
    uint16_t crc16;
} ecore_fram_header_t;

typedef struct {
    ecore_dtc_entry_t active[ECORE_DTC_MAX_ACTIVE];
    uint8_t           active_count;
    uint32_t          sw_bus_ma;
    bool              sw_bus_shed_active;
    uint8_t           hbr_deadtime_ticks[ECORE_HBRIDGE_COUNT];
    ecore_hbr_dir_t   hbr_last_dir[ECORE_HBRIDGE_COUNT];
} ecore_diag_ctx_t;

void     ecore_diag_init(ecore_diag_ctx_t *ctx);
void     ecore_diag_report(ecore_diag_ctx_t *ctx, ecore_dtc_code_t code, uint8_t channel, uint32_t now_ms);
void     ecore_diag_scan_io(ecore_diag_ctx_t *ctx, uint32_t now_ms, bool k1a_closed, bool k1b_closed);
bool     ecore_diag_hbridge_safe_cmd(ecore_diag_ctx_t *ctx, ecore_hbridge_id_t id,
                                     ecore_hbr_dir_t req_dir, uint16_t duty_permille, uint32_t now_ms);
bool     ecore_diag_fram_load_header(ecore_fram_header_t *hdr);
bool     ecore_diag_fram_save_header(const ecore_fram_header_t *hdr);
uint16_t ecore_crc16_ccitt(const uint8_t *data, uint16_t len);

/* Application 10ms task API */
void     ecore_app_init(void);
void     ecore_app_tick_10ms(void);
void     ecore_app_get_status(ecore_pwr_state_t *pwr, uint8_t *dtc_cnt, uint32_t *sw_ma);

#endif /* ECORE_DIAG_H */
