/* ==========================================================================
   eCore-HPC Engineering Workbench & Custom PDM Studio — Frontend App
   ========================================================================== */

let STATE = {
  pinout: null,
  power: null,
  findings: [],
  backlog: [],
  spec: null,
  brief: null,
  briefMode: "express",
  docs: [],
  activeTab: "overview",
  selectedConn: "ALL",
  selectedCat: "ALL",
  selectedPin: null,
  auditFilter: "ALL",
  activePhoto: "angle",
  activeHotspot: 0,
  activeDoc: "docs/01_SPEC_ANALYSIS_AND_AUDIT.md",
  activeDocRaw: "",
  loads: { F2: 12, F3: 15, F4: 4, F5: 4, F6: 0, F7: 0, F9: 2, F10: 0, F11: 0, F12: 2, F13: 6, F14: 0, F15: 1, F16: 1.5, F17: 0, F18: 0, F19: 1, SOLID_STATE_IO: 8 },
};

const REF_CHANNELS = {
  di: 12, pi: 1, ai: 10, bidir: 4, doh_4a: 27, doh_10a: 0, pwmi: 8, hbridge: 4,
  relays: 10, fuses: 22, vref_5_10v: 1, can2b: 2, can_fd: 0, lin: 0,
  rs232: 1, rs485: 0, ethernet: 0, usb_service: 0
};

const CHANNEL_DEFS = [
  { key: "di", label: "Дискретные входы (DI)", sub: "High / Low" },
  { key: "pi", label: "Частотные входы (PI)", sub: "0–1 кГц (или выше)" },
  { key: "ai", label: "Аналоговые входы (AI)", sub: "0–5В / 4–20мА / Ом" },
  { key: "bidir", label: "Универсальные IO", sub: "DI / PI / DOH 4A" },
  { key: "doh_4a", label: "Выходы DOH до 4A", sub: "Smart High-Side" },
  { key: "doh_10a", label: "Выходы DOH 10–15A", sub: "Мощные eFuse" },
  { key: "pwmi", label: "Токовые PWMI (ШИМ)", sub: "0.1–1A / 2A клапаны" },
  { key: "hbridge", label: "Полные H-мосты", sub: "Реверс актуаторов" },
  { key: "relays", label: "Механические реле", sub: "20A / 40A / 70A" },
  { key: "fuses", label: "Плавкие предохр.", sub: "Mini / ATO" },
  { key: "vref_5_10v", label: "Питание датчиков", sub: "5V / 10V VREF" },
  { key: "can2b", label: "CAN 2.0B (250/500k)", sub: "J1939 / CANopen" },
  { key: "can_fd", label: "CAN-FD (до 5 Мбит)", sub: "Быстрая шина" },
  { key: "lin", label: "LIN", sub: "Вспом. узлы" },
  { key: "rs232", label: "RS232", sub: "Сервис / модем" },
  { key: "rs485", label: "RS485 (Modbus RTU)", sub: "Датчики / пром." },
  { key: "ethernet", label: "Ethernet / DoIP", sub: "100BASE-TX/T1" },
  { key: "usb_service", label: "USB-C сервисный", sub: "Логи / прошивка" },
];

const TAB_META = {
  overview: ["Обзор эталона и Аудит безопасности", "HYTOP eCore-HPC (Controller-0921A01) · Образец S/N 0010637A0310 → проект блока для трактора"],
  brief: ["Бриф заказчика · Трактор (PDM + ECU)", "Готовые вопросы для звонка/Telegram, интерактивная анкета (8 блоков) и выгрузка Word (.docx)"],
  configurator: ["Конструктор нашего блока (ТЗ заказчика)", "Выберите нужные модификации относительно эталона eCore-HPC и сохраните черновик ТЗ"],
  pinout: ["Интерактивная карта пинов (124 контакта)", "Единый источник правды (SSOT): таблица стр. 5–7 + 20 пинов со схемы стр. 8"],
  photos: ["Фото-разбор образца S/N 0010637A0310 и чертежи PDF", "Нажмите на маркеры, чтобы увидеть найденные отличия железа от мануала"],
  power: ["Топология питания и калькулятор нагрузки", "22 предохранителя · 10 реле · Проверка узких мест FU-50A, K1A/K1B и F3>K3"],
  sim: ["HIL-симулятор прошивки и реальные C99-тесты", "Автомат питания K1A/K1B, защита 12В-реле, диагностика КЗ/обрыва, живой CAN1 и gcc CI"],
  docs: ["Задачи, RFI-лист, CAN DBC и документация", "Канбан-доска спринтов и встроенный просмотр всех инженерных файлов"],
};

const CAT_BADGES = {
  DOH: ["b-teal", "DOH"],
  PWMI: ["b-purple", "PWMI"],
  HBRIDGE: ["b-purple", "H-BR"],
  BIDIR: ["b-p2", "IO±"],
  DI: ["b-ok", "DI"],
  AI: ["b-ok", "AI"],
  PI: ["b-ok", "PI"],
  COMM: ["b-p2", "COMM"],
  TERM: ["b-p3", "120Ω"],
  FUSE_OUT: ["b-p1", "FUSE"],
  RELAY_OUT: ["b-p1", "RLY"],
  RELAY_IN: ["b-p1", "RLY-IN"],
  RELAY_COIL: ["b-p1", "COIL"],
  WAKE: ["b-p0", "KL15"],
  PWR_MAIN: ["b-p0", "MAIN"],
  VREF: ["b-p2", "VREF"],
  GND: ["b-p3", "GND"],
  NC: ["b-p3", "NC"],
};

const PHOTOS_DATA = {
  angle: {
    src: "./media/unit_angle.jpg",
    light: false,
    caption: "Фото 1: ваш физический образец S/N 0010637A0310 (общий ракурс)",
    hotspots: [
      { x: 52, y: 40, cls: "", num: "1", title: "🔴 Крупные реле 12В: Hongfa HFV16 12-H1TY-R", text: "Чётко читается маркировка катушки 12V DC (с параллельным резистором гашения) и контакт NO: 70A! В мануале заявлено 24VCC. Подача 24В без проверки сожжёт обмотки (4× перегрев)!" },
      { x: 60, y: 24, cls: "", num: "2", title: "🔴 Микрореле 14VDC (5 шт. вместо части 10)", text: "Малые реле также автомобильного 12-вольтового класса (14VDC). Всего под крышкой видно 8 сменных реле (3× HFV16 + 5× микро), тогда как в мануале 0921A01 указано 10 реле." },
      { x: 78, y: 39, cls: "warn", num: "3", title: "🏷️ Серийный номер S/N 0010637A0310", text: "Наклейка с DataMatrix и номером 0010637A0310. По этому номеру нужно запросить у HYTOP точный BOM-лист и карту предохранителей (см. RFI в разделе Доки)." },
      { x: 80, y: 57, cls: "warn", num: "4", title: "⚡ Силовые шпильки M8 (Würth REDCUBE 7460719)", text: "Номинал 250A @ 20°C. ВАЖНО: press-fit клеммы в PCB — макс. момент затяжки по даташиту Würth всего 9 Н·м! Защиты от переполюсовки НЕТ." },
      { x: 22, y: 27, cls: "info", num: "5", title: "📦 6 гнёзд под запасные предохранители", text: "Отлиты прямо в дымчатой поликарбонатной крышке (рядом белый пинцет). Удачное эргономичное решение — можно сохранить в нашем корпусе, если выберем классику/гибрид." },
      { x: 41, y: 75, cls: "info", num: "6", title: "🔌 Разъёмы A (6p), B (22p), C (14p), D (12p)", text: "Негерметичные (unsealed) TE Connectivity AMP MCP 2.8 и Multi-Lock / Hybrid. Именно из-за них класс защиты блока — IP54, а не IP67." },
      { x: 34, y: 13, cls: "info", num: "7", title: "💡 Сине-зелёные точки — это блики!", text: "Клеммы E1/E3 не подключены, питание не подано. Цветные точки на крышке — отражение внешних светодиодов/освещения офиса от глянцевого поликарбоната." },
    ]
  },
  top: {
    src: "./media/unit_top.jpg",
    light: false,
    caption: "Фото 2: вид сверху на блок реле и предохранителей S/N 0010637A0310",
    hotspots: [
      { x: 61, y: 29, cls: "info", num: "1", title: "🔧 Белый пинцет для предохранителей", text: "Закреплён под прозрачной крышкой для быстрой замены предохранителей в полевых условиях." },
      { x: 66, y: 52, cls: "warn", num: "2", title: "🟥 Банк красных предохранителей 10A", text: "Вдоль правого края установлено ~10 красных предохранителей по 10A — их заметно больше, чем в схеме стр. 8 (там преобладают 5A и 15A/30A). Подтверждает, что у образца своя конфигурация BOM!" },
      { x: 34, y: 51, cls: "", num: "3", title: "🔴 3× силовых реле HFV16 12-H1TY-R (12V, 70A)", text: "Три крупных 4-контактных Mini-ISO реле Hongfa 12VDC 70A (слева, в центре и внизу слева) + 5 малых микрореле = 8 шт. видимых." },
      { x: 26, y: 64, cls: "info", num: "4", title: "🌈 Силовые предохранители (30A / 25A / 15A / 30A)", text: "Внизу слева виден столбец мощных mini-blade предохранителей: зелёные 30A, бежевый 25A, синий 15A." },
      { x: 54, y: 76, cls: "warn", num: "5", title: "🏷️ E1 (–) · DataMatrix 0010637A0310 · E3 (+)", text: "Слева шпилька E1 (GND, минус), справа шпилька E3 (+VCC, плюс), между ними пустое отлитое место E2 с наклейкой серийного номера и шнурком крышки." },
      { x: 44, y: 20, cls: "info", num: "6", title: "🔌 Верхний сервисный разъём P (6 pin)", text: "TE 5-968970-1 (AMP MCP 2.8). Полностью отсутствует в таблице распиновки PDF! Содержит F17-5A, GND и отвод CAN1 (03)." },
    ]
  },
  diagram: {
    src: "./media/manual_block_diagram.png",
    light: true,
    caption: "Мануал стр. 8: полная электрическая блок-схема (250 DPI) — источник 20 недостающих пинов",
    hotspots: [
      { x: 26, y: 19, cls: "warn", num: "1", title: "K1A / K1B самоудержание питания", text: "Пин F4 (KL15) через F1-5A включает K1A-20A. МК включает K1B-20A параллельно для записи в 8KB FRAM при выключении зажигания." },
      { x: 43, y: 26, cls: "", num: "2", title: "🔴 F3-30A → K3-20A (нарушение!)", text: "Предохранитель 30A стоит перед реле на 20A. Катушка K3 управляется по минусу (Low-Side) с пина C1." },
      { x: 42, y: 31, cls: "warn", num: "3", title: "⚠️ Общая катушка K4 и K5", text: "Один блок 内部控制 (управление МК) разветвляется на оба реле K4 (H10) и K5 (H1)." },
      { x: 35, y: 79, cls: "info", num: "4", title: "CAN1 хаб (4 порта), CAN2, RS232, 120R", text: "K19/K20 (RS232) и отводы CAN1 на A/F/P показаны только здесь! Встроенные резисторы 120 Ом выведены на D6–D11 и B17–B18." },
    ]
  },
  conns: {
    src: "./media/manual_connectors.png",
    light: true,
    caption: "Мануал стр. 4: таблица ответных разъёмов TE / Würth и их расположение на корпусе",
    hotspots: []
  },
  dims: {
    src: "./media/manual_dimensions.png",
    light: true,
    caption: "Мануал стр. 9: габариты 272 × 186.6 (197 по ушам) × 68.3 мм · Крепление трапецией 120 / 180 × 240 мм (4×Φ6.7, M6, 10 Н·м)",
    hotspots: []
  }
};

/* ---------- Utils ---------- */
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, m => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[m]));
}
function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(window._toastT);
  window._toastT = setTimeout(() => el.classList.remove("show"), 2600);
}
/* ---------- Dual-Mode API (Live Python Server OR Static GitHub Pages) ---------- */
let STATIC_MODE = false;
let STATIC_DATA = null;
const LS_PREFIX = "motoz_ecore_v1_";

function lsGet(k, fallback) {
  try {
    const raw = localStorage.getItem(LS_PREFIX + k);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function lsSet(k, v) {
  try { localStorage.setItem(LS_PREFIX + k, JSON.stringify(v)); } catch {}
}

function evaluateBudgetLocal(loads, k1a_closed, k1b_closed, voltage_v) {
  const power = STATE.power || STATIC_DATA.power;
  const fuses = Object.fromEntries(power.fuses.map(f => [f.id, f]));
  const relays = Object.fromEntries(power.relays.map(r => [r.id, r]));
  const alerts = [];
  let sw_fuses_a = 0, const_fuses_a = 0, ext_dry_a = 0;

  for (const [fid, raw] of Object.entries(loads || {})) {
    if (fid === "SOLID_STATE_IO" || !fuses[fid]) continue;
    const amps = Math.max(0, Number(raw) || 0);
    const f = fuses[fid];
    if (amps > f.rating_a) {
      alerts.push({ level: "CRITICAL", item: fid, msg: `${fid}: ${amps.toFixed(1)}A превышает номинал предохранителя ${f.rating_a}A!` });
    } else if (amps > f.rating_a * 0.8) {
      alerts.push({ level: "WARN", item: fid, msg: `${fid}: ${amps.toFixed(1)}A > 80% от ${f.rating_a}A (рекомендуемый запас для длительной нагрузки).` });
    }
    if (f.rail === "VCC_SW") sw_fuses_a += amps;
    else if (f.rail === "VCC_CONST") const_fuses_a += amps;
    else if (f.rail === "EXT_DRY") ext_dry_a += amps;
  }

  const rmap = { K2:"F2", K3:"F3", K4:"F4", K5:"F5", K6:"F6", K7:"F7", K8:"F8", K10:"F19" };
  for (const [rid, fid] of Object.entries(rmap)) {
    const amps = Math.max(0, Number((loads || {})[fid]) || 0);
    const ca = relays[rid].contact_a;
    if (amps > ca) {
      alerts.push({ level: "CRITICAL", item: rid, msg: `Реле ${rid}: ${amps.toFixed(1)}A превышает контакт ${ca}A (при предохранителе ${fid}=${fuses[fid].rating_a}A)!` });
    }
  }

  const ss_io_a = Math.max(0, Number((loads || {}).SOLID_STATE_IO) || 0);
  const mcu_a = (k1a_closed || k1b_closed) ? 0.35 : 0;
  const sw_total_a = sw_fuses_a + ss_io_a + mcu_a;
  const main_total_a = const_fuses_a + ((k1a_closed || k1b_closed) ? sw_total_a : 0);
  const k1_limit_a = (k1a_closed ? 20 : 0) + (k1b_closed ? 20 : 0);
  if ((k1a_closed || k1b_closed) && sw_total_a > k1_limit_a) {
    alerts.push({ level: "CRITICAL", item: "K1A/K1B", msg: `Шина VCC_SW: ${sw_total_a.toFixed(1)}A > лимита реле K1 (${k1_limit_a}A)!` });
  } else if ((k1a_closed || k1b_closed) && k1_limit_a > 0 && sw_total_a > k1_limit_a * 0.8) {
    alerts.push({ level: "WARN", item: "K1A/K1B", msg: `Шина VCC_SW: ${sw_total_a.toFixed(1)}A > 80% от лимита K1 (${k1_limit_a}A).` });
  }
  const fu_limit_a = Number(fuses.FU.rating_a);
  if (main_total_a > fu_limit_a) {
    alerts.push({ level: "CRITICAL", item: "FU", msg: `Общий ток E3: ${main_total_a.toFixed(1)}A > FU-${fu_limit_a}A (проверьте реальный номинал FU на плате)!` });
  }

  return {
    voltage_v,
    sw_fuses_a: Math.round(sw_fuses_a * 100) / 100,
    solid_state_io_a: Math.round(ss_io_a * 100) / 100,
    mcu_a,
    sw_total_a: Math.round(sw_total_a * 100) / 100,
    k1_limit_a,
    const_total_a: Math.round(const_fuses_a * 100) / 100,
    ext_dry_a: Math.round(ext_dry_a * 100) / 100,
    main_total_a: Math.round(main_total_a * 100) / 100,
    fu_limit_a,
    total_power_w: Math.round(main_total_a * voltage_v * 10) / 10,
    alerts,
    status: alerts.some(a => a.level === "CRITICAL") ? "FAIL" : (alerts.length ? "WARN" : "OK")
  };
}

function downloadBlob(filename, content, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

function formatFilledBriefMarkdown() {
  pullBriefMeta();
  const m = STATE.brief.meta || {};
  const lines = [
    `# Заполненный бриф: силовой блок PDM/ECU (Трактор)`,
    `- **Компания:** ${m.company_customer || "—"}`,
    `- **Контакт:** ${m.contact_person || "—"} (${m.contact_info || "—"})`,
    `- **Модель трактора:** ${m.tractor_model || "—"}`,
    `- **Референс:** ${m.reference || "eCore-HPC 0921A01 / S/N 0010637A0310"}`,
    ``
  ];
  BRIEF_SCHEMA.forEach(sec => {
    lines.push(`## ${sec.sec}`);
    sec.qs.forEach(q => {
      const v = STATE.brief.answers[q.key];
      let txt = "*(не заполнено)*";
      if (isBriefAnswered(q.key)) {
        if (q.opts) {
          const map = Object.fromEntries(q.opts);
          txt = Array.isArray(v) ? v.map(k => `☑ ${map[k] || k}`).join(" · ") : `☑ ${map[v] || v}`;
        } else {
          txt = String(v).trim();
        }
      }
      lines.push(`- **${q.title}** *(эталон: ${q.ref})*: ${txt}`);
    });
    lines.push(``);
  });
  return lines.join("\n");
}

async function apiStatic(url, opts = {}) {
  const body = opts.body ? JSON.parse(opts.body) : {};
  if (url === "/api/bootstrap") {
    const res = await fetch("./data/bootstrap.json");
    if (!res.ok) throw new Error(`bootstrap.json HTTP ${res.status}`);
    STATIC_DATA = await res.json();
    // Apply saved localStorage overrides
    const savedSignals = lsGet("pin_signals", {});
    STATIC_DATA.pinout.pins.forEach(p => { if (savedSignals[p.pin] !== undefined) p.app_signal = savedSignals[p.pin]; });
    const savedSpec = lsGet("spec", null);
    const savedBrief = lsGet("brief", null);
    const savedBacklog = lsGet("backlog", null);
    return {
      pinout: STATIC_DATA.pinout,
      power: STATIC_DATA.power,
      findings: STATIC_DATA.findings,
      backlog: savedBacklog || STATIC_DATA.backlog,
      spec: savedSpec || STATIC_DATA.spec,
      brief: savedBrief || STATIC_DATA.brief,
      docs: STATIC_DATA.docs,
    };
  }
  if (url.startsWith("/api/doc?file=")) {
    const rel = decodeURIComponent(url.split("file=")[1]);
    return {
      path: rel,
      label: rel,
      content: (STATIC_DATA.doc_contents && STATIC_DATA.doc_contents[rel]) || "Файл не найден в статической сборке."
    };
  }
  if (url === "/api/pin-signal") {
    const map = lsGet("pin_signals", {});
    map[body.pin] = body.app_signal || "";
    lsSet("pin_signals", map);
    return { ok: true, pin: body.pin, app_signal: body.app_signal };
  }
  if (url === "/api/spec") {
    lsSet("spec", body);
    return { ok: true, mode: "localStorage" };
  }
  if (url === "/api/brief") {
    lsSet("brief", body);
    return { ok: true, mode: "localStorage" };
  }
  if (url === "/api/backlog") {
    const tasks = STATE.backlog.slice();
    if (body.action === "add") {
      tasks.push({
        id: `TASK-${String(tasks.length + 1).padStart(2, "0")}`,
        sprint: body.sprint || "Sprint 1 · Custom Spec",
        priority: body.priority || "P1",
        status: "READY",
        owner: "User + Lead Dev",
        title: body.title || "Новая задача",
        detail: body.detail || ""
      });
    } else if (body.action === "status") {
      const t = tasks.find(x => x.id === body.id);
      if (t) t.status = body.status;
    }
    lsSet("backlog", tasks);
    return { ok: true, tasks };
  }
  if (url === "/api/load-budget") {
    return evaluateBudgetLocal(body.loads, !!body.k1a_closed, !!body.k1b_closed, Number(body.voltage_v) || 12);
  }
  if (url === "/api/run/gen-bsp") {
    return {
      ok: true, exit_code: 0, cmd: "python3 tools/gen_bsp.py  [GitHub Pages snapshot]",
      stdout: (STATIC_DATA.ci_logs && STATIC_DATA.ci_logs.gen_bsp) || "OK",
      stderr: ""
    };
  }
  if (url === "/api/run/tests") {
    return {
      ok: true, exit_code: 0, cmd: "make -C firmware test  [GitHub Pages snapshot · gcc C99]",
      stdout: (STATIC_DATA.ci_logs && STATIC_DATA.ci_logs.tests) || "36 passed, 0 failed",
      stderr: ""
    };
  }
  throw new Error("Unsupported static endpoint: " + url);
}

async function api(url, opts = {}) {
  if (STATIC_MODE) return apiStatic(url, opts);
  const relUrl = url.startsWith("/") ? "." + url : url;
  try {
    const res = await fetch(relUrl, {
      headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
      ...opts
    });
    const ct = res.headers.get("content-type") || "";
    if (!res.ok || !ct.includes("application/json")) {
      throw new Error(`HTTP ${res.status}`);
    }
    return res.json();
  } catch (err) {
    if (url === "/api/bootstrap") {
      STATIC_MODE = true;
      return apiStatic(url, opts);
    }
    throw err;
  }
}
async function copyText(txt, okMsg = "Скопировано в буфер обмена") {
  try {
    await navigator.clipboard.writeText(txt);
    toast(okMsg);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = txt; document.body.appendChild(ta); ta.select();
    document.execCommand("copy"); ta.remove();
    toast(okMsg);
  }
}

/* ---------- Navigation & Theme ---------- */
function switchTab(tab) {
  STATE.activeTab = tab;
  document.querySelectorAll(".tab-panel").forEach(el => el.classList.add("hidden"));
  const target = document.getElementById("tab-" + tab);
  if (target) target.classList.remove("hidden");
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  const [title, sub] = TAB_META[tab] || ["eCore-HPC Studio", ""];
  document.getElementById("page-title").textContent = title;
  document.getElementById("page-sub").textContent = sub;
  document.getElementById("sidebar").classList.remove("open");
  window.scrollTo({ top: 0, behavior: "instant" });
}
window.switchTab = switchTab;

function initTheme() {
  const saved = localStorage.getItem("ecore_theme") || "light";
  document.documentElement.setAttribute("data-theme", saved);
  updateThemeBtn(saved);
  document.getElementById("btn-theme").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", cur);
    localStorage.setItem("ecore_theme", cur);
    updateThemeBtn(cur);
  });
}
function updateThemeBtn(t) {
  document.getElementById("btn-theme").textContent = t === "dark" ? "☀️ Светлая тема" : "🌙 Тёмная тема";
}

/* ---------- TAB 1: Audit ---------- */
function renderAudit() {
  const f = STATE.auditFilter;
  const list = STATE.findings.filter(item => {
    if (f === "ALL") return true;
    if (f === "RESOLVED_IN_SSOT") return item.status === "RESOLVED_IN_SSOT";
    return item.severity === f;
  });
  const sevBadge = {
    P0_CRITICAL: ["b-p0", "P0 КРИТИЧНО"],
    P1_HIGH: ["b-p1", "P1 ВЫСОКИЙ"],
    P2_MEDIUM: ["b-p2", "P2 СРЕДНИЙ"],
    P3_LOW: ["b-p3", "P3 НИЗКИЙ"],
  };
  const stBadge = {
    OPEN_BLOCKER: ["b-p0", "БЛОКЕР"],
    OPEN_RFI: ["b-p1", "ЗАПРОС / ПРОВЕРКА"],
    RESOLVED_IN_SSOT: ["b-ok", "РЕШЕНО В SSOT"],
    OPEN_INFO: ["b-p2", "УЧЕСТЬ В КД"],
  };
  document.getElementById("audit-list").innerHTML = list.map(it => {
    const [sc, sl] = sevBadge[it.severity] || ["b-p3", it.severity];
    const [tc, tl] = stBadge[it.status] || ["b-p3", it.status];
    return `
      <div class="finding-item ${it.severity}">
        <div class="finding-top">
          <span class="badge ${sc}">${sl}</span>
          <span class="mono" style="font-size:11.5px; color:var(--ink-muted); font-weight:700;">${esc(it.id)}</span>
          <span class="badge b-p3">${esc(it.area)}</span>
          <span class="badge ${tc}" style="margin-left:auto;">${tl}</span>
        </div>
        <div class="finding-title">${esc(it.title)}</div>
        <div class="finding-grid">
          <div class="finding-col"><strong>Факты (документ / фото)</strong>${esc(it.evidence)}</div>
          <div class="finding-col"><strong>Риск / Влияние</strong>${esc(it.impact)}</div>
          <div class="finding-col"><strong>Действие / Как делаем у себя</strong>${esc(it.action)}</div>
        </div>
      </div>
    `;
  }).join("");
}

/* ---------- TAB 1.5: Tractor Customer Brief ---------- */
const EXPRESS_BRIEF_TEXT = `Добрый день! Изучили мануал Controller-0921A01 (eCore-HPC) и фото вашего образца (S/N 0010637A0310).
Сразу заметили важный нюанс: в PDF указано 24 В и 10 реле, а на фото внутри стоят реле 12 В (Hongfa HFV16 12-H1TY-R) и 8 шт. (плюс у эталона нет защиты от переполюсовки, а в таблице пропущены 20 пинов — восстановили по схеме).

Чтобы предложить архитектуру и оценить бюджет/сроки разработки под ваш трактор, уточните, пожалуйста, 10 моментов (можно коротко голосом/текстом, или в приложенном Word-файле):

1. Что за трактор (класс мощности, с/х / коммунальный / другой) и какой план по тиражу (опытные образцы + шт/год)?
2. Нужна ли 100% совместимость pin-to-pin под готовый жгут и габарит 272×197×68 мм — или корпус и разъёмы можно делать свои?
3. Бортсеть трактора: 12 В, 24 В, 12 В + стартер 24 В, или нужен универсал 12/24 В?
4. Где будет стоять блок: в сухой кабине (хватит IP54) или под капотом / снаружи на раме под мойку (нужен IP67 и герметичные разъёмы)?
5. Какие главные модификации нужны относительно eCore-HPC (какие каналы добавить/убрать/усилить по току)?
6. Коммутация: оставить сменные реле + предохранители (простой ремонт в поле) или перейти на гибрид / электронные ключи eFuse (сброс без замены предохранителей)?
7. Какие шины связи нужны: CAN J1939, ISOBUS (ISO 11783), CANopen, CAN-FD, RS485, RS232, USB/Bluetooth для сервиса?
8. Кто будет писать логику управления трактором: мы «под ключ» (C/FreeRTOS) или ваши инженеры (например, CODESYS)?
9. Какие материалы уже есть: электросхема трактора, список нагрузок, CAN DBC двигателя/приборки? Можно ли вскрыть крышку образца?
10. Ориентиры по сроку первого прототипа, целевой цене в серии и требованиям сертификации (ТР ТС 031/2012, ЭМС)?`;

const BRIEF_SCHEMA = [
  {
    sec: "1. Бизнес-контекст, цель и объёмы", tag: "ОБЩЕЕ",
    qs: [
      { key: "q1_goal", type: "multi", title: "1.1 Цель разработки", ref: "Готовый модуль HYTOP",
        opts: [["replace","Импортозамещение 1:1"],["upgrade","Аналог с модификациями"],["new","Новый блок с нуля"]] },
      { key: "q1_tractor_class", type: "text", title: "1.2 Класс / мощность трактора", ref: "Спецтехника / с/х", ph: "Например: с/х трактор 130 л.с. (или коммунальный 80 л.с.)" },
      { key: "q1_volume", type: "text", title: "1.3 Потребность (тираж)", ref: "—", ph: "Например: 5 опытных + 250 шт/год" },
      { key: "q1_deadline", type: "text", title: "1.4 Желаемые сроки (прототип / серия)", ref: "—", ph: "Например: прототип через 4 мес., серия осенью" },
      { key: "q1_target_price", type: "text", title: "1.5 Целевая цена в серии (ориентир)", ref: "—", ph: "Например: до $220 / уточнить" },
    ]
  },
  {
    sec: "2. Совместимость с эталоном eCore-HPC и образцом", tag: "P0 · КРИТИЧНО",
    qs: [
      { key: "q2_compat", type: "single", p0: true, title: "2.1 Совместимость по жгутам и корпусу", ref: "272×197×68.3 мм, трапеция 120/180×240, TE",
        opts: [["pin2pin","Строго pin-to-pin (готовый жгут)"],["mech_only","Только крепёж, жгут новый"],["free","Новый корпус и разъёмы"]] },
      { key: "q2_sample_12v", type: "single", p0: true, title: "2.2 Образец на фото (12V, 8 реле) vs PDF (24V, 10 реле)", ref: "На фото HFV16 12-H1TY-R!",
        opts: [["like_photo","Ориентир — образец на фото (12В)"],["like_pdf","Ориентир — PDF мануал (24В)"],["custom","Своя конфигурация"]] },
      { key: "q2_can_open_sample", type: "single", title: "2.3 Можно ли передать образец и вскрыть крышку?", ref: "S/N 0010637A0310",
        opts: [["yes_open","Да, с вскрытием крышки"],["yes_no_open","Да, без вскрытия"],["photo_only","Только фото"]] },
      { key: "q2_existing_docs", type: "multi", title: "2.4 Какие исходные материалы есть у заказчика?", ref: "Сейчас: PDF + 2 фото",
        opts: [["wiring","Электросхема трактора"],["loads","Ведомость нагрузок"],["dbc","CAN DBC двиг./приборки"],["algo","Алгоритмы работы"],["sdk","SDK / файлы HYTOP"],["none","Пока ничего"]] },
    ]
  },
  {
    sec: "3. Бортовая сеть и защиты трактора", tag: "P0 · КРИТИЧНО",
    qs: [
      { key: "q3_voltage", type: "single", p0: true, title: "3.1 Номинальное напряжение бортсети", ref: "9–36 В (E3 подписана 24VCC)",
        opts: [["12v","12 В DC"],["24v","24 В DC"],["12_start24","12 В сеть + стартер 24 В"],["dual","Универсал 12/24 В"]] },
      { key: "q3_total_current", type: "text", p0: true, title: "3.2 Общий рабочий / пиковый ток блока (А)", ref: "FU=50A, M8=250A, сумма ветвей=277A", ph: "Например: ~90A рабочий, до 140A пик" },
      { key: "q3_protections", type: "multi", title: "3.3 Обязательные защиты питания", ref: "В эталоне НЕТ переполюсовки!",
        opts: [["rpp","Переполюсовка АКБ"],["load_dump","Load Dump (сброс АКБ)"],["cold_crank","Просадка холодного пуска"],["jump_24v","«Прикуривание» 24В на 12В"],["weld","Индуктивные выбросы"]] },
      { key: "q3_afterrun", type: "single", title: "3.4 Самоудержание питания (After-Run, аналог K1B)", ref: "F4→K1A; MCU→K1B (FRAM)",
        opts: [["yes_std","Да, 1–5 с (FRAM / ошибки)"],["yes_long","Да, долгое (охлаждение / AdBlue / ECU)"],["no","Не нужно"]] },
    ]
  },
  {
    sec: "4. Подсистемы трактора (функции)", tag: "ФУНКЦИИ",
    qs: [
      { key: "q4_subsystems", type: "multi", title: "4.1 Чем управляет блок?", ref: "PDM + ECU",
        opts: [["engine","Двигатель / ЭБУ"],["lights","Свет / фары / маячок"],["trailer","Розетка прицепа"],["transmission","ПВМ (4WD) / блок. дифф. / КПП"],["pto","ВОМ (PTO) 540/1000"],["hydraulics","Гидравлика / навеска EHR"],["cab_hvac","Кабина / печка / конд. / дворники"],["safety","Сиденье / нейтраль / E-Stop"]] },
      { key: "q4_pwmi_load", type: "text", title: "4.2 Пропорциональные клапаны (PWMI)", ref: "8 кан., 0.1–1.0 А", ph: "Напр.: клапаны ВОМ и EHR, катушки 12В до 1.8А" },
      { key: "q4_hbr_load", type: "text", title: "4.3 Реверсивные приводы (H-мосты)", ref: "4 моста, 3.6–4 А", ph: "Напр.: заслонка печки, электроактуатор..." },
    ]
  },
  {
    sec: "5. Силовая коммутация и каналы I/O", tag: "P0 · ЖЕЛЕЗО",
    qs: [
      { key: "q5_topology", type: "single", p0: true, title: "5.1 Технология коммутации", ref: "10 реле + 22 пред. + 47 ключей",
        opts: [["classic","Классика (реле + пред. — ремонт в поле)"],["hybrid","Гибрид (реле ≥30A + eFuse)"],["solid","Полный Smart PDM (без мех. реле)"]] },
      { key: "q5_io_changes", type: "textarea", title: "5.2 Какие каналы добавить / убрать / усилить?", ref: "DI:12, PI:1, AI:10, IO±:4, DOH4A:27, PWMI:8, H-br:4", ph: "Например: добавить 4 выхода 10–15А на LED-фары, +2 AI под датчики температуры..." },
      { key: "q5_vref", type: "single", title: "5.3 Опорное питание датчиков (C11)", ref: "5В или 10В, Imax=3A",
        opts: [["5v","Только 5 В"],["10v","Только 10 В"],["both","Два канала: 5 В + 10 В"],["3a","Нужно именно 3 А"]] },
      { key: "q5_dry_relay", type: "single", title: "5.4 Сухое изолированное реле (K8)", ref: "1 шт. 40А (пред. 10А)",
        opts: [["keep","Оставить 1 шт."],["more","Нужно 2+ шт."],["drop","Не нужно"]] },
      { key: "q5_k4k5", type: "single", title: "5.5 Реле K4 и K5 (в эталоне спарены)", ref: "1 выход МК на 2 катушки!",
        opts: [["indep","Сделать независимыми"],["shared","Допустимо вместе"]] },
    ]
  },
  {
    sec: "6. Шины связи, ISOBUS и диагностика", tag: "СВЯЗЬ",
    qs: [
      { key: "q6_buses", type: "multi", title: "6.1 Требуемые интерфейсы", ref: "2× CAN 2.0B (250k) + RS232",
        opts: [["can_j1939","CAN / SAE J1939"],["isobus","ISOBUS (ISO 11783)"],["canopen","CANopen"],["can_fd","CAN-FD"],["rs485","RS485 (Modbus)"],["rs232","RS232"],["lin","LIN"],["eth","Ethernet / DoIP"]] },
      { key: "q6_can_hub", type: "single", title: "6.2 Встроенный CAN-хаб на 4 разъёма с 5А питанием", ref: "A, D, F, P в эталоне",
        opts: [["yes","Да, оставить"],["no","Не нужен"]] },
      { key: "q6_diag_iface", type: "single", title: "6.3 Сервисная диагностика", ref: "CAN / RS232",
        opts: [["can_tool","Через CAN (ноутбук/сканер)"],["usb","USB-C на корпусе"],["ble","Bluetooth / приложение"],["4g","4G / GPS телематика"]] },
    ]
  },
  {
    sec: "7. Место установки, IP и сертификация", tag: "P0 · МЕХАНИКА",
    qs: [
      { key: "q7_mount_zone", type: "single", title: "7.1 Где устанавливается на тракторе?", ref: "Эталон — только сухая зона",
        opts: [["cab","Внутри кабины (сухо)"],["hood","Под капотом"],["frame","Снаружи на раме / крыле"]] },
      { key: "q7_ip", type: "single", p0: true, title: "7.2 Требуемый класс защиты IP", ref: "Эталон: IP54 (unsealed TE)",
        opts: [["ip54","IP54"],["ip65","IP65"],["ip67","IP67 (мойка Кёрхером)"]] },
      { key: "q7_temp", type: "single", title: "7.3 Температурный диапазон", ref: "Эталон: –30…+70 °C",
        opts: [["t70","–30…+70 °C"],["t85","–40…+85 °C"],["t105","–40…+105 °C"]] },
      { key: "q7_lid", type: "single", title: "7.4 Прозрачная сервисная крышка", ref: "Поликарбонат + 6 зап. пред. + пинцет",
        opts: [["yes","Да, быстрый доступ"],["no","Глухой герметичный корпус"]] },
      { key: "q7_certs", type: "multi", title: "7.5 Обязательные нормативы / сертификация", ref: "GB/T (ISO 7637/10605)",
        opts: [["tr_ts_031","ТР ТС 031/2012"],["emc_iso14982","ЭМС ISO 14982 / ЕЭК №10"],["agpl","ISO 25119 (AgPL)"],["internal","Внутренние испытания"]] },
    ]
  },
  {
    sec: "8. ПО, права и главный список модификаций", tag: "ПО И КД",
    qs: [
      { key: "q8_sw_owner", type: "single", title: "8.1 Кто пишет логику трактора?", ref: "В PDF не указано",
        opts: [["we_c","Мы «под ключ» (C / FreeRTOS)"],["cust_codesys","Заказчик в CODESYS"],["pc_cfg","Конфигуратор без кода"]] },
      { key: "q8_bootloader", type: "single", title: "8.2 Обновление ПО и диагностика", ref: "1MB Flash / 8KB FRAM",
        opts: [["can_boot","CAN-загрузчик в сервисе"],["dtc_fram","Журнал DTC в FRAM"],["pc_diag","ПО диагностики для ПК"]] },
      { key: "q8_ip_rights", type: "single", title: "8.3 Формат поставки и права на КД", ref: "—",
        opts: [["serial_supply","Поставка готовых блоков"],["kd_transfer","Передача КД и исходников"],["mixed","НИОКР + мелкая серия"]] },
      { key: "q8_modifications_free", type: "textarea", title: "8.4 Главные модификации словами заказчика", ref: "Свободный текст", ph: "Запишите всё, что заказчик скажет на созвоне: что не устраивает в eCore-HPC и что обязательно нужно в нашем блоке..." },
    ]
  }
];

function isBriefAnswered(key) {
  const v = STATE.brief?.answers?.[key];
  if (Array.isArray(v)) return v.length > 0;
  return String(v ?? "").trim().length > 0;
}

function updateBriefProgress() {
  if (!STATE.brief) return;
  const allQs = BRIEF_SCHEMA.flatMap(s => s.qs);
  const p0Qs = allQs.filter(q => q.p0);
  const p0Done = p0Qs.filter(q => isBriefAnswered(q.key)).length;
  const allDone = allQs.filter(q => isBriefAnswered(q.key)).length;
  const pct = Math.round((allDone / allQs.length) * 100);

  const p0El = document.getElementById("brf-p0-cnt");
  p0El.textContent = `${p0Done} / ${p0Qs.length}`;
  p0El.style.color = p0Done === p0Qs.length ? "var(--green)" : p0Done >= 3 ? "var(--amber)" : "var(--red)";
  document.getElementById("brf-pct").textContent = `${pct}%`;
  const bar = document.getElementById("brf-bar");
  bar.style.width = `${pct}%`;
  bar.className = "gauge-fill " + (pct < 25 ? "crit" : pct < 70 ? "warn" : "");

  const pill = document.getElementById("pill-brief");
  if (pill) {
    pill.textContent = `${p0Done}/${p0Qs.length}`;
    pill.className = "nav-pill " + (p0Done === p0Qs.length ? "" : "new");
  }
}

function renderBrief() {
  if (!STATE.brief) return;
  const expEl = document.getElementById("brf-express-text");
  if (expEl && !expEl.value) expEl.value = EXPRESS_BRIEF_TEXT;

  document.getElementById("brf-view-express").classList.toggle("hidden", STATE.briefMode !== "express");
  document.getElementById("brf-view-full").classList.toggle("hidden", STATE.briefMode !== "full");
  document.querySelectorAll("#brf-mode-pills .pill").forEach(p => p.classList.toggle("active", p.dataset.bmode === STATE.briefMode));

  const m = STATE.brief.meta || {};
  document.getElementById("bm-company").value = m.company_customer || "";
  document.getElementById("bm-person").value = m.contact_person || "";
  document.getElementById("bm-info").value = m.contact_info || "";
  document.getElementById("bm-model").value = m.tractor_model || "";

  const a = STATE.brief.answers || {};
  document.getElementById("brf-sections").innerHTML = BRIEF_SCHEMA.map(sec => `
    <div class="card">
      <div class="card-head" style="margin-bottom:10px;">
        <h2 class="card-title">${esc(sec.sec)}</h2>
        <span class="badge ${sec.tag.includes("P0") ? "b-p0" : "b-p3"}">${esc(sec.tag)}</span>
      </div>
      ${sec.qs.map(q => {
        const done = isBriefAnswered(q.key);
        const cls = q.p0 ? (done ? "p0-ok" : "p0-miss") : "";
        let ctrl = "";
        if (q.type === "single" || q.type === "multi") {
          ctrl = `<div class="chip-group">` + q.opts.map(([ov, ol]) => {
            const sel = q.type === "multi" ? (Array.isArray(a[q.key]) && a[q.key].includes(ov)) : a[q.key] === ov;
            return `<button type="button" class="chip ${sel ? "selected" : ""}" onclick="toggleBriefOpt('${q.key}','${ov}','${q.type}')">${sel ? "✓ " : ""}${esc(ol)}</button>`;
          }).join("") + `</div>`;
        } else if (q.type === "text") {
          ctrl = `<input class="input" value="${esc(a[q.key] || "")}" placeholder="${esc(q.ph || "")}" oninput="setBriefText('${q.key}', this.value)" />`;
        } else {
          ctrl = `<textarea class="textarea" rows="3" placeholder="${esc(q.ph || "")}" oninput="setBriefText('${q.key}', this.value)">${esc(a[q.key] || "")}</textarea>`;
        }
        return `
          <div class="brief-q ${cls}">
            <div class="brief-q-head">
              <div class="brief-q-title">${q.p0 ? '<span class="badge b-p0" style="margin-right:6px;">P0</span>' : ""}${esc(q.title)}</div>
              <div class="brief-q-ref">Эталон: ${esc(q.ref)}</div>
            </div>
            ${ctrl}
          </div>
        `;
      }).join("")}
    </div>
  `).join("");

  updateBriefProgress();
}

window.toggleBriefOpt = (key, val, type) => {
  const a = STATE.brief.answers;
  if (type === "single") {
    a[key] = a[key] === val ? "" : val;
  } else {
    if (!Array.isArray(a[key])) a[key] = [];
    const idx = a[key].indexOf(val);
    if (idx >= 0) a[key].splice(idx, 1); else a[key].push(val);
  }
  renderBrief();
};
window.setBriefText = (key, val) => {
  STATE.brief.answers[key] = val;
  updateBriefProgress();
};

function pullBriefMeta() {
  if (!STATE.brief) return;
  STATE.brief.meta.company_customer = document.getElementById("bm-company").value.trim();
  STATE.brief.meta.contact_person = document.getElementById("bm-person").value.trim();
  STATE.brief.meta.contact_info = document.getElementById("bm-info").value.trim();
  STATE.brief.meta.tractor_model = document.getElementById("bm-model").value.trim();
}

async function saveBrief(silent = false) {
  pullBriefMeta();
  await api("/api/brief", { method: "POST", body: JSON.stringify(STATE.brief) });
  if (!silent) {
    toast(STATIC_MODE ? "Ответы брифа сохранены в браузере (localStorage)!" : "Ответы брифа сохранены (+ обновлён заполненный .docx)!");
  }
}

function syncBriefToConfigurator() {
  pullBriefMeta();
  const m = STATE.brief.meta;
  const a = STATE.brief.answers;
  const s = STATE.spec;
  if (m.tractor_model || a.q1_tractor_class) {
    s.customer_domain = `Трактор ${[m.tractor_model, a.q1_tractor_class].filter(Boolean).join(" · ")}`;
  }
  if (a.q1_volume) s.annual_volume = a.q1_volume;
  if (a.q1_target_price) s.target_bom_usd = a.q1_target_price;
  if (a.q3_voltage === "12v" || a.q3_voltage === "12_start24") s.target_voltage = "12v";
  else if (a.q3_voltage === "24v") s.target_voltage = "24v";
  else if (a.q3_voltage === "dual") s.target_voltage = "dual_12_24v";
  if (a.q5_topology === "classic") s.switching_topology = "classic_relays";
  else if (a.q5_topology === "hybrid") s.switching_topology = "hybrid_relays_efuse";
  else if (a.q5_topology === "solid") s.switching_topology = "full_solid_state";
  if (a.q7_ip) s.ip_rating = a.q7_ip.toUpperCase();
  if (a.q2_compat === "pin2pin") s.connector_family = "te_unsealed";
  else if (a.q7_ip === "ip67") s.connector_family = "deutsch_ampseal";
  if (a.q7_temp === "t70") s.temp_range = "-30..+70 °C";
  else if (a.q7_temp === "t85") s.temp_range = "-40..+85 °C";
  else if (a.q7_temp === "t105") s.temp_range = "-40..+105 °C";
  if (a.q8_sw_owner === "cust_codesys") s.mcu_platform = "codesys_plc";
  if (Array.isArray(a.q6_buses)) {
    if (a.q6_buses.includes("can_fd")) s.channels.can_fd = Math.max(1, s.channels.can_fd || 0);
    if (a.q6_buses.includes("rs485")) s.channels.rs485 = Math.max(1, s.channels.rs485 || 0);
    if (a.q6_buses.includes("lin")) s.channels.lin = Math.max(1, s.channels.lin || 0);
    if (a.q6_buses.includes("eth")) s.channels.ethernet = Math.max(1, s.channels.ethernet || 0);
    if (a.q6_buses.includes("isobus")) s.channels.can2b = Math.max(3, s.channels.can2b || 2);
  }
  const extra = [a.q5_io_changes, a.q8_modifications_free].filter(x => x && x.trim()).join("\n");
  if (extra) s.notes = extra;
  renderConfigurator();
  switchTab("configurator");
  toast("Данные из брифа перенесены в Конструктор! Проверьте и нажмите «Сохранить ТЗ».");
}

/* ---------- TAB 2: Custom Block Configurator ---------- */
function renderConfigurator() {
  const s = STATE.spec;
  document.getElementById("cfg-name").value = s.project_name || "";
  document.getElementById("cfg-domain").value = s.customer_domain || "";
  document.getElementById("cfg-vol").value = s.annual_volume || "";
  document.getElementById("cfg-bom").value = s.target_bom_usd || "";
  document.getElementById("cfg-temp").value = s.temp_range || "-40..+85 °C";
  document.getElementById("cfg-notes").value = s.notes || "";

  document.getElementById("chk-rpp").checked = !!s.reverse_polarity_protection;
  document.getElementById("chk-ld").checked = !!s.load_dump_protection;
  document.getElementById("chk-k45").checked = !!s.fix_k4_k5_independent;
  document.getElementById("chk-f3k3").checked = !!s.fix_f3_k3_coordination;
  document.getElementById("chk-bus").checked = !!s.fix_main_bus_rating;

  document.querySelectorAll(".choice-grid[data-field]").forEach(grid => {
    const field = grid.dataset.field;
    grid.querySelectorAll(".choice-card").forEach(card => {
      card.classList.toggle("selected", s[field] === card.dataset.val);
      card.onclick = () => {
        s[field] = card.dataset.val;
        if (field === "switching_topology" && s[field] === "full_solid_state") {
          s.channels.relays = 0;
          s.channels.fuses = 0;
          toast("Для Smart PDM обнулил мех. реле и предохранители (можно вернуть вручную)");
        }
        renderConfigurator();
      };
    });
  });

  const grid = document.getElementById("cfg-channels-grid");
  grid.innerHTML = CHANNEL_DEFS.map(d => {
    const val = Number(s.channels[d.key] ?? 0);
    const ref = REF_CHANNELS[d.key];
    const diff = val - ref;
    const dHtml = diff === 0 ? `<span style="color:var(--ink-muted);">= эталон (${ref})</span>`
                : diff > 0 ? `<span class="delta-up">+${diff} (было ${ref})</span>`
                : `<span class="delta-dn">${diff} (было ${ref})</span>`;
    return `
      <div class="ch-stepper">
        <div class="ch-meta">
          <strong>${esc(d.label)}</strong>
          <small>${esc(d.sub)} · ${dHtml}</small>
        </div>
        <div class="stepper-ctrl">
          <button onclick="stepCh('${d.key}', -1)">−</button>
          <input type="number" min="0" max="96" value="${val}" onchange="setCh('${d.key}', this.value)" />
          <button onclick="stepCh('${d.key}', 1)">+</button>
        </div>
      </div>
    `;
  }).join("");

  updateConfigSummary();
}

window.stepCh = (k, delta) => {
  const cur = Number(STATE.spec.channels[k] ?? 0);
  STATE.spec.channels[k] = Math.max(0, Math.min(96, cur + delta));
  renderConfigurator();
};
window.setCh = (k, val) => {
  STATE.spec.channels[k] = Math.max(0, Math.min(96, parseInt(val || "0", 10) || 0));
  renderConfigurator();
};

function pullConfigInputs() {
  const s = STATE.spec;
  s.project_name = document.getElementById("cfg-name").value.trim();
  s.customer_domain = document.getElementById("cfg-domain").value.trim();
  s.annual_volume = document.getElementById("cfg-vol").value.trim();
  s.target_bom_usd = document.getElementById("cfg-bom").value.trim();
  s.temp_range = document.getElementById("cfg-temp").value;
  s.notes = document.getElementById("cfg-notes").value;
  s.reverse_polarity_protection = document.getElementById("chk-rpp").checked;
  s.load_dump_protection = document.getElementById("chk-ld").checked;
  s.fix_k4_k5_independent = document.getElementById("chk-k45").checked;
  s.fix_f3_k3_coordination = document.getElementById("chk-f3k3").checked;
  s.fix_main_bus_rating = document.getElementById("chk-bus").checked;
}

function updateConfigSummary() {
  const s = STATE.spec;
  const c = s.channels;
  const estPins = (c.di||0) + (c.pi||0) + (c.ai||0) + (c.bidir||0) + (c.doh_4a||0) + (c.doh_10a||0)
    + (c.pwmi||0) + (c.hbridge||0)*2 + Math.round((c.relays||0)*1.3) + Math.round((c.fuses||0)*0.6)
    + (c.vref_5_10v||0)*2 + (c.can2b||0)*2 + (c.can_fd||0)*2 + (c.lin||0)
    + (c.rs232||0)*2 + (c.rs485||0)*2 + (c.ethernet||0)*4 + 10; // GND/PWR/Wake/Term

  const fixes = [s.reverse_polarity_protection, s.load_dump_protection, s.fix_k4_k5_independent, s.fix_f3_k3_coordination, s.fix_main_bus_rating].filter(Boolean).length;

  let bomMult = 1.0;
  if (s.switching_topology === "hybrid_relays_efuse") bomMult += 0.18;
  if (s.switching_topology === "full_solid_state") bomMult += 0.42;
  if (s.ip_rating === "IP67") bomMult += 0.14;
  if (s.target_voltage === "dual_12_24v") bomMult += 0.08;
  if (s.reverse_polarity_protection) bomMult += 0.06;
  if (s.mcu_platform === "nxp_s32k3") bomMult += 0.10;
  if (s.mcu_platform === "infineon_aurix") bomMult += 0.28;
  if (s.mcu_platform === "codesys_plc") bomMult += 0.15;
  bomMult += ((c.doh_10a||0)*0.02 + (c.can_fd||0)*0.02 + (c.ethernet||0)*0.08);
  bomMult += ((estPins - 124) / 124) * 0.25;
  bomMult = Math.max(0.55, bomMult);

  const vLabel = s.target_voltage === "12v" ? "12V" : s.target_voltage === "24v" ? "24V" : "12/24V";
  document.getElementById("cfg-est-pins").textContent = `~${estPins}`;
  document.getElementById("cfg-est-volt").textContent = vLabel;
  document.getElementById("cfg-est-ip").textContent = s.ip_rating;
  document.getElementById("cfg-est-fixes").textContent = `${fixes} / 5`;
  document.getElementById("cfg-est-bom").textContent = `~${bomMult.toFixed(2)}×`;

  // Recommendations
  const recs = [];
  if (s.ip_rating === "IP67" && s.connector_family === "te_unsealed") {
    recs.push(`<div class="badge b-p0" style="white-space:normal; padding:6px 10px;">⚠️ Конфликт: для IP67 нельзя использовать негерметичные TE разъёмы эталона! Выберите AMPSEAL / Deutsch или понизьте IP до IP54.</div>`);
  }
  if (s.reverse_polarity_protection) {
    recs.push(`<div><b>Вход питания:</b> контроллер идеального диода <code>TI LM74800-Q1</code> + пара N-MOSFET 60V/150A (потери &lt;25 мВ @ 100A) + TVS <code>SM8S36A</code> (ISO 16750-2).</div>`);
  } else {
    recs.push(`<div style="color:var(--red);"><b>⚠️ Внимание:</b> без защиты от переполюсовки повторим уязвимость AUD-002 эталона!</div>`);
  }
  if (s.target_voltage === "dual_12_24v" && s.channels.relays > 0) {
    recs.push(`<div><b>Универсал 12/24V + реле:</b> питать катушки реле 12V от встроенного понижающего DC/DC 12V (или ШИМ-удержание) — так исключим сгорание 12V реле на 24V борту (как риск AUD-001).</div>`);
  }
  const hsdRec = s.switching_topology === "full_solid_state"
    ? "<code>Infineon PROFET+2 (BTS7002/BTS7008)</code> или <code>ST VN7004/VND7050</code> — телеметрия тока, программный eFuse, без плавких пред."
    : s.switching_topology === "hybrid_relays_efuse"
    ? "Мощные ветви ≥30A на реле <code>HFV16</code>, ветви 4–15A на <code>Infineon BTS7008 / BTS7040</code> с диагностикой КЗ/обрыва."
    : "Классическая плата реле + mini-blade предохранители + ключи 4A <code>VND7040AJ</code>.";
  recs.push(`<div><b>Силовые ключи:</b> ${hsdRec}</div>`);

  const pcbRec = (c.doh_4a + c.doh_10a + c.relays) > 35
    ? "6 слоёв, медь 2–3 oz (70–105 мкм) на силовых полигонах, прижимные клеммы M8 <code>Würth REDCUBE</code>."
    : "4 слоя, медь 2 oz (70 мкм), теплоотвод на алюминиевое основание.";
  recs.push(`<div><b>Печатная плата (PCB):</b> ${pcbRec}</div>`);
  recs.push(`<div><b>Память NVS:</b> <code>MB85RC64 / FM24CL64B</code> (8 КБ I2C/SPI FRAM, 10¹⁴ циклов записи, мгновенный дамп при снятии KL15).</div>`);
  recs.push(`<div><b>Трансиверы CAN:</b> <code>TCAN1044V-Q1</code> / <code>TJA1044</code> (до 5 Мбит/с для CAN-FD, защита ±58В) + электронная или перемычечная терминация 120 Ω.</div>`);
  document.getElementById("cfg-recommendations").innerHTML = recs.join("");
}

async function saveSpec() {
  pullConfigInputs();
  await api("/api/spec", { method: "POST", body: JSON.stringify(STATE.spec) });
  toast(STATIC_MODE ? "ТЗ сохранено в браузере! Нажмите «Скопировать в чат» для отправки." : "ТЗ сохранено в tasks/customer_spec.json и docs/05_CUSTOMER_SPEC_DRAFT.md!");
  if (STATE.activeDoc === "docs/05_CUSTOMER_SPEC_DRAFT.md") loadDoc(STATE.activeDoc);
}
window.saveSpec = saveSpec;

function buildChatBrief() {
  pullConfigInputs();
  const s = STATE.spec;
  const c = s.channels;
  const diffs = CHANNEL_DEFS
    .map(d => {
      const nv = Number(c[d.key] ?? 0), rv = REF_CHANNELS[d.key];
      if (nv === rv) return null;
      return `  - ${d.label}: ${rv} → ${nv} (${nv > rv ? "+" : ""}${nv - rv})`;
    }).filter(Boolean);

  const assignedPins = (STATE.pinout?.pins || []).filter(p => (p.app_signal || "").trim() !== "");
  const customTasks = (STATE.backlog || []).filter(t => parseInt(t.id.replace("TASK-",""), 10) > 10);

  const lines = [
    `Привет, Главный разработчик! Вот наша обновлённая конфигурация нового блока (на базе eCore-HPC 0921A01):`,
    ``,
    `**1. Паспорт**`,
    `- Название: ${s.project_name || "—"}`,
    `- Машина / применение: ${s.customer_domain || "—"}`,
    `- Тираж: ${s.annual_volume || "—"} | Целевой BOM: ${s.target_bom_usd || "—"} | Темп.: ${s.temp_range}`,
    ``,
    `**2. Архитектура**`,
    `- Напряжение: ${s.target_voltage}`,
    `- Коммутация: ${s.switching_topology}`,
    `- IP / Разъёмы: ${s.ip_rating} / ${s.connector_family}`,
    `- MCU / Протокол: ${s.mcu_platform} / ${s.can_protocol}`,
    `- Исправляем баги эталона: переполюсовка=${s.reverse_polarity_protection?"ДА":"НЕТ"}, LoadDump=${s.load_dump_protection?"ДА":"НЕТ"}, раздельные K4/K5=${s.fix_k4_k5_independent?"ДА":"НЕТ"}, F≤K=${s.fix_f3_k3_coordination?"ДА":"НЕТ"}, шина≥150A=${s.fix_main_bus_rating?"ДА":"НЕТ"}`,
    ``,
    `**3. Изменения по каналам (vs eCore-HPC)**`,
    ...(diffs.length ? diffs : ["  - Без изменений по количеству каналов (как у эталона)"]),
  ];
  if (s.notes && s.notes.trim()) {
    lines.push(``, `**4. Особые требования заказчика**`, s.notes.trim());
  }
  if (assignedPins.length) {
    lines.push(``, `**5. Назначенные сигналы на пинах (${assignedPins.length})**`);
    assignedPins.forEach(p => lines.push(`  - ${p.pin} (${p.port_def}): ${p.app_signal}`));
  }
  if (customTasks.length) {
    lines.push(``, `**6. Добавленные задачи/вопросы**`);
    customTasks.forEach(t => lines.push(`  - [${t.priority}] ${t.title}`));
  }
  // Append answered tractor brief items if any
  const briefLines = [];
  if (STATE.brief?.answers) {
    BRIEF_SCHEMA.forEach(sec => sec.qs.forEach(q => {
      if (!isBriefAnswered(q.key)) return;
      const v = STATE.brief.answers[q.key];
      let txt = Array.isArray(v) ? v.join(", ") : String(v).trim();
      if (q.opts) {
        const map = Object.fromEntries(q.opts);
        txt = Array.isArray(v) ? v.map(k => map[k] || k).join(", ") : (map[v] || v);
      }
      briefLines.push(`  - ${q.title}: ${txt}`);
    }));
  }
  if (briefLines.length) {
    lines.push(``, `**7. Заполненные ответы брифа по трактору (${briefLines.length})**`, ...briefLines);
  }
  lines.push(``, `Предложи следующий шаг: элементную базу (BOM), структурную схему и план работ.`);
  return lines.join("\n");
}

function openBriefModal() {
  document.getElementById("brief-text").value = buildChatBrief();
  document.getElementById("brief-modal").classList.add("open");
}
function closeBriefModal() {
  document.getElementById("brief-modal").classList.remove("open");
}
window.closeBriefModal = closeBriefModal;

/* ---------- TAB 3: Interactive SVG Controller & Pinout ---------- */
function renderEcuSvg() {
  const sel = STATE.selectedConn;
  const connBlock = (id, x, y, w, h, label, sub, fill, warn = false) => `
    <g class="conn-hit ${sel === id ? "active" : ""}" onclick="selectConn('${id}')">
      <rect class="conn-body" x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${fill}" stroke="${warn ? "#f59e0b" : "#334155"}" stroke-width="${warn ? 2.2 : 1.5}" />
      <text x="${x + w/2}" y="${y + h/2 - (sub ? 4 : 0)}" text-anchor="middle" dominant-baseline="middle" fill="#fff" font-family="monospace" font-weight="800" font-size="13">${label}</text>
      ${sub ? `<text x="${x + w/2}" y="${y + h/2 + 9}" text-anchor="middle" dominant-baseline="middle" fill="#cbd5e1" font-family="monospace" font-size="8.5">${sub}</text>` : ""}
    </g>
  `;

  const svg = `
    <svg viewBox="0 0 320 430" xmlns="http://www.w3.org/2000/svg">
      <!-- Outer enclosure (trapezoidal mounting ears, 197x272 mm aspect) -->
      <path d="M52,14 L268,14 L296,42 L296,356 L310,382 L294,412 L26,412 L10,382 L24,356 L24,42 Z"
            fill="#1e293b" stroke="#475569" stroke-width="2" />
      <!-- Mounting holes 4x Φ6.7 (120mm top / 180mm bottom) -->
      <circle cx="72" cy="34" r="9" fill="#0f172a" stroke="#64748b" stroke-width="2"/>
      <circle cx="248" cy="34" r="9" fill="#0f172a" stroke="#64748b" stroke-width="2"/>
      <circle cx="34" cy="390" r="9" fill="#0f172a" stroke="#64748b" stroke-width="2"/>
      <circle cx="286" cy="390" r="9" fill="#0f172a" stroke="#64748b" stroke-width="2"/>

      <!-- Transparent smoked lid window -->
      <rect x="86" y="72" width="148" height="270" rx="10" fill="#0f172a" stroke="#b45309" stroke-width="2.5" stroke-opacity="0.75"/>
      <rect x="92" y="78" width="136" height="258" rx="7" fill="#172030" />

      <!-- Molded 6 spare fuse holders + puller -->
      ${[0,1,2].map(c => [0,1].map(r => `<rect x="${102+c*24}" y="${88+r*16}" width="18" height="10" rx="2" fill="#273449" stroke="#475569" stroke-width="0.8"/>`).join("")).join("")}
      <rect x="190" y="88" width="14" height="32" rx="4" fill="#e2e8f0" opacity="0.85"/>

      <!-- 3 Big HFV16 12V relays + 5 micro relays inside lid -->
      <rect x="103" y="195" width="38" height="38" rx="3" fill="#334155" stroke="#ef4444" stroke-width="1"/>
      <text x="122" y="214" text-anchor="middle" fill="#fca5a5" font-size="6.5" font-family="monospace">HFV16</text>
      <text x="122" y="223" text-anchor="middle" fill="#fca5a5" font-size="6" font-family="monospace">12V 70A</text>

      <rect x="152" y="168" width="38" height="38" rx="3" fill="#334155" stroke="#ef4444" stroke-width="1"/>
      <text x="171" y="187" text-anchor="middle" fill="#fca5a5" font-size="6.5" font-family="monospace">HFV16</text>
      <text x="171" y="196" text-anchor="middle" fill="#fca5a5" font-size="6" font-family="monospace">12V 70A</text>

      <rect x="112" y="280" width="38" height="38" rx="3" fill="#334155" stroke="#ef4444" stroke-width="1"/>
      <text x="131" y="299" text-anchor="middle" fill="#fca5a5" font-size="6.5" font-family="monospace">HFV16</text>
      <text x="131" y="308" text-anchor="middle" fill="#fca5a5" font-size="6" font-family="monospace">12V 70A</text>

      <!-- Micro relays -->
      <rect x="106" y="158" width="26" height="26" rx="2" fill="#2a364a" stroke="#64748b" stroke-width="0.8"/>
      <rect x="106" y="244" width="26" height="26" rx="2" fill="#2a364a" stroke="#64748b" stroke-width="0.8"/>
      <rect x="155" y="232" width="26" height="26" rx="2" fill="#2a364a" stroke="#64748b" stroke-width="0.8"/>
      <rect x="155" y="266" width="26" height="26" rx="2" fill="#2a364a" stroke="#64748b" stroke-width="0.8"/>
      <rect x="192" y="274" width="24" height="28" rx="2" fill="#2a364a" stroke="#64748b" stroke-width="0.8"/>

      <!-- Red 10A fuses row -->
      ${[0,1,2,3,4,5,6].map(i => `<rect x="200" y="${138+i*18}" width="16" height="9" rx="1.5" fill="#dc2626" opacity="0.8"/>`).join("")}
      <text x="160" y="330" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="8">272 × 197 × 68.3 мм</text>

      <!-- Top Connector P (diagram only!) -->
      ${connBlock("P", 131, 22, 58, 36, "P*", "6p CAN1", "#0369a1", true)}

      <!-- Left side: A, B, C, D -->
      ${connBlock("A", 32, 76, 44, 42, "A*", "6p", "#0369a1", true)}
      ${connBlock("B", 32, 128, 44, 72, "B", "22p AI/DI", "#0f766e")}
      ${connBlock("C", 32, 210, 44, 60, "C", "14p IO", "#b45309")}
      ${connBlock("D", 32, 280, 44, 56, "D", "12p CAN", "#15803d")}

      <!-- Right side: K, H, G, F -->
      ${connBlock("K", 244, 76, 44, 68, "K*", "20p DOH", "#475569", true)}
      ${connBlock("H", 244, 154, 44, 48, "H", "10p RLY", "#9333ea")}
      ${connBlock("G", 244, 212, 44, 74, "G", "26p PWM", "#6d28d9")}
      ${connBlock("F", 244, 296, 44, 42, "F*", "6p KL15", "#dc2626", true)}

      <!-- Bottom Power Studs E1 (-) and E3 (+) -->
      <g class="conn-hit ${sel === "E" ? "active" : ""}" onclick="selectConn('E')">
        <rect class="conn-body" x="88" y="356" width="52" height="44" rx="8" fill="#334155" stroke="#94a3b8" stroke-width="1.5"/>
        <circle cx="114" cy="378" r="12" fill="#cbd5e1" stroke="#475569" stroke-width="2"/>
        <text x="114" y="382" text-anchor="middle" fill="#0f172a" font-weight="900" font-size="11" font-family="monospace">E1−</text>

        <rect x="148" y="366" width="24" height="24" rx="3" fill="#0f172a" stroke="#475569" stroke-dasharray="2,2"/>
        <text x="160" y="381" text-anchor="middle" fill="#64748b" font-size="7" font-family="monospace">E2</text>

        <rect class="conn-body" x="180" y="356" width="52" height="44" rx="8" fill="#7f1d1d" stroke="#ef4444" stroke-width="2"/>
        <circle cx="206" cy="378" r="12" fill="#e2e8f0" stroke="#991b1b" stroke-width="2"/>
        <text x="206" y="382" text-anchor="middle" fill="#991b1b" font-weight="900" font-size="10.5" font-family="monospace">E3+</text>
      </g>

      <text x="160" y="423" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="8.5">* разъёмы с пинами, пропущенными в таблице PDF</text>
    </svg>
  `;
  document.getElementById("ecu-svg-container").innerHTML = svg;

  const cc = document.getElementById("conn-card");
  if (sel === "ALL") {
    cc.innerHTML = `<b>Все разъёмы (10 шт. · 124 пина)</b><br><span style="color:var(--ink-muted);">Жёлтая рамка — разъёмы A, F, P и K19–K20, которые отсутствовали в таблице мануала (восстановлены по схеме стр. 8).</span>`;
  } else {
    const info = STATE.pinout.connectors.find(c => c.id === sel);
    cc.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <b>Разъём ${esc(info.id)} · ${info.pins} pin</b>
        <span class="badge b-p3">${esc(info.model)}</span>
      </div>
      <div style="color:var(--ink-muted); margin-top:4px;">${esc(info.manufacturer)} · ${esc(info.series)}</div>
      <div style="margin-top:4px;"><b>Номинал:</b> ${esc(info.rating)}</div>
      <div style="margin-top:4px; color:var(--ink-2);">${esc(info.note)}</div>
    `;
  }
}

window.selectConn = (cid) => {
  STATE.selectedConn = cid;
  renderEcuSvg();
  renderPinTable();
};

function renderPinCatPills() {
  const cats = [
    ["ALL", "Все типы"], ["DOH", "DOH (27)"], ["PWMI", "PWMI (8)"], ["HBRIDGE", "H-мосты (8)"],
    ["BIDIR", "IO± (4)"], ["DI", "DI (12)"], ["AI", "AI (10)"], ["PI", "PI (1)"],
    ["RELAY_OUT", "Реле вых."], ["FUSE_OUT", "Предохр."], ["COMM", "CAN / RS232"], ["WAKE", "KL15 Wake"]
  ];
  document.getElementById("pin-cat-pills").innerHTML = cats.map(([k, lbl]) =>
    `<button class="pill ${STATE.selectedCat === k ? "active" : ""}" onclick="setPinCat('${k}')">${lbl}</button>`
  ).join("");
}
window.setPinCat = (k) => { STATE.selectedCat = k; renderPinCatPills(); renderPinTable(); };

function renderPinTable() {
  const q = document.getElementById("pin-search").value.trim().toLowerCase();
  const onlyWarn = document.getElementById("pin-only-warn").checked;
  const rows = STATE.pinout.pins.filter(p => {
    if (STATE.selectedConn !== "ALL" && p.connector !== STATE.selectedConn) return false;
    if (STATE.selectedCat !== "ALL" && p.category !== STATE.selectedCat) return false;
    if (onlyWarn && !p.anomaly && p.source === "both") return false;
    if (q) {
      const hay = `${p.pin} ${p.port_def} ${p.category} ${p.modes.join(" ")} ${p.diag_index} ${p.fuse} ${p.relay} ${p.desc_ru} ${p.app_signal} ${p.anomaly}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  document.getElementById("pin-count-badge").textContent = `${rows.length} из 124`;
  document.getElementById("pin-tbody").innerHTML = rows.map(p => {
    const [bc, bl] = CAT_BADGES[p.category] || ["b-p3", p.category];
    const hasWarn = Boolean(p.anomaly) || p.source !== "both";
    const status = p.source === "diagram_only" ? `<span class="badge b-p1" title="Нет в таблице стр. 5–7">только схема</span>`
                 : p.source === "none" ? `<span class="badge b-p3">не докум.</span>`
                 : p.anomaly ? `<span class="badge b-p0" title="${esc(p.anomaly)}">⚠️ нюанс</span>`
                 : p.reserved ? `<span class="badge b-p3">резерв</span>`
                 : `<span class="badge b-ok">OK</span>`;
    const curr = p.max_current_a ? `${p.max_current_a}A` : "";
    const chain = [p.fuse, p.relay].filter(Boolean).join(" → ") || p.power_rail || "—";
    return `
      <tr class="clickable ${hasWarn ? "row-warn" : ""} ${STATE.selectedPin === p.pin ? "selected" : ""}" onclick="inspectPin('${p.pin}')">
        <td class="mono" style="font-weight:800;">${esc(p.pin)}</td>
        <td class="mono">${esc(p.port_def)}</td>
        <td><span class="badge ${bc}">${bl}</span></td>
        <td class="mono" style="color:var(--ink-muted);">${esc(p.diag_index)}</td>
        <td style="font-size:11.5px;">${curr ? `<b>${curr}</b> ` : ""}${esc(p.threshold)}</td>
        <td class="mono" style="font-size:11.5px;">${esc(chain)}</td>
        <td>${p.app_signal ? `<span class="badge b-teal">${esc(p.app_signal)}</span>` : `<span style="color:var(--ink-muted); font-size:11.5px;">— назначить</span>`}</td>
        <td>${status}</td>
      </tr>
    `;
  }).join("");
}

window.inspectPin = (pinId) => {
  STATE.selectedPin = pinId;
  const p = STATE.pinout.pins.find(x => x.pin === pinId);
  if (!p) return;
  const box = document.getElementById("pin-inspector");
  box.classList.remove("hidden");
  box.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">
      <div>
        <span class="badge b-teal" style="font-size:13px;">Пин ${esc(p.pin)}</span>
        <strong class="mono" style="font-size:15px; margin-left:6px;">${esc(p.port_def)}</strong>
        <span style="color:var(--ink-muted); margin-left:8px; font-size:12px;">Режимы: <code>${esc(p.modes.join(" / "))}</code> · Схема: <code>${esc(p.diag_index)}</code></span>
        <div style="margin-top:6px; font-size:13px;">${esc(p.desc_ru)}</div>
        ${p.anomaly ? `<div style="margin-top:6px; color:var(--amber); font-size:12.5px; font-weight:650;">⚠️ ${esc(p.anomaly)}</div>` : ""}
      </div>
      <button class="btn btn-sm" onclick="closeInspector()">✕</button>
    </div>
    <div style="display:flex; gap:8px; margin-top:11px; align-items:center; flex-wrap:wrap;">
      <input class="input" id="insp-sig" value="${esc(p.app_signal || "")}" placeholder="Назначьте имя сигнала в нашем проекте (напр. Клапан подъёма стрелы)..." style="flex:1; min-width:220px;" />
      <button class="btn btn-primary btn-sm" onclick="savePinSignal('${p.pin}')">💾 Сохранить в SSOT</button>
    </div>
  `;
  renderPinTable();
};
window.closeInspector = () => {
  STATE.selectedPin = null;
  document.getElementById("pin-inspector").classList.add("hidden");
  renderPinTable();
};
window.savePinSignal = async (pinId) => {
  const sig = document.getElementById("insp-sig").value.trim();
  await api("/api/pin-signal", { method: "POST", body: JSON.stringify({ pin: pinId, app_signal: sig }) });
  const p = STATE.pinout.pins.find(x => x.pin === pinId);
  if (p) p.app_signal = sig;
  toast(`Пин ${pinId} обновлён: "${sig || "очищено"}"`);
  renderPinTable();
};

/* ---------- TAB 4: Photos & Schematics ---------- */
function renderPhotoView() {
  const key = STATE.activePhoto;
  const d = PHOTOS_DATA[key];
  const stage = document.getElementById("photo-stage");
  stage.classList.toggle("light-bg", !!d.light);
  const img = document.getElementById("photo-img");
  img.src = d.src;
  document.getElementById("photo-caption").textContent = d.caption;
  document.getElementById("photo-open-raw").href = d.src;

  document.getElementById("photo-hotspots").innerHTML = d.hotspots.map((h, i) => `
    <button class="hotspot ${h.cls} ${STATE.activeHotspot === i ? "active" : ""}"
            style="left:${h.x}%; top:${h.y}%;"
            onclick="selectHotspot(${i})" title="${esc(h.title)}">${h.num}</button>
  `).join("");

  const panel = document.getElementById("photo-notes-panel");
  if (!d.hotspots.length) {
    if (key === "dims") {
      panel.innerHTML = `
        <div class="card" style="padding:14px;">
          <h3 style="margin:0 0 8px; font-size:14px;">Ключевые размеры (стр. 9)</h3>
          <div style="display:grid; gap:6px; font-size:12.5px;">
            <div><b>Длина:</b> <code>272.0 ± 0.8 мм</code></div>
            <div><b>Ширина корпуса:</b> <code>186.6 ± 0.5 мм</code></div>
            <div><b>Ширина по ушам:</b> <code>197.0 мм</code></div>
            <div><b>Высота (толщина):</b> <code>68.3 ± 0.8 мм</code></div>
            <hr style="border:none; border-top:1px solid var(--border); margin:4px 0;">
            <div><b>Крепление — ТРАПЕЦИЯ!</b></div>
            <div>• Верхние отверстия: <code>120 ± 0.3 мм</code></div>
            <div>• Нижние отверстия: <code>180 ± 0.3 мм</code></div>
            <div>• Между рядами: <code>240 ± 0.3 мм</code></div>
            <div>• Отверстия: <code>4 × Φ6.7 мм</code> (болты M6, шайба, момент <b>10 Н·м</b>)</div>
            <div>• Клеммы E1/E3 (M8 REDCUBE): макс. <b>9 Н·м</b>!</div>
            <div>• Монтаж: на токопроводящую заземлённую базу, наклон <b>5°–15°</b> (IP54).</div>
          </div>
        </div>
      `;
    } else {
      panel.innerHTML = `
        <div class="card" style="padding:14px;">
          <h3 style="margin:0 0 8px; font-size:14px;">Ответные разъёмы (BOM)</h3>
          <div style="font-size:12.5px; color:var(--ink-2); display:grid; gap:5px;">
            ${STATE.pinout.connectors.map(c => `<div><b>${c.id}</b> (${c.pins}p): <code>${esc(c.model)}</code> — ${esc(c.manufacturer)}</div>`).join("")}
          </div>
        </div>
      `;
    }
    return;
  }

  panel.innerHTML = d.hotspots.map((h, i) => `
    <div onclick="selectHotspot(${i})" style="cursor:pointer; padding:11px 13px; border-radius:9px; border:1.5px solid ${STATE.activeHotspot === i ? "var(--accent)" : "var(--border)"}; background:${STATE.activeHotspot === i ? "var(--accent-soft)" : "var(--surface-2)"};">
      <div style="font-weight:750; font-size:12.8px; margin-bottom:3px;">[${h.num}] ${esc(h.title)}</div>
      <div style="font-size:12px; color:var(--ink-2); line-height:1.4;">${esc(h.text)}</div>
    </div>
  `).join("");
}
window.selectHotspot = (i) => { STATE.activeHotspot = i; renderPhotoView(); };

/* ---------- TAB 5: Power & Load Budget ---------- */
function renderPowerSvg() {
  document.getElementById("power-svg-wrap").innerHTML = `
    <svg viewBox="0 0 980 210" style="min-width:740px; width:100%; height:auto;" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b"/>
        </marker>
      </defs>
      <!-- E3 input -->
      <rect x="12" y="74" width="110" height="62" rx="10" fill="#fee2e2" stroke="#dc2626" stroke-width="2"/>
      <text x="67" y="99" text-anchor="middle" font-family="monospace" font-weight="800" font-size="13" fill="#991b1b">E3 (+VCC)</text>
      <text x="67" y="116" text-anchor="middle" font-size="10" fill="#7f1d1d">M8 · 250A stud</text>
      <text x="67" y="128" text-anchor="middle" font-size="9" font-weight="700" fill="#dc2626">НЕТ защиты ±!</text>

      <!-- FU-50A -->
      <line x1="122" y1="105" x2="162" y2="105" stroke="#dc2626" stroke-width="3" marker-end="url(#arr)"/>
      <rect x="166" y="80" width="96" height="50" rx="8" fill="#fef3c7" stroke="#d97706" stroke-width="2"/>
      <text x="214" y="101" text-anchor="middle" font-family="monospace" font-weight="800" font-size="12" fill="#92400e">FU-50A ⚠️</text>
      <text x="214" y="117" text-anchor="middle" font-size="9.5" fill="#92400e">сумма ветв. 277A</text>

      <!-- Branch split -->
      <line x1="262" y1="105" x2="310" y2="105" stroke="#dc2626" stroke-width="3"/>
      <line x1="310" y1="42" x2="310" y2="160" stroke="#dc2626" stroke-width="3"/>

      <!-- Constant Rail KL30 -->
      <line x1="310" y1="42" x2="352" y2="42" stroke="#dc2626" stroke-width="2.5" marker-end="url(#arr)"/>
      <rect x="356" y="12" width="275" height="60" rx="9" fill="#f8fafc" stroke="#0284c7" stroke-width="2"/>
      <text x="493" y="33" text-anchor="middle" font-family="monospace" font-weight="800" font-size="12" fill="#0369a1">KL30 · ПОСТОЯННАЯ ШИНА (24V常电)</text>
      <text x="493" y="50" text-anchor="middle" font-size="10.5" fill="#334155">Прямые: F9(10A) · F10(30A) · F11(20A)</text>
      <text x="493" y="63" text-anchor="middle" font-size="10" fill="#64748b">Реле: K2 · K3⚠️(F3=30A) · K4+K5⚠️ · K6 · K7 · K10</text>

      <!-- K1A/K1B -->
      <line x1="310" y1="122" x2="352" y2="122" stroke="#dc2626" stroke-width="2.5" marker-end="url(#arr)"/>
      <rect x="356" y="88" width="166" height="68" rx="9" fill="#ccfbf1" stroke="#0f766e" stroke-width="2"/>
      <text x="439" y="109" text-anchor="middle" font-family="monospace" font-weight="800" font-size="11.5" fill="#115e59">K1A (20A) || K1B (20A)</text>
      <text x="439" y="126" text-anchor="middle" font-size="10" fill="#134e4a">K1A: ключ F4 → F1-5A</text>
      <text x="439" y="141" text-anchor="middle" font-size="10" fill="#134e4a">K1B: самоудержание МК</text>

      <!-- Switched Rail -->
      <line x1="522" y1="122" x2="564" y2="122" stroke="#0f766e" stroke-width="3" marker-end="url(#arr)"/>
      <rect x="568" y="88" width="235" height="68" rx="9" fill="#f8fafc" stroke="#0f766e" stroke-width="2"/>
      <text x="685" y="109" text-anchor="middle" font-family="monospace" font-weight="800" font-size="11.5" fill="#115e59">KL15 · КОММУТИРУЕМАЯ (24V受控电)</text>
      <text x="685" y="126" text-anchor="middle" font-size="10" fill="#334155">F12..F18 (сумма 55A!)</text>
      <text x="685" y="141" text-anchor="middle" font-size="10" fill="#64748b">MCU + C11 (5/10V) + 47 ключей IO</text>

      <!-- Dry Relay K8 -->
      <rect x="822" y="12" width="146" height="144" rx="9" fill="#ede9fe" stroke="#6d28d9" stroke-width="1.8" stroke-dasharray="5,3"/>
      <text x="895" y="42" text-anchor="middle" font-family="monospace" font-weight="800" font-size="12" fill="#5b21b6">K8-40A (DRY)</text>
      <text x="895" y="64" text-anchor="middle" font-size="10.5" fill="#4c1d95">Полностью</text>
      <text x="895" y="78" text-anchor="middle" font-size="10.5" fill="#4c1d95">изолированное</text>
      <text x="895" y="106" text-anchor="middle" font-family="monospace" font-size="10" fill="#5b21b6">D3 → F8(10A) → D10</text>
      <text x="895" y="126" text-anchor="middle" font-family="monospace" font-size="10" fill="#5b21b6">Кат: D12(2A) ↔ D4</text>

      <!-- Ground note -->
      <rect x="356" y="170" width="447" height="28" rx="6" fill="#eaeef4" stroke="#cbd5e1"/>
      <text x="579" y="188" text-anchor="middle" font-family="monospace" font-size="10.5" fill="#334155">GND: E1 (M8) · A2 · F2 · P2   |   Аналоговая земля AGND: A5</text>
    </svg>
  `;
}

function renderPowerTables() {
  const rt = document.getElementById("relays-table");
  rt.innerHTML = `
    <thead><tr><th>Реле</th><th>Контакт</th><th>Управление</th><th>Пред.</th><th>Выход</th><th>Примечание</th></tr></thead>
    <tbody>
      ${STATE.power.relays.map(r => `
        <tr class="${r.shared_with || r.id === "K3" ? "row-warn" : ""}">
          <td class="mono" style="font-weight:800;">${r.id}</td>
          <td class="mono">${r.contact_a}A</td>
          <td><span class="badge ${r.control === "MCU" ? "b-teal" : r.control === "EXT_DRY" ? "b-purple" : "b-p2"}">${r.control}</span></td>
          <td class="mono">${r.fuse}</td>
          <td class="mono">${esc(r.out_pin)}</td>
          <td style="font-size:11.5px;">${esc(r.desc_ru)}</td>
        </tr>
      `).join("")}
    </tbody>
  `;
  const ft = document.getElementById("fuses-table");
  ft.innerHTML = `
    <thead><tr><th>Пред.</th><th>Схема</th><th>Табл.</th><th>Шина</th><th>Пин</th><th>Комментарий</th></tr></thead>
    <tbody>
      ${STATE.power.fuses.map(f => `
        <tr class="${f.warn ? "row-warn" : ""}">
          <td class="mono" style="font-weight:800;">${f.id}</td>
          <td class="mono">${f.rating_a}A</td>
          <td class="mono" style="color:var(--ink-muted);">${f.table_rating_a ? f.table_rating_a + "A" : "—"}</td>
          <td style="font-size:11px;"><code>${f.rail}</code></td>
          <td class="mono">${esc(f.pin)}</td>
          <td style="font-size:11.5px; color:${f.warn ? "var(--amber)" : "var(--ink-muted)"};">${esc(f.warn || f.feeds)}</td>
        </tr>
      `).join("")}
    </tbody>
  `;
}

function renderLoadSliders() {
  const items = [
    ["SOLID_STATE_IO", "Ключи IO (SW)", 45, "VCC_SW"],
    ["F12", "F12 · H4 (5A)", 8, "SW"],
    ["F13", "F13 · D9 (15A)", 20, "SW"],
    ["F14", "F14 · H5 (15A)", 20, "SW"],
    ["F15", "F15 · F1 (5A)", 8, "SW"],
    ["F16", "F16 · A1 (5A)", 8, "SW"],
    ["F17", "F17 · P1 (5A)", 8, "SW"],
    ["F18", "F18 · D2 (5A)", 8, "SW"],
    ["F2", "F2/K2 · C10 (30A)", 35, "KL30"],
    ["F3", "F3/K3⚠️ · C8 (30/20A)", 32, "KL30"],
    ["F6", "F6/K6 · H6 (30A)", 35, "KL30"],
    ["F7", "F7/K7 · H7 (25A)", 30, "KL30"],
    ["F9", "F9 · H9 (10A)", 15, "KL30"],
    ["F10", "F10 · D7 (30A)", 35, "KL30"],
    ["F11", "F11 · H8 (20A)", 25, "KL30"],
  ];
  document.getElementById("lb-sliders").innerHTML = items.map(([k, lbl, max]) => `
    <div class="slider-row">
      <span class="mono" style="font-size:11.5px; font-weight:650;">${lbl}</span>
      <input type="range" min="0" max="${max}" step="0.5" value="${STATE.loads[k] ?? 0}" data-lkey="${k}" oninput="onLoadSlide('${k}', this.value)" />
      <span class="mono" id="lv-${k}" style="text-align:right; font-weight:700;">${(STATE.loads[k] ?? 0).toFixed(1)} A</span>
    </div>
  `).join("");
  recalcBudget();
}

let _lbTimer = null;
window.onLoadSlide = (k, v) => {
  STATE.loads[k] = parseFloat(v);
  document.getElementById("lv-" + k).textContent = STATE.loads[k].toFixed(1) + " A";
  clearTimeout(_lbTimer);
  _lbTimer = setTimeout(recalcBudget, 60);
};
window.applyLoadPreset = (name) => {
  Object.keys(STATE.loads).forEach(k => STATE.loads[k] = 0);
  if (name === "typical") {
    Object.assign(STATE.loads, { F2: 10, F3: 10, F9: 2, F12: 2, F13: 5, F16: 1.5, SOLID_STATE_IO: 7 });
    document.getElementById("lb-k1a").checked = true;
    document.getElementById("lb-k1b").checked = true;
  } else if (name === "afterrun") {
    Object.assign(STATE.loads, { F12: 3, F13: 10, F14: 6, SOLID_STATE_IO: 8 });
    document.getElementById("lb-k1a").checked = false;
    document.getElementById("lb-k1b").checked = true;
  } else if (name === "k3fault") {
    Object.assign(STATE.loads, { F3: 25, F2: 14, F13: 8, SOLID_STATE_IO: 10 });
    document.getElementById("lb-k1a").checked = true;
    document.getElementById("lb-k1b").checked = true;
  }
  renderLoadSliders();
};

async function recalcBudget() {
  const k1a = document.getElementById("lb-k1a").checked;
  const k1b = document.getElementById("lb-k1b").checked;
  const volt = parseFloat(document.getElementById("lb-volt").value);
  const res = await api("/api/load-budget", {
    method: "POST",
    body: JSON.stringify({ loads: STATE.loads, k1a_closed: k1a, k1b_closed: k1b, voltage_v: volt })
  });
  document.getElementById("lb-main-a").textContent = `${res.main_total_a} A`;
  document.getElementById("lb-watts").textContent = `${res.total_power_w} Вт`;
  document.getElementById("lb-sw-a").textContent = `${res.sw_total_a} A`;
  document.getElementById("lb-k1-lim").textContent = `${res.k1_limit_a} A`;

  const stEl = document.getElementById("lb-status");
  stEl.textContent = res.status;
  stEl.className = "badge " + (res.status === "FAIL" ? "b-p0" : res.status === "WARN" ? "b-p1" : "b-ok");

  setGauge("fu", res.main_total_a, res.fu_limit_a);
  setGauge("k1", res.sw_total_a, Math.max(res.k1_limit_a, 1), res.k1_limit_a);
  setGauge("k3", STATE.loads.F3 || 0, 20);

  const al = document.getElementById("lb-alerts");
  if (!res.alerts.length) {
    al.innerHTML = `<div style="padding:10px 12px; border-radius:8px; background:var(--green-bg); color:var(--green); font-weight:650; font-size:12.5px;">✅ Все токи в пределах номиналов предохранителей и контактов реле.</div>`;
  } else {
    al.innerHTML = res.alerts.map(a => `
      <div style="padding:9px 12px; border-radius:8px; background:${a.level === "CRITICAL" ? "var(--red-bg)" : "var(--amber-bg)"}; color:${a.level === "CRITICAL" ? "var(--red)" : "var(--amber)"}; font-weight:650; font-size:12.5px; border:1px solid ${a.level === "CRITICAL" ? "var(--red-border)" : "var(--amber-border)"};">
        ${a.level === "CRITICAL" ? "🔴" : "⚠️"} ${esc(a.msg)}
      </div>
    `).join("");
  }
}
function setGauge(id, val, denom, labelDenom = denom) {
  const pct = Math.min(100, Math.round((val / denom) * 100));
  const fill = document.getElementById(`g-${id}-fill`);
  fill.style.width = `${pct}%`;
  fill.className = "gauge-fill " + (val > labelDenom ? "crit" : val > labelDenom * 0.8 ? "warn" : "");
  document.getElementById(`g-${id}-txt`).textContent = `${val.toFixed(1)} / ${labelDenom} A (${pct}%)`;
}

/* ---------- TAB 6: HIL Simulator & CI Runner ---------- */
const SIM = {
  state: "OFF", kl15: false, vbat: 12.5, profile: 12,
  k1b: false, boots: 1, doh0: false, doh1: false,
  hbr: "COAST", hbrDead: 0, dtcs: [], canLines: [], roll: 0, stTicks: 0
};
function addSimDtc(code, text) {
  if (!SIM.dtcs.some(d => d.code === code)) SIM.dtcs.push({ code, text });
}
function setSimVbat(v) {
  SIM.vbat = v;
  document.getElementById("sim-vbat").value = v;
  document.getElementById("sim-vbat-lbl").textContent = `${v.toFixed(1)} В`;
}
window.setSimVbat = setSimVbat;

window.cmdSimHbr = (dir) => {
  if (SIM.state !== "RUN") { toast("Сначала включите KL15 и дождитесь состояния RUN"); return; }
  if ((SIM.hbr === "FWD" && dir === "REV") || (SIM.hbr === "REV" && dir === "FWD")) {
    SIM.hbr = "COAST";
    SIM.hbrDead = 3;
    addSimDtc("0x0401", "DTC_HBR_DEADTIME_GUARD (H2 мгновенный реверс заблокирован → COAST 20мс!)");
    toast("⚠️ Защита H-моста! Вставлена пауза COAST (20 мс)");
    renderSimUI();
    return;
  }
  SIM.hbr = dir;
  renderSimUI();
};

window.injectSimFault = (kind) => {
  if (kind === "SC_GND") {
    SIM.doh0 = false;
    addSimDtc("0x0201", "DTC_DOH_SHORT_GND на C12 (канал мгновенно отключён!)");
    toast("🔴 КЗ на GND (C12) — выход C12 защёлкнут в OFF");
  } else {
    addSimDtc("0x0203", "DTC_DOH_OPEN_CIRCUIT на G5 (обрыв нагрузки)");
    toast("⚠️ Зафиксирован обрыв цепи на G5");
  }
  renderSimUI();
};

function stepSim() {
  const ov = SIM.profile === 12 ? 16.0 : 32.5;
  const uv = SIM.profile === 12 ? 9.5 : 18.0;
  const vOk = SIM.vbat >= uv && SIM.vbat <= ov;
  SIM.stTicks++;
  if (SIM.hbrDead > 0) SIM.hbrDead--;

  if (SIM.vbat > ov && SIM.state !== "OFF") addSimDtc("0x0101", `DTC_VBAT_OVERVOLTAGE (${SIM.vbat.toFixed(1)}V > ${ov}V!)`);
  if (SIM.vbat < uv && SIM.state !== "OFF") addSimDtc("0x0102", `DTC_VBAT_UNDERVOLTAGE (${SIM.vbat.toFixed(1)}V < ${uv}V)`);

  switch (SIM.state) {
    case "OFF":
      SIM.k1b = false; SIM.doh0 = false; SIM.doh1 = false; SIM.hbr = "COAST";
      if (SIM.kl15) { SIM.state = "WAKE_DEBOUNCE"; SIM.stTicks = 0; }
      break;
    case "WAKE_DEBOUNCE":
      if (!SIM.kl15) { SIM.state = "OFF"; SIM.stTicks = 0; }
      else if (SIM.stTicks >= 2) { SIM.k1b = true; SIM.state = "PRECHECK"; SIM.stTicks = 0; }
      break;
    case "PRECHECK":
      if (!vOk) { SIM.state = "SAFE_FAULT"; SIM.stTicks = 0; }
      else if (SIM.stTicks >= 2) { SIM.state = "RUN"; SIM.stTicks = 0; }
      break;
    case "RUN":
      SIM.k1b = true;
      if (!vOk) { SIM.doh0 = false; SIM.doh1 = false; SIM.hbr = "COAST"; SIM.state = "SAFE_FAULT"; SIM.stTicks = 0; }
      else if (!SIM.kl15) { SIM.doh0 = false; SIM.doh1 = false; SIM.hbr = "COAST"; SIM.state = "AFTERRUN_SAVE"; SIM.stTicks = 0; }
      break;
    case "AFTERRUN_SAVE":
      if (SIM.kl15 && vOk) { SIM.state = "PRECHECK"; SIM.stTicks = 0; }
      else if (SIM.stTicks >= 4) { SIM.boots++; SIM.k1b = false; SIM.state = "OFF"; SIM.stTicks = 0; toast(`💾 FRAM CRC16 сохранён! boot_count = ${SIM.boots}`); }
      break;
    case "SAFE_FAULT":
      SIM.doh0 = false; SIM.doh1 = false; SIM.hbr = "COAST";
      if (!SIM.kl15) { SIM.k1b = false; SIM.state = "OFF"; SIM.stTicks = 0; }
      else if (vOk && SIM.stTicks >= 3) { SIM.state = "PRECHECK"; SIM.stTicks = 0; }
      break;
  }

  if (SIM.state !== "OFF") {
    const stIdx = ["OFF","WAKE_DEBOUNCE","PRECHECK","RUN","AFTERRUN_SAVE","SAFE_FAULT"].indexOf(SIM.state);
    const mv = Math.round(SIM.vbat * 1000);
    const swMa = 350 + (SIM.doh0 ? 2200 : 0) + (SIM.doh1 ? 1800 : 0) + (SIM.hbr === "FWD" || SIM.hbr === "REV" ? 1600 : 0);
    const sw01 = Math.round(swMa / 100);
    const flg = (SIM.kl15?1:0) | (SIM.k1b?2:0) | (SIM.state==="RUN"?4:0);
    const hex = [stIdx, SIM.dtcs.length, mv&255, (mv>>8)&255, sw01&255, (sw01>>8)&255, flg, SIM.roll&255]
      .map(b => b.toString(16).toUpperCase().padStart(2,"0")).join(" ");
    const ts = new Date().toTimeString().slice(0,8);
    SIM.canLines.unshift(`${ts}  CAN1  0x18FF0130 [8]  ${hex}   | ${SIM.state.padEnd(13)} Vbat=${SIM.vbat.toFixed(1)}V I_sw=${(swMa/1000).toFixed(1)}A DTC=${SIM.dtcs.length}`);
    if (SIM.canLines.length > 14) SIM.canLines.pop();
    SIM.roll++;
  }
  renderSimUI();
}

function renderSimUI() {
  document.querySelectorAll("#sim-fsm .fsm-node").forEach(n => {
    n.classList.toggle("active", n.dataset.st === SIM.state);
  });
  const kb = document.getElementById("btn-sim-kl15");
  kb.textContent = SIM.kl15 ? "🔑 Выключить KL15 (→ After-Run FRAM)" : "🔑 Включить KL15 (пин F4)";
  kb.className = "btn " + (SIM.kl15 ? "btn-amber" : "btn-primary");
  document.getElementById("sim-k1a").textContent = SIM.kl15 ? "CLOSED" : "OPEN";
  document.getElementById("sim-k1b").textContent = SIM.k1b ? "CLOSED" : "OPEN";
  document.getElementById("sim-boots").textContent = SIM.boots;
  document.getElementById("btn-sim-doh0").textContent = `DOH C12: ${SIM.doh0 ? "ON (2.2A)" : "OFF"}`;
  document.getElementById("btn-sim-doh1").textContent = `DOH G5: ${SIM.doh1 ? "ON (1.8A)" : "OFF"}`;
  document.getElementById("sim-hbr-lbl").textContent = SIM.hbrDead > 0 ? "COAST (dead-time!)" : SIM.hbr;

  const dtcBox = document.getElementById("sim-dtcs");
  dtcBox.innerHTML = SIM.dtcs.length
    ? SIM.dtcs.map(d => `<div style="margin-bottom:5px; padding:4px 7px; border-radius:5px; background:var(--red-bg); color:var(--red); font-family:var(--font-mono); font-size:11px;"><b>${d.code}</b> ${esc(d.text)}</div>`).join("")
    : `<div style="color:var(--green); font-weight:600; padding-top:8px;">✅ Ошибок (DTC) нет</div>`;

  if (SIM.canLines.length) {
    document.getElementById("sim-can-log").textContent = SIM.canLines.join("\n");
  }
}

/* ---------- TAB 7: Kanban & Docs ---------- */
function renderKanban() {
  const cols = [
    ["READY", "📌 К выполнению"],
    ["IN_PROGRESS", "⚙️ В работе"],
    ["BLOCKED", "⏸ Ожидает данных"],
    ["DONE", "✅ Готово"],
  ];
  const nextStatus = { READY: "IN_PROGRESS", IN_PROGRESS: "DONE", BLOCKED: "READY", DONE: "READY" };
  document.getElementById("pill-tasks").textContent = STATE.backlog.length;
  document.getElementById("kanban-board").innerHTML = cols.map(([st, label]) => {
    const items = STATE.backlog.filter(t => t.status === st);
    return `
      <div class="kb-col">
        <div class="kb-head"><span>${label}</span><span class="badge b-p3">${items.length}</span></div>
        ${items.map(t => `
          <div class="kb-card">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
              <span class="badge ${t.priority==="P0"?"b-p0":t.priority==="P1"?"b-p1":"b-p2"}">${esc(t.priority)} · ${esc(t.id)}</span>
              <button class="btn btn-sm" style="padding:1px 6px; font-size:10.5px;" onclick="moveTask('${t.id}','${nextStatus[st]}')">→</button>
            </div>
            <h4>${esc(t.title)}</h4>
            <p>${esc(t.detail || t.sprint)}</p>
          </div>
        `).join("")}
      </div>
    `;
  }).join("");
}
window.moveTask = async (id, status) => {
  const res = await api("/api/backlog", { method: "POST", body: JSON.stringify({ action: "status", id, status }) });
  STATE.backlog = res.tasks;
  renderKanban();
  toast(`${id} → ${status}`);
};

function renderDocPills() {
  document.getElementById("doc-pills").innerHTML = STATE.docs.map(d => `
    <button class="pill ${STATE.activeDoc === d.path ? "active" : ""}" onclick="loadDoc('${esc(d.path)}')">${esc(d.label)}</button>
  `).join("");
}

function simpleMarkdown(md) {
  let h = esc(md);
  // Code blocks
  h = h.replace(/```[\w]*\n([\s\S]*?)```/g, (_, code) => `<pre><code>${code}</code></pre>`);
  // Tables (simple GFM)
  h = h.replace(/(^\|.+\|\n\|[-:| ]+\|\n(?:\|.+\|\n?)*)/gm, tbl => {
    const lines = tbl.trim().split("\n");
    const hdr = lines[0].slice(1,-1).split("|").map(c => `<th>${c.trim()}</th>`).join("");
    const body = lines.slice(2).map(l => `<tr>${l.slice(1,-1).split("|").map(c => `<td>${c.trim()}</td>`).join("")}</tr>`).join("");
    return `<div class="table-wrap"><table><thead><tr>${hdr}</tr></thead><tbody>${body}</tbody></table></div>`;
  });
  h = h.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  h = h.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  h = h.replace(/^# (.+)$/gm, "<h1>$1</h1>");
  h = h.replace(/^&gt; (.+)$/gm, "<blockquote>$1</blockquote>");
  h = h.replace(/^---$/gm, "<hr style='border:none;border-top:1px solid var(--border);margin:14px 0;'>");
  h = h.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  h = h.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  h = h.replace(/^- \[x\] (.+)$/gm, "<div>☑️ $1</div>");
  h = h.replace(/^- \[ \] (.+)$/gm, "<div>⬜ $1</div>");
  h = h.replace(/^- (.+)$/gm, "<li>$1</li>");
  h = h.replace(/\n\n/g, "</p><p>");
  return `<p>${h}</p>`;
}

async function loadDoc(path) {
  STATE.activeDoc = path;
  renderDocPills();
  const res = await api(`/api/doc?file=${encodeURIComponent(path)}`);
  STATE.activeDocRaw = res.content;
  const v = document.getElementById("doc-viewer");
  if (path.endsWith(".md")) {
    v.innerHTML = `<div class="md-view">${simpleMarkdown(res.content)}</div>`;
  } else {
    v.innerHTML = `<div class="terminal" style="max-height:560px;">${esc(res.content)}</div>`;
  }
}
window.loadDoc = loadDoc;

/* ---------- Bootstrap ---------- */
async function init() {
  initTheme();
  document.querySelectorAll(".nav-btn").forEach(b => b.addEventListener("click", () => switchTab(b.dataset.tab)));
  document.getElementById("btn-menu").addEventListener("click", () => document.getElementById("sidebar").classList.toggle("open"));
  document.getElementById("btn-open-brief").addEventListener("click", openBriefModal);
  document.getElementById("btn-copy-brief").addEventListener("click", () => copyText(document.getElementById("brief-text").value, "Сообщение скопировано! Вставьте в наш чат."));
  document.getElementById("brief-modal").addEventListener("click", e => { if (e.target.id === "brief-modal") closeBriefModal(); });

  const data = await api("/api/bootstrap");
  STATE.pinout = data.pinout;
  STATE.power = data.power;
  STATE.findings = data.findings;
  STATE.backlog = data.backlog;
  STATE.spec = data.spec;
  STATE.brief = data.brief;
  STATE.docs = data.docs;

  // Brief events
  document.querySelectorAll("#brf-mode-pills .pill").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.briefMode = btn.dataset.bmode;
      renderBrief();
    });
  });
  document.getElementById("btn-copy-express").addEventListener("click", () =>
    copyText(document.getElementById("brf-express-text").value, "Текст 10 вопросов скопирован! Можно отправлять заказчику.")
  );
  document.getElementById("btn-brf-save").addEventListener("click", () => saveBrief(false));
  document.getElementById("btn-brf-sync").addEventListener("click", syncBriefToConfigurator);
  document.getElementById("btn-brf-dl-filled").addEventListener("click", async () => {
    await saveBrief(true);
    if (STATIC_MODE) {
      downloadBlob("Brief_Tractor_PDM_Filled.md", formatFilledBriefMarkdown(), "text/markdown;charset=utf-8");
      toast("Скачан заполненный бриф (Brief_Tractor_PDM_Filled.md)!");
    } else {
      window.location.href = "./api/download/brief-docx?mode=filled";
      toast("Скачивание заполненного Word-брифа...");
    }
  });
  if (STATIC_MODE) {
    document.querySelectorAll(".js-dl-blank-docx").forEach(el => {
      el.setAttribute("href", "./files/Brief_Tractor_PDM_Blank.docx");
      el.setAttribute("download", "Brief_Tractor_PDM_Blank.docx");
    });
    const lbl = document.getElementById("conn-mode-lbl");
    if (lbl) lbl.innerHTML = `<span class="dot-pulse"></span>GitHub Pages · автосохр.`;
  }
  renderBrief();

  // Audit filters
  document.querySelectorAll("#audit-filters .pill").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#audit-filters .pill").forEach(x => x.classList.remove("active"));
      btn.classList.add("active");
      STATE.auditFilter = btn.dataset.sev;
      renderAudit();
    });
  });
  renderAudit();

  // Configurator events
  ["cfg-name","cfg-domain","cfg-vol","cfg-bom","cfg-temp","cfg-notes","chk-rpp","chk-ld","chk-k45","chk-f3k3","chk-bus"]
    .forEach(id => document.getElementById(id).addEventListener("input", () => { pullConfigInputs(); updateConfigSummary(); }));
  document.getElementById("btn-cfg-save").addEventListener("click", saveSpec);
  document.getElementById("btn-cfg-copy").addEventListener("click", () => copyText(buildChatBrief(), "Сводка ТЗ скопирована для чата!"));
  document.getElementById("btn-cfg-reset").addEventListener("click", () => {
    STATE.spec.channels = { ...REF_CHANNELS };
    STATE.spec.target_voltage = "24v";
    STATE.spec.switching_topology = "classic_relays";
    STATE.spec.ip_rating = "IP54";
    STATE.spec.connector_family = "te_unsealed";
    renderConfigurator();
    toast("Сброшено к параметрам эталона eCore-HPC");
  });
  renderConfigurator();

  // Pinout events
  document.getElementById("btn-conn-all").addEventListener("click", () => selectConn("ALL"));
  document.getElementById("pin-search").addEventListener("input", renderPinTable);
  document.getElementById("pin-only-warn").addEventListener("change", renderPinTable);
  renderEcuSvg();
  renderPinCatPills();
  renderPinTable();

  // Photo tabs
  document.querySelectorAll("#photo-tabs .pill").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#photo-tabs .pill").forEach(x => x.classList.remove("active"));
      btn.classList.add("active");
      STATE.activePhoto = btn.dataset.img;
      STATE.activeHotspot = 0;
      renderPhotoView();
    });
  });
  renderPhotoView();

  // Power
  document.getElementById("lb-k1a").addEventListener("change", recalcBudget);
  document.getElementById("lb-k1b").addEventListener("change", recalcBudget);
  document.getElementById("lb-volt").addEventListener("change", recalcBudget);
  renderPowerSvg();
  renderPowerTables();
  renderLoadSliders();

  // Simulator
  document.getElementById("btn-sim-kl15").addEventListener("click", () => { SIM.kl15 = !SIM.kl15; stepSim(); });
  document.getElementById("sim-vbat").addEventListener("input", e => setSimVbat(parseFloat(e.target.value)));
  document.getElementById("sim-profile").addEventListener("change", e => { SIM.profile = parseInt(e.target.value, 10); toast(`Профиль: ${SIM.profile}V`); });
  document.getElementById("btn-sim-doh0").addEventListener("click", () => { if (SIM.state==="RUN") SIM.doh0 = !SIM.doh0; else toast("Включите KL15 (RUN)"); renderSimUI(); });
  document.getElementById("btn-sim-doh1").addEventListener("click", () => { if (SIM.state==="RUN") SIM.doh1 = !SIM.doh1; else toast("Включите KL15 (RUN)"); renderSimUI(); });
  document.getElementById("btn-sim-reset").addEventListener("click", () => { SIM.dtcs = []; renderSimUI(); toast("Список DTC очищен"); });
  setInterval(stepSim, 450);

  // CI Runner
  document.getElementById("btn-run-bsp").addEventListener("click", async () => {
    const out = document.getElementById("ci-output");
    out.textContent = "$ python3 tools/gen_bsp.py\nЗапуск...";
    const r = await api("/api/run/gen-bsp", { method: "POST", body: "{}" });
    out.textContent = `$ ${r.cmd}\n\n${r.stdout}${r.stderr ? "\nSTDERR:\n"+r.stderr : ""}\n[exit code: ${r.exit_code}]`;
    toast(r.ok ? "SSOT валидация и кодогенерация OK!" : "Есть ошибки валидации");
  });
  document.getElementById("btn-run-tests").addEventListener("click", async () => {
    const out = document.getElementById("ci-output");
    out.textContent = "$ make -C firmware test\nКомпиляция gcc -std=c99 -Wall -Wextra -Werror...";
    const r = await api("/api/run/tests", { method: "POST", body: "{}" });
    out.textContent = `$ ${r.cmd}\n\n${r.stdout}${r.stderr ? "\nSTDERR:\n"+r.stderr : ""}\n[exit code: ${r.exit_code}]`;
    toast(r.ok ? "✅ Все 36 C99-тестов пройдены!" : "❌ Есть упавшие тесты");
  });

  // Kanban + Docs
  document.getElementById("btn-add-task").addEventListener("click", () => document.getElementById("add-task-form").classList.toggle("hidden"));
  document.getElementById("btn-save-task").addEventListener("click", async () => {
    const title = document.getElementById("nt-title").value.trim();
    if (!title) return;
    const res = await api("/api/backlog", {
      method: "POST",
      body: JSON.stringify({
        action: "add",
        title,
        sprint: document.getElementById("nt-sprint").value.trim(),
        priority: document.getElementById("nt-prio").value
      })
    });
    STATE.backlog = res.tasks;
    document.getElementById("nt-title").value = "";
    document.getElementById("add-task-form").classList.add("hidden");
    renderKanban();
    toast("Задача добавлена в tasks/backlog.json");
  });
  document.getElementById("btn-copy-doc").addEventListener("click", () => copyText(STATE.activeDocRaw, "Содержимое файла скопировано"));
  renderKanban();
  renderDocPills();
  await loadDoc(STATE.activeDoc);
}

init().catch(err => {
  console.error(err);
  toast("Ошибка загрузки API: " + err.message);
});
