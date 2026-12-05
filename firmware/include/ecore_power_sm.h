/**
 * @file ecore_power_sm.h
 * @brief K1A/K1B Dual-Relay Power-Hold Finite State Machine.
 *
 * Implements graceful startup voltage gating (critical for 12V relay unit
 * S/N 0010637A0310!) and after-run FRAM persistence via K1B self-latch.
 */
#ifndef ECORE_POWER_SM_H
#define ECORE_POWER_SM_H

#include <stdint.h>
#include <stdbool.h>

typedef enum {
    PWR_STATE_OFF = 0,
    PWR_STATE_WAKE_DEBOUNCE,
    PWR_STATE_PRECHECK,
    PWR_STATE_RUN,
    PWR_STATE_AFTERRUN_SAVE,
    PWR_STATE_SAFE_FAULT,
} ecore_pwr_state_t;

typedef struct {
    ecore_pwr_state_t state;
    uint32_t          state_enter_ms;
    uint32_t          wake_debounce_ms;
    uint32_t          afterrun_timeout_ms;
    bool              fram_saved;
    bool              outputs_permitted;
    bool              ov_fault;
    bool              uv_fault;
    uint32_t          boot_counter;
} ecore_pwr_sm_t;

void        ecore_pwr_init(ecore_pwr_sm_t *sm, uint32_t now_ms);
void        ecore_pwr_step(ecore_pwr_sm_t *sm, uint32_t now_ms, bool kl15_active, uint16_t vbat_mv);
const char *ecore_pwr_state_name(ecore_pwr_state_t st);

#endif /* ECORE_POWER_SM_H */
