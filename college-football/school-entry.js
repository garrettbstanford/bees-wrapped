(() => {
  const root = document.documentElement;
  const pricingPage = location.pathname === '/college-football/pricing.html';
  const previousPage = document.referrer ? new URL(document.referrer) : null;
  const pairedPage = pricingPage ? '/college-football/for-schools.html' : '/college-football/pricing.html';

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
