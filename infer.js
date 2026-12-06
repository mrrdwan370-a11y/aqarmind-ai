// AqarMind AI - client-side inference for the static Space.
// Implements exactly what the sklearn pipeline + LightGBM booster do:
// median imputation -> one-hot encoding -> gradient-boosted tree sum -> expm1.
(function (global) {
  const NUM_INPUT = {
    area_sqm: 'area', bedrooms: 'bedrooms', bathrooms: 'bathrooms', maid_room: 'maid_room',
    is_compound_unit: 'is_compound_unit', furnished: 'furnished', sea_view: 'sea_view',
    has_pool: 'has_pool', has_garden: 'has_garden', has_elevator: 'has_elevator',
    ready_to_move: 'ready_to_move', listing_month: 'listing_month', listing_year: 'listing_year',
    installment_years: 'installment_years'
  };
  const CAT_INPUT = {
    governorate: 'governorate', city: 'city', district: 'district',
    compound_group: 'compound_group', property_type: 'property_type',
    finishing: 'finishing', payment_method: 'payment_method'
  };

  const FLAGS = ['maid_room', 'is_compound_unit', 'furnished', 'sea_view', 'has_pool',
                 'has_garden', 'has_elevator', 'ready_to_move'];

  function buildVector(model, input) {
    const x = new Float64Array(model.n_features);
    model.num_cols.forEach((col, i) => {
      let v = input[col];
      if (v === undefined && NUM_INPUT[col]) v = input[NUM_INPUT[col]];
      // mirror the serving defaults (0 for flags, Sep-2025 for the listing month)
      if (v === undefined || v === null || v === '') {
        if (col === 'listing_month') v = 9;
        else if (col === 'listing_year') v = 2025;
        else if (col === 'installment_years') v = 0;
        else if (FLAGS.indexOf(col) >= 0) v = 0;
      }
      v = (v === undefined || v === null || v === '' || Number.isNaN(Number(v))) ? model.medians[i] : Number(v);
      x[i] = v;
    });
    // categorical blocks: index maps built from the fitted encoder
    Object.keys(model.cat_map).forEach((col) => {
      const block = model.cat_map[col];
      const key = CAT_INPUT[col] || col;
      let dflt = 'unknown';
      if (col === 'compound_group') dflt = 'no_compound';
      const raw = input[key] === undefined || input[key] === null || input[key] === '' ? dflt : input[key];
      const value = String(raw);
      const j = block.cats.indexOf(value);
      if (j >= 0) x[block.base + j] = 1;
    });
    return x;
  }

  function traverse(node, x) {
    while (node.leaf === undefined) {
      const v = x[node.f];
      let goLeft;
      if (v === undefined || Number.isNaN(v)) goLeft = node.dl === 1;
      else goLeft = v <= node.t;
      node = goLeft ? node.l : node.r;
    }
    return node.leaf;
  }

  function predictLog(model, x) {
    let s = 0;
    for (let i = 0; i < model.trees.length; i++) s += traverse(model.trees[i], x);
    return s;
  }

  function predictPrice(model, input) {
    const x = buildVector(model, input);
    return Math.expm1(predictLog(model, x));
  }

  global.AqarMind = { buildVector, predictLog, predictPrice };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.AqarMind;
})(typeof window !== 'undefined' ? window : globalThis);
