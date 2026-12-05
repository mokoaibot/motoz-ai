/**
 * @file ecore_app.c
 * @brief Main deterministic 10 ms application loop (< 20 ms spec requirement).
 */
#include "ecore_bsp.h"
#include "ecore_hal.h"
#include "ecore_power_sm.h"
#include "ecore_diag.h"

static ecore_pwr_sm_t   g_pwr;
static ecore_diag_ctx_t g_diag;
static uint32_t         g_tick_count = 0U;

/* CAN 2.0B Extended IDs (matches can/ecore_hpc.dbc, 250 kbps J1939-style) */
#define CAN_ID_HEARTBEAT    (0x18FF0130UL)
#define CAN_ID_POWER_STAT   (0x18FF0230UL)

static void send_heartbeat_can1(uint32_t now_ms, uint16_t vbat_mv) {
    ecore_can_frame_t f = {0};
    f.id = CAN_ID_HEARTBEAT;
    f.dlc = 8U;
    f.extended = true;
    f.data[0] = (uint8_t)g_pwr.state;
    f.data[1] = g_diag.active_count;
    f.data[2] = (uint8_t)(vbat_mv & 0xFFU);
    f.data[3] = (uint8_t)((vbat_mv >> 8U) & 0xFFU);
    uint16_t sw_a_01 = (uint16_t)(g_diag.sw_bus_ma / 100U); /* 0.1 A/bit */
    f.data[4] = (uint8_t)(sw_a_01 & 0xFFU);
    f.data[5] = (uint8_t)((sw_a_01 >> 8U) & 0xFFU);
    f.data[6] = (uint8_t)((hal_read_wake_kl15() ? 0x01U : 0x00U)
                        | (hal_relay_get(ECORE_RELAY_K1B_HOLD) ? 0x02U : 0x00U)
                        | (g_pwr.outputs_permitted ? 0x04U : 0x00U)
                        | (g_diag.sw_bus_shed_active ? 0x08U : 0x00U));
    f.data[7] = (uint8_t)((now_ms / 100U) & 0xFFU);
    (void)hal_can_tx(0U, &f);
}

void ecore_app_init(void) {
    hal_init();
    (void)hal_can_init(0U, ECORE_CAN_DEFAULT_BAUD_BPS); /* CAN1 hub: D1/D5, A3/A6, F3/F6, P3/P6 */
    (void)hal_can_init(1U, ECORE_CAN_DEFAULT_BAUD_BPS); /* CAN2: B6/B5 */
    hal_set_vref_10v(false); /* Safe default: 5V on C11 */
    ecore_diag_init(&g_diag);
    ecore_pwr_init(&g_pwr, hal_millis());
    g_tick_count = 0U;
    hal_rs232_write("[eCore-HPC] Boot complete. Cycle=10ms, CAN=250kbps.\r\n");
}

void ecore_app_tick_10ms(void) {
    uint32_t t_start = hal_millis();
    bool     kl15    = hal_read_wake_kl15();
    uint16_t vbat    = hal_read_vbat_mv();

    /* 1. Power-Hold State Machine (K1A/K1B + OV/UV guard) */
    ecore_pwr_step(&g_pwr, t_start, kl15, vbat);
    if (g_pwr.ov_fault) {
        ecore_diag_report(&g_diag, DTC_VBAT_OVERVOLTAGE, 0U, t_start);
    }
    if (g_pwr.uv_fault) {
        ecore_diag_report(&g_diag, DTC_VBAT_UNDERVOLTAGE, 0U, t_start);
    }

    /* 2. Smart IO chip diagnostics & load-budget check */
    ecore_diag_scan_io(&g_diag, t_start, kl15, hal_relay_get(ECORE_RELAY_K1B_HOLD));

    /* 3. Application hook (only execute outputs when permitted) */
    if (g_pwr.outputs_permitted && !g_diag.sw_bus_shed_active) {
        /* Placeholder for vehicle-specific control logic (TASK-08) */
    }

    /* 4. Periodic CAN1 Heartbeat every 100 ms (10 ticks) */
    if ((g_tick_count % 10U) == 0U && g_pwr.state != PWR_STATE_OFF) {
        send_heartbeat_can1(t_start, vbat);
    }

    /* 5. Cycle time check (< 20 ms manual limit) */
    uint32_t elapsed = hal_millis() - t_start;
    if (elapsed >= ECORE_CYCLE_MAX_MS) {
        ecore_diag_report(&g_diag, DTC_CYCLE_OVERRUN, (uint8_t)elapsed, t_start);
    }

    hal_watchdog_kick();
    g_tick_count++;
}

void ecore_app_get_status(ecore_pwr_state_t *pwr, uint8_t *dtc_cnt, uint32_t *sw_ma) {
    if (pwr)     *pwr = g_pwr.state;
    if (dtc_cnt) *dtc_cnt = g_diag.active_count;
    if (sw_ma)   *sw_ma = g_diag.sw_bus_ma;
}
