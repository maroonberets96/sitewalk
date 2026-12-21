// End-to-end test of the screens in Edge at phone size.
// node run_flow.js <path to playwright-core> <output folder>
const path = require('path'), fs = require('fs');
const { chromium } = require(process.argv[2]);
const out = process.argv[3];
const assets = path.join(__dirname, '..', 'app', 'src', 'main', 'assets');
const asserts = [];
const check = (name, ok, detail) => { asserts.push([ok, name, detail]); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' -- ' + detail : '')); };

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript({ path: path.join(__dirname, 'mock_bridge.js') });
  await page.goto('file:///' + path.join(assets, 'index.html').replace(/\\/g, '/'));
  const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
  const toast = () => page.textContent('#toast');

  // First run
  await page.waitForTimeout(1200); // launch screen clears
  await shot('00_welcome');
  await page.fill('#name', 'Test Officer');
  await page.tap('#save');
  await page.waitForSelector('#new');
  await shot('01_home');

  // Start
  await page.tap('#new');
  await page.fill('#others', "Alex Morgan, Sam Patel");
  const visible = () => page.$$eval('#propList .list-btn', (b) => b.filter((x) => !x.hidden).map((x) => x.querySelector('b').textContent));
  const initial = await visible();
  check('picker opens on communal areas only', initial.length > 20 && initial.length < 40 && initial.includes('10 Oak Lodge, London'), initial.length + ' shown');
  await shot('02_start');
  await page.fill('#search', 'ab1 2cd');
  check('search by postcode finds flats and houses', (await visible()).some((a) => a.startsWith('Flat 1A')), (await visible()).length + ' found');
  await page.fill('#search', 'oak1001');
  check('search by property key', (await visible()).length === 1 && (await visible())[0].startsWith('Rm 1, 10 Oak Lodge'), (await visible())[0]);
  await page.fill('#search', 'zzzz');
  check('no match shows nothing', (await visible()).length === 0);
  await page.fill('#search', 'oak10z1');
  await shot('02b_search');
  await page.tap('#propList .list-btn:not([hidden])');
  await page.waitForSelector('[data-form]');
  check('communal area suggests the block form', (await page.$eval('.suggested', (b) => b.dataset.form)) === 'block');
  await shot('02d_which_form');
  await page.evaluate(() => window.onBack());
  check('Back from the form screen keeps who was present', (await page.inputValue('#others')) === 'Alex Morgan, Sam Patel');
  await page.fill('#search', 'oak10z1');
  await page.tap('#propList .list-btn:not([hidden])');
  await page.tap('[data-form="block"]');
  await page.waitForSelector('[data-set="e_boundary"]');
  await shot('02c_header_long_address');

  // Finish with blanks must be refused
  await page.tap('#toFinish');
  check('blank checks are refused', (await toast()).includes('still to complete'), await toast());
  check('still on inspection screen', await page.isVisible('[data-set="e_boundary"]'));

  // All OK, then two issues
  const ids = await page.$$eval('[data-set][data-v="ok"]', (b) => b.map((x) => x.dataset.set));
  check('20 checks on the form', ids.length === 20, String(ids.length));
  for (const id of ids) await page.tap(`[data-set="${id}"][data-v="ok"]`);

  await page.tap('[data-set="e_bins"][data-v="issue"]');
  await page.tap('#toFinish');
  check('issue without comment refused', (await toast()).includes('say what is wrong'), await toast());
  await page.fill('[data-f="location"][data-id="e_bins"]', 'Rear bin store');
  await page.fill('[data-f="comment"][data-id="e_bins"]', 'Bins overflowing, rubbish on the ground – "urgent" clear-up needed');
  await page.tap('#toFinish');
  check('issue without severity refused', (await toast()).includes('severity'), await toast());
  await page.tap('[data-sev="e_bins"][data-v="Medium"]');
  await page.tap('#toFinish');
  check('issue without photo refused', (await toast()).includes('photo'), await toast());
  await page.tap('[data-photo="e_bins"]');
  await page.waitForSelector('#card-e_bins .photo img');
  await page.tap('[data-photo="e_bins"]');
  await page.waitForFunction(() => document.querySelectorAll('#card-e_bins .photo img').length === 2);
  check('typed text survives a photo', (await page.inputValue('[data-f="comment"][data-id="e_bins"]')).includes('Bins overflowing'));
  await page.$eval('#card-e_bins', (e) => e.scrollIntoView());
  await shot('03_issue_card');

  await page.tap('[data-set="i_damp"][data-v="issue"]');
  await page.fill('[data-f="location"][data-id="i_damp"]', '3rd floor bathroom');
  await page.fill('[data-f="comment"][data-id="i_damp"]', 'Black mould above the window, about one metre wide. Water leak from the bath may be the cause and needs checking by a plumber before redecorating. Tenant reports it has been getting worse over several weeks.');
  await page.tap('[data-sev="i_damp"][data-v="High"]');
  for (let i = 0; i < 5; i++) {
    const n = await page.$$eval('#card-i_damp .photo img', (x) => x.length);
    await page.tap('[data-photo="i_damp"]');
    await page.waitForFunction((k) => document.querySelectorAll('#card-i_damp .photo img').length === k + 1, n);
  }
  await page.tap('[data-set="i_meters"][data-v="na"]');
  await page.fill('[data-f="comment"][data-id="i_meters"]', 'Cupboard locked');

  await page.tap('[data-photo="general"]');
  await page.waitForSelector('[data-cap="0"]');
  await page.fill('[data-cap="0"]', 'Overview of the block');
  await page.$eval('[data-cap="0"]', (e) => e.scrollIntoView({ block: 'center' }));
  await shot('04_general_photos');

  // Draft survives a restart mid-inspection
  await page.waitForTimeout(500);
  const saved = await page.evaluate(() => JSON.parse(window.Android.readText('draft.json')));
  check('draft saved with typed caption', saved.general[0].caption === 'Overview of the block');

  // Tamper-safe text: HTML in a comment must not execute
  check('OK checks hide the comment box until asked', !(await page.$('[data-f="comment"][data-id="i_notice"]')));
  await page.tap('[data-addc="i_notice"]');
  await page.fill('[data-f="comment"][data-id="i_notice"]', '<img src=x onerror="window.__xss=1">');
  await page.tap('[data-set="i_notice"][data-v="ok"]');
  check('typed HTML is not run', !(await page.evaluate(() => window.__xss)));

  // Anything else: the officer's own checks and notes
  await page.tap('#addExtra');
  await page.waitForSelector('[data-xtext]');
  const x1 = await page.$eval('[data-xtext]', (e) => e.dataset.xtext);
  await page.tap('#toFinish');
  check('added check without wording refused', (await toast()).includes('say what you are checking'), await toast());
  await page.fill(`[data-xtext="${x1}"]`, 'Side gate latch <b>');
  await page.tap('#toFinish');
  check('added check without an answer refused', (await toast()).includes('choose OK'), await toast());
  await page.tap(`[data-set="${x1}"][data-v="issue"]`);
  await page.fill(`[data-f="location"][data-id="${x1}"]`, 'Rear of block');
  await page.fill(`[data-f="comment"][data-id="${x1}"]`, 'Latch is broken');
  await page.tap(`[data-sev="${x1}"][data-v="Low"]`);
  await page.tap('#toFinish');
  check('added check with an issue still needs a photo', (await toast()).includes('photo'), await toast());
  await page.tap(`[data-photo="${x1}"]`);
  await page.waitForSelector(`#card-${x1} .photo img`);
  check('wording survives a photo', (await page.inputValue(`[data-xtext="${x1}"]`)) === 'Side gate latch <b>');
  await page.tap('#addExtra');
  await page.waitForFunction(() => document.querySelectorAll('[data-xtext]').length === 2);
  const x2 = await page.$$eval('[data-xtext]', (e) => e[1].dataset.xtext);
  await page.fill(`[data-xtext="${x2}"]`, 'Roof terrace');
  await page.tap(`[data-set="${x2}"][data-v="ok"]`);
  await page.tap(`[data-photo="${x2}"]`);
  await page.waitForSelector(`#card-${x2} .photo img`);
  await page.tap('#addExtra');
  await page.waitForFunction(() => document.querySelectorAll('[data-xtext]').length === 3);
  const x3 = await page.$$eval('[data-xtext]', (e) => e[2].dataset.xtext);
  await page.tap(`[data-xdel="${x3}"]`);
  await page.tap('#m-yes');
  await page.waitForFunction(() => document.querySelectorAll('[data-xtext]').length === 2);
  check('added check can be removed', !(await page.$(`#card-${x3}`)));
  await page.fill('#moreNotes', 'Note written in Anything else');
  await page.$eval('#sec-gen', (e) => e.scrollIntoView());
  await shot('04b_anything_else');

  // Review
  await page.tap('#toFinish');
  await page.waitForSelector('#sig');
  check('notes from Anything else reach the finish screen', (await page.inputValue('#notes')) === 'Note written in Anything else');
  await page.fill('#notes', 'Spoke to resident in room 4 about the bins.\nFollow up next visit.');
  await shot('05_finish');
  await page.tap('#complete');
  check('unsigned report refused', (await toast()).includes('sign'), await toast());
  const box = await (await page.$('#sig')).boundingBox();
  await page.mouse.move(box.x + 30, box.y + 80);
  await page.mouse.down();
  for (let i = 1; i < 12; i++) await page.mouse.move(box.x + 30 + i * 18, box.y + 80 + Math.sin(i) * 35);
  await page.mouse.up();
  await page.tap('#complete');
  await page.waitForSelector('#share', { timeout: 30000 });
  await shot('06_done');

  const state = await page.evaluate(() => {
    const t = window.__test.files;
    const names = [...t.keys()];
    const insName = names.find((n) => n.startsWith('inspections/'));
    return { pdf: t.get(names.find((n) => n.startsWith('reports/'))), draft: t.has('draft.json'), ins: names.filter((n) => n.startsWith('inspections/')).length, saved: JSON.parse(t.get(insName)), photos: names.filter((n) => n.startsWith('photos/')).length };
  });
  check('draft cleared after finishing', !state.draft);
  check('inspection stored', state.ins === 1);
  check('added checks stored, the removed one gone', state.saved.extras.length === 2 && !state.saved.answers[x3], String(state.saved.extras.length));
  check('both photos on added checks kept', state.saved.answers[x1].photos.length === 1 && state.saved.answers[x2].photos.length === 1);
  fs.writeFileSync(path.join(out, 'report.pdf'), Buffer.from(state.pdf, 'base64'));

  await page.tap('#share');
  const sharedPdf = await page.evaluate(() => window.__test.shared[0]);
  check('share offers a named PDF', /^Common Parts, 10 Oak Lodge, London \d\d-\d\d-\d{4} Inspection \d{4}\.pdf$/.test(sharedPdf.name) && sharedPdf.mime === 'application/pdf', sharedPdf.name);
  check('report email goes to the right people', sharedPdf.to === 'officer@example.org' && sharedPdf.cc === 'repairs@example.org', sharedPdf.to + ' cc ' + sharedPdf.cc);
  check('report email subject names the property', sharedPdf.subject.startsWith('Inspection report: Common Parts, 10 Oak Lodge, London '), sharedPdf.subject);
  check('report email message has result and urgent issues', sharedPdf.body.includes('Result: 18 OK, 3 issues, 1 N/A') && sharedPdf.body.includes('- Signs of damp or mould (3rd floor bathroom)') && !sharedPdf.body.includes('Black mould'), sharedPdf.body);
  fs.writeFileSync(path.join(out, 'email.txt'), 'To: ' + sharedPdf.to + '\nCc: ' + sharedPdf.cc + '\nSubject: ' + sharedPdf.subject + '\n\n' + sharedPdf.body);

  // History and export
  await page.tap('#home');
  await page.tap('#hist');
  await page.waitForSelector('[data-r]');
  await shot('07_history');
  await page.tap('[data-r]');
  await page.waitForSelector('#del');
  await shot('08_report');
  await page.evaluate(() => window.onBack());
  await page.evaluate(() => window.onBack());
  await page.tap('#exp');
  await page.tap('[data-d="7"]');
  const xl = await page.evaluate(() => ({ b: window.__test.files.get('exports/log.xlsx'), s: window.__test.shared[window.__test.shared.length - 1] }));
  check('log shared as xlsx', xl.s.name.endsWith('.xlsx'), xl.s.name);
  check('log has no email addresses filled in', !xl.s.to);
  fs.writeFileSync(path.join(out, 'log.xlsx'), Buffer.from(xl.b, 'base64'));

  await page.evaluate(() => window.onBack());
  await page.tap('#guide');
  await shot('09_guide');
  await page.evaluate(() => window.onBack());
  await page.tap('#set');
  await shot('10_settings');
  await page.evaluate(() => window.onBack());

  // Each kind of property suggests the right form, and each form can be completed
  const suggestFor = async (q) => {
    await page.tap('#new');
    await page.fill('#search', q);
    await page.tap('#propList .list-btn:not([hidden])');
    await page.waitForSelector('[data-form]');
    const s = await page.$eval('.suggested', (b) => b.dataset.form);
    await page.evaluate(() => { window.onBack(); window.onBack(); });
    return s;
  };
  check('10 Oak Lodge room suggests hostel form', (await suggestFor('oak1001')) === 'hostel');
  check('14 Pine House room suggests hostel form', (await suggestFor('Rm 1 14 Pine House')) === 'hostel');
  check('22 Willow Hostel room suggests hostel form', (await suggestFor('Rm 1, 22 Willow Hostel')) === 'hostel');
  check('8 Cedar Court room suggests hostel form', (await suggestFor('Rm 1, 8 Cedar Court')) === 'hostel');
  check('Harbour House is not treated as a hostel', (await suggestFor('Flat 1, Rm A, Harbour')) === 'general');
  check('24 Cedar Avenue is not treated as a hostel', (await suggestFor('24A Cedar Avenue')) === 'general');
  check('permanent flat suggests property visit form', (await suggestFor('MAP001A')) === 'general');

  async function complete(q, formId, expected, title, file) {
    await page.tap('#new');
    await page.fill('#search', q);
    await page.tap('#propList .list-btn:not([hidden])');
    await page.tap(`[data-form="${formId}"]`);
    await page.waitForSelector('[data-set][data-v="ok"]');
    const list = await page.$$eval('[data-set][data-v="ok"]', (b) => b.map((x) => x.dataset.set));
    check(`${formId} form has ${expected} checks`, list.length === expected, String(list.length));
    for (const id of list) await page.tap(`[data-set="${id}"][data-v="ok"]`);
    // A Tenant ID issue must finish without a photo, and must not offer the camera
    const idCheck = list[0];
    await page.tap(`[data-set="${idCheck}"][data-v="issue"]`);
    check(`${formId}: no camera offered for Tenant ID`, !(await page.$(`[data-photo="${idCheck}"]`)));
    await page.fill(`[data-f="comment"][data-id="${idCheck}"]`, 'No ID available at the visit');
    await page.tap(`[data-sev="${idCheck}"][data-v="Low"]`);
    await page.$eval('#card-' + idCheck, (e) => e.scrollIntoView());
    await shot('11_' + formId);
    await page.tap('#toFinish');
    await page.waitForSelector('#sig');
    const b2 = await (await page.$('#sig')).boundingBox();
    await page.mouse.move(b2.x + 30, b2.y + 60); await page.mouse.down(); await page.mouse.move(b2.x + 200, b2.y + 90); await page.mouse.up();
    await page.tap('#complete');
    await page.waitForSelector('#share', { timeout: 30000 });
    const pdf = await page.evaluate(() => {
      const t = window.__test.files;
      const k = [...t.keys()].filter((n) => n.startsWith('reports/')).sort().pop();
      return t.get(k);
    });
    fs.writeFileSync(path.join(out, file), Buffer.from(pdf, 'base64'));
    await page.tap('#home');
    await page.waitForSelector('#new');
  }
  await complete('oak1001', 'hostel', 17, 'Hostel Visit Report', 'report_hostel.pdf');
  await complete('MAP001A', 'general', 15, 'Property Visit Report', 'report_general.pdf');

  await page.tap('#exp');
  await page.tap('[data-d="7"]');
  const xl2 = await page.evaluate(() => window.__test.files.get('exports/log.xlsx'));
  fs.writeFileSync(path.join(out, 'log.xlsx'), Buffer.from(xl2, 'base64'));
  await page.evaluate(() => window.onBack());
  await page.waitForSelector('#new');
  await page.waitForTimeout(3000);
  await shot('12_home_with_reports');
  await page.tap('#new');
  await page.fill('#search', 'MAP001A');
  await page.tap('#propList .list-btn:not([hidden])');
  await page.tap('[data-form="general"]');
  await page.waitForSelector('[data-set][data-v="ok"]');
  for (const id of ['g_tenant', 'g_damp', 'g_smoke']) await page.tap(`[data-set="${id}"][data-v="ok"]`);
  await page.tap('[data-set="g_boiler"][data-v="issue"]');
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('13_form_in_progress');
  await page.evaluate(() => window.onBack());
  await page.waitForSelector('#resume');
  await shot('14_home_with_draft');
  await page.tap('#discard');
  await page.tap('#m-yes');
  await page.waitForSelector('#new');

  // Every screen at phone, portrait tablet and landscape tablet: no sideways scrolling, right layout
  const noOverflow = async (label) => {
    const r = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, w: window.innerWidth }));
    check('no sideways scroll: ' + label, r.s <= r.w, r.s + ' vs ' + r.w);
  };
  const sizes = [['phone', 360, 760], ['small_phone', 320, 640], ['tablet_portrait', 800, 1280], ['tablet_landscape', 1280, 800]];
  for (const [name, w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    const snap = async (s) => { await page.waitForTimeout(900); await page.screenshot({ path: path.join(out, `${name}_${s}.png`) }); await noOverflow(`${name} ${s}`); };
    await snap('home');
    await page.tap('#hist'); await snap('history');
    await page.tap('[data-r]'); await snap('report');
    await page.evaluate(() => { window.onBack(); window.onBack(); });
    await page.tap('#exp'); await snap('export');
    await page.evaluate(() => window.onBack());
    await page.tap('#guide'); await snap('guide');
    await page.evaluate(() => window.onBack());
    await page.tap('#set'); await snap('settings');
    await page.evaluate(() => window.onBack());
    await page.tap('#new'); await snap('picker');
    await page.fill('#search', 'maple'); await snap('picker_search');
    await page.fill('#search', 'MAP41Z1');
    await page.tap('#propList .list-btn:not([hidden])'); await snap('forms');
    await page.tap('[data-form="block"]');
    await page.waitForSelector('[data-set][data-v="ok"]');
    await snap('inspect_blank');
    await page.tap('#addExtra');
    await page.fill('[data-xtext]', 'Side gate latch');
    await page.$eval('#sec-gen', (e) => e.scrollIntoView());
    await snap('inspect_anything_else');
    const ids2 = await page.$$eval('[data-set][data-v="ok"]', (b) => b.map((x) => x.dataset.set));
    for (const id of ids2) await page.tap(`[data-set="${id}"][data-v="ok"]`);
    await page.fill('[data-read="Electricity"]', String(1000 + sizes.findIndex((s) => s[0] === name) * 100));
    await page.$eval('#card-i_meters', (e) => e.scrollIntoView({ block: 'center' }));
    await snap('inspect_meters');
    await page.tap('[data-set="i_damp"][data-v="issue"]');
    await page.fill('[data-f="comment"][data-id="i_damp"]', 'Mould above the window');
    await page.tap('[data-sev="i_damp"][data-v="High"]');
    await page.tap('[data-photo="i_damp"]');
    await page.waitForSelector('#card-i_damp .photo img');
    await page.$eval('#card-i_damp', (e) => e.scrollIntoView({ block: 'center' }));
    await snap('inspect_issue');
    await page.tap('#toFinish');
    await page.waitForSelector('#sig');
    await snap('finish');
    // Rotating mid-signature must keep the signature's shape: same drawing size, drawn where the finger is
    await page.$eval('#sig', (e) => e.scrollIntoView({ block: 'center' }));
    const box2 = await (await page.$('#sig')).boundingBox();
    await page.mouse.move(box2.x + box2.width * 0.2, box2.y + box2.height * 0.5); await page.mouse.down();
    await page.mouse.move(box2.x + box2.width * 0.8, box2.y + box2.height * 0.5); await page.mouse.up();
    const sigOk = await page.evaluate(() => {
      const c = document.getElementById('sig'), x = c.getContext('2d');
      const px = x.getImageData(500, 183, 1, 3).data;
      return { w: c.width, h: c.height, inked: px[0] < 128 || px[4] < 128 || px[8] < 128 };
    });
    check(name + ': signature lands under the finger', sigOk.w === 1000 && sigOk.h === 366 && sigOk.inked, JSON.stringify(sigOk));
    await page.tap('#complete');
    await page.waitForSelector('#share', { timeout: 30000 });
    await snap('done');
    await page.tap('#home');
    await page.waitForSelector('#new');
  }
  await page.setViewportSize({ width: 360, height: 760 });

  // Clean inspection: the confetti must appear, must not block taps, and must clear itself
  await page.tap('#new');
  await page.fill('#search', 'MAP001A');
  await page.tap('#propList .list-btn:not([hidden])');
  await page.tap('[data-form="general"]');
  await page.waitForSelector('[data-set][data-v="ok"]');
  const cleanIds = await page.$$eval('[data-set][data-v="ok"]', (b) => b.map((x) => x.dataset.set));
  for (const id of cleanIds) await page.tap(`[data-set="${id}"][data-v="ok"]`);
  await page.tap('#toFinish');
  await page.waitForSelector('#sig');
  const bx = await (await page.$('#sig')).boundingBox();
  await page.mouse.move(bx.x + 40, bx.y + 40); await page.mouse.down(); await page.mouse.move(bx.x + 200, bx.y + 70); await page.mouse.up();
  await page.tap('#complete');
  await page.waitForSelector('#share', { timeout: 30000 });
  await page.waitForTimeout(800);
  check('clean inspection celebrates', !!(await page.$('#confetti')));
  await shot('15_confetti');
  await page.waitForTimeout(2000);
  check('confetti clears itself', !(await page.$('#confetti')));

  // A report saved by an older version, with no added checks, still opens
  await page.evaluate(() => window.Android.writeText('inspections/old.json', JSON.stringify({ id: 'old', ref: 'INS-OLD', formId: 'general', property: 'Old report', officer: 'Test', startedAt: '2026-01-01T09:00:00Z', finishedAt: '2026-01-01T10:00:00Z', answers: {}, general: [], notes: '', pdf: 'reports/old.pdf' })));
  await page.tap('#home');
  await page.tap('#hist');
  await page.tap('[data-r="old"]');
  await page.waitForSelector('#del');
  check('older saved report still opens', (await page.textContent('header.bar h1')).includes('Old report'));
  await page.evaluate(() => { window.onBack(); window.onBack(); });
  await page.waitForSelector('#new');

  // Follow-up, Mark the rest as OK and meters: Maple Walk had the same damp issue on all four earlier visits
  await page.tap('#new');
  await page.fill('#search', 'MAP41Z1');
  await page.tap('#propList .list-btn:not([hidden])');
  await page.tap('[data-form="block"]');
  await page.waitForSelector('[data-set][data-v="ok"]');
  check('last visit issues listed at the top', (await page.textContent('#prevBox')).includes('Signs of damp or mould'), await page.textContent('#prevBox'));
  const lastNote = await page.textContent('#card-i_damp .last-visit');
  check('last visit detail shows on the check', lastNote.includes('Mould above the window') && lastNote.includes('4 visits running'), lastNote);
  await shot('16_follow_up');
  await page.tap('[data-rest="0"]');
  await page.tap('#m-yes');
  await page.tap('[data-rest="1"]');
  await page.tap('#m-yes');
  const afterRest = await page.evaluate(() => JSON.parse(window.Android.readText('draft.json')).answers);
  check('rest marked OK and logged', afterRest.e_boundary.status === 'ok' && afterRest.e_boundary.bulk === true && afterRest.i_fire.status === 'ok');
  check('rest skips damp and meters', !afterRest.i_damp && !afterRest.i_meters);
  check('rest button goes once nothing is left', !(await page.isVisible('[data-rest="0"]')));
  await page.tap('[data-set="i_fire"][data-v="issue"]');
  const reAnswered = await page.evaluate(() => JSON.parse(window.Android.readText('draft.json')).answers.i_fire);
  check('answering one by one clears the marked-together note', reAnswered.status === 'issue' && !reAnswered.bulk);
  await page.tap('[data-set="i_fire"][data-v="ok"]');
  await page.tap('[data-set="i_damp"][data-v="ok"]');
  await page.tap('[data-set="i_meters"][data-v="ok"]');
  await page.tap('#toFinish');
  check('OK on meters needs a reading', (await toast()).includes('enter a meter reading'), await toast());
  await page.fill('[data-read="Electricity"]', 'abc');
  await page.tap('#toFinish');
  check('meter reading must be a number', (await toast()).includes('must be numbers'), await toast());
  check('non-number warned as you type', (await page.textContent('#mw-Electricity')).includes('Numbers only'));
  check('last reading shown', (await page.textContent('#mw-Electricity')).includes('Last: 1300'), await page.textContent('#mw-Electricity'));
  await page.fill('[data-read="Electricity"]', '900');
  check('lower reading warned', (await page.textContent('#mw-Electricity')).includes('Lower than the last reading'));
  await page.fill('[data-read="Electricity"]', '99999');
  check('big jump warned', (await page.textContent('#mw-Electricity')).includes('Much higher use'));
  await page.$eval('#card-i_meters', (e) => e.scrollIntoView({ block: 'center' }));
  await shot('17_meter_warning');
  await page.fill('[data-read="Electricity"]', '1,400');
  check('normal reading has no warning', !(await page.textContent('#mw-Electricity')).includes('Please check'));
  await page.tap('#toFinish');
  await page.waitForSelector('#sig');
  await page.$eval('#sig', (e) => e.scrollIntoView({ block: 'center' }));
  const by = await (await page.$('#sig')).boundingBox();
  await page.mouse.move(by.x + 40, by.y + 40); await page.mouse.down(); await page.mouse.move(by.x + 200, by.y + 70); await page.mouse.up();
  await page.tap('#complete');
  await page.waitForSelector('#share', { timeout: 30000 });
  const fu = await page.evaluate(() => { const t = window.__test.files; const k = [...t.keys()].filter((n) => n.startsWith('inspections/') && !n.includes('old')).sort().pop(); const r = [...t.keys()].filter((n) => n.startsWith('reports/')).sort().pop(); return { i: JSON.parse(t.get(k)), pdf: t.get(r) }; });
  check('meter reading compared and stored', fu.i.answers.i_meters.meterLog[0].value === 1400 && fu.i.answers.i_meters.meterLog[0].prev === 1300, JSON.stringify(fu.i.answers.i_meters.meterLog));
  fs.writeFileSync(path.join(out, 'report_follow_up.pdf'), Buffer.from(fu.pdf, 'base64'));
  await page.tap('#share');
  const fuMail = await page.evaluate(() => window.__test.shared[window.__test.shared.length - 1]);
  check('email says what happened to last visit\'s issues', fuMail.body.includes('From last visit: 1 fixed, 0 still there'), fuMail.body);

  // View the report, from the finish screen and from Past reports
  await page.tap('#viewPdf');
  await page.waitForFunction(() => document.querySelectorAll('.pdf-page img').length === 2);
  await page.tap('[data-zoom="200"]');
  check('zoom makes the page wider', await page.$eval('#pg-0', (e) => e.offsetWidth > e.parentElement.clientWidth));
  check('zoom does not scroll the whole screen sideways', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await shot('18_viewer');
  await page.evaluate(() => window.onBack());
  await page.waitForSelector('#share');
  check('Back from the viewer returns to the same screen', !!(await page.$('#viewPdf')));
  await page.tap('#home');

  // Search and filter Past reports
  await page.tap('#hist');
  await page.waitForSelector('[data-r]');
  const shownReports = () => page.$$eval('[data-r]', (b) => b.filter((x) => !x.hidden).length);
  const totalReports = await shownReports();
  await page.fill('#search', 'old report');
  check('search finds a report by address', (await shownReports()) === 1);
  await page.fill('#search', 'INS-OLD');
  check('search finds a report by reference', (await shownReports()) === 1);
  await page.fill('#search', 'zzzz');
  check('no matching report says so', (await shownReports()) === 0 && await page.isVisible('#noMatch'));
  await page.fill('#search', '');
  await page.tap('[data-show="unsent"]');
  const unsentN = await shownReports();
  check('filter shows only reports not sent', unsentN > 0 && unsentN < totalReports, unsentN + ' of ' + totalReports);
  await page.tap('[data-show="issues"]');
  check('filter shows only reports with issues', (await page.$$eval('[data-r]:not([hidden]) .badge', (b) => b.every((x) => x.classList.contains('bad')))));
  await page.tap('[data-show="all"]');
  check('All shows everything again', (await shownReports()) === totalReports);
  await shot('19_history_filters');
  await page.tap('[data-r]:not([data-r="old"])');
  await page.waitForSelector('#viewPdf');
  await page.tap('#viewPdf');
  await page.waitForSelector('.pdf-page img');
  await page.evaluate(() => window.onBack());
  await page.waitForSelector('#del');
  check('Back from the viewer returns to the report', true);
  await page.evaluate(() => { window.onBack(); window.onBack(); });
  await page.waitForSelector('#new');

  await page.tap('#exp');
  await page.tap('[data-d="7"]');
  const xl3 = await page.evaluate(() => window.__test.files.get('exports/log.xlsx'));
  fs.writeFileSync(path.join(out, 'log_full.xlsx'), Buffer.from(xl3, 'base64'));

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = asserts.filter((a) => !a[0]).length;
  console.log(`\n${asserts.length - failed}/${asserts.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('TEST CRASHED:', e); process.exit(2); });
