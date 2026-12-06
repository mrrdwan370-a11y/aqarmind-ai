---
title: AqarMind AI
emoji: 🏠
colorFrom: blue
colorTo: indigo
sdk: static
pinned: false
---

# AqarMind AI — Egyptian residential price estimator

The trained LightGBM model (15,217 training listings from a cleaned set of
17,943 real PropertyFinder Egypt listings, asking prices, Aug–Sep 2025)
exported tree by tree and evaluated in the browser. Predictions match the
Python model to machine precision (max relative difference 1.9e-16 on 20
random held-out properties).

Held-out test (2,726 properties): MAE 4,517,431 EGP, RMSE 10,607,650 EGP,
R² 0.752, MAPE 31.4%. Every estimate carries a 90% conformal interval, the
model version and coverage warnings. The training prices are asking prices
from listings, not completed sale transactions.
