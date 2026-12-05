#!/usr/bin/env python3
"""
Generates:
  1. docs/06_CUSTOMER_BRIEF_TRACTOR.docx  (Formatted customer-facing Word brief)
  2. docs/06_CUSTOMER_BRIEF_TRACTOR.md    (Markdown version for workspace/web reader)

Reads tasks/tractor_brief.json so both BLANK (for sending to customer) and
FILLED (after a discovery call in the web UI) briefs can be generated cleanly.
"""
from __future__ import annotations
import json
import sys
from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn, nsdecls

ROOT = Path(__file__).resolve().parent.parent
BRIEF_JSON = ROOT / "tasks" / "tractor_brief.json"
OUT_DOCX = ROOT / "docs" / "06_CUSTOMER_BRIEF_TRACTOR.docx"
OUT_MD = ROOT / "docs" / "06_CUSTOMER_BRIEF_TRACTOR.md"

# Palette: Industrial Slate + Deep Teal + Safety Amber/Red
C_DARK   = "0F172A"
C_TEAL   = "0F766E"
C_TEAL_L = "CCFBF1"
C_SLATE  = "334155"
C_MUTED  = "64748B"
C_BG_ALT = "F8FAFC"
C_BG_HDR = "E2E8F0"
C_BORDER = "CBD5E1"
C_RED_BG = "FEE2E2"
C_RED_BD = "DC2626"
C_AMB_BG = "FEF3C7"
C_AMB_BD = "D97706"

RGB_DARK  = RGBColor(0x0F, 0x17, 0x2A)
RGB_TEAL  = RGBColor(0x0F, 0x76, 0x6E)
RGB_MUTED = RGBColor(0x64, 0x74, 0x8B)
RGB_RED   = RGBColor(0xB9, 0x1C, 0x1C)
RGB_WHITE = RGBColor(0xFF, 0xFF, 0xFF)


def set_cell_bg(cell, hex_color: str) -> None:
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    cell._tc.get_or_add_tcPr().append(shading)


def set_cell_margins(cell, top=90, bottom=90, left=130, right=130) -> None:
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement("w:tcMar")
    for m, val in [("top", top), ("bottom", bottom), ("left", left), ("right", right)]:
        node = OxmlElement(f"w:{m}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tcMar.append(node)
    tcPr.append(tcMar)


def set_table_borders(table, color=C_BORDER, sz="4") -> None:
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'  <w:top w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:left w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:bottom w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:right w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:insideH w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:insideV w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'</w:tblBorders>'
    )
    tblPr.append(borders)


def set_cell_left_border(cell, color=C_RED_BD, sz="18") -> None:
    tcPr = cell._tc.get_or_add_tcPr()
    tcBorders = parse_xml(
        f'<w:tcBorders {nsdecls("w")}>'
        f'  <w:top w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
        f'  <w:left w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:bottom w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
        f'  <w:right w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
        f'</w:tcBorders>'
    )
    tcPr.append(tcBorders)


def set_col_widths(table, widths_cm: list[float]) -> None:
    table.autofit = False
    tblPr = table._tbl.tblPr
    tblLayout = parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>')
    tblPr.append(tblLayout)
    tblGrid = table._tbl.find(qn("w:tblGrid"))
    if tblGrid is not None:
        table._tbl.remove(tblGrid)
    tblGrid = OxmlElement("w:tblGrid")
    for w in widths_cm:
        gc = OxmlElement("w:gridCol")
        gc.set(qn("w:w"), str(int(w * 566.93)))
        tblGrid.append(gc)
    table._tbl.insert(1, tblGrid)
    for row in table.rows:
        for idx, w in enumerate(widths_cm):
            cell = row.cells[idx]
            cell.width = Cm(w)
            tcPr = cell._tc.get_or_add_tcPr()
            for old in tcPr.findall(qn("w:tcW")):
                tcPr.remove(old)
            tcW = OxmlElement("w:tcW")
            tcW.set(qn("w:w"), str(int(w * 566.93)))
            tcW.set(qn("w:type"), "dxa")
            tcPr.append(tcW)


def repeat_header_row(row) -> None:
    trPr = row._tr.get_or_add_trPr()
    trPr.append(OxmlElement("w:tblHeader"))


def prevent_row_split(row) -> None:
    trPr = row._tr.get_or_add_trPr()
    trPr.append(OxmlElement("w:cantSplit"))


def chk(selected: bool) -> str:
    return "☑" if selected else "☐"


def opts_line(items: list[tuple[str, str]], active, blank: bool = False) -> str:
    if blank:
        return "   ".join(f"☐ {lbl}" for _, lbl in items)
    if isinstance(active, list):
        return "   ".join(f"{chk(k in active)} {lbl}" for k, lbl in items)
    return "   ".join(f"{chk(active == k)} {lbl}" for k, lbl in items)


def add_run(p, text: str, size=9.0, bold=False, italic=False, color=RGB_DARK, font_name="Calibri"):
    r = p.add_run(text)
    r.font.name = font_name
    r.font.size = Pt(size)
    r.bold = bold
    r.italic = italic
    r.font.color.rgb = color
    return r


def add_section_heading(doc: Document, num: str, title: str, tag: str = "") -> None:
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    pPr = p._p.get_or_add_pPr()
    pBdr = parse_xml(
        f'<w:pBdr {nsdecls("w")}>'
        f'  <w:bottom w:val="single" w:sz="12" w:space="2" w:color="{C_TEAL}"/>'
        f'</w:pBdr>'
    )
    pPr.append(pBdr)
    add_run(p, f"{num}  ", size=11.5, bold=True, color=RGB_TEAL)
    add_run(p, title, size=11.5, bold=True, color=RGB_DARK)
    if tag:
        add_run(p, f"   [{tag}]", size=8.5, bold=True, color=RGB_RED if "P0" in tag else RGB_MUTED)


def add_qa_table(doc: Document, rows_data: list[tuple[str, str, str]], widths=(4.6, 4.1, 9.3)) -> None:
    tbl = doc.add_table(rows=1 + len(rows_data), cols=3)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(tbl, C_BORDER, "4")

    hdr = tbl.rows[0]
    repeat_header_row(hdr)
    prevent_row_split(hdr)
    headers = ["Параметр / Вопрос", "Эталон (eCore-HPC 0921A01)", "Требование заказчика (отметьте / впишите)"]
    for i, text in enumerate(headers):
        c = hdr.cells[i]
        set_cell_bg(c, C_DARK)
        set_cell_margins(c, 80, 80, 110, 110)
        c.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        p = c.paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        add_run(p, text, size=8.2, bold=True, color=RGB_WHITE)

    for r_idx, (q, ref, ans) in enumerate(rows_data):
        row = tbl.rows[r_idx + 1]
        prevent_row_split(row)
        bg = C_BG_ALT if r_idx % 2 == 1 else "FFFFFF"
        for i, txt in enumerate([q, ref, ans]):
            c = row.cells[i]
            set_cell_bg(c, bg)
            set_cell_margins(c, 75, 75, 105, 105)
            c.vertical_alignment = WD_ALIGN_VERTICAL.TOP
            p = c.paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.18
            if i == 0:
                add_run(p, txt, size=8.6, bold=True, color=RGB_DARK)
            elif i == 1:
                add_run(p, txt, size=8.2, italic=False, color=RGB_MUTED)
            else:
                add_run(p, txt, size=8.5, color=RGB_DARK)

    set_col_widths(tbl, list(widths))


def add_page_numbers(section) -> None:
    footer = section.footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    add_run(p, "Опросный лист (Бриф) · Силовой контроллер / PDM трактора · Стр. ", size=7.8, color=RGB_MUTED)
    fld = parse_xml(f'<w:fldSimple {nsdecls("w")} w:instr="PAGE"/>')
    p._p.append(fld)
    add_run(p, " из ", size=7.8, color=RGB_MUTED)
    fld2 = parse_xml(f'<w:fldSimple {nsdecls("w")} w:instr="NUMPAGES"/>')
    p._p.append(fld2)


def generate_docx(brief: dict, out_path: Path, blank: bool = False) -> None:
    m = brief.get("meta", {})
    a = brief.get("answers", {})
    val = lambda k, ph="____________________________": (ph if (blank or not str(a.get(k, "")).strip()) else str(a.get(k)))

    doc = Document()
    sec = doc.sections[0]
    sec.page_width = Cm(21.0)
    sec.page_height = Cm(29.7)
    sec.left_margin = Cm(1.5)
    sec.right_margin = Cm(1.5)
    sec.top_margin = Cm(1.3)
    sec.bottom_margin = Cm(1.3)
    add_page_numbers(sec)

    # Normal style
    normal = doc.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(9)

    # Top Banner Table
    btbl = doc.add_table(rows=1, cols=2)
    btbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(btbl, C_DARK, "6")
    c0, c1 = btbl.rows[0].cells[0], btbl.rows[0].cells[1]
    set_cell_bg(c0, C_DARK)
    set_cell_bg(c1, C_TEAL)
    set_cell_margins(c0, 150, 150, 180, 150)
    set_cell_margins(c1, 150, 150, 140, 140)
    c0.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    c1.vertical_alignment = WD_ALIGN_VERTICAL.CENTER

    p0 = c0.paragraphs[0]
    p0.paragraph_format.space_after = Pt(3)
    add_run(p0, "ТЕХНИЧЕСКИЙ БРИФ / ОПРОСНЫЙ ЛИСТ", size=8.5, bold=True, color=RGBColor(0x5E, 0xEA, 0xD4))
    p0b = c0.add_paragraph()
    p0b.paragraph_format.space_after = Pt(2)
    add_run(p0b, "Разработка силового блока управления и распределения питания (PDM + ECU) для трактора", size=14.0, bold=True, color=RGB_WHITE)
    p0c = c0.add_paragraph()
    p0c.paragraph_format.space_after = Pt(0)
    add_run(p0c, f"Референс: {m.get('reference', 'eCore-HPC 0921A01')}", size=8.5, color=RGBColor(0xCB, 0xD5, 0xE1))

    p1 = c1.paragraphs[0]
    p1.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p1.paragraph_format.space_after = Pt(2)
    add_run(p1, f"Код: {m.get('doc_id', 'BRF-TR-001')}\n", size=8.5, bold=True, color=RGB_WHITE)
    add_run(p1, f"Версия: {m.get('version', '1.0')}\n", size=8.3, color=RGB_WHITE)
    add_run(p1, f"Дата: {m.get('date', '2026-12-05')}\n", size=8.3, color=RGB_WHITE)
    add_run(p1, "Статус: " + ("Бланк для заполнения" if blank else "Рабочий черновик"), size=8.0, italic=True, color=RGBColor(0xCC, 0xFB, 0xF1))
    set_col_widths(btbl, [13.4, 4.6])

    # Intro paragraph
    pi = doc.add_paragraph()
    pi.paragraph_format.space_before = Pt(7)
    pi.paragraph_format.space_after = Pt(5)
    add_run(pi, "Как заполнять: ", size=8.8, bold=True, color=RGB_TEAL)
    add_run(
        pi,
        "Мы изучили предоставленный мануал Controller-0921A01 (eCore-HPC) и фотографии образца S/N 0010637A0310. "
        "Чтобы точно оценить стоимость разработки, себестоимость серии (BOM), сроки и избежать ошибок при проектировании, "
        "пожалуйста, отметьте отличия от эталона (столбец 2). Заполнение займёт ~10–15 минут; если какой-то пункт пока неизвестен — оставьте «уточнить».",
        size=8.6, color=RGB_DARK
    )

    # Customer contact bar
    mtbl = doc.add_table(rows=2, cols=4)
    mtbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(mtbl, C_BORDER, "4")
    meta_pairs = [
        ("Компания / Заказчик", "" if blank else m.get("company_customer", "")),
        ("Контактное лицо / роль", "" if blank else m.get("contact_person", "")),
        ("Телефон / Email / Telegram", "" if blank else m.get("contact_info", "")),
        ("Модель / серия трактора", "" if blank else m.get("tractor_model", "")),
    ]
    for idx, (lbl, v) in enumerate(meta_pairs):
        r, c = idx // 2, (idx % 2) * 2
        cl, cv = mtbl.rows[r].cells[c], mtbl.rows[r].cells[c + 1]
        set_cell_bg(cl, C_BG_HDR)
        set_cell_bg(cv, "FFFFFF")
        set_cell_margins(cl, 60, 60, 90, 90)
        set_cell_margins(cv, 60, 60, 90, 90)
        pl = cl.paragraphs[0]; pl.paragraph_format.space_after = Pt(0)
        add_run(pl, lbl, size=8.1, bold=True, color=RGB_DARK)
        pv = cv.paragraphs[0]; pv.paragraph_format.space_after = Pt(0)
        add_run(pv, v if v else " ", size=8.4, color=RGB_DARK)
    set_col_widths(mtbl, [3.8, 5.2, 4.0, 5.0])

    # Important Observation Callout (Credibility booster!)
    sp = doc.add_paragraph(); sp.paragraph_format.space_before = Pt(4); sp.paragraph_format.space_after = Pt(2)
    ctbl = doc.add_table(rows=1, cols=1)
    ctbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    cc = ctbl.rows[0].cells[0]
    set_cell_bg(cc, C_AMB_BG)
    set_cell_left_border(cc, C_AMB_BD, "22")
    set_cell_margins(cc, 90, 90, 140, 140)
    cp = cc.paragraphs[0]; cp.paragraph_format.space_after = Pt(0); cp.paragraph_format.line_spacing = 1.18
    add_run(cp, "⚠ ВАЖНОЕ НАБЛЮДЕНИЕ ПО ПРЕДОСТАВЛЕННОМУ ОБРАЗЦУ (S/N 0010637A0310): ", size=8.6, bold=True, color=RGB_RED)
    add_run(
        cp,
        "В PDF-мануале указано питание 24VCC и 10 реле, однако на фотографиях вашего образца под крышкой установлены "
        "3 крупных реле Hongfa HFV16 12-H1TY-R (катушка 12 В DC, 70 A) и 5 микрореле класса 14VDC (итого 8 сменных реле). "
        "Кроме того, у эталона отсутствует защита от переполюсовки, в таблице пропущены 20 контактов (разъёмы A, F, P и RS232 K19/K20), "
        "а на схеме F3=30A стоит перед реле K3=20A. Пожалуйста, уточните в п. 2–3, какая именно конфигурация является целевой для вашего трактора.",
        size=8.3, color=RGB_DARK
    )
    set_col_widths(ctbl, [18.0])

    # SECTION 1
    add_section_heading(doc, "1.", "Бизнес-контекст, цель и объёмы", "ОБЩЕЕ")
    add_qa_table(doc, [
        ("1.1 Цель разработки", "Готовый модуль HYTOP",
         opts_line([("replace", "Импортозамещение 1:1"), ("upgrade", "Аналог с модификациями"), ("new", "Новый блок с нуля")], a.get("q1_goal", []), blank)
         + (f"\nКомментарий: {val('q1_goal_note', '...')}" if (not blank and a.get("q1_goal_note")) else "")),
        ("1.2 Класс / тип трактора", "Универсальный для спецтехники",
         f"Мощность (л.с.), тип (с/х, коммунальный, лесной, гусеничный): {val('q1_tractor_class')}"),
        ("1.3 Потребность (тираж)", "—",
         f"Опытных образцов / серия (шт/год): {val('q1_volume', 'напр. 3–5 оп. + 200 шт/год')}"),
        ("1.4 Желаемые сроки", "—",
         f"Первый прототип / старт серии: {val('q1_deadline', 'напр. прототип через __ мес.')}"),
        ("1.5 Целевая цена серии", "—",
         f"Ориентир закупочной цены или макс. BOM: {val('q1_target_price', '________________ / уточнить')}"),
    ])

    # SECTION 2
    add_section_heading(doc, "2.", "Совместимость с эталоном eCore-HPC и образцом", "P0 · КРИТИЧНО")
    add_qa_table(doc, [
        ("2.1 Совместимость по жгутам и корпусу",
         "272 × 186.6 (197 по ушам) × 68.3 мм; крепление трапецией 120/180×240 мм; разъёмы TE (A–P)",
         opts_line([
             ("pin2pin", "Строго pin-to-pin (вставить в готовый жгут)"),
             ("mech_only", "Только посадочные места, жгут новый"),
             ("free", "Полностью новый корпус и разъёмы")
         ], a.get("q2_compat", ""), blank)),
        ("2.2 Расхождение образца (12V, 8 реле) vs PDF (24V, 10 реле)",
         "PDF: 24VCC, 10 реле, 22 пред.\nФото 0010637A0310: 12V реле, 8 шт.",
         opts_line([
             ("like_photo", "Ориентир — образец на фото (12В)"),
             ("like_pdf", "Ориентир — PDF мануал (24В)"),
             ("custom", "Своя конфигурация (см. п. 3–5)")
         ], a.get("q2_sample_12v", ""), blank)),
        ("2.3 Доступ к образцу", "Серийный № 0010637A0310",
         opts_line([
             ("yes_open", "Да, можно передать и открыть крышку"),
             ("yes_no_open", "Можно передать без вскрытия"),
             ("photo_only", "Доступны только фото")
         ], a.get("q2_can_open_sample", ""), blank)),
        ("2.4 Исходные материалы у заказчика", "Сейчас: PDF 11 стр. + 2 фото",
         opts_line([
             ("wiring", "Электросхема трактора"),
             ("loads", "Ведомость нагрузок"),
             ("dbc", "CAN DBC двигателя / приборки"),
             ("algo", "Описание алгоритмов"),
             ("sdk", "SDK / исходники от HYTOP"),
             ("none", "Пока ничего нет")
         ], a.get("q2_existing_docs", []), blank)),
    ])

    # SECTION 3
    add_section_heading(doc, "3.", "Бортовая сеть и электрические защиты трактора", "P0 · КРИТИЧНО")
    add_qa_table(doc, [
        ("3.1 Номинальное напряжение бортсети", "9–36 В (E3 подписана 24VCC)",
         opts_line([
             ("12v", "12 В DC"),
             ("24v", "24 В DC"),
             ("12_start24", "12 В сеть + стартер 24 В (перекл. АКБ!)"),
             ("dual", "Универсал 12/24 В (один блок)")
         ], a.get("q3_voltage", ""), blank)),
        ("3.2 Общий рабочий / пиковый ток блока", "Клемма M8=250A, общий пред. FU=50A, сумма ветвей=277A",
         f"Макс. одновременный ток (А): {val('q3_total_current', '☐ ≤50A  ☐ 80–120A  ☐ 150–200A  ☐ >200A (указать: ___ A)')}"),
        ("3.3 Обязательные защиты питания", "В эталоне НЕТ защиты от переполюсовки!",
         opts_line([
             ("rpp", "От переполюсовки АКБ"),
             ("load_dump", "От сброса нагрузки (Load Dump)"),
             ("cold_crank", "Работа при просадке холодного пуска (до 6–8 В)"),
             ("jump_24v", "Выдержать «прикуривание» 24 В на 12 В борту"),
             ("weld", "Стойкость к помехам / индуктивным выбросам")
         ], a.get("q3_protections", []), blank)),
        ("3.4 Зажигание (KL15) и After-Run", "F4 → K1A; самоудержание K1B (20A) для записи FRAM",
         opts_line([
             ("yes_std", "Да, удержание 1–5 с (сохранить ошибки/моточасы)"),
             ("yes_long", "Да, долгое (охлаждение / дожиг / AdBlue / ECU)"),
             ("no", "Не нужно, отключение сразу по ключу")
         ], a.get("q3_afterrun", ""), blank)),
    ])

    # SECTION 4
    add_section_heading(doc, "4.", "Какими подсистемами трактора управляет блок?", "ФУНКЦИИ")
    add_qa_table(doc, [
        ("4.1 Контуры управления", "Универсальный PDM + ECU",
         opts_line([
             ("engine", "Двигатель (питание ЭБУ, стартер, свечи/ЭФУ, глушение)"),
             ("lights", "Свет и оптика (фары LED/галоген, повороты, маячок, стоп)"),
             ("trailer", "Розетка прицепа (7/13-pin, контроль ламп)"),
             ("transmission", "Трансмиссия (ПВМ/4WD, блок. дифф., реверс, делитель)"),
             ("pto", "ВОМ / PTO (перед/зад, плавный пуск, 540/1000)"),
             ("hydraulics", "Гидравлика и навеска (EHR, секции распределителя)"),
             ("cab_hvac", "Кабина (печка, кондиционер, дворники, обогревы, сигнал)"),
             ("safety", "Безопасность (датчик сиденья, нейтраль, E-Stop, пневмо)")
         ], a.get("q4_subsystems", []), blank)),
        ("4.2 Пропорциональные клапаны (PWMI)", "8 каналов, 0.1–1.0 А (ток)",
         f"Тип катушек (12/24В), макс. ток (1А / 2А / 3А), частота ШИМ/дизера: {val('q4_pwmi_load', '_________________________')}"),
        ("4.3 Реверсивные приводы (H-мосты)", "4 полных H-моста (до 3.6–4 А)",
         f"Что крутим (заслонки, актуаторы, замки, задвижки) и пусковой ток: {val('q4_hbr_load', '_________________________')}"),
    ])

    # SECTION 5
    add_section_heading(doc, "5.", "Силовая коммутация и модификации каналов I/O", "P0 · ЖЕЛЕЗО")
    add_qa_table(doc, [
        ("5.1 Технология коммутации", "10 сменных реле + 22 плавких предохранителя + 47 п/п ключей",
         opts_line([
             ("classic", "Классика (реле + плавкие пред. — дешёвый ремонт в поле)"),
             ("hybrid", "Гибрид (реле ≥30A + умные ключи eFuse)"),
             ("solid", "Полный Smart PDM (без мех. реле, сброс с приборки)")
         ], a.get("q5_topology", ""), blank)),
        ("5.2 Изменения по каналам vs эталон",
         "DI: 12 (C2/C7/C9 только High) · PI: 1 (0–1кГц) · AI: 10 (12 бит: 0–5В / 4–20мА / 0–30кОм) · IO±: 4 · DOH 4A: 27 · PWMI: 8 · H-br: 4",
         f"Что добавить / убрать / усилить по току (напр. выходы 10–15А на фары/печку, больше AI, датчики PT1000/NTC):\n{val('q5_io_changes', '_______________________________________________________')}"),
        ("5.3 Опорное питание датчиков (C11)", "1 выход 5 В или 10 В, Imax = 3 A",
         opts_line([
             ("5v", "Только 5 В (напр. 0.5–1 А)"),
             ("10v", "Только 10 В"),
             ("both", "Два раздельных: 5 В + 10 В / перекл."),
             ("3a", "Нужно именно 3 А")
         ], a.get("q5_vref", ""), blank)),
        ("5.4 Сухое изолированное реле (K8)", "1 реле 40А (пред. 10А), контакты и катушка изолированы",
         opts_line([("keep", "Оставить 1 шт."), ("more", "Нужно 2+ шт."), ("drop", "Не нужно")], a.get("q5_dry_relay", ""), blank)),
        ("5.5 Разделение реле K4 и K5", "На схеме стр. 8 катушки K4 и K5 запараллелены на 1 выход МК",
         opts_line([("indep", "Сделать строго независимыми (рекомендуем)"), ("shared", "Допустимо вместе")], a.get("q5_k4k5", ""), blank)),
    ])

    # SECTION 6
    add_section_heading(doc, "6.", "Интерфейсы связи, протоколы и диагностика", "СВЯЗЬ")
    add_qa_table(doc, [
        ("6.1 Шины и протоколы", "2× CAN 2.0B (250 kbps) + 1× RS232",
         opts_line([
             ("can_j1939", "CAN 2.0B / SAE J1939 (двиг./КПП)"),
             ("isobus", "ISOBUS (ISO 11783 — прицепн. оруд.)"),
             ("canopen", "CANopen"),
             ("can_fd", "CAN-FD"),
             ("rs485", "RS485 (Modbus)"),
             ("rs232", "RS232"),
             ("lin", "LIN"),
             ("eth", "Ethernet / DoIP")
         ], a.get("q6_buses", []), blank)),
        ("6.2 Встроенный CAN-хаб с питанием", "CAN1 разведён на 4 разъёма (D, A, F, P) + питание 5А + GND",
         opts_line([("yes", "Да, очень удобно (оставить)"), ("no", "Не нужен, достаточно 1 порта на шину")], a.get("q6_can_hub", ""), blank)),
        ("6.3 Сервисная диагностика", "Через CAN или RS232",
         opts_line([
             ("can_tool", "Через CAN-разъём (ноутбук / сканер)"),
             ("usb", "USB-C на корпусе"),
             ("ble", "Bluetooth / Wi-Fi (приложение)"),
             ("4g", "Телематика / 4G / GPS")
         ], a.get("q6_diag_iface", ""), blank)),
    ])

    # SECTION 7
    add_section_heading(doc, "7.", "Условия эксплуатации, корпус и сертификация", "P0 · МЕХАНИКА")
    add_qa_table(doc, [
        ("7.1 Место установки на тракторе", "Не рекомендуется влажная среда (стр. 10)",
         opts_line([
             ("cab", "Внутри кабины (сухо, под сиденьем/панелью)"),
             ("hood", "Под капотом / рядом с двигателем"),
             ("frame", "Снаружи на раме / крыле (грязь, мойка)")
         ], a.get("q7_mount_zone", ""), blank)),
        ("7.2 Требуемый класс защиты IP", "IP54 (негерметичные TE, наклон 5–15°)",
         opts_line([("ip54", "IP54 (достаточно)"), ("ip65", "IP65"), ("ip67", "IP67 (мойка Кёрхером, Deutsch/AMPSEAL)")], a.get("q7_ip", ""), blank)),
        ("7.3 Температурный диапазон", "Работа: –30…+70 °C; хранение: –35…+80 °C",
         opts_line([("t70", "–30…+70 °C"), ("t85", "–40…+85 °C (рекомендуем)"), ("t105", "–40…+105 °C (под капот)")], a.get("q7_temp", ""), blank)),
        ("7.4 Прозрачная сервисная крышка", "Поликарбонат, винт, 6 зап. пред. + пинцет",
         opts_line([("yes", "Да, нужна с быстрым доступом"), ("no", "Нет, глухой герметичный корпус")], a.get("q7_lid", ""), blank)),
        ("7.5 Нормативы и сертификация", "GB/T (ISO 7637-2/3, ISO 10605, IEC 60068)",
         opts_line([
             ("tr_ts_031", "ТР ТС 031/2012 (с/х тракторы)"),
             ("emc_iso14982", "ЭМС ISO 14982 / ЕЭК ООН №10"),
             ("agpl", "Функц. безопасность ISO 25119 (AgPL)"),
             ("internal", "Только внутренние испытания")
         ], a.get("q7_certs", []), blank)),
    ])

    # SECTION 8
    add_section_heading(doc, "8.", "Программное обеспечение, права и модификации", "ПО И КД")
    add_qa_table(doc, [
        ("8.1 Кто пишет логику трактора?", "В PDF среда не указана (у HYTOP часто CODESYS)",
         opts_line([
             ("we_c", "Наша команда «под ключ» (C / FreeRTOS)"),
             ("cust_codesys", "Заказчик сам в CODESYS (IEC 61131-3)"),
             ("pc_cfg", "Утилита-конфигуратор (без программирования)")
         ], a.get("q8_sw_owner", ""), blank)),
        ("8.2 Обновление ПО и журнал ошибок", "1MB Flash · 256KB RAM · 8KB FRAM · цикл <20 мс",
         opts_line([
             ("can_boot", "CAN-загрузчик (UDS / J1939) в сервисе"),
             ("dtc_fram", "Хранение кодов ошибок и моточасов в FRAM"),
             ("pc_diag", "Нужна наша программа диагностики для ПК")
         ], a.get("q8_bootloader", ""), blank)),
        ("8.3 Передача прав и формат поставки", "—",
         opts_line([
             ("serial_supply", "Поставка готовых блоков от нас"),
             ("kd_transfer", "Передача КД / Gerber / исходников заказчику"),
             ("mixed", "НИОКР + мелкая серия")
         ], a.get("q8_ip_rights", ""), blank)),
        ("8.4 Главный вопрос: какие именно модификации нужны?", "Свободный ответ заказчика",
         val("q8_modifications_free", "Опишите 3–5 главных изменений по сравнению с eCore-HPC:\n1.\n2.\n3.")),
    ])

    # Page break for Appendix A: Quick Load & Signal Table + Express 10 questions
    doc.add_page_break()

    add_section_heading(doc, "Приложение А.", "Шаблон ведомости нагрузок и сигналов трактора", "ДЛЯ ГЛ. ЭЛЕКТРИКА")
    pa = doc.add_paragraph()
    pa.paragraph_format.space_before = Pt(2); pa.paragraph_format.space_after = Pt(6)
    add_run(pa, "Заполните (или приложите существующую электросхему / Excel). Первые строки приведены как пример для трактора — правьте под вашу машину.", size=8.3, italic=True, color=RGB_MUTED)

    sample_rows = [
        ("1", "Питание ЭБУ двигателя", "Реле / KL30", "15 / 25 А", "K3 (C8)", "Упр. по минусу (C1), проверить ток"),
        ("2", "Ближний / дальний свет", "DOH / Реле", "8 / 12 А", "—", "Галоген или LED? Контроль обрыва?"),
        ("3", "Рабочие фары перед + зад (LED)", "DOH / eFuse", "4 × 4 А", "—", "Указать кол-во групп"),
        ("4", "Вентилятор отопителя + кондиционер", "Реле 40А", "25–30 А", "K2 / K6", "Высокий пусковой ток!"),
        ("5", "Клапан плавного пуска ВОМ (PTO)", "PWMI (ток)", "0.2–1.5 А", "G1..G4", "Указать частоту ШИМ / R катушки"),
        ("6", "Подключение ПВМ (4WD) / блок. дифф.", "DOH 4A", "2 × 2.5 А", "—", "Автоотключение по скорости/тормозу?"),
        ("7", "Секции гидрораспределителя / EHR", "PWMI / H-br", "___ А", "—", "Кол-во секций и тип (on/off или проп.)"),
        ("8", "Стеклоочиститель / омыватель", "Реле / DOH", "6–10 А", "—", "Нужен ли датчик парковки?"),
        ("9", "Датчик уровня топлива (ДУТ)", "AI (AIR)", "0–300 Ом", "B7 / C6", "Или 4–20мА / 0–5В / RS485?"),
        ("10", "Датчик скорости / оборотов ВОМ", "PI (частота)", "0–1 кГц", "C4", "Холл / индуктивный / NPN / PNP?"),
        ("11", "Датчик сиденья / нейтраль / ручник", "DI (H/L)", "дискр.", "B1..B4", "Замыкание на + или на массу?"),
        ("12", "", "", "", "", ""),
        ("13", "", "", "", "", ""),
        ("14", "", "", "", "", ""),
        ("15", "", "", "", "", ""),
    ]
    stbl = doc.add_table(rows=1 + len(sample_rows), cols=6)
    stbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(stbl, C_BORDER, "4")
    sh = stbl.rows[0]; repeat_header_row(sh)
    for i, t in enumerate(["№", "Потребитель / Датчик", "Тип канала", "Ном. / пик. ток", "Пин эталона", "Примечание / логика"]):
        c = sh.cells[i]; set_cell_bg(c, C_DARK); set_cell_margins(c, 65, 65, 80, 80)
        p = c.paragraphs[0]; p.paragraph_format.space_after = Pt(0)
        add_run(p, t, size=8.0, bold=True, color=RGB_WHITE)
    for ri, rvals in enumerate(sample_rows):
        row = stbl.rows[ri + 1]; prevent_row_split(row)
        bg = C_BG_ALT if ri % 2 == 1 else "FFFFFF"
        for i, v in enumerate(rvals):
            c = row.cells[i]; set_cell_bg(c, bg); set_cell_margins(c, 65, 65, 80, 80)
            p = c.paragraphs[0]; p.paragraph_format.space_after = Pt(0)
            add_run(p, v, size=8.0, color=RGB_DARK if ri < 11 else RGB_MUTED)
    set_col_widths(stbl, [0.9, 5.2, 2.3, 2.5, 2.0, 5.1])

    # Sign-off / Next steps box
    sp2 = doc.add_paragraph(); sp2.paragraph_format.space_before = Pt(12); sp2.paragraph_format.space_after = Pt(4)
    ntbl = doc.add_table(rows=1, cols=1)
    ntbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    nc = ntbl.rows[0].cells[0]
    set_cell_bg(nc, C_TEAL_L)
    set_cell_left_border(nc, C_TEAL, "20")
    set_cell_margins(nc, 100, 100, 150, 150)
    np = nc.paragraphs[0]; np.paragraph_format.space_after = Pt(0); np.paragraph_format.line_spacing = 1.25
    add_run(np, "Что произойдёт после получения заполненного брифа:\n", size=9.2, bold=True, color=RGB_TEAL)
    add_run(
        np,
        "1. Зафиксируем финальную таблицу каналов (SSOT) и устраним риски эталона (переполюсовка, 12/24В, координация защит).\n"
        "2. Подготовим 2 варианта архитектуры (например, «Классика реле+пред.» vs «Гибрид / Smart PDM») с оценкой себестоимости BOM.\n"
        "3. Согласуем техническое задание (ТЗ), сроки прототипа, план испытаний и бюджет НИОКР.",
        size=8.4, color=RGB_DARK
    )
    set_col_widths(ntbl, [18.0])

    # Signature line
    ps = doc.add_paragraph(); ps.paragraph_format.space_before = Pt(14)
    add_run(ps, "Заполнил (ФИО, должность): ______________________________________    Дата: «___» __________ 202__ г.", size=8.5, color=RGB_MUTED)

    doc.save(str(out_path))


def generate_markdown(brief: dict, out_path: Path) -> None:
    m = brief.get("meta", {})
    md = [
        f"# 06. Технический бриф заказчика (Трактор · PDM + ECU)",
        f"**Код:** `{m.get('doc_id','BRF-TR-001')}` · **Версия:** `{m.get('version','1.0')}` · **Референс:** `{m.get('reference','eCore-HPC 0921A01 / S/N 0010637A0310')}`",
        "",
        "> **📥 Готовый бланк для отправки заказчику в Word:** `docs/06_CUSTOMER_BRIEF_TRACTOR.docx` (доступен для скачивания на вкладке **«📋 Бриф заказчика»**).",
        "",
        "---",
        "",
        "## Экспресс-версия (10 вопросов для Telegram / первого звонка)",
        "Если заказчик не готов сразу заполнять Word-файл, отправьте это короткое сообщение:",
        "",
        "```text",
        "Добрый день! Изучили мануал Controller-0921A01 (eCore-HPC) и фото вашего образца (S/N 0010637A0310).",
        "Сразу заметили важный нюанс: в PDF указано 24В и 10 реле, а на фото внутри стоят реле 12В (HFV16 12-H1TY-R) и 8 шт. (плюс у эталона нет защиты от переполюсовки).",
        "",
        "Чтобы предложить архитектуру и оценить бюджет/сроки разработки под ваш трактор, уточните, пожалуйста, 10 моментов:",
        "1. Что за трактор (класс мощности, с/х / коммунальный / другой) и какой план по тиражу (опытные + шт/год)?",
        "2. Нужна ли 100% совместимость pin-to-pin под готовый жгут и габарит 272×197×68 мм — или корпус/разъёмы можно делать свои?",
        "3. Бортсеть: 12 В, 24 В, 12 В + стартер 24 В, или нужен универсал 12/24 В?",
        "4. Где будет стоять блок: в сухой кабине (хватит IP54) или под капотом / снаружи на раме (нужен IP67 и герметичные разъёмы)?",
        "5. Какие главные модификации нужны относительно eCore-HPC (усилить/добавить/убрать каналы, другие токи, новые функции)?",
        "6. Коммутация: оставить сменные реле + предохранители (простой ремонт в поле) или перейти на гибрид / умные электронные ключи (eFuse без предохранителей)?",
        "7. Какие шины связи нужны: CAN J1939, ISOBUS (ISO 11783), CANopen, CAN-FD, RS485, RS232, Bluetooth/USB для сервиса?",
        "8. Кто будет писать логику управления трактором: мы «под ключ» (C/FreeRTOS) или ваши инженеры (например, CODESYS)?",
        "9. Какие материалы уже есть: электросхема трактора, список нагрузок, CAN DBC двигателя/приборки? Можно ли вскрыть крышку образца?",
        "10. Ориентиры по сроку первого прототипа, целевой цене в серии и нужна ли сертификация (ТР ТС 031/2012, ЭМС)?",
        "```",
        "",
        "---",
        "",
        "## Полный инженерный бриф (8 разделов)",
        "Полная структурированная анкета с чекбоксами `☐`, столбцом сравнения с эталоном `eCore-HPC` и **Приложением А (шаблон ведомости нагрузок трактора)** сформирована в файле **`docs/06_CUSTOMER_BRIEF_TRACTOR.docx`** и доступна для интерактивного заполнения во время звонка на вкладке **«📋 Бриф заказчика»** в `eCore-HPC Studio`.",
        "",
        "### 6 критических P0-вопросов (без них нельзя точно посчитать цену и схему):",
        "1. **Pin-to-pin совпадение** со жгутом eCore-HPC или новый корпус/разъёмы.",
        "2. **12 В / 24 В / 12+24В пуск / универсал** (и почему на фото `0010637A0310` стоят 12В реле).",
        "3. **Суммарный ток блока** (`≤50A` как `FU-50A` или `100–200A`).",
        "4. **Место установки и IP** (`IP54` в кабину vs `IP67` под мойку/капот).",
        "5. **Реле + предохранители** vs **гибрид / Smart eFuse**.",
        "6. **Конкретный список модификаций** + наличие электросхемы / ведомости нагрузок трактора.",
        ""
    ]
    out_path.write_text("\n".join(md), encoding="utf-8")


def main() -> int:
    brief = json.loads(BRIEF_JSON.read_text(encoding="utf-8"))
    blank_mode = "--blank" in sys.argv
    out_docx = OUT_DOCX
    if "--out" in sys.argv:
        idx = sys.argv.index("--out")
        out_docx = Path(sys.argv[idx + 1])
    generate_docx(brief, out_docx, blank=blank_mode)
    generate_markdown(brief, OUT_MD)
    print(f"Generated {out_docx} ({out_docx.stat().st_size} bytes) and {OUT_MD}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
