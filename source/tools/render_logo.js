// Renders the logo SVG to assets/logo.png with a real browser, so its CSS colours are honoured.
// node render_logo.js <path to playwright-core> <path to svg>
const path = require('path'), fs = require('fs');
const { chromium } = require(process.argv[2]);
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1000, height: 300 }, deviceScaleFactor: 1 });
  const svg = fs.readFileSync(process.argv[3], 'utf8').replace(/<\?xml[^>]*\?>/, '');
  await page.setContent(`<!doctype html><body style="margin:0;background:#fff"><div id="l" style="width:900px;line-height:0">${svg}</div></body>`);
  await page.addStyleTag({ content: '#l svg{width:900px;height:auto;display:block}' });
  await (await page.$('#l')).screenshot({ path: path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'logo.png') });
  await browser.close();
})();
