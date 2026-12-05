/* The video stage's controls, driven by make.mjs and tech.mjs through window.stage. */
  const $ = s => document.querySelector(s), SCALE = 1.2;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const app = () => $('#app').contentWindow, doc = () => app().document;
  const elOf = sel => typeof sel === 'string' ? doc().querySelector(sel) : sel;   // a selector inside the app, or an element
  let px = 1500, py = 900;
  window.stage = {
    get T() { return app().__taskerSample; },   // the app's sample hook
    async load(url) { $('#app').src = url; await new Promise(r => $('#app').onload = r); for (let i = 0; i < 200 && !(app().__taskerSample?.S.lastLoad > 0); i++) await sleep(50); },
    caption(h, p) { const c = $('#cap'); c.classList.add('out'); setTimeout(() => { c.querySelector('h1').textContent = h; c.querySelector('p').textContent = p || ''; c.classList.remove('out'); }, h ? 420 : 0); },
    card(html) { $('#card').innerHTML = html || ''; $('#card').classList.toggle('on', !!html); },
    blur(on) { $('#win').classList.toggle('blur', on); },
    pic(src) { if (src) $('#pic img').src = src; $('#pic').classList.toggle('on', !!src); },
    /* The pointer, in stage coordinates of an element inside the app. */
    where(sel, dx = .5, dy = .5) {
      const el = elOf(sel); if (!el) throw new Error('no element ' + sel);
      el.scrollIntoView?.({ block: 'nearest' });
      const r = el.getBoundingClientRect(), f = $('#app').getBoundingClientRect();
      return [f.left + (r.left + r.width * dx) * SCALE, f.top + (r.top + r.height * dy) * SCALE];
    },
    async point(sel, dx, dy) { const [x, y] = this.where(sel, dx, dy); $('#ptr').classList.add('on'); $('#ptr').style.transform = `translate(${x - 6}px,${y - 4}px)`; px = x; py = y; await sleep(750); },
    async click(sel, dx, dy) {
      await this.point(sel, dx, dy);
      const r = document.createElement('div'); r.className = 'ring'; r.style.left = px + 'px'; r.style.top = py + 'px'; document.body.append(r); setTimeout(() => r.remove(), 700);
      elOf(sel).click(); await sleep(250);
    },
    hidePtr() { $('#ptr').classList.remove('on'); },
    async type(sel, text, ms = 55) { const el = doc().querySelector(sel); el.focus(); el.value = ''; for (const ch of text) { el.value += ch; el.dispatchEvent(new (app().Event)('input', { bubbles: true })); await sleep(ms); } },
    set(sel, v) { const el = doc().querySelector(sel); el.value = v; el.dispatchEvent(new (app().Event)('input', { bubbles: true })); el.dispatchEvent(new (app().Event)('change', { bubbles: true })); },
    find(sel, text) { return [...doc().querySelectorAll(sel)].find(e => e.textContent.includes(text)); },
  };
