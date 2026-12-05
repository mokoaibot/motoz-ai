/**
 * @file ecore_power_sm.c
 * @brief K1A/K1B Dual-Relay Power-Hold State Machine implementation.
 */
#include "ecore_power_sm.h"
#include "ecore_hal.h"
#include "ecore_diag.h"

static void enter_state(ecore_pwr_sm_t *sm, ecore_pwr_state_t next, uint32_t now_ms) {
    sm->state = next;
    sm->state_enter_ms = now_ms;
}

static void cut_all_power_outputs(void) {
    for (uint8_t i = 0; i < ECORE_DOH_COUNT; ++i) {
        hal_doh_set((ecore_doh_ch_t)i, false);
    }
    for (uint8_t i = 0; i < ECORE_PWMI_COUNT; ++i) {
        hal_pwmi_set_ma((ecore_pwmi_ch_t)i, 0U);
    }
    for (uint8_t i = 0; i < ECORE_HBRIDGE_COUNT; ++i) {
        hal_hbridge_set((ecore_hbridge_id_t)i, ECORE_HBR_COAST, 0U);
    }
    hal_relay_set(ECORE_RELAY_K2, false);
    hal_relay_set(ECORE_RELAY_K4_K5, false);
    hal_relay_set(ECORE_RELAY_K6, false);
    hal_relay_set(ECORE_RELAY_K10, false);
}

void ecore_pwr_init(ecore_pwr_sm_t *sm, uint32_t now_ms) {
    sm->state = PWR_STATE_OFF;
    sm->state_enter_ms = now_ms;
    sm->wake_debounce_ms = 50U;
    sm->afterrun_timeout_ms = 500U;
    sm->fram_saved = false;
    sm->outputs_permitted = false;
    sm->ov_fault = false;
    sm->uv_fault = false;

    ecore_fram_header_t hdr;
    if (ecore_diag_fram_load_header(&hdr)) {
        sm->boot_counter = hdr.boot_count + 1U;
    } else {
        sm->boot_counter = 1U;
    }
    hal_relay_set(ECORE_RELAY_K1B_HOLD, false);
}

void ecore_pwr_step(ecore_pwr_sm_t *sm, uint32_t now_ms, bool kl15_active, uint16_t vbat_mv) {
    /* Continuous voltage supervision — protects 12V relays on S/N 0010637A0310! */
    sm->ov_fault = (vbat_mv > ECORE_VBAT_OV_TRIP_MV);
    sm->uv_fault = (vbat_mv < ECORE_VBAT_UV_TRIP_MV);
    const bool volt_ok = (!sm->ov_fault && !sm->uv_fault);

    switch (sm->state) {
    case PWR_STATE_OFF:
        sm->outputs_permitted = false;
        hal_relay_set(ECORE_RELAY_K1B_HOLD, false);
        if (kl15_active) {
            enter_state(sm, PWR_STATE_WAKE_DEBOUNCE, now_ms);
        }
        break;

    case PWR_STATE_WAKE_DEBOUNCE:
        sm->outputs_permitted = false;
        if (!kl15_active) {
            enter_state(sm, PWR_STATE_OFF, now_ms);
        } else if ((now_ms - sm->state_enter_ms) >= sm->wake_debounce_ms) {
            /* Engage K1B self-latch before entering precheck */
            hal_relay_set(ECORE_RELAY_K1B_HOLD, true);
            enter_state(sm, PWR_STATE_PRECHECK, now_ms);
        }
        break;

    case PWR_STATE_PRECHECK:
        sm->outputs_permitted = false;
        if (!volt_ok) {
            cut_all_power_outputs();
            enter_state(sm, PWR_STATE_SAFE_FAULT, now_ms);
        } else if ((now_ms - sm->state_enter_ms) >= 30U) {
            sm->fram_saved = false;
            sm->outputs_permitted = true;
            enter_state(sm, PWR_STATE_RUN, now_ms);
        }
        break;

    case PWR_STATE_RUN:
        hal_relay_set(ECORE_RELAY_K1B_HOLD, true);
        if (!volt_ok) {
            sm->outputs_permitted = false;
            cut_all_power_outputs();
            enter_state(sm, PWR_STATE_SAFE_FAULT, now_ms);
        } else if (!kl15_active) {
            /* KL15 dropped -> K1A opened; shed power loads immediately (K1B only = 20A!) */
            sm->outputs_permitted = false;
            cut_all_power_outputs();
            sm->fram_saved = false;
            enter_state(sm, PWR_STATE_AFTERRUN_SAVE, now_ms);
        } else {
            sm->outputs_permitted = true;
        }
        break;

    case PWR_STATE_AFTERRUN_SAVE:
        sm->outputs_permitted = false;
        if (kl15_active && volt_ok) {
            /* Re-ignition during after-run */
            enter_state(sm, PWR_STATE_PRECHECK, now_ms);
            break;
        }
        if (!sm->fram_saved) {
            ecore_fram_header_t hdr = {
                .magic = ECORE_FRAM_MAGIC,
                .boot_count = sm->boot_counter,
                .total_uptime_s = now_ms / 1000U,
                .dtc_count = 0U,
                .crc16 = 0U,
            };
            sm->fram_saved = ecore_diag_fram_save_header(&hdr);
        }
        if (sm->fram_saved && (now_ms - sm->state_enter_ms) >= 100U) {
            hal_relay_set(ECORE_RELAY_K1B_HOLD, false);
            enter_state(sm, PWR_STATE_OFF, now_ms);
        } else if ((now_ms - sm->state_enter_ms) >= sm->afterrun_timeout_ms) {
            hal_relay_set(ECORE_RELAY_K1B_HOLD, false);
            enter_state(sm, PWR_STATE_OFF, now_ms);
        }
        break;

    case PWR_STATE_SAFE_FAULT:
        sm->outputs_permitted = false;
        cut_all_power_outputs();
        if (!kl15_active) {
            hal_relay_set(ECORE_RELAY_K1B_HOLD, false);
            enter_state(sm, PWR_STATE_OFF, now_ms);
        } else if (volt_ok && (now_ms - sm->state_enter_ms) >= 200U) {
            /* Hysteresis recovery once voltage returns to safe window */
            enter_state(sm, PWR_STATE_PRECHECK, now_ms);
        }
        break;
    }
}

const char *ecore_pwr_state_name(ecore_pwr_state_t st) {
    switch (st) {
    case PWR_STATE_OFF:           return "OFF";
    case PWR_STATE_WAKE_DEBOUNCE: return "WAKE_DEBOUNCE";
    case PWR_STATE_PRECHECK:      return "PRECHECK";
    case PWR_STATE_RUN:           return "RUN";
    case PWR_STATE_AFTERRUN_SAVE: return "AFTERRUN_SAVE";
    case PWR_STATE_SAFE_FAULT:    return "SAFE_FAULT";
    default:                      return "UNKNOWN";
    }
}
