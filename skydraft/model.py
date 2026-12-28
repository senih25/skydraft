"""Transparent draft-impact model (Elo prior + additive champion logistic regression).

logit(P(blue win)) = b0 + b_elo * (elo_blue - elo_red) / 400 + sum(blue pick coefs) - sum(red pick coefs)

- Team Elo is updated chronologically *before* each game and fed to the model as a
  pre-game feature, so the holdout metrics are leak-free.
- Champion coefficients are L2-regularized and additive. No black-box model: every
  contribution is shown in the Draft Room's probability breakdown.
"""

from __future__ import annotations

import math
import random
from typing import Any

import numpy as np


def _sigmoid(z: np.ndarray | float) -> np.ndarray | float:
    return 1.0 / (1.0 + np.exp(-np.clip(z, -30, 30)))


def _log_loss(y: np.ndarray, p: np.ndarray) -> float:
    p = np.clip(p, 1e-6, 1 - 1e-6)
    return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))


def _accuracy(y: np.ndarray, p: np.ndarray) -> float:
    return float(np.mean((p >= 0.5) == (y >= 0.5)))


ELO_K = 32.0
LAMBDA = 30.0


def _elo_sequence(games: list[dict[str, Any]], k: float = ELO_K) -> tuple[list[float], dict[str, float]]:
    """Return pre-game (elo_blue - elo_red)/400 for each game and final ratings."""
    elo: dict[str, float] = {}
    diffs: list[float] = []
    for g in games:
        b, r = g["blue"], g["red"]
        eb, er = elo.get(b, 1500.0), elo.get(r, 1500.0)
        diffs.append((eb - er) / 400.0)
        sb = 1.0 if g["winner"] == "blue" else 0.0
        exp_b = 1.0 / (1.0 + 10.0 ** ((er - eb) / 400.0))
        elo[b] = eb + k * (sb - exp_b)
        elo[r] = er + k * ((1.0 - sb) - (1.0 - exp_b))
    return diffs, elo


def _design(games: list[dict[str, Any]], champs: list[str], elo_diffs: list[float]) -> tuple[np.ndarray, np.ndarray]:
    idx = {c: i + 2 for i, c in enumerate(champs)}
    X = np.zeros((len(games), len(champs) + 2), dtype=np.float64)
    y = np.zeros(len(games), dtype=np.float64)
    for r, g in enumerate(games):
        X[r, 0] = 1.0
        X[r, 1] = elo_diffs[r]
        y[r] = 1.0 if g["winner"] == "blue" else 0.0
        for p in g["draft"]["picks"]:
            j = idx.get(p["champ"])
            if j is not None:
                X[r, j] += 1.0 if p["side"] == "blue" else -1.0
    return X, y


def _fit_newton(X: np.ndarray, y: np.ndarray, lam: float = LAMBDA, iters: int = 30) -> np.ndarray:
    w = np.zeros(X.shape[1], dtype=np.float64)
    reg = np.eye(X.shape[1]) * lam
    reg[0, 0] = 0.0  # blue-side intercept is not shrunk
    reg[1, 1] = 0.1  # Elo coefficient gets a light penalty only
    for _ in range(iters):
        p = _sigmoid(X @ w)
        grad = X.T @ (p - y) + reg @ w
        wts = p * (1 - p)
        H = (X * wts[:, None]).T @ X + reg
        try:
            step = np.linalg.solve(H, grad)
        except np.linalg.LinAlgError:
            step = np.linalg.lstsq(H, grad, rcond=None)[0]
        w -= step
        if float(np.max(np.abs(step))) < 1e-7:
            break
    return w


def fit_model(games: list[dict[str, Any]], seed: int = 42) -> dict[str, Any]:
    games = [g for g in games if len(g.get("draft", {}).get("picks", [])) == 10]
    games = sorted(games, key=lambda g: g.get("startedAt") or g.get("date") or "")
    champs = sorted({p["champ"] for g in games for p in g["draft"]["picks"]})
    elo_diffs, final_elo = _elo_sequence(games)
    X, y = _design(games, champs, elo_diffs)

    n = len(games)
    split = max(1, int(n * 0.8))
    # honest temporal holdout: train on earlier games, test on later games
    w_time = _fit_newton(X[:split], y[:split])
    p_test = _sigmoid(X[split:] @ w_time)
    y_test = y[split:]

    # 5-fold stratified cross-validation for calibration + stable metrics
    rng = random.Random(seed)
    by_class = {0: [i for i, v in enumerate(y) if v == 0], 1: [i for i, v in enumerate(y) if v == 1]}
    fold = np.zeros(n, dtype=int)
    for ids in by_class.values():
        ids = ids[:]
        rng.shuffle(ids)
        for k, i in enumerate(ids):
            fold[i] = k % 5
    oof = np.zeros(n)
    for k in range(5):
        tr = fold != k
        te = fold == k
        if te.sum() == 0:
            continue
        w_k = _fit_newton(X[tr], y[tr])
        oof[te] = _sigmoid(X[te] @ w_k)

    w_full = _fit_newton(X, y)
    p_full = _sigmoid(X @ w_full)

    bins = [(0.0, 0.4), (0.4, 0.5), (0.5, 0.6), (0.6, 0.7), (0.7, 1.01)]
    calibration = []
    for lo, hi in bins:
        mask = (oof >= lo) & (oof < hi)
        if int(mask.sum()) == 0:
            continue
        calibration.append(
            {
                "label": f"{int(lo * 100)}-{min(100, int(hi * 100))}%",
                "n": int(mask.sum()),
                "pred": round(float(oof[mask].mean()), 4),
                "actual": round(float(y[mask].mean()), 4),
            }
        )

    base_rate = float(y.mean())
    base_ll = float(-(base_rate * math.log(max(base_rate, 1e-6)) + (1 - base_rate) * math.log(max(1 - base_rate, 1e-6))))

    coefs = {c: round(float(w_full[i + 2]), 5) for i, c in enumerate(champs)}
    top = sorted(({"champ": c, "coef": v} for c, v in coefs.items()), key=lambda x: -abs(x["coef"]))[:12]

    return {
        "type": "Elo prior + L2-regularized additive champion logistic regression",
        "version": "2.0",
        "trainedGames": n,
        "champions": len(champs),
        "intercept": round(float(w_full[0]), 5),
        "eloWeight": round(float(w_full[1]), 5),
        "eloK": ELO_K,
        "lambda": LAMBDA,
        "teamRatings": {tid: round(float(v), 2) for tid, v in sorted(final_elo.items(), key=lambda kv: -kv[1])},
        "weights": coefs,
        "topCoefficients": top,
        "metrics": {
            "holdoutGames": int(len(y_test)),
            "holdoutAccuracy": round(_accuracy(y_test, p_test), 4),
            "holdoutLogLoss": round(_log_loss(y_test, p_test), 4),
            "holdoutBaselineAccuracy": round(float(max(y_test.mean(), 1 - y_test.mean())), 4),
            "holdoutBaselineLogLoss": round(
                float(-(y_test.mean() * math.log(max(y_test.mean(), 1e-6)) + (1 - y_test.mean()) * math.log(max(1 - y_test.mean(), 1e-6)))), 4
            ),
            "cvAccuracy": round(_accuracy(y, oof), 4),
            "cvLogLoss": round(_log_loss(y, oof), 4),
            "cvBaselineLogLoss": round(base_ll, 4),
            "trainAccuracy": round(_accuracy(y, p_full), 4),
            "blueWinRate": round(base_rate, 4),
        },
        "calibration": calibration,
        "notes": (
            "Temporal holdout trains on the earliest 80% of games and scores the latest 20%. "
            "5-fold CV predicts every game out-of-fold. During a partial draft the probability is "
            "a provisional lean (team Elo prior + coefficients of picks already made), not a full forecast."
        ),
    }
