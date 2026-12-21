// Draws the launcher icons from the logo SVG: the orange emblem on navy.
// node render_icon.js <path to playwright-core> <path to svg>
const path = require('path'), fs = require('fs');
const { chromium } = require(process.argv[2]);
const res = path.join(__dirname, '..', 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi');
fs.mkdirSync(res, { recursive: true });
const svg = fs.readFileSync(process.argv[3], 'utf8').replace(/<\?xml[^>]*\?>/, '');
// The emblem fills the logo's height and the left 145/900 of its width
const emblem = (h) => { const w = h * 900 / 158; return `<div style="width:${w * 145 / 900}px;height:${h}px;overflow:hidden"><div class="l" style="width:${w}px">${svg}</div></div>`; };
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const shot = async (size, html, file, transparent) => {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<!doctype html><style>html,body{margin:0;background:transparent}.l svg{width:100%;height:auto;display:block}</style><div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;${html[0]}">${html[1]}</div>`);
    await page.screenshot({ path: path.join(res, file), omitBackground: transparent });
    await page.close();
  };
  await shot(432, ['', emblem(216)], 'ic_fg.png', true);                                 // Android 8+: the system shapes it
  await shot(192, ['background:linear-gradient(135deg,#0b1b33,#1b4078);border-radius:44px;', emblem(112)], 'ic_launcher.png', true); // older Android
  await browser.close();
})();
