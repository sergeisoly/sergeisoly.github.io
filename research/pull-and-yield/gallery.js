// The URL names the research page. Readers can share it or return to it with Back.
const pages = Array.from(document.querySelectorAll('article.stand'));
const picker = document.getElementById('picker');
const previous = document.getElementById('prev');
const next = document.getElementById('next');
const format = document.getElementById('format');
const narrow = matchMedia('(max-width: 1180px)');
const label = document.title;
let reading = false;

function fit() {
  const flowing = reading || narrow.matches;
  document.body.classList.toggle('reading', reading);
  document.body.classList.toggle('flowing', flowing);
  const scale = Math.min(1, (document.documentElement.clientWidth - 40) / 1440);
  for (const page of pages) page.style.zoom = flowing ? '' : scale;
  document.querySelectorAll('.stand:not([hidden]) .py-scroll, .stand:not([hidden]) .py-table').forEach(el => {
    if (flowing && el.scrollWidth > el.clientWidth + 1) {
      el.setAttribute('tabindex', '0');
      el.setAttribute('role', 'region');
      el.setAttribute('aria-label', 'Scroll horizontally for the rest of this figure');
    } else {
      for (const attr of ['tabindex', 'role', 'aria-label']) el.removeAttribute(attr);
    }
  });
}

function show() {
  const page = pages.find(p => p.id === location.hash.slice(1)) || pages[0];
  const index = pages.indexOf(page);
  for (const p of pages) p.hidden = p !== page;
  picker.value = page.id;
  document.title = page.querySelector('h1').innerText + ' · ' + label;
  document.getElementById('catalogue').href = 'index.html#study-' + page.id;
  if (index) previous.href = '#' + pages[index - 1].id;
  else previous.removeAttribute('href');
  previous.setAttribute('aria-disabled', String(index === 0));
  next.href = pages[index + 1] ? '#' + pages[index + 1].id : 'index.html#gallery';
  next.setAttribute('aria-label', pages[index + 1] ? 'Next page' : 'Return to gallery');
  fit();
  window.scrollTo(0, 0);
}

// Keep wide figures and tables at a legible scale without widening the page.
for (const el of document.querySelectorAll('.panel > svg[viewBox], .panel > table, .panel > .mat22')) {
  const plot = el.matches('svg');
  const container = document.createElement('div');
  container.className = plot ? 'py-scroll' : 'py-table';
  if (plot) {
    const width = el.viewBox.baseVal.width;
    container.style.setProperty('--plot-width', (width > 420 ? Math.round(width * .96) : Math.min(width,315)) + 'px');
  }
  el.before(container);
  container.append(el);
}

picker.addEventListener('change', () => { location.hash = picker.value; });
format.addEventListener('click', () => {
  reading = !reading;
  format.setAttribute('aria-pressed', String(reading));
  format.textContent = reading ? 'Slide view' : 'Reading view';
  fit();
  window.scrollTo(0,0);
});
document.getElementById('print').addEventListener('click', () => window.print());
window.addEventListener('resize', fit);
window.addEventListener('hashchange', show);
window.addEventListener('keydown', event => {
  if (event.target.closest('select,input,button,textarea,[tabindex="0"]') || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault();
    (event.key === 'ArrowRight' ? next : previous).click();
  }
});
show();
