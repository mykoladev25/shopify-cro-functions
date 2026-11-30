/**
 * CRO test gate.
 *
 * Every test block in this folder ships "dark": it renders hidden and does
 * nothing until it is activated. That keeps the control experience identical
 * to the live theme, so an A/B tool (Intelligems, Shoplift, etc.) can merge the
 * variant into the live theme and switch it on only for the variant audience.
 *
 * A block activates when ANY of these is true:
 *  - its `data-cro-activation` is "always" (merchant turned it on permanently)
 *  - <html> has the class given in `data-cro-activation` (set by the A/B tool)
 *  - the URL has ?cro_preview=<test-id> (QA links, never shared publicly)
 *
 * Activated blocks get [data-cro-active] and fire a `cro:activated` event,
 * so analytics can tag the exposure without the block knowing the vendor.
 */
(() => {
  if (window.CroTestGate) return;

  const previewIds = new URLSearchParams(location.search).getAll('cro_preview');

  function shouldActivate(el) {
    const rule = (el.dataset.croActivation || '').trim();
    if (rule === 'always') return true;
    if (previewIds.includes(el.dataset.croTest)) return true;
    return rule !== '' && document.documentElement.classList.contains(rule);
  }

  function activate(el) {
    if (el.hasAttribute('data-cro-active')) return;
    el.setAttribute('data-cro-active', '');
    el.hidden = false;
    el.dispatchEvent(
      new CustomEvent('cro:activated', {
        bubbles: true,
        detail: { test: el.dataset.croTest },
      }),
    );
  }

  function scan(root = document) {
    root.querySelectorAll('[data-cro-test]').forEach((el) => {
      if (shouldActivate(el)) activate(el);
    });
  }

  // A/B tools often add their <html> class after first paint.
  new MutationObserver(() => scan()).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });

  // Theme editor: re-scan sections when they are re-rendered.
  document.addEventListener('shopify:section:load', (e) => scan(e.target));

  window.CroTestGate = { scan };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => scan());
  } else {
    scan();
  }
})();
