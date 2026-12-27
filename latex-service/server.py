#!/usr/bin/env python3
"""Optional hardened LaTeX compilation sidecar backed by Tectonic."""
import base64
import hmac
import json
import os
import re
import subprocess
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

MAX_BODY_BYTES = int(os.environ.get("LATEX_MAX_BODY_BYTES", str(2 * 1024 * 1024)))
MAX_CONCURRENCY = max(1, int(os.environ.get("LATEX_MAX_CONCURRENCY", "2")))
COMPILE_TIMEOUT = max(5, int(os.environ.get("LATEX_COMPILE_TIMEOUT", "60")))
AUTH_TOKEN = os.environ.get("LATEX_SERVICE_TOKEN", "").strip()
SEMAPHORE = threading.BoundedSemaphore(MAX_CONCURRENCY)

# Block shell-escape, Lua execution, and absolute/traversal file access primitives.
FORBIDDEN_PATTERNS = [
    re.compile(r"\\write\s*18\b", re.IGNORECASE),
    re.compile(r"\\immediate\s*\\write\s*18\b", re.IGNORECASE),
    re.compile(r"\\directlua\b", re.IGNORECASE),
    re.compile(r"\\luaexec\b", re.IGNORECASE),
    re.compile(r"\\openin\b", re.IGNORECASE),
    re.compile(r"\\openout\b", re.IGNORECASE),
    re.compile(r"\\newwrite\b", re.IGNORECASE),
    re.compile(r"\\newread\b", re.IGNORECASE),
    re.compile(r"\\(input|include)\s*\{[^}]*(?:/|\.\.|~)", re.IGNORECASE),
    re.compile(r"\\catcode\b", re.IGNORECASE),
]


def find_forbidden_directive(latex: str) -> str | None:
    for pattern in FORBIDDEN_PATTERNS:
        match = pattern.search(latex)
        if match:
            return match.group(0)
    return None


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        # Keep container logs concise and avoid leaking request content.
        print(f"[latex-service] {self.address_string()} - {fmt % args}", flush=True)

    def _json(self, code: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _authorized(self) -> bool:
        if not AUTH_TOKEN:
            return True
        header = self.headers.get("Authorization", "")
        expected = f"Bearer {AUTH_TOKEN}"
        return hmac.compare_digest(header, expected)

    def do_GET(self):
        if self.path == "/health":
            self._json(
                200,
                {
                    "ok": True,
                    "authRequired": bool(AUTH_TOKEN),
                    "maxConcurrency": MAX_CONCURRENCY,
                },
            )
            return
        self._json(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/compile":
            self._json(404, {"error": "not found"})
            return
        if not self._authorized():
            self._json(401, {"error": "unauthorized"})
            return

        raw_len = self.headers.get("Content-Length")
        if raw_len is None:
            self._json(411, {"error": "missing content-length"})
            return
        try:
            length = int(raw_len)
        except ValueError:
            self._json(400, {"error": "invalid content-length"})
            return
        if length <= 0 or length > MAX_BODY_BYTES:
            self._json(413, {"error": f"payload must be between 1 and {MAX_BODY_BYTES} bytes"})
            return

        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
            latex = data["latex"]
            if not isinstance(latex, str) or not latex.strip():
                raise ValueError("empty latex")
        except Exception:
            self._json(400, {"error": "invalid json payload"})
            return

        blocked = find_forbidden_directive(latex)
        if blocked:
            self._json(400, {"error": f"blocked unsafe LaTeX directive: {blocked}"})
            return

        if not SEMAPHORE.acquire(timeout=5):
            self._json(503, {"error": "latex compiler busy, retry shortly"})
            return

        try:
            with tempfile.TemporaryDirectory(prefix="atsweave-tex-") as tmp:
                tex = Path(tmp) / "resume.tex"
                tex.write_text(latex, encoding="utf-8")
                try:
                    proc = subprocess.run(
                        ["tectonic", "-X", "compile", "--outfmt", "pdf", str(tex)],
                        check=False,
                        cwd=tmp,
                        timeout=COMPILE_TIMEOUT,
                        capture_output=True,
                        text=True,
                    )
                except subprocess.TimeoutExpired:
                    self._json(504, {"error": "tectonic compilation timed out"})
                    return

                pdf_path = Path(tmp) / "resume.pdf"
                if proc.returncode != 0 or not pdf_path.exists():
                    stderr_tail = (proc.stderr or "")[-600:].strip()
                    self._json(500, {"error": f"tectonic failed: {stderr_tail or 'compile error'}"})
                    return

                pdf = pdf_path.read_bytes()
                text = ""
                try:
                    text = subprocess.check_output(
                        ["pdftotext", "-layout", str(pdf_path), "-"],
                        timeout=15,
                    ).decode("utf-8", errors="ignore")
                except Exception:
                    text = ""

                self._json(
                    200,
                    {
                        "pdfBase64": base64.b64encode(pdf).decode("ascii"),
                        "text": text,
                    },
                )
        finally:
            SEMAPHORE.release()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    print(f"[latex-service] listening on 0.0.0.0:{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
