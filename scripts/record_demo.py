"""Record the silent SkyDraft demo video from the local GRID-powered build.

Requirements:
    - `python -m skydraft.server --port 8765` running with the real dataset
    - Playwright Chromium + imageio-ffmpeg installed

Usage:
    python scripts/record_demo.py --url http://127.0.0.1:8765 --out docs/demo/SkyDraft_Demo.mp4
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import time
from pathlib import Path

from playwright.sync_api import Page, sync_playwright

OVERLAY_CSS = """
#demo-cursor { position: fixed; z-index: 2147483647; width: 16px; height: 16px; margin: -8px 0 0 -8px;
  border-radius: 50%; background: rgba(88,215,255,.92); box-shadow: 0 0 0 4px rgba(88,215,255,.22), 0 0 18px rgba(88,215,255,.9);
  pointer-events: none; transition: width .12s, height .12s, background .12s; }
#demo-cursor.is-click { width: 26px; height: 26px; margin: -13px 0 0 -13px; background: rgba(255,194,102,.95); box-shadow: 0 0 0 8px rgba(255,194,102,.25); }
#demo-caption { position: fixed; left: 50%; bottom: 22px; transform: translateX(-50%); z-index: 2147483646; width: min(1180px, calc(100vw - 44px));
  background: rgba(5,14,21,.94); border: 1px solid rgba(88,215,255,.34); border-left: 4px solid #58d7ff; border-radius: 12px;
  padding: 14px 20px 14px 20px; box-shadow: 0 18px 60px rgba(0,0,0,.6); backdrop-filter: blur(12px); pointer-events: none;
  opacity: 0; transition: opacity .35s ease; font-family: 'Inter Variable','Inter',sans-serif; color: #f1f5f7; }
#demo-caption.is-visible { opacity: 1; }
#demo-caption .cap-kicker { font-family: 'JetBrains Mono Variable',monospace; font-size: 10.5px; letter-spacing: .13em; text-transform: uppercase; color: #58d7ff; margin-bottom: 5px; }
#demo-caption .cap-title { font-family: 'Space Grotesk Variable','Space Grotesk',sans-serif; font-size: 23px; font-weight: 600; letter-spacing: -0.02em; line-height: 1.15; margin-bottom: 4px; }
#demo-caption .cap-body { font-size: 14.5px; line-height: 1.45; color: #b8cddb; }
#demo-titlecard { position: fixed; inset: 0; z-index: 2147483645; display: none; align-items: center; justify-content: center; flex-direction: column; gap: 14px;
  background: radial-gradient(700px 380px at 50% 40%, rgba(40,140,200,.28), transparent 70%), rgba(4,11,17,.93); color: #f4fafd; text-align: center; padding: 40px; pointer-events: none; }
#demo-titlecard .tc-brand { font-family: 'JetBrains Mono Variable',monospace; font-size: 12px; letter-spacing: .22em; color: #58d7ff; text-transform: uppercase; }
#demo-titlecard .tc-title { font-family: 'Space Grotesk Variable','Space Grotesk',sans-serif; font-size: 68px; font-weight: 600; letter-spacing: -0.04em; line-height: 1; }
#demo-titlecard .tc-sub { font-size: 19px; color: #a8c2d2; max-width: 820px; line-height: 1.45; }
#demo-titlecard .tc-meta { font-family: 'JetBrains Mono Variable',monospace; font-size: 11px; letter-spacing: .08em; color: #7b97a9; margin-top: 6px; }
#demo-titlecard .tc-accent { color: #58d7ff; }
#demo-endcard { position: fixed; inset: 0; z-index: 2147483645; display: none; align-items: center; justify-content: center; flex-direction: column; gap: 12px;
  background: radial-gradient(700px 400px at 50% 42%, rgba(40,140,200,.24), transparent 70%), rgba(4,11,17,.95); color: #f4fafd; text-align: center; padding: 40px; pointer-events: none; }
#demo-endcard .tc-brand { font-family: 'JetBrains Mono Variable',monospace; font-size: 12px; letter-spacing: .22em; color: #58d7ff; text-transform: uppercase; }
#demo-endcard .tc-title { font-family: 'Space Grotesk Variable','Space Grotesk',sans-serif; font-size: 60px; font-weight: 600; letter-spacing: -0.04em; line-height: 1; }
#demo-endcard .ec-links { display: flex; gap: 14px; flex-wrap: wrap; justify-content: center; margin-top: 12px; }
#demo-endcard .ec-pill { font-family: 'JetBrains Mono Variable',monospace; font-size: 12.5px; color: #d7f1fc; border: 1px solid rgba(88,215,255,.35); background: rgba(88,215,255,.09); border-radius: 8px; padding: 9px 14px; }
#demo-endcard .tc-sub { font-size: 15px; color: #91abbb; max-width: 860px; margin-top: 8px; line-height: 1.5; }
"""

INJECT_JS = """
() => {
  if (document.getElementById('demo-cursor')) return;
  const style = document.createElement('style');
  style.textContent = `__CSS__`;
  document.head.appendChild(style);
  const cursor = document.createElement('div'); cursor.id = 'demo-cursor';
  document.body.appendChild(cursor);
  const cap = document.createElement('div'); cap.id = 'demo-caption';
  cap.innerHTML = '<div class="cap-kicker"></div><div class="cap-title"></div><div class="cap-body"></div>';
  document.body.appendChild(cap);
  const title = document.createElement('div'); title.id = 'demo-titlecard';
  title.innerHTML = '<div class="tc-brand">Cloud9 × JetBrains · Sky\\'s The Limit 2026 · Category 2</div>' +
    '<div class="tc-title">Sky<span class="tc-accent">Draft</span></div>' +
    '<div class="tc-sub">The Fearless Draft command center for League of Legends coaches.<br/>1,697 official GRID games, decoded before the first ban.</div>' +
    '<div class="tc-meta">SCOUT BRIEF · FEARLESS DRAFT ROOM · MACRO LAB · LIVE WIN LEAN</div>';
  document.body.appendChild(title);
  const end = document.createElement('div'); end.id = 'demo-endcard';
  end.innerHTML = '<div class="tc-brand">SkyDraft · Scout the draft. Own the series.</div>' +
    '<div class="tc-title">Draft <span class="tc-accent">smarter.</span></div>' +
    '<div class="ec-links"><span class="ec-pill">Live demo: senih25.github.io/skydraft</span><span class="ec-pill">Code: github.com/senih25/skydraft</span></div>' +
    '<div class="tc-sub">Built with PyCharm Community 2025.3 + an AI coding agent · 10 pytest + 11 vitest tests passing<br/>Public demo uses a labelled synthetic dataset; official GRID data stays local under the hackathon license.</div>';
  document.body.appendChild(end);
  window.addEventListener('mousemove', (e) => {
    const c = document.getElementById('demo-cursor');
    if (c) { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }
  }, true);
  window.addEventListener('mousedown', () => { const c = document.getElementById('demo-cursor'); if (c) c.classList.add('is-click'); }, true);
  window.addEventListener('mouseup', () => { const c = document.getElementById('demo-cursor'); if (c) c.classList.remove('is-click'); }, true);
}
""".replace("__CSS__", OVERLAY_CSS.replace("`", "\\`"))


def caption(page: Page, kicker: str, title: str, body: str) -> None:
    page.evaluate(
        """([kicker, title, body]) => {
          const cap = document.getElementById('demo-caption');
          if (!cap) return;
          cap.querySelector('.cap-kicker').innerText = kicker;
          cap.querySelector('.cap-title').innerText = title;
          cap.querySelector('.cap-body').innerText = body;
          cap.classList.add('is-visible');
        }""",
        [kicker, title, body],
    )


def hide_caption(page: Page) -> None:
    page.evaluate("() => { const c = document.getElementById('demo-caption'); if (c) c.classList.remove('is-visible'); }")


def titlecard(page: Page, kind: str | None) -> None:
    page.evaluate(
        """(kind) => {
          const t = document.getElementById('demo-titlecard'); if (t) t.style.display = kind === 'intro' ? 'flex' : 'none';
          const e = document.getElementById('demo-endcard'); if (e) e.style.display = kind === 'end' ? 'flex' : 'none';
        }""",
        kind,
    )


def move(page: Page, x: float, y: float, steps: int = 14) -> None:
    page.mouse.move(x, y, steps=steps)
    page.wait_for_timeout(260)


def scroll_to(page: Page, y: int, wait: int = 800) -> None:
    page.evaluate("(y) => window.scrollTo({top: y, behavior: 'smooth'})", y)
    page.wait_for_timeout(wait)


def inject(page: Page) -> None:
    page.evaluate(INJECT_JS)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8765")
    ap.add_argument("--out", default="docs/demo/SkyDraft_Demo.mp4")
    args = ap.parse_args(argv)
    out = Path(args.out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    raw_dir = out.parent / "raw"
    if raw_dir.exists():
        shutil.rmtree(raw_dir)
    raw_dir.mkdir(parents=True, exist_ok=True)

    t0 = time.time()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(
            viewport={"width": 1440, "height": 810},
            device_scale_factor=1,
            record_video_dir=str(raw_dir),
            record_video_size={"width": 1440, "height": 810},
        )
        page = context.new_page()
        page.goto(f"{args.url}/#/command", wait_until="networkidle")
        page.wait_for_timeout(1000)
        inject(page)

        # Intro title card (4.5s)
        page.mouse.move(720, 430)
        titlecard(page, "intro")
        page.wait_for_timeout(4600)
        titlecard(page, None)
        page.wait_for_timeout(300)

        # Command Center — hero (5s)
        move(page, 560, 420)
        caption(
            page,
            "Command Center",
            "Match-prep dossier: Cloud9 Kia vs LYON",
            "One screen for draft tendencies, Fearless pressure and macro context — built from 1,697 official GRID games (2025-2026).",
        )
        page.wait_for_timeout(5200)

        # Scout brief cards
        scroll_to(page, 560)
        move(page, 380, 330)
        page.wait_for_timeout(1100)
        caption(
            page,
            "01 · Scout brief",
            "Rumble is LYON's top draft threat in 2026",
            "10 picks in 61 games (16%), 8W–2L (80%) and 7 first-pick selections. Ban priority score 14/100; every claim shows its evidence.",
        )
        move(page, 860, 430)
        page.wait_for_timeout(5200)
        move(page, 380, 520)
        caption(
            page,
            "01 · Scout brief",
            "Fearless pressure: LYON's Game 1 comfort picks disappear",
            "Azir, Xin Zhao and Ezreal lead Game 1. By Game 3 an average of 20 champions are already removed from the pool.",
        )
        page.wait_for_timeout(5200)

        # Macro fingerprint
        scroll_to(page, 1010)
        move(page, 420, 350)
        caption(
            page,
            "Macro fingerprint",
            "C9's edge: first Herald 62% vs 38% (+24 pts)",
            "First Dragon 94% vs 82% (+12 pts), First Baron 63% vs 54%. Grey ticks mark the league baseline; bars compare C9 and LYON.",
        )
        page.wait_for_timeout(5200)

        # Scout Report
        page.click('.nav-item:has-text("Scout Report")')
        page.wait_for_timeout(900)
        inject(page)
        scroll_to(page, 0, 500)
        move(page, 620, 330)
        caption(
            page,
            "02 · Scout Report",
            "LYON's 2026 draft DNA",
            "61 games, 20 series, 69% win rate. Lulu and Yunara lead picks (11 each); Rumble is the ban-priority headliner (10 picks, 8–2).",
        )
        page.wait_for_timeout(6000)
        scroll_to(page, 540)
        move(page, 690, 380)
        page.wait_for_timeout(700)
        caption(
            page,
            "02 · Scout Report",
            "Every row carries its sample: picks, W–L, first picks and respect bans",
            "“Swing” compares win rate with vs without the champion and is labelled observational, not causal.",
        )
        page.wait_for_timeout(5200)
        scroll_to(page, 1250)
        move(page, 900, 360)
        caption(
            page,
            "02 · Fearless shift",
            "Game 1 comfort → Game 3+ fallback",
            "Azir (6 G1 picks) → Sylas (4 G3+ picks). LYON is 60% in Game 1 and 67% in Game 3+ (21 late games). Pool shrinks 156 → 136 → 116.",
        )
        page.wait_for_timeout(5500)

        # Macro Lab
        page.click('.nav-item:has-text("Macro Lab")')
        page.wait_for_timeout(900)
        inject(page)
        scroll_to(page, 0, 500)
        move(page, 480, 430)
        caption(
            page,
            "03 · Macro Lab",
            "Objective fingerprint: C9 vs LYON",
            "Radar, percentiles and a 14-row control matrix. Biggest edge: first Rift Herald (+24 pts). Biggest risk: first Blood (−3 pts).",
        )
        page.wait_for_timeout(5800)
        scroll_to(page, 600)
        move(page, 930, 420)
        page.wait_for_timeout(600)
        caption(
            page,
            "03 · Macro Lab",
            "Recent games with first-objective chips",
            "See at a glance which early objectives LYON secured (lit) or conceded (dim), plus vision per minute.",
        )
        page.wait_for_timeout(4600)

        # Methodology (brief)
        page.click('.nav-item:has-text("Methodology")')
        page.wait_for_timeout(900)
        inject(page)
        scroll_to(page, 0, 500)
        move(page, 850, 360)
        caption(
            page,
            "04 · Methodology",
            "Auditable model, not a black box",
            "Elo prior + additive champion logistic regression. Temporal holdout: 65.6% accuracy vs 56.5% baseline; log loss 0.630 vs 0.685 over 1,697 games.",
        )
        page.wait_for_timeout(6200)
        scroll_to(page, 560)
        move(page, 720, 330)
        page.wait_for_timeout(500)
        caption(
            page,
            "04 · Methodology",
            "Calibrated out-of-fold · 5-fold CV 63.9% accuracy",
            "Every coefficient is exposed; 0 repeat picks across all Game 2+ games proves the Fearless ledger. PyCharm inspection evidence is linked below.",
        )
        page.wait_for_timeout(5200)

        # Draft Room
        page.click('.nav-item:has-text("Draft Room")')
        page.wait_for_timeout(1000)
        inject(page)
        scroll_to(page, 95, 600)
        move(page, 560, 300)
        caption(
            page,
            "05 · Fearless Draft Room",
            "Game 1 on the clock: Blue ban · Cloud9 Kia",
            "Standard pro order: 10 bans + 10 picks. The tendency panel suggests the most frequent action by game, side and role need.",
        )
        page.wait_for_timeout(5200)
        # click a suggestion (first ban) then auto-complete
        move(page, 1150, 380, 16)
        page.wait_for_timeout(300)
        page.locator(".suggest-row").first.click()
        page.wait_for_timeout(1200)
        move(page, 500, 700)
        caption(
            page,
            "05 · Draft Room",
            "One click places a champion; undo, clear and export are always available",
            "Let's auto-complete the rest from each side's historical tendencies and lock Game 1.",
        )
        page.wait_for_timeout(3600)
        # click auto-complete button
        box = page.locator('button:has-text("Auto-complete")').bounding_box()
        if box:
            move(page, box["x"] + box["width"] / 2, box["y"] + box["height"] / 2, 10)
        page.click('button:has-text("Auto-complete")')
        page.wait_for_timeout(1600)
        c9_prob_text = page.locator(".prob-big").first.inner_text().strip()
        move(page, 500, 520)
        caption(
            page,
            "05 · Draft Room",
            "Full Game 1 draft: 10 bans + 10 picks complete",
            "Live win lean updates as picks land. It is labelled PROVISIONAL until all 10 picks are on the board; breakdown shows Elo prior vs pick contributions.",
        )
        page.wait_for_timeout(5600)
        # scroll to show live win lean panel
        scroll_to(page, 310, 800)
        move(page, 1170, 300)
        page.wait_for_timeout(600)
        caption(
            page,
            "05 · Draft Room",
            "Full-draft lean with transparent breakdown",
            f"C9 {c9_prob_text} at this draft state. Every champion coefficient and Elo rating can be inspected in Methodology.",
        )
        page.wait_for_timeout(5400)
        # scroll top and lock game
        scroll_to(page, 95, 600)
        box = page.locator('button:has-text("Lock game")').first.bounding_box()
        if box:
            move(page, box["x"] + box["width"] / 2, box["y"] + box["height"] / 2, 12)
            page.wait_for_timeout(300)
        page.locator('button:has-text("Lock game")').first.click()
        page.wait_for_timeout(1400)
        move(page, 560, 520)
        caption(
            page,
            "05 · Fearless carry-over",
            "Lock Game 1 → all 10 picks enter the Fearless ledger",
            "Game 2 starts with 10 champions globally banned: pool drops from 156 to 146. Bans from Game 1 do NOT carry over — only picks do.",
        )
        page.wait_for_timeout(6000)
        # search for the first prior pick to show it's unavailable
        prior = page.locator(".ledger-chip").first.inner_text().strip()
        search = page.locator(".search-box input")
        search.click()
        page.wait_for_timeout(300)
        search.fill(prior)
        page.wait_for_timeout(900)
        move(page, 560, 440)
        caption(
            page,
            "05 · Fearless carry-over",
            f"Search “{prior}” in Game 2 → 0 available champions",
            "The Draft Room physically blocks any champion picked in an earlier game of the series, so coaches cannot make an illegal Fearless pick.",
        )
        page.wait_for_timeout(5600)
        search.fill("")
        page.wait_for_timeout(500)
        # pick a few Game 2 suggestions to show opponent tendency read
        scroll_to(page, 95, 500)
        for i in range(4):
            box = page.locator(".suggest-row").first.bounding_box()
            if box:
                move(page, box["x"] + box["width"] / 2, box["y"] + box["height"] / 2, 10)
            page.locator(".suggest-row").first.click()
            page.wait_for_timeout(850)
        scroll_to(page, 220, 700)
        move(page, 1170, 420)
        caption(
            page,
            "05 · Draft Room",
            "Opponent tendency read adapts to Game 2, side and role need",
            "Suggestions are historical frequencies with sample counts, not a prescription. Click any row (or the full pool) to place a champion.",
        )
        page.wait_for_timeout(6000)

        # End card
        hide_caption(page)
        scroll_to(page, 0, 500)
        titlecard(page, "end")
        page.wait_for_timeout(6500)
        titlecard(page, None)

        video = page.video
        context.close()
        browser.close()
        raw_path = Path(video.path()) if video else None
    if not raw_path or not raw_path.exists():
        print("No video recorded")
        return 1
    print(f"Raw video: {raw_path} ({raw_path.stat().st_size/1024:.0f} KB), recorded in {time.time()-t0:.0f}s")
    # Convert to MP4 / H.264 (silent, faststart)
    import imageio_ffmpeg

    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    cmd = [
        ffmpeg, "-y", "-i", str(raw_path),
        "-vf", "fps=30,scale=1440:810",
        "-c:v", "libx264", "-preset", "slow", "-crf", "21",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an",
        str(out),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(res.stderr[-1500:])
        return 1
    # probe duration
    probe = subprocess.run([ffmpeg, "-i", str(out)], capture_output=True, text=True)
    info = [line for line in probe.stderr.splitlines() if "Duration:" in line or "Stream #0" in line]
    print("MP4:", out, f"{out.stat().st_size/1024/1024:.1f} MB")
    print("\n".join(info[-4:]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
