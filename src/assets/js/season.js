(() => {
  const panel = document.querySelector('.calendar-panel');
  if (!panel) return;
  const buttons = [...panel.querySelectorAll('[data-period]')];
  const legacy = new Map([...panel.querySelectorAll('[data-legacy]')].map(el => [el.dataset.legacy, el]));
  const filter = document.querySelector('#calendar-filter');
  const current = String(new Date().getMonth() + 1);
  const groups = [...document.querySelectorAll('.calendar-results section')].map(section => ({
    section, cards: [...section.querySelectorAll('.season-chip')]
  }));

  function show(period) {
    const active = buttons.find(b => b.dataset.period === period) || legacy.get(period);
    const months = active.dataset.months ? active.dataset.months.split(',') : [period];
    panel.querySelector('#calendar-selection').textContent = active.getAttribute('aria-label') || active.textContent;
    buttons.forEach(b => b.setAttribute('aria-pressed', String(months.includes(b.dataset.period))));
    const note = /^\d+$/.test(period) ? period : 'guide';
    panel.querySelectorAll('[data-note]').forEach(el => { el.hidden = el.dataset.note !== note; });
    let total = 0;
    for (const {section, cards} of groups) {
      let matched = 0;
      for (const card of cards) {
        const perennial = card.dataset.perennial === 'yes';
        const found = period === 'all' || perennial ||
          card.dataset.months.split(',').some(m => months.includes(m));
        card.hidden = !found;
        if (found) matched++;
      }
      const status = section.dataset.group;
      section.hidden = !matched || (filter.value !== 'all' && filter.value !== status);
      section.querySelector('h3 span').textContent = matched;
      if (!section.hidden) total += matched;
    }
    document.querySelector('#calendar-total').textContent = total;
    document.querySelector('.season-empty').hidden = total > 0;
  }

  function restore() {
    const hash = location.hash.slice(1);
    const selected = legacy.has(hash) || buttons.some(b => b.dataset.period === hash) ? hash : current;
    const category = new URLSearchParams(location.search).get('status');
    filter.value = [...filter.options].some(o => o.value === category) ? category : 'all';
    show(selected);
  }
  function select(period) {
    const url = new URL(location.href);
    url.hash = period;
    if (filter.value === 'all') url.searchParams.delete('status');
    else url.searchParams.set('status', filter.value);
    history.replaceState(null, '', url);
    show(period);
  }
  buttons.forEach(b => b.addEventListener('click', () => select(b.dataset.period)));
  panel.querySelector('[data-today]').addEventListener('click', () => select(current));
  filter.addEventListener('change', () => {
    const hash = location.hash.slice(1);
    select(legacy.has(hash) || buttons.some(b => b.dataset.period === hash) ? hash : current);
  });
  window.addEventListener('hashchange', restore);
  window.addEventListener('pageshow', restore);
  restore();
  panel.hidden = false;
  filter.parentElement.hidden = false;
})();
