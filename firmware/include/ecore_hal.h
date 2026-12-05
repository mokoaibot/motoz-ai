/**
 * @file ecore_hal.h
 * @brief Hardware Abstraction Layer (HAL) for eCore-HPC (Controller-0921A01).
 *
 * Isolates application logic from vendor MCU SDK. Implement either:
 *   - firmware/sim/hal_sim.c    (host HIL simulator & unit tests)
 *   - firmware/target/hal_mcu.c (once HYTOP SDK / target headers arrive)
 */
#ifndef ECORE_HAL_H
#define ECORE_HAL_H

#include "ecore_bsp.h"

typedef enum {
    ECORE_IO_DIAG_OK           = 0,
    ECORE_IO_DIAG_OPEN_CIRCUIT = 1,
    ECORE_IO_DIAG_SHORT_GND    = 2,
    ECORE_IO_DIAG_SHORT_VBAT   = 3,
    ECORE_IO_DIAG_OVER_TEMP    = 4,
} ecore_io_diag_t;

typedef enum {
    ECORE_AI_MODE_AIV_0_5V     = 0,
    ECORE_AI_MODE_AIC_4_20MA   = 1,
    ECORE_AI_MODE_AIR_0_30K    = 2,
    ECORE_AI_MODE_DIH          = 3,
    ECORE_AI_MODE_DIL          = 4,
} ecore_ai_mode_t;

typedef enum {
    ECORE_HBR_COAST   = 0, /* High-Z both arms */
    ECORE_HBR_FWD     = 1, /* A = HIGH, B = LOW (PWM) */
    ECORE_HBR_REV     = 2, /* A = LOW, B = HIGH (PWM) */
    ECORE_HBR_BRAKE   = 3, /* Both LOW */
} ecore_hbr_dir_t;

typedef struct {
    uint32_t id;
    uint8_t  dlc;
    bool     extended; /* CAN 2.0B 29-bit (e.g., SAE J1939) */
    uint8_t  data[8];
} ecore_can_frame_t;

/* Lifecycle & timebase */
void     hal_init(void);
uint32_t hal_millis(void);
void     hal_watchdog_kick(void);

/* Power & supply telemetry */
uint16_t hal_read_vbat_mv(void);
bool     hal_read_wake_kl15(void); /* F4 -> F1-5A -> K1A coil active */
void     hal_set_vref_10v(bool enable_10v); /* C11: false=5V, true=10V */

/* Relays */
void     hal_relay_set(ecore_mcu_relay_t relay, bool closed);
bool     hal_relay_get(ecore_mcu_relay_t relay);

/* Inputs */
bool     hal_di_read(ecore_di_ch_t ch);
uint16_t hal_ai_read_raw(ecore_ai_ch_t ch); /* 0..4095 (12-bit) */
void     hal_ai_set_mode(ecore_ai_ch_t ch, ecore_ai_mode_t mode);
uint16_t hal_pi_read_hz(void); /* C4 0..1000 Hz */

/* Outputs + Smart IO Chip Diagnostics (SC/OC) */
void            hal_doh_set(ecore_doh_ch_t ch, bool on);
bool            hal_doh_get(ecore_doh_ch_t ch);
uint16_t        hal_doh_read_ma(ecore_doh_ch_t ch);
ecore_io_diag_t hal_doh_diag(ecore_doh_ch_t ch);

void            hal_pwmi_set_ma(ecore_pwmi_ch_t ch, uint16_t target_ma);
uint16_t        hal_pwmi_read_ma(ecore_pwmi_ch_t ch);
ecore_io_diag_t hal_pwmi_diag(ecore_pwmi_ch_t ch);

void            hal_hbridge_set(ecore_hbridge_id_t id, ecore_hbr_dir_t dir, uint16_t duty_permille);
uint16_t        hal_hbridge_read_ma(ecore_hbridge_id_t id);

/* Non-volatile 8KB FRAM */
bool     hal_fram_read(uint16_t offset, uint8_t *buf, uint16_t len);
bool     hal_fram_write(uint16_t offset, const uint8_t *buf, uint16_t len);

/* CAN 2.0B (bus 0 = CAN1 hub D/A/F/P, bus 1 = CAN2 on B5/B6) */
bool     hal_can_init(uint8_t bus, uint32_t baud_bps);
bool     hal_can_tx(uint8_t bus, const ecore_can_frame_t *frame);
bool     hal_can_rx(uint8_t bus, ecore_can_frame_t *out_frame);

/* RS232 debug/service port (K19 TX, K20 RX) */
void     hal_rs232_write(const char *msg);

#endif /* ECORE_HAL_H */
