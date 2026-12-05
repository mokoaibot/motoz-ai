/**
 * @file hal_sim.c
 * @brief Host-side Hardware-In-the-Loop (HIL) virtual simulator for eCore-HPC.
 */
#include "ecore_hal.h"
#include <string.h>

typedef struct {
    uint32_t        now_ms;
    uint16_t        vbat_mv;
    bool            kl15;
    bool            vref_10v;
    bool            relays[ECORE_RELAY_MCU_COUNT];
    bool            di[ECORE_DI_COUNT];
    uint16_t        ai_raw[ECORE_AI_COUNT];
    ecore_ai_mode_t ai_mode[ECORE_AI_COUNT];
    uint16_t        pi_hz;
    bool            doh[ECORE_DOH_COUNT];
    uint16_t        doh_ma[ECORE_DOH_COUNT];
    ecore_io_diag_t doh_diag[ECORE_DOH_COUNT];
    uint16_t        pwmi_ma[ECORE_PWMI_COUNT];
    ecore_io_diag_t pwmi_diag[ECORE_PWMI_COUNT];
    ecore_hbr_dir_t hbr_dir[ECORE_HBRIDGE_COUNT];
    uint16_t        hbr_duty[ECORE_HBRIDGE_COUNT];
    uint16_t        hbr_ma[ECORE_HBRIDGE_COUNT];
    uint8_t         fram[ECORE_FRAM_SIZE_BYTES];
    uint32_t        can_tx_count[2];
    ecore_can_frame_t last_can_tx[2];
    uint32_t        wdg_kicks;
    bool            fram_initialized;
} sim_state_t;

static sim_state_t g_sim;

/* Test-harness injection helpers */
void sim_reset_all(bool clear_fram) {
    uint8_t saved_fram[ECORE_FRAM_SIZE_BYTES];
    bool keep = (!clear_fram && g_sim.fram_initialized);
    if (keep) {
        memcpy(saved_fram, g_sim.fram, sizeof(saved_fram));
    }
    memset(&g_sim, 0, sizeof(g_sim));
    g_sim.vbat_mv = ECORE_VBAT_NOMINAL_MV;
    if (keep) {
        memcpy(g_sim.fram, saved_fram, sizeof(saved_fram));
        g_sim.fram_initialized = true;
    } else {
        g_sim.fram_initialized = true;
    }
}
void sim_advance_ms(uint32_t dt_ms) { g_sim.now_ms += dt_ms; }
void sim_set_vbat_mv(uint16_t mv) { g_sim.vbat_mv = mv; }
void sim_set_kl15(bool on) { g_sim.kl15 = on; }
void sim_inject_doh_fault(ecore_doh_ch_t ch, ecore_io_diag_t fault) {
    if (ch < ECORE_DOH_COUNT) g_sim.doh_diag[ch] = fault;
}
void sim_set_doh_load_ma(ecore_doh_ch_t ch, uint16_t ma) {
    if (ch < ECORE_DOH_COUNT) g_sim.doh_ma[ch] = ma;
}
uint32_t sim_get_can_tx_count(uint8_t bus) { return bus < 2 ? g_sim.can_tx_count[bus] : 0U; }
ecore_can_frame_t sim_get_last_can_tx(uint8_t bus) { return g_sim.last_can_tx[bus < 2 ? bus : 0]; }
ecore_hbr_dir_t sim_get_hbr_dir(ecore_hbridge_id_t id) { return g_sim.hbr_dir[id]; }

/* HAL implementation */
void hal_init(void) {
    if (!g_sim.fram_initialized) {
        sim_reset_all(true);
    }
}
uint32_t hal_millis(void) { return g_sim.now_ms; }
void     hal_watchdog_kick(void) { g_sim.wdg_kicks++; }
uint16_t hal_read_vbat_mv(void) { return g_sim.vbat_mv; }
bool     hal_read_wake_kl15(void) { return g_sim.kl15; }
void     hal_set_vref_10v(bool enable_10v) { g_sim.vref_10v = enable_10v; }

void hal_relay_set(ecore_mcu_relay_t relay, bool closed) {
    if (relay < ECORE_RELAY_MCU_COUNT) g_sim.relays[relay] = closed;
}
bool hal_relay_get(ecore_mcu_relay_t relay) {
    return (relay < ECORE_RELAY_MCU_COUNT) ? g_sim.relays[relay] : false;
}

bool hal_di_read(ecore_di_ch_t ch) { return ch < ECORE_DI_COUNT ? g_sim.di[ch] : false; }
uint16_t hal_ai_read_raw(ecore_ai_ch_t ch) { return ch < ECORE_AI_COUNT ? g_sim.ai_raw[ch] : 0U; }
void hal_ai_set_mode(ecore_ai_ch_t ch, ecore_ai_mode_t mode) {
    if (ch < ECORE_AI_COUNT) g_sim.ai_mode[ch] = mode;
}
uint16_t hal_pi_read_hz(void) { return g_sim.pi_hz; }

void hal_doh_set(ecore_doh_ch_t ch, bool on) {
    if (ch < ECORE_DOH_COUNT) g_sim.doh[ch] = on;
}
bool hal_doh_get(ecore_doh_ch_t ch) { return ch < ECORE_DOH_COUNT ? g_sim.doh[ch] : false; }
uint16_t hal_doh_read_ma(ecore_doh_ch_t ch) {
    return (ch < ECORE_DOH_COUNT && g_sim.doh[ch]) ? g_sim.doh_ma[ch] : 0U;
}
ecore_io_diag_t hal_doh_diag(ecore_doh_ch_t ch) {
    return ch < ECORE_DOH_COUNT ? g_sim.doh_diag[ch] : ECORE_IO_DIAG_OK;
}

void hal_pwmi_set_ma(ecore_pwmi_ch_t ch, uint16_t target_ma) {
    if (ch < ECORE_PWMI_COUNT) {
        if (target_ma > ECORE_PWMI_MAX_MA) target_ma = ECORE_PWMI_MAX_MA;
        g_sim.pwmi_ma[ch] = target_ma;
    }
}
uint16_t hal_pwmi_read_ma(ecore_pwmi_ch_t ch) {
    return ch < ECORE_PWMI_COUNT ? g_sim.pwmi_ma[ch] : 0U;
}
ecore_io_diag_t hal_pwmi_diag(ecore_pwmi_ch_t ch) {
    return ch < ECORE_PWMI_COUNT ? g_sim.pwmi_diag[ch] : ECORE_IO_DIAG_OK;
}

void hal_hbridge_set(ecore_hbridge_id_t id, ecore_hbr_dir_t dir, uint16_t duty_permille) {
    if (id < ECORE_HBRIDGE_COUNT) {
        g_sim.hbr_dir[id] = dir;
        g_sim.hbr_duty[id] = duty_permille;
        g_sim.hbr_ma[id] = (dir == ECORE_HBR_FWD || dir == ECORE_HBR_REV)
                         ? (uint16_t)((duty_permille * 2000U) / 1000U) : 0U;
    }
}
uint16_t hal_hbridge_read_ma(ecore_hbridge_id_t id) {
    return id < ECORE_HBRIDGE_COUNT ? g_sim.hbr_ma[id] : 0U;
}

bool hal_fram_read(uint16_t offset, uint8_t *buf, uint16_t len) {
    if ((uint32_t)offset + len > ECORE_FRAM_SIZE_BYTES) return false;
    memcpy(buf, &g_sim.fram[offset], len);
    return true;
}
bool hal_fram_write(uint16_t offset, const uint8_t *buf, uint16_t len) {
    if ((uint32_t)offset + len > ECORE_FRAM_SIZE_BYTES) return false;
    memcpy(&g_sim.fram[offset], buf, len);
    return true;
}

bool hal_can_init(uint8_t bus, uint32_t baud_bps) {
    return (bus < 2U && baud_bps >= ECORE_CAN_MIN_BAUD_BPS && baud_bps <= ECORE_CAN_MAX_BAUD_BPS);
}
bool hal_can_tx(uint8_t bus, const ecore_can_frame_t *frame) {
    if (bus >= 2U || !frame) return false;
    g_sim.last_can_tx[bus] = *frame;
    g_sim.can_tx_count[bus]++;
    return true;
}
bool hal_can_rx(uint8_t bus, ecore_can_frame_t *out_frame) {
    (void)bus; (void)out_frame;
    return false;
}
void hal_rs232_write(const char *msg) { (void)msg; }
