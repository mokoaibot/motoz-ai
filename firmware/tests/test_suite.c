/**
 * @file test_suite.c
 * @brief Host automated unit tests for eCore-HPC core firmware.
 */
#include "ecore_bsp.h"
#include "ecore_hal.h"
#include "ecore_power_sm.h"
#include "ecore_diag.h"
#include <stdio.h>
#include <string.h>

/* Extern simulator controls */
extern void sim_reset_all(bool clear_fram);
extern void sim_advance_ms(uint32_t dt_ms);
extern void sim_set_vbat_mv(uint16_t mv);
extern void sim_set_kl15(bool on);
extern void sim_inject_doh_fault(ecore_doh_ch_t ch, ecore_io_diag_t fault);
extern void sim_set_doh_load_ma(ecore_doh_ch_t ch, uint16_t ma);
extern uint32_t sim_get_can_tx_count(uint8_t bus);
extern ecore_can_frame_t sim_get_last_can_tx(uint8_t bus);
extern ecore_hbr_dir_t sim_get_hbr_dir(ecore_hbridge_id_t id);

static int g_pass = 0;
static int g_fail = 0;

#define CHECK(cond, name) do { \
    if (cond) { g_pass++; printf("  [PASS] %s\n", name); } \
    else      { g_fail++; printf("  [FAIL] %s (line %d)\n", name, __LINE__); } \
} while (0)

static void test_bsp_channel_counts(void) {
    printf("\n[Suite 1] BSP Pin & Channel Integrity (SSOT)\n");
    CHECK(ECORE_TOTAL_PINS == 124U, "Total physical pins == 124");
    CHECK(ECORE_NUM_DI == 12U, "Dedicated DI == 12 (9 DIH/DIL + 3 DIH-only)");
    CHECK(ECORE_NUM_PI == 1U, "Dedicated PI/DI (C4) == 1");
    CHECK(ECORE_NUM_AI == 10U, "AI channels == 10 (2 AIR + 8 AIC/AIV)");
    CHECK(ECORE_NUM_BIDIR == 4U, "Bidirectional IO == 4 (C5, C13, C14, K18)");
    CHECK((ECORE_NUM_DI + ECORE_NUM_PI + ECORE_NUM_AI + ECORE_NUM_BIDIR) == 27U,
          "Total inputs == 27 (matches manual p.3)");
    CHECK(ECORE_NUM_DOH == 27U, "Dedicated DOH == 27 (DOH---23 gap handled)");
    CHECK(ECORE_NUM_PWMI == 8U, "PWMI channels == 8");
    CHECK(ECORE_NUM_HBRIDGE_FULL == 4U, "Full H-bridges == 4 (8 half-bridges)");
    CHECK(ECORE_NUM_FUSES == 22U, "Fuses == 22 (FU + F1..F19 + F7a + F8a)");
    CHECK(ECORE_NUM_RELAYS == 10U, "Relays == 10 (K1A, K1B, K2..K8, K10)");
    CHECK(ECORE_CAN_DEFAULT_BAUD_BPS == 250000U, "CAN default baud == 250 kbps (manual typo fixed)");
}

static void test_power_sm_and_fram_latch(void) {
    printf("\n[Suite 2] K1A/K1B Power-Hold FSM & 8KB FRAM Persistence\n");
    sim_reset_all(true);
    ecore_pwr_sm_t sm;
    ecore_pwr_init(&sm, 0U);
    CHECK(sm.state == PWR_STATE_OFF && sm.boot_counter == 1U, "Cold boot starts OFF, boot_counter=1");

    /* Wake-up debounce (50ms) */
    ecore_pwr_step(&sm, 10U, true, 12500U);
    CHECK(sm.state == PWR_STATE_WAKE_DEBOUNCE, "KL15 high -> WAKE_DEBOUNCE");
    CHECK(!hal_relay_get(ECORE_RELAY_K1B_HOLD), "K1B still open during debounce");

    /* After 50ms -> PRECHECK & K1B latched */
    ecore_pwr_step(&sm, 60U, true, 12500U);
    CHECK(sm.state == PWR_STATE_PRECHECK, "After 50ms -> PRECHECK");
    CHECK(hal_relay_get(ECORE_RELAY_K1B_HOLD), "K1B self-latch CLOSED");

    /* After 30ms precheck -> RUN */
    ecore_pwr_step(&sm, 95U, true, 12500U);
    CHECK(sm.state == PWR_STATE_RUN && sm.outputs_permitted, "Healthy 12.5V -> RUN & outputs permitted");

    /* Turn on an output, then drop KL15 -> outputs must shed immediately while K1B holds */
    hal_doh_set(ECORE_DOH_C12_DOUT_01, true);
    ecore_pwr_step(&sm, 1000U, false, 12400U);
    CHECK(sm.state == PWR_STATE_AFTERRUN_SAVE, "KL15 drop -> AFTERRUN_SAVE");
    CHECK(!hal_doh_get(ECORE_DOH_C12_DOUT_01), "Power outputs shed immediately on K1A open");
    CHECK(hal_relay_get(ECORE_RELAY_K1B_HOLD), "K1B held closed for FRAM save");

    /* Tick after-run -> saves FRAM and releases K1B after 100ms */
    ecore_pwr_step(&sm, 1050U, false, 12400U);
    CHECK(sm.fram_saved, "Header saved to FRAM with CRC16");
    ecore_pwr_step(&sm, 1110U, false, 12400U);
    CHECK(sm.state == PWR_STATE_OFF && !hal_relay_get(ECORE_RELAY_K1B_HOLD), "K1B released -> OFF");

    /* Warm reboot verifies boot_counter incremented via FRAM */
    sim_reset_all(false);
    ecore_pwr_init(&sm, 0U);
    CHECK(sm.boot_counter == 2U, "Warm boot reads boot_counter=2 from FRAM CRC16 header");
}

static void test_12v_overvoltage_guard(void) {
    printf("\n[Suite 3] 12V Relay Over-Voltage Protection (S/N 0010637A0310)\n");
    sim_reset_all(true);
    ecore_pwr_sm_t sm;
    ecore_pwr_init(&sm, 0U);
    ecore_pwr_step(&sm, 0U, true, 24000U);
    ecore_pwr_step(&sm, 60U, true, 24000U);
    ecore_pwr_step(&sm, 70U, true, 24000U);
    CHECK(sm.state == PWR_STATE_SAFE_FAULT && sm.ov_fault && !sm.outputs_permitted,
          "24V on 12V-relay default build trips SAFE_FAULT & blocks outputs!");
}

static void test_diag_sc_oc_and_hbridge(void) {
    printf("\n[Suite 4] Smart IO Diagnostics (SC/OC), Load Shed, H-Bridge Guard\n");
    sim_reset_all(true);
    ecore_diag_ctx_t diag;
    ecore_diag_init(&diag);

    /* Short circuit to GND on C12 (DOH_01) must latch off channel */
    hal_doh_set(ECORE_DOH_C12_DOUT_01, true);
    sim_inject_doh_fault(ECORE_DOH_C12_DOUT_01, ECORE_IO_DIAG_SHORT_GND);
    ecore_diag_scan_io(&diag, 100U, true, true);
    CHECK(!hal_doh_get(ECORE_DOH_C12_DOUT_01), "DOH short-to-GND triggers instant latch-off");
    CHECK(diag.active_count == 1U && diag.active[0].code == DTC_DOH_SHORT_GND, "DTC_DOH_SHORT_GND recorded");

    /* K1 single-relay overload detection (>20A when only K1B closed) */
    sim_reset_all(true);
    ecore_diag_init(&diag);
    for (uint8_t i = 0; i < 6; ++i) {
        hal_doh_set((ecore_doh_ch_t)i, true);
        sim_set_doh_load_ma((ecore_doh_ch_t)i, 3800U); /* 6 * 3.8A = 22.8A */
    }
    ecore_diag_scan_io(&diag, 200U, false, true);
    CHECK(diag.sw_bus_shed_active, "22.8A on single K1B (20A) flags sw_bus_shed_active");
    ecore_diag_scan_io(&diag, 210U, true, true);
    CHECK(!diag.sw_bus_shed_active, "22.8A on parallel K1A+K1B (40A) clears overload");

    /* H-bridge dead-time guard on instant FWD -> REV reversal */
    CHECK(ecore_diag_hbridge_safe_cmd(&diag, ECORE_HBRIDGE_2, ECORE_HBR_FWD, 800U, 300U), "H2 FWD accepted");
    CHECK(!ecore_diag_hbridge_safe_cmd(&diag, ECORE_HBRIDGE_2, ECORE_HBR_REV, 800U, 310U),
          "Instant H2 FWD->REV blocked by dead-time guard");
    CHECK(sim_get_hbr_dir(ECORE_HBRIDGE_2) == ECORE_HBR_COAST, "H2 forced to COAST during dead-time");
    ecore_diag_scan_io(&diag, 320U, true, true);
    ecore_diag_scan_io(&diag, 330U, true, true);
    CHECK(ecore_diag_hbridge_safe_cmd(&diag, ECORE_HBRIDGE_2, ECORE_HBR_REV, 600U, 340U),
          "After 20ms dead-time, H2 REV accepted");
}

static void test_app_cycle_and_can_heartbeat(void) {
    printf("\n[Suite 5] 10ms Deterministic App Loop & CAN1 Heartbeat\n");
    sim_reset_all(true);
    sim_set_vbat_mv(12800U);
    sim_set_kl15(true);
    ecore_app_init();
    for (int i = 0; i < 25; ++i) {
        ecore_app_tick_10ms();
        sim_advance_ms(10U);
    }
    ecore_pwr_state_t st;
    uint8_t dtcs;
    uint32_t sw_ma;
    ecore_app_get_status(&st, &dtcs, &sw_ma);
    CHECK(st == PWR_STATE_RUN && dtcs == 0U, "After 250ms loop -> RUN with 0 DTCs");
    CHECK(sim_get_can_tx_count(0U) >= 2U, "CAN1 heartbeat frames transmitted @ 10Hz");
    ecore_can_frame_t f = sim_get_last_can_tx(0U);
    CHECK(f.id == 0x18FF0130UL && f.extended && f.dlc == 8U, "CAN1 frame ID 0x18FF0130 (29-bit J1939-style)");
}

int main(void) {
    printf("===================================================\n");
    printf(" eCore-HPC (Controller-0921A01) Firmware Unit Tests\n");
    printf(" Build profile: 12V CONSERVATIVE (OV trip = %u mV)\n", ECORE_VBAT_OV_TRIP_MV);
    printf("===================================================\n");
    test_bsp_channel_counts();
    test_power_sm_and_fram_latch();
    test_12v_overvoltage_guard();
    test_diag_sc_oc_and_hbridge();
    test_app_cycle_and_can_heartbeat();
    printf("\n---------------------------------------------------\n");
    printf(" RESULT: %d passed, %d failed\n", g_pass, g_fail);
    printf("---------------------------------------------------\n");
    return (g_fail == 0) ? 0 : 1;
}
