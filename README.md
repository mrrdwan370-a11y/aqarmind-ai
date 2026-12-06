---
title: AqarMind AI
emoji: 🏠
colorFrom: blue
colorTo: indigo
sdk: static
pinned: false
---

# AqarMind AI — Egyptian residential price estimator

The trained LightGBM model (17,943 real PropertyFinder Egypt listings, asking
prices, Aug–Sep 2025) exported tree by tree and evaluated in the browser.
Predictions match the Python model to machine precision (max relative
difference 1.9e-16 on 20 random held-out properties).

Held-out test (2,726 properties): MAE 4,610,277 EGP, RMSE 11,054,229 EGP,
R² 0.730, MAPE 31.4 %. Every estimate carries a 90 % conformal interval, the
model version and coverage warnings. Asking prices, not completed transactions.
