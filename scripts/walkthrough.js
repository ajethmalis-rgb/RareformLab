const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

/* A real job, driven through the published build:
   E30 325i, 55/60 mm drop on coilovers, rolled arches, 16in three-piece. */

(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 1120 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR ' + String(e).slice(0, 260)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 260)); });

  const body = fs.readFileSync('rareform-fitment-lab.html', 'utf8');
  fs.writeFileSync('preview.html',
    '<!doctype html><html><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    + '<style>:root{color-scheme:light}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style>'
    + '</head><body>' + body + '</body></html>');

  const setSelect = (id, v) => p.evaluate(([i, val]) => {
    const el = document.getElementById(i);
    el.value = val;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, [id, String(v)]);

  const setRange = (id, v) => p.evaluate(([i, val]) => {
    const el = document.getElementById(i);
    const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    s.call(el, String(val));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, [id, String(v)]);

  // these fields listen on `input`; fire both so the helper works either way
  const setInput = (id, v) => p.evaluate(([i, val]) => {
    const el = document.getElementById(i);
    const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    s.call(el, String(val));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, [id, String(v)]);

  const clickSeg = (segId, v) => p.evaluate(([s, val]) => {
    const btn = document.querySelector('#' + s + ' button[data-v="' + val + '"]');
    if (btn) btn.click();
  }, [segId, v]);

  const readout = () => p.evaluate(() => {
    const t = id => (document.getElementById(id) || {}).innerText || '';
    return {
      verdictClass: document.getElementById('verdict').className,
      verdict: t('vhead').replace(/\n+/g, ' | '),
      meta: t('vmeta').replace(/\n+/g, ' | '),
      flags: t('flags').replace(/\n+/g, ' | ').slice(0, 300),
      geom: t('geom').replace(/\n+/g, ' | ').slice(0, 420),
      deltas: t('deltas').replace(/\n+/g, ' | ').slice(0, 300),
      fixes: t('fixes').replace(/\n+/g, ' | ').slice(0, 260),
    };
  });

  await p.goto('file://' + path.resolve('preview.html'), { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForTimeout(2200);

  // ---- 1. the car
  await setSelect('vehsel', 'e30');
  await setSelect('pkgsel', 'coilover_short_stroke');
  await setRange('dropF', 55);
  await setRange('dropR', 60);
  await clickSeg('archseg', 'rolled');
  await p.waitForTimeout(700);

  // ---- 2. the build: 16in, 2.5in lip + 5.5in barrel
  await setSelect('dia', 16);
  await setSelect('lip', 2.5);
  await setSelect('barrel', 5.5);
  await setSelect('pad', 3.5);
  await setSelect('sec', 205);
  await setSelect('asp', 45);
  await p.waitForTimeout(900);
  const asBuilt = await readout();
  await p.screenshot({ path: 'wt-1-section.png' });

  // ---- 3. the other two drawings
  await clickSeg('viewseg', 'arch');
  await p.waitForTimeout(800);
  await p.screenshot({ path: 'wt-2-headon.png' });
  await clickSeg('viewseg', 'face');
  await p.waitForTimeout(800);
  await p.screenshot({ path: 'wt-3-build.png' });
  await clickSeg('viewseg', 'section');

  // ---- 4. prove offset is an OUTPUT: change only the pad depth
  await setSelect('pad', 2.5);
  await p.waitForTimeout(700);
  const shallowPad = await readout();
  await setSelect('pad', 4.5);
  await p.waitForTimeout(700);
  const deepPad = await readout();
  await setSelect('pad', 3.5);
  await p.waitForTimeout(700);

  // ---- 5. the contribution loop: accept the three seeded examples
  await p.evaluate(() => {
    const btn = [...document.querySelectorAll('#navseg button')].find(b => b.dataset.v === 'review');
    btn.click();
  });
  await p.waitForTimeout(900);
  for (let i = 0; i < 5; i++) {
    const btn = await p.$('.rv-acc');
    if (!btn) break;
    await btn.click();
    await p.waitForTimeout(400);
  }
  await p.evaluate(() => {
    const t = [...document.querySelectorAll('#rvtabs button')].find(b => b.dataset.v === 'variants');
    if (t) t.click();
  });
  await p.waitForTimeout(900);
  await p.screenshot({ path: 'wt-4-consensus.png' });

  // ---- 6. back to the studio, same build, now on measured geometry
  await p.evaluate(() => {
    const btn = [...document.querySelectorAll('#navseg button')].find(b => b.dataset.v === 'studio');
    btn.click();
  });
  await p.waitForTimeout(1600);
  const afterEvidence = await readout();
  await p.screenshot({ path: 'wt-5-after.png' });

  // ---- 7. the owner measures their own car: the fastest path to a real answer
  await setInput('m_arch', 318);
  await setInput('m_lip', 92);
  await setInput('m_inner', 168);
  await setInput('m_trav', 54);
  await setInput('m_well', 455);
  await setInput('camb', -1.4);
  await p.waitForTimeout(1200);
  const selfMeasured = await readout();
  await p.screenshot({ path: 'wt-6-selfmeasured.png' });

  // ---- 8. the RFQ a builder actually receives
  const brief = await p.evaluate(() =>
    document.getElementById('brief').textContent.split('\n').slice(0, 46).join('\n'));

  console.log('=== AS BUILT (chassis estimate) ===');
  console.log(' verdict :', asBuilt.verdict);
  console.log(' binding :', asBuilt.meta);
  console.log(' geometry:', asBuilt.geom);
  console.log(' deltas  :', asBuilt.deltas);
  console.log(' fixes   :', asBuilt.fixes);
  console.log('\n=== OFFSET IS AN OUTPUT (only pad depth changed) ===');
  const et = s => (s.verdict.match(/ET-?\d+/) || ['?'])[0];
  const lip = s => (s.geom.match(/Visible outer lip\s*\|?\s*([\d.]+")/) || [])[1];
  console.log(' pad 2.5in ->', et(shallowPad), '| lip', lip(shallowPad));
  console.log(' pad 3.5in ->', et(asBuilt), '| lip', lip(asBuilt));
  console.log(' pad 4.5in ->', et(deepPad), '| lip', lip(deepPad));
  console.log('\n=== AFTER THREE PEOPLE MEASURED THE CHASSIS ===');
  console.log(' verdict :', afterEvidence.verdict);
  console.log(' binding :', afterEvidence.meta);
  console.log(' flags   :', afterEvidence.flags);
  console.log('\n=== AFTER THE OWNER MEASURED THEIR OWN CAR ===');
  console.log(' verdict :', selfMeasured.verdict);
  console.log(' binding :', selfMeasured.meta);
  console.log(' flags   :', selfMeasured.flags);
  console.log('\n=== BUILDER RFQ (first 46 lines) ===');
  console.log(brief);
  console.log('\nerrors:', errs.length ? errs.join('\n') : '(none)');
  await b.close();
})();
