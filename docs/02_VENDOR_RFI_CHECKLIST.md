# 02. RFI-чек-лист производителю (Shanghai Smart Control / HYTOP)

**Кому:** `tech@smartsh.com` / `sales@smartsh.com` (если требуется запуск или референсные тесты купленного образца)  
**Объект:** eCore-HPC / `Controller-0921A01`, физический образец **S/N `0010637A0310`**

---

## Обязательные вопросы (RU / EN)

1. **BOM и напряжение образца S/N `0010637A0310` (P0 — КРИТИЧНО)**
   - *EN:* Please provide the exact relay/fuse layout and voltage rating for unit S/N `0010637A0310`. Under the transparent lid we observe **12V relays (`HFV16 12-H1TY-R`, 3 pcs + 5 micro-relays `14VDC`, 8 relays total)**, whereas `Controller-0921A01 User Manual` specifies `24VCC` and `10 relays`. Is this unit a 12V-only hardware variant?
2. **Общий предохранитель `FU-50A` и шина `K1A/K1B`**
   - *EN:* On page 8, `FU-50A` is drawn in series with the entire `E3` bus (rated 250A). What is the true continuous current rating of `E3`, `VCC_CONST`, and `VCC_SW` (`K1A/K1B`)?
3. **Координация `F3-30A` / `K3-20A` и общая катушка `K4/K5`**
   - *EN:* Confirm whether `K3` contact is truly 20A behind `F3-30A`, and whether `K4` (`H10`) and `K5` (`H1`) coils share a single MCU output or can be switched independently.
4. **Предохранитель `F7a` и неназначенные пины**
   - *EN:* Confirm `F7a` (`H3`): 2A (p. 5 table) vs 5A (p. 8 diagram). Also confirm pins `A4`, `F5`, `P4`, `P5`, `H2`, `D8`, `K12`, and relay `K9`.
5. **Опорное питание `C11` (`5V/10V_OUT`, `Imax=3A`)**
   - *EN:* How is 5V vs 10V selected on `C11` (software API, CAN command, or hardware jumper)? Confirm whether 3A continuous is safe at 70 °C.
6. **Среда разработки (SDK / Toolchain) и загрузчик**
   - *EN:* Please provide MCU core info, programming environment (CODESYS Device Description / C SDK / libraries), firmware flashing tool (CAN / RS232), and factory CAN protocol (J1939 / CANopen / DBC / EDS).
7. **Крупные чертежи нумерации контактов (Pin 1) и кримп-контактов**
   - *EN:* Please supply high-resolution connector mating views with Pin 1 markings and recommended TE Connectivity female terminal part numbers for connectors `A, B, C, D, F, G, H, K, P`.
