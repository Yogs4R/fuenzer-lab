"""Render a report written in a small Markdown subset to DOCX.

Usage: python3 .fuenzer/render_docx.py reports/v1/report.md reports/v1/report.docx

Supported: # / ## / ### headings, paragraphs, - and 1. lists, **bold**, *italic*,
pipe tables, images ![caption](path), --- (page break), and > quotes.
Image paths are resolved from the disk root, then from the Markdown file's folder.
"""
import os
import re
import sys

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches, Pt

INLINE = re.compile(r"(\*\*[^*]+\*\*|\*[^*]+\*)")
IMAGE = re.compile(r"^!\[([^\]]*)\]\(([^)]+)\)\s*$")


def add_inline(par, text):
    for part in INLINE.split(text):
        if not part:
            continue
        if part.startswith("**") and part.endswith("**"):
            par.add_run(part[2:-2]).bold = True
        elif part.startswith("*") and part.endswith("*") and len(part) > 2:
            par.add_run(part[1:-1]).italic = True
        else:
            par.add_run(part)


def find_image(path, md_dir):
    for candidate in (path, os.path.join(md_dir, path)):
        if os.path.isfile(candidate):
            return candidate
    return None


def add_table(doc, rows):
    cells = [[c.strip() for c in r.strip().strip("|").split("|")] for r in rows]
    cells = [r for r in cells if not all(re.fullmatch(r":?-{2,}:?", c) for c in r)]
    if not cells:
        return
    width = max(len(r) for r in cells)
    table = doc.add_table(rows=len(cells), cols=width)
    table.style = "Table Grid"
    for i, row in enumerate(cells):
        for j in range(width):
            cell = table.cell(i, j)
            cell.text = ""
            add_inline(cell.paragraphs[0], row[j] if j < len(row) else "")
            if i == 0:
                for run in cell.paragraphs[0].runs:
                    run.bold = True


def render(md_path, out_path):
    md_dir = os.path.dirname(md_path)
    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(11)

    lines = open(md_path, encoding="utf-8").read().splitlines()
    i = 0
    para = []

    def flush():
        if para:
            add_inline(doc.add_paragraph(), " ".join(s.strip() for s in para))
            para.clear()

    while i < len(lines):
        line = lines[i]
        stripped = line.strip()
        if not stripped:
            flush()
        elif stripped.startswith("#"):
            flush()
            level = min(len(stripped) - len(stripped.lstrip("#")), 3)
            text = stripped[level:].strip()
            if level == 1 and not doc.paragraphs:
                doc.add_heading(text, 0)  # document title
            else:
                doc.add_heading(text, max(1, level - 1))  # ## → Heading 1, ### → Heading 2
        elif stripped == "---":
            flush()
            doc.add_page_break()
        elif IMAGE.match(stripped):
            flush()
            caption, path = IMAGE.match(stripped).groups()
            found = find_image(path.strip(), md_dir)
            if found:
                doc.add_picture(found, width=Inches(6))
                doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
                if caption:
                    cap = doc.add_paragraph()
                    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    run = cap.add_run(caption)
                    run.italic = True
                    run.font.size = Pt(9)
        elif stripped.startswith("|"):
            flush()
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(lines[i])
                i += 1
            add_table(doc, rows)
            continue
        elif re.match(r"^[-*] ", stripped):
            flush()
            add_inline(doc.add_paragraph(style="List Bullet"), stripped[2:])
        elif re.match(r"^\d+[.)] ", stripped):
            flush()
            add_inline(doc.add_paragraph(style="List Number"), re.sub(r"^\d+[.)] ", "", stripped))
        elif stripped.startswith("> "):
            flush()
            p = doc.add_paragraph(style="Intense Quote")
            add_inline(p, stripped[2:])
        else:
            para.append(line)
        i += 1
    flush()

    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
    doc.save(out_path)
    print(f"rendered {out_path}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: render_docx.py REPORT.md REPORT.docx")
    render(sys.argv[1], sys.argv[2])
