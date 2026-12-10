(() => {
  const root = document.documentElement;
  const pricingPage = location.pathname === new URL('../../pricing.html', document.currentScript.src).pathname;
  const previousPage = document.referrer ? new URL(document.referrer) : null;
  const pairedPage = pricingPage ? new URL('../../', document.currentScript.src).pathname : new URL('../../pricing.html', document.currentScript.src).pathname;

  if (!pricingPage && location.hash === '#recap-end') {
    history.replaceState(history.state, '', location.pathname + location.search);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) root.dataset.schoolEnter = 'recap';
    return;
  }

  if (previousPage?.origin === location.origin && previousPage.pathname === pairedPage) {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.dataset.schoolEnter = pricingPage ? 'forward' : 'back';
    }
    return;
  }

  root.classList.add('is-loading');
  setTimeout(() => root.classList.remove('is-loading', 'loading-complete'), 9000);
})();
