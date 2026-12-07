export const $ = (selector, scope = document) => scope.querySelector(selector);
export const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

export const formatNumber = (n, opts = {}) =>
  new Intl.NumberFormat('en-US', opts).format(n);
