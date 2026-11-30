const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 1180, height: 1500 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR ' + String(e).slice(0, 300)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });

  const body = fs.readFileSync('rareform-fitment-lab.html', 'utf8');
  fs.writeFileSync('preview.html',
    '<!doctype html><html><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    + '<style>:root{color-scheme:light}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style>'
    + '</head><body>' + body + '</body></html>');

  const t0 = Date.now();
  await p.goto('file://' + path.resolve('preview.html'), { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForTimeout(2600);
  const loadMs = Date.now() - t0;

  const first = await p.evaluate(() => {
    const t = document.body.innerText;
    const spec = [...document.querySelectorAll('.specbig')].map(e => e.innerText.replace(/\s+/g, ' '));
    const tyre = [...document.querySelectorAll('.spectyre')].map(e => e.innerText.trim());
    return {
      heading: (document.querySelector('.hero h1') || {}).innerText || null,
      pickers: document.querySelectorAll('.picker select').length,
      answer: (document.querySelector('.ansbox h3') || {}).innerText || null,
      spec, tyre,
      recipe: (document.querySelector('.recipe p') || {}).innerText || null,
      alts: document.querySelectorAll('.altbtn').length,
      sceneSvg: document.querySelectorAll('#s_scene svg').length,
      note: (document.querySelector('.ansnote') || {}).innerText || null,
    };
  });
  await p.screenshot({ path: 'simple-1.png' });

  // the camera move
  const setZoom = v => p.evaluate(val => {
    const el = document.getElementById('s_zoom');
    const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    s.call(el, String(val));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);
  await setZoom(45); await p.waitForTimeout(500);
  await p.screenshot({ path: 'simple-2-corner.png' });
  await setZoom(100); await p.waitForTimeout(500);
  await p.screenshot({ path: 'simple-3-car.png' });
  const zoomed = await p.evaluate(() => ({
    label: (document.getElementById('s_zoomlbl') || {}).innerText,
    svg: document.querySelectorAll('#s_scene svg').length,
  }));

  // change the car: Porsche
  await p.evaluate(() => {
    const el = document.getElementById('s_make');
    el.value = 'Porsche'; el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await p.waitForTimeout(1800);
  const porsche = await p.evaluate(() => ({
    model: (document.getElementById('s_model') || {}).value,
    spec: [...document.querySelectorAll('.specbig')].map(e => e.innerText.replace(/\s+/g, ' ')),
    tyre: [...document.querySelectorAll('.spectyre')].map(e => e.innerText.trim()),
    note: (document.querySelector('.ansnote') || {}).innerText.slice(0, 150),
  }));
  await setZoom(100); await p.waitForTimeout(600);
  await p.screenshot({ path: 'simple-4-porsche.png' });

  // stance change
  await p.evaluate(() => {
    const btn = document.querySelector('#s_stance button[data-v="wide"]');
    if (btn) btn.click();
  });
  await p.waitForTimeout(1800);
  const wide = await p.evaluate(() =>
    [...document.querySelectorAll('.specbig')].map(e => e.innerText.replace(/\s+/g, ' ')));

  const hs = await p.evaluate(() =>
    document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  await p.setViewportSize({ width: 400, height: 900 });
  await p.waitForTimeout(900);
  const hsPhone = await p.evaluate(() =>
    document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  await p.screenshot({ path: 'simple-5-phone.png' });

  console.log('load ms:', loadMs);
  console.log('first:', JSON.stringify(first, null, 1));
  console.log('zoomed out:', JSON.stringify(zoomed));
  console.log('porsche:', JSON.stringify(porsche));
  console.log('aggressive spec:', JSON.stringify(wide));
  console.log('h-scroll desktop/phone:', hs, '/', hsPhone);
  console.log('--- errors ---');
  console.log(errs.length ? errs.slice(0, 6).join('\n') : '(none)');
  await b.close();
})();
