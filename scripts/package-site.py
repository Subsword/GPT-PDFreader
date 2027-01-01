"""Create a reproducible, source-only Sites ZIP without building, linking or deploying."""
import hashlib
import json
import re
import subprocess
import tempfile
from pathlib import Path
from zipfile import ZIP_STORED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent
VERSION = json.loads((ROOT / "deploy/package.json").read_text("utf-8"))["version"]
assert re.fullmatch(r"\d+\.\d+\.\d+", VERSION)
OUT = ROOT / "outputs" / ("PDFReader-v" + VERSION + "-Sites.zip")
DENY = {".git", ".openai", "node_modules", "outputs", "dist", "dist-private", "pages", "books", "private", ".env"}
EXTS = {".js", ".mjs", ".ts", ".json", ".sql", ".html", ".css", ".md", ".py", ".txt"}
BAD = re.compile(rb"(?:appgprj_[a-z0-9]{10,}|\.chatgpt\.site\b|github_pat_[a-z0-9]{10,}|gh[pousr]_[a-z0-9]{15,}|sk-[a-z0-9_-]{25,}|-----BEGIN [A-Z ]*PRIVATE KEY|[a-z]:[\\/]Users[\\/])", re.I)
with tempfile.TemporaryDirectory(prefix="pdf-reader-unbound-") as tmp:
    src = Path(tmp) / "starter"
    subprocess.run(["node", "scripts/prepare-site.mjs", str(src)], cwd=ROOT, check=True)
    entries = {}
    for p in src.rglob("*"):
        rel = p.relative_to(src)
        if p.is_symlink() or any(part.lower() in DENY for part in rel.parts):
            raise SystemExit("Restricted entry: " + str(rel))
        if p.is_dir():
            continue
        if p.suffix.lower() not in EXTS and rel.as_posix() not in {".gitignore", ".gitattributes", "LICENSE"}:
            raise SystemExit("Unreviewed file type: " + str(rel))
        # Use LF for reproducibility across checkouts, irrespective of Git autocrlf.
        data = p.read_text("utf-8").encode("utf-8")
        if bytes([0]) in data or BAD.search(data):
            raise SystemExit("Unexpected binary/private material: " + str(rel))
        entries[rel.as_posix()] = data
    for required in ["prepare_pdf.py", "requirements.txt", "LICENSE", "INSTALL.md", "package.json", "package-lock.json", "pen-input.js", "reading.mjs", "scratchpad.js", "recent-save.js", "worker.mjs", "ink-store.mjs", "batch.js", "bulk.mjs", "lookup.js", "rules.js", "study.js", "bootstrap.js", "directory.js", "directory.mjs", "directory.css", "directory.html", "organize.html", "organize.js", "organize.mjs", "ink-pdf.mjs", "hosting.template.json", "drizzle/meta/_journal.json"]:
        if required not in entries:
            raise SystemExit("Missing file: " + required)
    if json.loads(entries["hosting.template.json"]) != {"d1":"DB","r2":"BUCKET","capabilities":["mcp"]}:
        raise SystemExit("Hosting template is not unbound")
    OUT.parent.mkdir(exist_ok=True)
    with ZipFile(OUT, "w", compression=ZIP_STORED) as archive:
        for name in sorted(entries):
            info = ZipInfo(name, date_time=(1980,1,1,0,0,0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, entries[name], compress_type=ZIP_STORED)
    with ZipFile(OUT) as archive:
        assert archive.testzip() is None and archive.namelist() == sorted(entries)
        assert all(archive.read(k) == v for k,v in entries.items())
        print("\n".join(archive.namelist()))
print(f"{OUT.name}: {len(entries)} source files; {OUT.stat().st_size} bytes; SHA256 {hashlib.sha256(OUT.read_bytes()).hexdigest()}")
