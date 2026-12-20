"""
Extract official GATE CSE questions (as crisp cropped PNGs) and official
embedded answer keys ONLY from the user's uploaded PDFs in raw/papers/.

Supported papers with complete embedded official answer key tables:
  - CS2020.pdf   -> 2020       (65 Qs)
  - CS2018.pdf   -> 2018       (65 Qs)
  - CS2 2017.pdf -> 2017-cs2   (65 Qs)
  - CS2016.pdf   -> 2016-cs1   (65 Qs) & 2016-cs2 (65 Qs)
  - CS2014.pdf   -> 2014-set1  (65 Qs), 2014-set2 (65 Qs), 2014-set3 (65 Qs)
  - CS2012.pdf   -> 2012       (65 Qs, Code A)
"""

from __future__ import annotations

import json
import re
import shutil
from pathlib import Path
from typing import Any

import numpy as np
import pdfplumber
import pypdfium2 as pdfium
from PIL import Image

ROOT = Path.cwd()
PAPERS_DIR = ROOT / "raw" / "papers"
OUT_Q_DIR = ROOT / "public" / "questions"
OUT_DATA_DIR = ROOT / "public" / "data"
OUT_YEARS_DIR = OUT_DATA_DIR / "years"

RENDER_SCALE = 1.65  # ~980px wide for A4 pages — crisp math/code, fast loading
PAD_X = 12
PAD_TOP = 3
PAD_BOTTOM = 0


# ---------- Subject keyword auto-classifier (best-effort from PDF text) ----------

SUBJECT_RULES: list[tuple[str, list[str]]] = [
    ("Compiler Design", [
        r"\blexical\b", r"\blalr\b", r"\bslr\b", r"\bll\(1\)\b", r"\blr\(0\)\b", r"\blr\(1\)\b",
        r"\bparse tree\b", r"\bparser\b", r"\bthree[- ]address\b", r"\blive variable\b",
        r"\bsyntax[- ]directed\b", r"\bsdd\b", r"\bsdt\b", r"\bfollow\(", r"\bfirst\(",
        r"\bshift[- ]reduce\b", r"\bbasic block\b", r"\bactivation record\b", r"\bpeephole\b",
        r"\bregister allocation\b", r"\bstatic single assignment\b", r"\bcode optimization\b",
    ]),
    ("Theory of Computation", [
        r"\bdfa\b", r"\bnfa\b", r"\bfinite automat", r"\bturing machine\b", r"\bpushdown\b",
        r"\bcontext[- ]free\b", r"\bcfl\b", r"\bcfg\b", r"\bregular language\b", r"\bregular expression\b",
        r"\bpumping lemma\b", r"\bundecidable\b", r"\bdecidable\b", r"\bhalting\b", r"\brecursively enumerable\b",
        r"\bchomsky\b", r"\bmealy\b", r"\bmoore\b", r"\blanguage L\b", r"\balphabet\b", r"\bgrammar\b",
        r"\bproductions?\b", r"\bstring\b",
    ]),
    ("Operating Systems", [
        r"\bdeadlock\b", r"\bsemaphore\b", r"\bmutex\b", r"\bpage fault\b", r"\bpaging\b",
        r"\btlb\b", r"\bvirtual memory\b", r"\bpage table\b", r"\bpage replacement\b", r"\blru\b",
        r"\bround[- ]robin\b", r"\bsjf\b", r"\bsrtf\b", r"\bfcfs\b", r"\bcpu scheduling\b",
        r"\bprocess(?:es)?\b", r"\bthread\b", r"\bcontext switch\b", r"\bfile system\b", r"\binode\b",
        r"\bdisk scheduling\b", r"\bseek time\b", r"\bcritical section\b", r"\bbanker\b",
        r"\bworking set\b", r"\bthrashing\b", r"\bfork\(\)", r"\bsystem call\b",
    ]),
    ("DBMS", [
        r"\brelation(?:al)?\b", r"\bsql\b", r"\bselect\b.*\bfrom\b", r"\bfunctional dependenc",
        r"\bcandidate key\b", r"\bprimary key\b", r"\bforeign key\b", r"\bsuperkey\b",
        r"\bbcnf\b", r"\b3nf\b", r"\b2nf\b", r"\bnormal form\b", r"\bb\+\s*-?\s*tree\b",
        r"\bb-tree\b", r"\bserializab", r"\btransaction\b", r"\b2pl\b", r"\block[- ]based\b",
        r"\btuple relational\b", r"\bdatabase\b", r"\bschema\b", r"\bdecomposition\b",
        r"\blossless\b", r"\bnatural join\b", r"\brelational algebra\b", r"\bschedule\b",
    ]),
    ("Computer Networks", [
        r"\btcp\b", r"\budp\b", r"\bipv4\b", r"\bipv6\b", r"\bsubnet\b", r"\bcidr\b",
        r"\brouter\b", r"\brouting\b", r"\bospf\b", r"\bbgp\b", r"\bdns\b", r"\bhttp\b",
        r"\bsmtp\b", r"\bftp\b", r"\bcsma\b", r"\bethernet\b", r"\barp\b", r"\bicmp\b",
        r"\bgo[- ]back[- ]n\b", r"\bstop[- ]and[- ]wait\b", r"\bselective repeat\b",
        r"\bsliding window\b", r"\bcongestion\b", r"\bpropagation delay\b", r"\bbandwidth\b",
        r"\bpacket\b", r"\bdatagram\b", r"\bmac protocol\b", r"\b802\.11\b", r"\bdistance vector\b",
        r"\blink[- ]state\b", r"\bcrc\b", r"\bhamming distance\b", r"\bmtu\b", r"\bthroughput\b",
    ]),
    ("Computer Organization & Architecture", [
        r"\bcache\b", r"\bpipeline\b", r"\bpipelining\b", r"\binstruction\b", r"\bopcode\b",
        r"\baddressing mode\b", r"\bdirect[- ]mapped\b", r"\bset[- ]associative\b", r"\bwrite[- ]back\b",
        r"\bwrite[- ]through\b", r"\bhazard\b", r"\bdma\b", r"\binterrupt\b", r"\bcycle time\b",
        r"\bclock cycle\b", r"\bcpi\b", r"\bspeedup\b", r"\balu\b", r"\bregister\b",
        r"\bmicroinstruction\b", r"\bcontrol unit\b", r"\brisc\b", r"\bcpu\b", r"\bprocessor\b",
        r"\bmain memory\b", r"\bmiss rate\b", r"\bhit ratio\b", r"\bieee[- ]?754\b",
    ]),
    ("Digital Logic", [
        r"\bflip[- ]?flop\b", r"\bmultiplexer\b", r"\bmux\b", r"\bdecoder\b", r"\bencoder\b",
        r"\bk[- ]?map\b", r"\bkarnaugh\b", r"\bminterm\b", r"\bmaxterm\b", r"\bboolean\b",
        r"\bnand\b", r"\bnor\b", r"\bxor\b", r"\blogic gate\b", r"\bcounter\b", r"\bripple\b",
        r"\bhalf[- ]adder\b", r"\bfull[- ]adder\b", r"\b2.?s complement\b", r"\btwo.?s complement\b",
        r"\bcombinational\b", r"\bsequential circuit\b", r"\btruth table\b", r"\bsop\b", r"\bpos\b",
        r"\bsum of products\b", r"\bsigned\b", r"\bradix\b", r"\boctal\b", r"\bhexadecimal\b",
    ]),
    ("Algorithms", [
        r"\bdijkstra\b", r"\bbellman[- ]ford\b", r"\bfloyd[- ]warshall\b", r"\bkruskal\b",
        r"\bprim\b", r"\bminimum spanning tree\b", r"\bmst\b", r"\bquicksort\b", r"\bmergesort\b",
        r"\bheapsort\b", r"\bquick sort\b", r"\bmerge sort\b", r"\bbinary search\b",
        r"\bdynamic programming\b", r"\bgreedy\b", r"\bdivide and conquer\b", r"\brecurrence\b",
        r"\basymptotic\b", r"\btime complexity\b", r"\bworst[- ]case\b", r"\bbig[- ]o\b",
        r"\bnp[- ]complete\b", r"\bnp[- ]hard\b", r"\bpolynomial[- ]time\b", r"\bshortest path\b",
        r"\btopological\b", r"\bdfs\b", r"\bbfs\b", r"\bhuffman\b", r"\bknapsack\b", r"\bmaster theorem\b",
        r"\b\\Theta\b", r"\bΘ\(", r"\bΩ\(", r"\bO\(n",
    ]),
    ("Programming & Data Structures", [
        r"\b#include\b", r"\bprintf\b", r"\bvoid\b", r"\bint\s+main\b", r"\bstatic int\b",
        r"\bpointer\b", r"\bstruct\b", r"\bmalloc\b", r"\blinked list\b", r"\bbinary search tree\b",
        r"\bbst\b", r"\bavl\b", r"\bmin[- ]heap\b", r"\bmax[- ]heap\b", r"\bheap\b",
        r"\bstack\b", r"\bqueue\b", r"\bhash table\b", r"\bhashing\b", r"\bprobing\b",
        r"\bpreorder\b", r"\binorder\b", r"\bpostorder\b", r"\bbinary tree\b", r"\bc program\b",
        r"\bc function\b", r"\boutput of the following\b", r"\brecursive function\b", r"\barray\b",
    ]),
    ("Discrete Mathematics", [
        r"\bposet\b", r"\blattice\b", r"\bhasse\b", r"\bequivalence relation\b",
        r"\breflexive\b", r"\bsymmetric\b", r"\btransitive\b", r"\bantisymmetric\b",
        r"\bpropositional\b", r"\btautology\b", r"\bfirst[- ]order logic\b", r"\bquantifier\b",
        r"\bpredicate\b", r"\bgroup\b", r"\bring\b", r"\bplanar\b", r"\bchromatic\b",
        r"\bbipartite\b", r"\beulerian\b", r"\bhamiltonian\b", r"\bpigeonhole\b",
        r"\bgenerating function\b", r"\bbijection\b", r"\bsurjection\b", r"\binjection\b",
        r"\bsubsets?\b", r"\bcardinality\b", r"\bgraph\b", r"\bvertices\b", r"\bedges\b",
    ]),
    ("Engineering Mathematics", [
        r"\beigenvalue\b", r"\beigenvector\b", r"\bmatrix\b", r"\bdeterminant\b", r"\brank\b",
        r"\binvertible\b", r"\bprobability\b", r"\brandom variable\b", r"\bvariance\b",
        r"\bexpectation\b", r"\bexpected value\b", r"\bpoisson\b", r"\bbinomial\b",
        r"\bnormal distribution\b", r"\buniformly\b", r"\bconditional\b", r"\bbayes\b",
        r"\bderivative\b", r"\bintegral\b", r"\blimit\b", r"\bcontinuous\b", r"\bdifferentiable\b",
        r"\bmaxima\b", r"\bminima\b", r"\blim\b", r"\bvector\b", r"\blinearly independent\b",
        r"\bsystem of linear\b", r"\bdie\b", r"\bdice\b", r"\bcoin\b",
    ]),
]


def classify_subject(section: str, text: str) -> str:
    if section == "GA":
        return "General Aptitude"
    low = text.lower()
    best_subj = "Discrete Mathematics"
    best_score = 0
    for subj, patterns in SUBJECT_RULES:
        score = 0
        for pat in patterns:
            if re.search(pat, low):
                score += 1
        if score > best_score:
            best_score = score
            best_subj = subj
    return best_subj if best_score > 0 else "Algorithms"


# ---------- Answer key parsing ----------

def parse_key_value(raw_key: str) -> dict[str, Any]:
    s = raw_key.replace("\xa0", " ")
    s = re.sub(r"[\u2010\u2011\u2012\u2013\u2014\u2212]", "-", s)
    s = re.sub(r"\s+", " ", s).strip()
    if re.search(r"MTA|Marks\s+to\s+All", s, re.I):
        return {"kind": "MTA", "raw": s}
    if re.fullmatch(r"[A-D]", s, re.I):
        return {"kind": "MCQ", "answer": s.upper(), "raw": s.upper()}
    # MSQ or multi-key MCQ (e.g. "A;B" or "A, C" or "A or B")
    if re.fullmatch(r"[A-D](?:\s*(?:[,;/]|or)\s*[A-D])+", s, re.I):
        keys = sorted(set(re.findall(r"[A-D]", s.upper())))
        return {"kind": "MSQ_OR", "answer": keys, "raw": s}
    # NAT with OR alternatives: "13.3 to 13.3 OR 13.5 to 13.5"
    if re.search(r"\bOR\b", s, re.I):
        ranges = []
        for part in re.split(r"\bOR\b", s, flags=re.I):
            m = re.search(r"([+-]?\d+(?:\.\d+)?)\s*(?:to|:|–|-)\s*([+-]?\d+(?:\.\d+)?)", part, re.I)
            if m:
                lo, hi = float(m.group(1)), float(m.group(2))
                if lo > hi:
                    lo, hi = hi, lo
                ranges.append({"min": lo, "max": hi})
        if ranges:
            return {"kind": "NAT_OR", "ranges": ranges, "raw": s}
    # Standard NAT range: "0.021 to 0.024" or "11.0 : 11.0"
    m = re.match(r"([+-]?\d+(?:\.\d+)?)\s*(?:to|:|–|-)\s*([+-]?\d+(?:\.\d+)?)", s, re.I)
    if m:
        lo, hi = float(m.group(1)), float(m.group(2))
        if lo > hi:
            lo, hi = hi, lo
        if abs(lo - hi) < 1e-9:
            val: int | float = int(lo) if lo.is_integer() else lo
            return {"kind": "NAT", "answer": val, "raw": s}
        return {"kind": "NAT", "answer": {"min": lo, "max": hi}, "raw": s}
    if re.fullmatch(r"[+-]?\d+(?:\.\d+)?", s):
        lo = float(s)
        val = int(lo) if lo.is_integer() else lo
        return {"kind": "NAT", "answer": val, "raw": s}
    raise ValueError(f"Unrecognized key value: {raw_key!r}")


def parse_keys_pdfplumber_table(pdf: pdfplumber.PDF, page_indices: list[int], fmt: str) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for p_idx in page_indices:
        tables = pdf.pages[p_idx].extract_tables()
        for tbl in tables:
            for r in tbl:
                cells = [re.sub(r"\s+", " ", (c or "").replace("\xa0", " ")).strip() for c in r]
                if not any(cells):
                    continue
                if fmt == "2018_or_2016_or_2017":
                    # [QNo, Type, Section, Key, Marks]
                    if len(cells) >= 5 and re.fullmatch(r"\d+", cells[0]) and cells[1].upper() in {"MCQ", "NAT", "MSQ"}:
                        qno = int(cells[0])
                        qtype = cells[1].upper()
                        sec = "GA" if cells[2].upper().startswith("GA") else "CS"
                        key_str = cells[3]
                        marks = int(cells[4])
                        rows.append({"qno": qno, "section": sec, "type": qtype, "marks": marks, "key": parse_key_value(key_str)})
                elif fmt == "2014":
                    # [Section, QNo, Key, Marks]
                    if len(cells) >= 4 and cells[0].upper() in {"GA", "CS"} and re.fullmatch(r"\d+", cells[1]):
                        sec = cells[0].upper()
                        qno = int(cells[1])
                        key_str = cells[2]
                        marks = int(cells[3]) if re.fullmatch(r"[12]", cells[3]) else (1 if (sec == "GA" and qno <= 5) or (sec == "CS" and qno <= 25) else 2)
                        parsed = parse_key_value(key_str)
                        qtype = "NAT" if parsed["kind"] in {"NAT", "NAT_OR"} else "MCQ"
                        rows.append({"qno": qno, "section": sec, "type": qtype, "marks": marks, "key": parsed})
                elif fmt == "2012":
                    # Text table fallback used instead
                    pass
    return rows


def parse_keys_2020(pdf_path: Path) -> list[dict[str, Any]]:
    doc = pdfium.PdfDocument(str(pdf_path))
    text = doc[16].get_textpage().get_text_range() + "\n" + doc[17].get_textpage().get_text_range()
    doc.close()
    text = text.replace("\r\n", "\n")
    # Rejoin Q21 wrapped line: "21 6 NAT CS 13.3 to 13.3 OR 13.5 to\n13.5 1"
    text = re.sub(r"13\.3\s+to\s+13\.3\s+OR\s+13\.5\s+to\s*\n\s*13\.5\s+1", "21 6 NAT CS 13.3 to 13.3 OR 13.5 to 13.5 1", text)
    # Also handle pdfplumber line layout where "21 6 NAT CS 1" sits between "13.3 to 13.3 OR 13.5 to" and "13.5"
    rows: list[dict[str, Any]] = []
    seen = set()
    for ln in text.splitlines():
        ln = re.sub(r"\s+", " ", ln).strip()
        m = re.match(r"^(\d+)\s+\d+\s+(MCQ|NAT|MSQ)\s+(GA|CS)\s+(.+?)\s+([12])$", ln, re.I)
        if m:
            qno, qtype, sec, key_str, marks = int(m.group(1)), m.group(2).upper(), m.group(3).upper(), m.group(4).strip(), int(m.group(5))
            k = (sec, qno)
            if k not in seen:
                seen.add(k)
                rows.append({"qno": qno, "section": sec, "type": qtype, "marks": marks, "key": parse_key_value(key_str)})
    # Ensure CS Q21 is present
    if ("CS", 21) not in seen:
        rows.append({
            "qno": 21,
            "section": "CS",
            "type": "NAT",
            "marks": 1,
            "key": parse_key_value("13.3 to 13.3 OR 13.5 to 13.5"),
        })
    rows.sort(key=lambda r: (0 if r["section"] == "GA" else 1, r["qno"]))
    return rows


def parse_keys_2012(pdf_path: Path) -> list[dict[str, Any]]:
    doc = pdfium.PdfDocument(str(pdf_path))
    txt = doc[17].get_textpage().get_text_range() + "\n" + doc[18].get_textpage().get_text_range()
    doc.close()
    rows: list[dict[str, Any]] = []
    seen = set()
    for ln in txt.replace("\r\n", "\n").splitlines():
        ln = ln.replace("\xa0", " ").strip()
        m = re.match(r"^(?:CS|GA)\s+(\d+)\s*([A-D]|Marks\s+to\s+All)\b", ln, re.I)
        if m:
            qno = int(m.group(1))
            if qno in seen:
                continue
            seen.add(qno)
            sec = "GA" if qno >= 56 else "CS"
            marks = 1 if (qno <= 25 or (56 <= qno <= 60)) else 2
            rows.append({"qno": qno, "section": sec, "type": "MCQ", "marks": marks, "key": parse_key_value(m.group(2))})
    rows.sort(key=lambda r: r["qno"])
    return rows


# ---------- Marker finding & cropping ----------

def find_lines_on_page(page: pdfplumber.page.Page, y_tol: float = 3.5) -> list[tuple[float, float, str]]:
    """Return list of (top_rel, x0_rel, text) sorted top-to-bottom."""
    bbox_x0, bbox_y0 = page.bbox[0], page.bbox[1]
    words = page.extract_words(keep_blank_chars=False, use_text_flow=False)
    lines: list[list[dict[str, Any]]] = []
    for w in sorted(words, key=lambda item: (item["top"], item["x0"])):
        placed = False
        for line in lines:
            if abs(line[0]["top"] - w["top"]) <= y_tol:
                line.append(w)
                placed = True
                break
        if not placed:
            lines.append([w])
    out: list[tuple[float, float, str]] = []
    for line in lines:
        line.sort(key=lambda item: item["x0"])
        txt = " ".join(w["text"] for w in line)
        out.append((line[0]["top"] - bbox_y0, line[0]["x0"] - bbox_x0, txt))
    return out


def find_markers_in_range(
    pdf: pdfplumber.PDF,
    page_range: list[int],
    mode: str,
    x_max_ratio: float = 0.28,
) -> list[dict[str, Any]]:
    """Locate (page_idx, y_rel, qno, raw_line) for every question start."""
    markers: list[dict[str, Any]] = []
    for p_idx in page_range:
        page = pdf.pages[p_idx]
        page_w = page.width
        page_h = page.height
        lines = find_lines_on_page(page)
        for y_rel, x_rel, txt in lines:
            if y_rel < 12 or y_rel > page_h - 24:
                continue
            if x_rel > page_w * x_max_ratio:
                continue
            qno: int | None = None
            if mode == "qdot":
                # Match "Q.1", "Q.23" (NOT "Q. 1 - Q. 5 carry one mark each")
                m = re.match(r"^Q\.(\d{1,2})\b", txt.strip())
                if m and not re.search(r"carry\s+(one|two)\s+mark", txt, re.I):
                    qno = int(m.group(1))
            elif mode == "qno_dot":
                # CS2020: "Q.No. 1" (skip "Q.No. 1 - Q.No. 5" if any)
                m = re.match(r"^Q\.?\s*No\.?\s*(\d{1,2})\b", txt.strip(), re.I)
                if m and not re.search(r"carry\s+(one|two)\s+mark", txt, re.I):
                    qno = int(m.group(1))
            elif mode == "question_number":
                # CS2 2017: "Question Number : 12 Correct : 1" (handle kerning like "Nu m b e r")
                compact = re.sub(r"\s+", "", txt)
                m = re.match(r"^QuestionNumber:(\d{1,2})(?=Correct|\D|$)", compact, re.I)
                if m:
                    qno = int(m.group(1))
            if qno is not None:
                markers.append({
                    "page_idx": p_idx,
                    "y_rel": y_rel,
                    "page_h": page_h,
                    "page_w": page_w,
                    "qno": qno,
                    "line": txt,
                })
    return markers


def detect_content_bounds(img: Image.Image, bg_threshold: int = 248) -> tuple[int, int]:
    """Trim pure-white top/bottom margins inside a crop."""
    arr = np.array(img.convert("L"))
    non_white_rows = np.where(arr.min(axis=1) < bg_threshold)[0]
    if len(non_white_rows) == 0:
        return 0, img.height
    return int(non_white_rows[0]), int(non_white_rows[-1]) + 1


def crop_strip(
    rendered_page: Image.Image,
    y0_pt: float,
    y1_pt: float,
    page_h_pt: float,
    scale: float,
    clip_header_pt: float = 0.0,
    clip_footer_pt: float = 0.0,
) -> Image.Image | None:
    y0 = max(clip_header_pt, y0_pt)
    y1 = min(page_h_pt - clip_footer_pt, y1_pt)
    if y1 - y0 < 12:
        return None
    py0 = max(0, int(y0 * scale) - PAD_TOP)
    py1 = min(rendered_page.height, int(y1 * scale) + PAD_BOTTOM)
    if py1 <= py0:
        return None
    strip = rendered_page.crop((0, py0, rendered_page.width, py1))
    top_i, bot_i = detect_content_bounds(strip)
    if bot_i - top_i < 10:
        return None
    return strip.crop((0, max(0, top_i - 4), strip.width, min(strip.height, bot_i + 6)))


def stitch_vertical(strips: list[Image.Image]) -> Image.Image:
    if len(strips) == 1:
        img = strips[0]
    else:
        w = max(s.width for s in strips)
        gap = 8
        h = sum(s.height for s in strips) + gap * (len(strips) - 1)
        img = Image.new("RGB", (w, h), (255, 255, 255))
        y = 0
        for s in strips:
            img.paste(s, (0, y))
            y += s.height + gap
    # Add small white frame padding and trim excess left/right whitespace cleanly
    arr = np.array(img.convert("L"))
    non_white_cols = np.where(arr.min(axis=0) < 248)[0]
    if len(non_white_cols) > 0:
        x0 = max(0, int(non_white_cols[0]) - 20)
        x1 = min(img.width, int(non_white_cols[-1]) + 20)
        img = img.crop((x0, 0, x1, img.height))
    out = Image.new("RGB", (img.width + PAD_X * 2, img.height + 16), (255, 255, 255))
    out.paste(img, (PAD_X, 8))
    return out


def extract_text_between(
    pdf: pdfplumber.PDF,
    start_m: dict[str, Any],
    end_m: dict[str, Any] | None,
    last_page_idx: int,
) -> str:
    parts: list[str] = []
    s_pg = start_m["page_idx"]
    e_pg = end_m["page_idx"] if end_m else last_page_idx
    for p_idx in range(s_pg, e_pg + 1):
        lines = find_lines_on_page(pdf.pages[p_idx])
        lo = start_m["y_rel"] - 2 if p_idx == s_pg else 45
        hi = end_m["y_rel"] - 2 if (end_m and p_idx == e_pg) else pdf.pages[p_idx].height - 40
        for y_rel, _, txt in lines:
            if lo <= y_rel < hi:
                parts.append(txt)
    return " ".join(parts)


def crop_section_questions(
    pdf_path: Path,
    slug: str,
    page_range: list[int],
    markers: list[dict[str, Any]],
    header_pt: float,
    footer_pt: float,
    q_offset_id: int,
    section: str,
    key_map: dict[tuple[str, int], dict[str, Any]],
    year: int,
    paper_label: str,
    source_file: str,
    pdf: pdfplumber.PDF,
    doc: pdfium.PdfDocument,
    rendered_cache: dict[int, Image.Image],
    end_y_cap: float | None = None,
) -> tuple[list[dict[str, Any]], list[str]]:
    out_dir = OUT_Q_DIR / slug
    out_dir.mkdir(parents=True, exist_ok=True)
    last_page = page_range[-1]

    # Pre-render pages in this section
    for p_idx in page_range:
        if p_idx not in rendered_cache:
            bm = doc[p_idx].render(scale=RENDER_SCALE)
            rendered_cache[p_idx] = bm.to_pil().convert("RGB")

    # Determine end boundary for each marker
    questions: list[dict[str, Any]] = []
    warnings: list[str] = []
    for idx, m in enumerate(markers):
        next_m = markers[idx + 1] if idx + 1 < len(markers) else None
        qno = m["qno"]
        key_entry = key_map.get((section, qno))
        if not key_entry:
            warnings.append(f"{slug}: missing answer key for {section} Q.{qno}")
            continue

        # Build vertical crop strips
        strips: list[Image.Image] = []
        s_pg = m["page_idx"]
        e_pg = next_m["page_idx"] if next_m else last_page
        for p_idx in range(s_pg, e_pg + 1):
            page_h = pdf.pages[p_idx].height
            y0 = m["y_rel"] if p_idx == s_pg else header_pt
            y1 = next_m["y_rel"] - 5 if (next_m and p_idx == e_pg) else page_h - footer_pt
            if not next_m and p_idx == last_page and end_y_cap is not None:
                y1 = min(y1, end_y_cap)
            strip = crop_strip(
                rendered_cache[p_idx],
                y0,
                y1,
                page_h,
                RENDER_SCALE,
                clip_header_pt=header_pt if p_idx > s_pg else 0.0,
                clip_footer_pt=footer_pt if p_idx < e_pg else 0.0,
            )
            if strip is not None:
                strips.append(strip)

        if not strips:
            warnings.append(f"{slug}: empty crop for {section} Q.{qno}")
            continue

        img = stitch_vertical(strips)
        seq_num = q_offset_id + idx + 1
        img_name = f"q{seq_num:02d}.png"
        img_path = out_dir / img_name
        img.save(img_path, format="PNG", optimize=True)

        raw_text = extract_text_between(pdf, m, next_m, last_page)
        raw_text_clean = re.sub(r"\s+", " ", raw_text).strip()
        snippet = raw_text_clean[:220]
        subject = classify_subject(section, raw_text_clean)

        k = key_entry["key"]
        marks: int = key_entry["marks"]
        qtype: str = key_entry["type"]

        # Map key into app question schema
        mta = False
        nat_alternatives = None
        if k["kind"] == "MTA":
            mta = True
            if qtype == "NAT":
                answer: Any = 0
            elif qtype == "MSQ":
                options = ["A", "B", "C", "D"]
                answer = ["A"]
            else:
                options = ["A", "B", "C", "D"]
                answer = "A"
        elif k["kind"] == "MCQ":
            qtype = "MCQ"
            options = ["A", "B", "C", "D"]
            answer = k["answer"]
        elif k["kind"] == "MSQ_OR":
            qtype = "MSQ"
            options = ["A", "B", "C", "D"]
            answer = k["answer"]
        elif k["kind"] == "NAT":
            qtype = "NAT"
            answer = k["answer"]
        elif k["kind"] == "NAT_OR":
            qtype = "NAT"
            answer = k["ranges"][0]
            nat_alternatives = k["ranges"]
        else:
            warnings.append(f"{slug}: unhandled key kind {k} for {section} Q.{qno}")
            continue

        # Build concise official key explanation
        if mta:
            sol = f"Official answer key ({source_file}): **Marks to All (MTA)** — full {marks} mark(s) awarded regardless of response."
        elif k["kind"] == "NAT_OR":
            alt_str = " or ".join(f"`{r['min']}` to `{r['max']}`" for r in k["ranges"])
            sol = f"Official answer key ({source_file}): {alt_str}. No written step-by-step explanation is included in the uploaded PDF."
        else:
            sol = f"Official answer key ({source_file}): **`{k['raw']}`**. No written step-by-step explanation is included in the uploaded PDF."

        item: dict[str, Any] = {
            "id": f"{slug}-{section.lower()}-{qno:02d}",
            "year": year,
            "paperLabel": paper_label,
            "section": section,
            "questionNumber": qno,
            "subject": subject,
            "topic": f"{section} Q.{qno}" + (" (Auto-tagged)" if section == "CS" else ""),
            "marks": marks,
            "type": qtype,
            "source": f"Uploaded PDF: {source_file}",
            "question": f"**{paper_label} · {section} Q.{qno}** *(cropped directly from `{source_file}`)*",
            "questionImage": {
                "src": f"./questions/{slug}/{img_name}",
                "alt": f"{paper_label} {section} Question {qno}: {snippet[:140]}",
                "caption": f"{paper_label} — {section} Q.{qno} ({marks} mark{'s' if marks == 2 else ''}, {qtype})",
            },
            "answer": answer,
            "solution": sol,
        }
        if qtype in {"MCQ", "MSQ"}:
            item["options"] = options
        if mta:
            item["mta"] = True
        if nat_alternatives:
            item["natAlternatives"] = nat_alternatives
        if snippet:
            item["searchText"] = snippet

        questions.append(item)

    return questions, warnings


def dedupe_sequential_markers(markers: list[dict[str, Any]], expected_max: int) -> list[dict[str, Any]]:
    """Keep strictly ascending 1..expected_max markers (drops stray inline refs like 'Q.1')."""
    picked: list[dict[str, Any]] = []
    expected = 1
    for m in markers:
        if m["qno"] == expected:
            picked.append(m)
            expected += 1
            if expected > expected_max:
                break
        elif m["qno"] > expected and m["qno"] <= expected_max:
            # Check if expected appears soon; if not, accept jump? Prefer strict when possible
            # Look ahead 4 items for exact match
            found_later = any(x["qno"] == expected for x in markers[markers.index(m):markers.index(m) + 5])
            if not found_later:
                picked.append(m)
                expected = m["qno"] + 1
    return picked


def run_job(job: dict[str, Any]) -> tuple[dict[str, Any], int, list[str]]:
    pdf_path: Path = PAPERS_DIR / job["file"]
    slug: str = job["slug"]
    print(f"\n==> Extracting {slug} from {job['file']} ...")

    # Reset target folder cleanly
    qdir = OUT_Q_DIR / slug
    if qdir.exists():
        shutil.rmtree(qdir)
    qdir.mkdir(parents=True, exist_ok=True)

    with pdfplumber.open(str(pdf_path)) as pdf:
        key_rows = job["key_loader"](pdf_path, pdf)
        key_map = {(r["section"], r["qno"]): r for r in key_rows}
        print(f"    Keys parsed: {len(key_rows)}/65")

        doc = pdfium.PdfDocument(str(pdf_path))
        rendered_cache: dict[int, Image.Image] = {}
        all_qs: list[dict[str, Any]] = []
        all_warns: list[str] = []

        seq_offset = 0
        for sec_cfg in job["sections"]:
            sec = sec_cfg["section"]
            pages = sec_cfg["pages"]
            raw_markers = find_markers_in_range(pdf, pages, sec_cfg["mode"], sec_cfg.get("x_max_ratio", 0.28))
            if sec_cfg.get("qno_offset"):
                # CS2012 / CS2017 numbered continuously 1..65 -> remap qno in key lookup
                pass
            if sec_cfg.get("filter_fn"):
                raw_markers = [m for m in raw_markers if sec_cfg["filter_fn"](m)]
            if sec_cfg.get("expected_seq"):
                # Sequential dedupe starting at expected_start
                start_n, end_n = sec_cfg["expected_seq"]
                picked = []
                exp = start_n
                for idx_m, m in enumerate(raw_markers):
                    if m["qno"] == exp:
                        picked.append(m)
                        exp += 1
                        if exp > end_n:
                            break
                    elif exp < m["qno"] <= end_n:
                        if not any(x["qno"] == exp for x in raw_markers[idx_m:idx_m + 5]):
                            picked.append(m)
                            exp = m["qno"] + 1
                raw_markers = picked

            # Map continuous numbering for 2012 / 2017 CS2
            if sec_cfg.get("key_section_override"):
                # keep original qno, use key_map directly
                pass

            print(f"    Section {sec}: {len(raw_markers)} markers found (pages {pages[0]+1}-{pages[-1]+1})")
            missing_nums = []
            if sec_cfg.get("expected_seq"):
                start_n, end_n = sec_cfg["expected_seq"]
                found_set = {m["qno"] for m in raw_markers}
                missing_nums = [n for n in range(start_n, end_n + 1) if n not in found_set]
                if missing_nums:
                    all_warns.append(f"{slug} {sec}: missing markers for Q{missing_nums}")

            qs, warns = crop_section_questions(
                pdf_path=pdf_path,
                slug=slug,
                page_range=pages,
                markers=raw_markers,
                header_pt=sec_cfg.get("header_pt", 52.0),
                footer_pt=sec_cfg.get("footer_pt", 38.0),
                q_offset_id=seq_offset,
                section=sec,
                key_map=key_map,
                year=job["year"],
                paper_label=job["label"],
                source_file=job["file"],
                pdf=pdf,
                doc=doc,
                rendered_cache=rendered_cache,
                end_y_cap=sec_cfg.get("end_y_cap"),
            )
            all_qs.extend(qs)
            all_warns.extend(warns)
            seq_offset += len(raw_markers)

        doc.close()

    out_json = OUT_YEARS_DIR / f"{slug}.json"
    out_json.write_text(json.dumps(all_qs, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"    Saved {len(all_qs)} questions -> {out_json.relative_to(ROOT)}")
    if all_warns:
        print(f"    WARNINGS ({len(all_warns)}):")
        for w in all_warns[:10]:
            print(f"      - {w}")

    manifest_entry = {
        "year": job["year"],
        "id": slug,
        "file": f"./data/years/{slug}.json",
        "label": job["label"],
        "source": job["file"],
    }
    return manifest_entry, len(all_qs), all_warns


def build_jobs() -> list[dict[str, Any]]:
    return [
        {
            "slug": "2020",
            "year": 2020,
            "file": "CS2020.pdf",
            "label": "GATE 2020 CS",
            "key_loader": lambda path, pdf: parse_keys_2020(path),
            "sections": [
                {
                    "section": "GA",
                    "pages": [0, 1, 2],
                    "mode": "qno_dot",
                    "expected_seq": (1, 10),
                    "header_pt": 152.0,
                    "footer_pt": 36.0,
                    "filter_fn": lambda m: not (m["page_idx"] == 2 and m["y_rel"] > 500),
                    "end_y_cap": 556.0,
                },
                {
                    "section": "CS",
                    "pages": list(range(2, 16)),
                    "mode": "qno_dot",
                    "expected_seq": (1, 55),
                    "header_pt": 42.0,
                    "footer_pt": 36.0,
                    "filter_fn": lambda m: not (m["page_idx"] == 2 and m["y_rel"] < 570),
                },
            ],
        },
        {
            "slug": "2018",
            "year": 2018,
            "file": "CS2018.pdf",
            "label": "GATE 2018 CS",
            "key_loader": lambda path, pdf: parse_keys_pdfplumber_table(pdf, [23, 24, 25], "2018_or_2016_or_2017"),
            "sections": [
                {"section": "GA", "pages": [0, 1, 2], "mode": "qdot", "expected_seq": (1, 10), "header_pt": 52.0, "footer_pt": 46.0},
                {"section": "CS", "pages": list(range(3, 23)), "mode": "qdot", "expected_seq": (1, 55), "header_pt": 52.0, "footer_pt": 46.0},
            ],
        },
        {
            "slug": "2017-cs2",
            "year": 2017,
            "file": "CS2 2017.pdf",
            "label": "GATE 2017 CS-2",
            "key_loader": lambda path, pdf: parse_keys_pdfplumber_table(pdf, [25, 26], "2018_or_2016_or_2017"),
            "sections": [
                {"section": "CS", "pages": list(range(1, 22)), "mode": "question_number", "expected_seq": (1, 55), "header_pt": 30.0, "footer_pt": 30.0, "x_max_ratio": 0.25},
                {"section": "GA", "pages": list(range(22, 25)), "mode": "question_number", "expected_seq": (56, 65), "header_pt": 30.0, "footer_pt": 30.0, "x_max_ratio": 0.25},
            ],
        },
        {
            "slug": "2016-cs1",
            "year": 2016,
            "file": "CS2016.pdf",
            "label": "GATE 2016 CS-1",
            "key_loader": lambda path, pdf: parse_keys_pdfplumber_table(pdf, [20, 21], "2018_or_2016_or_2017"),
            "sections": [
                {"section": "GA", "pages": [0, 1, 2], "mode": "qdot", "expected_seq": (1, 10), "header_pt": 48.0, "footer_pt": 42.0},
                {"section": "CS", "pages": list(range(3, 20)), "mode": "qdot", "expected_seq": (1, 55), "header_pt": 60.0, "footer_pt": 44.0},
            ],
        },
        {
            "slug": "2016-cs2",
            "year": 2016,
            "file": "CS2016.pdf",
            "label": "GATE 2016 CS-2",
            "key_loader": lambda path, pdf: parse_keys_pdfplumber_table(pdf, [43, 44], "2018_or_2016_or_2017"),
            "sections": [
                {"section": "GA", "pages": [22, 23, 24], "mode": "qdot", "expected_seq": (1, 10), "header_pt": 48.0, "footer_pt": 42.0},
                {"section": "CS", "pages": list(range(25, 43)), "mode": "qdot", "expected_seq": (1, 55), "header_pt": 60.0, "footer_pt": 44.0},
            ],
        },
        {
            "slug": "2014-set1",
            "year": 2014,
            "file": "CS2014.pdf",
            "label": "GATE 2014 Set 1",
            "key_loader": lambda path, pdf: parse_keys_pdfplumber_table(pdf, [21], "2014"),
            "sections": [
                {"section": "GA", "pages": [5, 6], "mode": "qdot", "expected_seq": (1, 10), "header_pt": 52.0, "footer_pt": 46.0},
                {"section": "CS", "pages": list(range(7, 21)), "mode": "qdot", "expected_seq": (1, 55), "header_pt": 52.0, "footer_pt": 46.0},
            ],
        },
        {
            "slug": "2014-set2",
            "year": 2014,
            "file": "CS2014.pdf",
            "label": "GATE 2014 Set 2",
            "key_loader": lambda path, pdf: parse_keys_pdfplumber_table(pdf, [44], "2014"),
            "sections": [
                {"section": "GA", "pages": [27, 28], "mode": "qdot", "expected_seq": (1, 10), "header_pt": 52.0, "footer_pt": 46.0},
                {"section": "CS", "pages": list(range(29, 44)), "mode": "qdot", "expected_seq": (1, 55), "header_pt": 52.0, "footer_pt": 46.0},
            ],
        },
        {
            "slug": "2014-set3",
            "year": 2014,
            "file": "CS2014.pdf",
            "label": "GATE 2014 Set 3",
            "key_loader": lambda path, pdf: parse_keys_pdfplumber_table(pdf, [66], "2014"),
            "sections": [
                {"section": "GA", "pages": [50, 51], "mode": "qdot", "expected_seq": (1, 10), "header_pt": 52.0, "footer_pt": 46.0},
                {"section": "CS", "pages": list(range(52, 66)), "mode": "qdot", "expected_seq": (1, 55), "header_pt": 52.0, "footer_pt": 46.0},
            ],
        },
        {
            "slug": "2012",
            "year": 2012,
            "file": "CS2012.pdf",
            "label": "GATE 2012 CS (Code A)",
            "key_loader": lambda path, pdf: parse_keys_2012(path),
            "sections": [
                {"section": "CS", "pages": list(range(1, 15)), "mode": "qdot", "expected_seq": (1, 55), "header_pt": 74.0, "footer_pt": 46.0},
                {"section": "GA", "pages": [15, 16], "mode": "qdot", "expected_seq": (56, 65), "header_pt": 74.0, "footer_pt": 46.0},
            ],
        },
    ]


def locate_2014_section_pages() -> None:
    """Quick sanity print for 2014 Set 2 and Set 3 page numbers if needed."""
    pass


def main() -> None:
    # First double-check CS2014 Set 2 and Set 3 starting pages dynamically
    with pdfplumber.open(str(PAPERS_DIR / "CS2014.pdf")) as pdf:
        ga_starts = []
        for i in range(len(pdf.pages)):
            t = pdf.pages[i].extract_text() or ""
            if "General Aptitude" in t and re.search(r"Q\.1\b", t):
                ga_starts.append(i)
        print("CS2014 GA starts (0-idx):", ga_starts)

    jobs = build_jobs()
    manifest_years = []
    total_q = 0
    total_warns = 0

    for job in jobs:
        entry, count, warns = run_job(job)
        manifest_years.append(entry)
        total_q += count
        total_warns += len(warns)

    manifest = {
        "schemaVersion": 2,
        "title": "GATE CSE Uploaded PDF Archive",
        "note": "Extracted directly from the official question paper PDFs with embedded answer keys in raw/papers/. Papers without embedded keys are listed separately below.",
        "years": manifest_years,
    }
    (OUT_DATA_DIR / "manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"\nDONE! Total extracted: {total_q} questions across {len(manifest_years)} papers | Warnings: {total_warns}")


if __name__ == "__main__":
    main()
