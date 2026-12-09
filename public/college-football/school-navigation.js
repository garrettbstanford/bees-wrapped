(() => {
  const schoolsPath = '/college-football/for-schools.html';
  const pricingPath = '/college-football/pricing.html';
  const root = document.documentElement;
  const backLink = document.querySelector('.site-header .back');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');

  function readPage(doc) {
    const back = doc.querySelector('.site-header .back');
    return {
      main: doc.querySelector('.page > main'),
      dialog: doc.querySelector('.add-sport-dialog'),
      backHref: back?.getAttribute('href'),
      backLabel: back?.getAttribute('aria-label'),
      headerQuote: doc.querySelector('.site-header .header-quote'),
      title: doc.title,
    };
  }
  let current = readPage(document);
  let currentUrl = new URL(location.href);
  let navigating = false;
  const pages = new Map([[currentUrl.pathname, Promise.resolve(current)]]);
  const scrollPositions = new Map();

  function loadPage(path) {
    if (!pages.has(path)) {
      const request = fetch(path).then(async response => {
        if (!response.ok) throw new Error('School page could not be loaded');
        const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
        const page = readPage(doc);
        if (!page.main || !page.backHref) throw new Error('School page is missing its content');
        return page;
      }).catch(error => {
        pages.delete(path);
        throw error;
      });
      pages.set(path, request);
    }
    return pages.get(path);
  }

  async function showPage(destination, push) {
    navigating = true;
    const direction = destination.pathname === pricingPath ? 'forward' : 'back';
    const animate = !motion.matches;
    try {
      const next = await loadPage(destination.pathname);
      scrollPositions.set(currentUrl.href, window.scrollY);
      if (current.dialog?.open) current.dialog.close();
      if (animate) {
        delete root.dataset.schoolEnter;
        root.dataset.schoolExit = direction;
        const exit = current.main.getAnimations().find(animation => animation.animationName === 'school-page-exit');
        if (exit) await exit.finished;
      }

      if (push) {
        // Both entries share this document. Let the router restore scroll after swapping the content.
        history.scrollRestoration = 'manual';
        history.pushState({ schoolFrom: currentUrl.pathname }, '', destination);
        history.scrollRestoration = 'manual';
      }
      delete root.dataset.schoolExit;
      if (animate) root.dataset.schoolEnter = direction;
      current.main.replaceWith(next.main);
      current.dialog?.remove();
      if (next.dialog) next.main.after(next.dialog);
      backLink.href = next.backHref;
      backLink.setAttribute('aria-label', next.backLabel);
      current.headerQuote?.remove();
      if (next.headerQuote) backLink.parentElement.append(next.headerQuote);
      document.title = next.title;
      current = next;
      currentUrl = destination;

      const anchor = destination.hash ? document.getElementById(destination.hash.slice(1)) : null;
      if (!push && scrollPositions.has(destination.href)) {
        window.scrollTo(0, scrollPositions.get(destination.href));
      } else if (anchor) {
        anchor.scrollIntoView();
      } else {
        window.scrollTo(0, 0);
      }

      document.dispatchEvent(new Event('school-content-changed'));
    } catch {
      delete root.dataset.schoolExit;
      if (push) location.href = destination.href;
      else location.reload();
    } finally {
      navigating = false;
    }
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute('download')) return;
    const destination = new URL(link.href);
    const pairedPath = currentUrl.pathname === schoolsPath ? pricingPath : schoolsPath;
    if (destination.origin !== location.origin || destination.pathname !== pairedPath) return;

    event.preventDefault();
    if (navigating) return;
    if (link === backLink && history.state?.schoolFrom === schoolsPath) {
      navigating = true;
      history.back();
    } else {
      showPage(destination, true);
    }
  });

  window.addEventListener('popstate', () => {
    const destination = new URL(location.href);
    if (destination.pathname === currentUrl.pathname) {
      currentUrl = destination;
    } else if ([schoolsPath, pricingPath].includes(destination.pathname)) {
      showPage(destination, false);
    }
  });

  loadPage(currentUrl.pathname === schoolsPath ? pricingPath : schoolsPath).catch(() => {});
})();
