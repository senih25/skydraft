"""Local server for the full GRID-powered SkyDraft build.

Serves the built web app from ``web/dist`` and overrides ``/data/dataset.json`` with the
real aggregate dataset from ``data/dataset.json`` when present. If the real dataset is
missing, it falls back to the static synthetic demo dataset bundled in the build.

Usage:
    python -m skydraft.server --port 8765
"""

from __future__ import annotations

import argparse
import functools
import http.server
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class SkyDraftHandler(http.server.SimpleHTTPRequestHandler):
    dataset_path: Path | None = None

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def do_GET(self) -> None:  # noqa: N802
        path = self.path.split("?", 1)[0]
        if path in ("/data/dataset.json", "/data/dataset.json/"):
            target = self.dataset_path
            if target is not None and target.exists():
                try:
                    payload = target.read_bytes()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json; charset=utf-8")
                    self.send_header("Content-Length", str(len(payload)))
                    self.end_headers()
                    self.wfile.write(payload)
                    return
                except OSError as exc:
                    self.log_error("Could not read dataset: %s", exc)
        super().do_GET()

    def log_message(self, fmt: str, *args) -> None:  # quieter server logs
        if "/data/dataset.json" in fmt % args:
            return
        sys.stderr.write("  %s - %s\n" % (self.address_string(), fmt % args))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Serve the local SkyDraft build with real GRID aggregates")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--dist", default=str(ROOT / "web" / "dist"))
    parser.add_argument("--data", default=str(ROOT / "data" / "dataset.json"))
    parser.add_argument("--demo", action="store_true", help="Ignore data/dataset.json and serve the synthetic demo")
    args = parser.parse_args(argv)

    dist = Path(args.dist).resolve()
    if not (dist / "index.html").exists():
        print(f"Web build not found at {dist}. Run: cd web && npm install && npm run build", file=sys.stderr)
        return 2
    data = None if args.demo else Path(args.data).resolve()
    if data is not None and not data.exists():
        print(f"Note: {data} not found; falling back to the synthetic demo dataset bundled in the build.")
        data = None
    if data is not None:
        print(f"Dataset: {data} ({data.stat().st_size / (1024 * 1024):.2f} MB, official GRID aggregates)")
    else:
        print("Dataset: synthetic demo dataset bundled in web/dist/data/dataset.json")

    handler_cls = type(
        "BoundSkyDraftHandler",
        (SkyDraftHandler,),
        {"dataset_path": data},
    )
    handler = functools.partial(handler_cls, directory=str(dist))
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    with http.server.ThreadingHTTPServer((args.host, args.port), handler) as httpd:
        print(f"SkyDraft running at http://{args.host}:{args.port}/  (Ctrl+C to stop)")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
