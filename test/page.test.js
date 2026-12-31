// Tests of index.html in a real browser (Chromium via Playwright). Run with: npm test
// The links people already shared must keep working: the page is in English,
// and with ?he (also with more parameters, e.g. ?he&fbclid=...) it is in Hebrew.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const { languages } = require('../scripts/build-lang.js');

const root = path.join(__dirname, '..');
const allLanguages = ['en'].concat(Object.keys(languages));
const pageOf = lang => lang === 'en' ? '/' : `/${lang}/`;
// the lang attribute of a page: zh is zh-CN and zh-tw is zh-TW
const htmlLangOf = lang => (languages[lang] && languages[lang].htmlLang) || lang;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8',
                '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let server, base, browser;

before(async () => {
  server = http.createServer((req, res) => {
    let file = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (file.endsWith('/')) {file += 'index.html';}
    const full = path.join(root, file);
    if (!full.startsWith(root) || !fs.existsSync(full)) {res.writeHead(404); res.end(); return;}
    res.writeHead(200, { 'Content-Type': types[path.extname(full)] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  server?.close();
});

async function open(url, locale = 'en-GB') {
  const page = await browser.newPage({ locale });
  const errors = [];
  const missing = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.url().startsWith(base) && r.status() >= 400) {missing.push(r.url());} });
  // no internet in the tests: analytics, fonts and share buttons are not needed
  await page.route(url => !url.href.startsWith(base), route => route.abort());
  await page.goto(base + url);
  return { page, errors, missing };
}

async function language(page) {
  return page.evaluate(() => ({
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    title: document.title,
    heading: document.querySelector('h1').textContent,
  }));
}

for (const url of ['/', '/index.html']) {
  test(`${url} is in English`, async () => {
    const { page, errors } = await open(url);
    const l = await language(page);
    assert.equal(l.lang, 'en');
    assert.equal(l.dir, '');
    assert.equal(l.title, 'How Long Do Clothes Take to Air Dry? Calculator by Weather');
    assert.equal(l.heading, 'Clothesline drying time calculator');
    assert.equal(await page.textContent('.lang[aria-current="page"]'), 'English');
    assert.equal(await page.textContent('.lang-current'), 'English');
    assert.deepEqual(errors, []);
    await page.close();
  });
}

test('/he/ is in Hebrew, also without JavaScript (for search engines and AI crawlers)', async () => {
  const { page, errors, missing } = await open('/he/', 'he-IL');
  const l = await language(page);
  assert.equal(l.lang, 'he');
  assert.equal(l.dir, 'rtl');
  assert.equal(l.title, 'כמה זמן לוקח לכביסה להתייבש? מחשבון זמן ייבוש כביסה על חבל');
  assert.equal(l.heading, 'מחשבון לחישוב זמן ייבוש הכביסה');
  assert.equal(await page.textContent('.lang[aria-current="page"]'), 'עברית');
  assert.equal(await page.textContent('.lang-current'), 'עברית');
  assert.equal(await page.textContent('#temp-unit'), 'צלזיוס');
  assert.equal(await page.textContent('[data-i18n="contact"]'), 'צור קשר');
  assert.equal(await page.getAttribute('[data-i18n="contact"]', 'href'), 'https://forms.gle/FJx3CNFUcExcG9Fn9');
  assert.equal(await page.getAttribute('.a2a_kit', 'data-a2a-url'), 'https://bambiker.github.io/drycloth/he/');
  assert.deepEqual(errors, []);
  assert.deepEqual(missing, [], 'files the Hebrew page could not load');
  await page.close();

  // the HTML itself is Hebrew, before any JavaScript runs
  const raw = fs.readFileSync(path.join(root, 'he', 'index.html'), 'utf8');
  assert.match(raw, /<html lang="he" dir="rtl">/);
  assert.match(raw, /<h1 data-i18n="heading">מחשבון לחישוב זמן ייבוש הכביסה<\/h1>/);
  assert.doesNotMatch(raw, /Clothesline drying time calculator<\/h1>/);
});

// links people already shared keep working
for (const [url, expected] of [['/?he', '/he/'], ['/index.html?he', '/he/'], ['/?he&fbclid=abc', '/he/?fbclid=abc'],
                               ['/index.html?utm_source=x&he', '/he/?utm_source=x']]) {
  test(`${url} goes to the Hebrew page`, async () => {
    const { page, errors } = await open(url, 'he-IL');
    await page.waitForURL(base + expected);
    assert.equal((await language(page)).lang, 'he');
    assert.deepEqual(errors, []);
    await page.close();
  });
}

test('the language menu leads from every page to every language', async () => {
  const { page } = await open('/');
  for (const [i, from] of allLanguages.entries()) {
    await page.goto(base + pageOf(from));
    // every link of the menu goes to its language
    const links = await page.$$eval('.lang', links => links.map(a => [a.dataset.lang, a.href]));
    // the menu is ordered by region, so the comparison is in alphabetical order
    assert.deepEqual(links.sort(), allLanguages.map(to => [to, base + pageOf(to)]).sort(), `the menu of ${from}`);
    // the menu opens, and choosing a language goes there
    assert.ok(!(await page.isVisible('.lang-list')));
    await page.click('.langs summary');
    assert.ok(await page.isVisible('.lang-list'));
    const to = allLanguages[(i + 1) % allLanguages.length];
    await page.click(`.lang[data-lang="${to}"]`);
    await page.waitForURL(base + pageOf(to));
    assert.equal((await language(page)).lang, htmlLangOf(to), `from ${from} to ${to}`);
  }
  // a click outside closes the menu
  await page.click('.langs summary');
  await page.click('h1');
  assert.ok(!(await page.isVisible('.lang-list')));
  await page.close();
});

test('the calculator works in both languages', async () => {
  for (const [url, expected] of [['/', '9 hours and 40 minutes'], ['/he/', '9 שעות ו-40 דקות']]) {
    const { page, errors } = await open(url);
    await page.fill('#temp', '25');
    await page.fill('#humid', '50');
    await page.click('#btncalc');
    assert.equal(await page.textContent('#result'), expected);
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test('canonical address by language', async () => {
  for (const [url, canonical] of [['/', 'https://bambiker.github.io/drycloth/'], ['/index.html', 'https://bambiker.github.io/drycloth/'],
                                   ['/he/', 'https://bambiker.github.io/drycloth/he/']]) {
    const { page } = await open(url);
    assert.equal(await page.getAttribute('link[rel=canonical]', 'href'), canonical);
    assert.equal(await page.locator('link[rel=canonical]').count(), 1);
    assert.equal(await page.getAttribute('link[hreflang=he]', 'href'), 'https://bambiker.github.io/drycloth/he/');
    await page.close();
  }
});

test('structured data (JSON-LD) is valid and its example matches the calculator', async () => {
  const { page } = await open('/');
  const data = await page.evaluate(() =>
    [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent)));
  assert.deepEqual(data.map(d => d['@type']), ['WebApplication', 'FAQPage']);
  assert.ok(data[1].mainEntity.length > 0);
  for (const q of data[1].mainEntity) {
    assert.equal(q['@type'], 'Question');
    assert.ok(q.name && q.acceptedAnswer.text);
  }
  // llms.txt: "at 25°C, 50% humidity and no wind, a 2 mm towel dries in about 10 hours"
  const hours = await page.evaluate(() => calc(25, 50, 0, 2));
  assert.equal(Math.round(hours), 10);
  assert.match(fs.readFileSync(path.join(root, 'llms.txt'), 'utf8'), /about 10 hours/);
  await page.close();
});

test('the Hebrew page has its own Hebrew structured data and share preview', async () => {
  const { page } = await open('/he/');
  const data = await page.evaluate(() =>
    [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent)));
  assert.deepEqual(data.map(d => d['@type']), ['WebApplication', 'FAQPage']);
  assert.equal(data[0].url, 'https://bambiker.github.io/drycloth/he/');
  assert.equal(data[1].mainEntity.length, 13);
  assert.equal(await page.getAttribute('meta[property="og:url"]', 'content'), 'https://bambiker.github.io/drycloth/he/');
  assert.equal(await page.getAttribute('meta[property="og:locale"]', 'content'), 'he_IL');
  await page.close();
});

test('share preview (Open Graph) points to files that exist', async () => {
  const { page } = await open('/');
  const image = await page.getAttribute('meta[property="og:image"]', 'content');
  const local = image.replace('https://bambiker.github.io/drycloth/', '/');
  assert.equal((await page.request.get(base + local)).status(), 200);
  assert.ok(await page.getAttribute('meta[property="og:title"]', 'content'));
  assert.ok(await page.getAttribute('meta[property="og:description"]', 'content'));
  await page.close();
});

test('sitemap.xml is valid and lists all the languages', async () => {
  const { page } = await open('/');
  const urls = await page.evaluate(async () => {
    const xml = new DOMParser().parseFromString(await (await fetch('sitemap.xml')).text(), 'application/xml');
    if (xml.querySelector('parsererror')) {return null;}
    return [...xml.getElementsByTagName('loc')].map(l => l.textContent);
  });
  assert.deepEqual(urls.sort(), allLanguages.map(l => 'https://bambiker.github.io/drycloth' + pageOf(l)).sort());
  await page.close();
});

test('in Israel the default is Celsius, also when the browser is in English (US)', async () => {
  const page = await browser.newPage({ locale: 'en-US', timezoneId: 'Asia/Jerusalem' });
  await page.route(url => !url.href.startsWith(base), route => route.abort());
  for (const url of ['/', '/he/']) {
    await page.goto(base + url);
    assert.equal(await page.isChecked('input[value=metric]'), true);
    assert.equal(await page.textContent('#wind-unit'), url === '/' ? 'km/h' : 'קמ"ש');
  }
  await page.close();
});

test('the units the user chose are remembered on the next visit', async () => {
  const context = await browser.newContext({ locale: 'en-US', timezoneId: 'Asia/Jerusalem' });
  const page = await context.newPage();
  await page.route(url => !url.href.startsWith(base), route => route.abort());
  await page.goto(base + '/');
  await page.click('label:has(input[value=imperial])');
  await page.reload();
  assert.equal(await page.isChecked('input[value=imperial]'), true);
  assert.equal(await page.textContent('#temp-unit'), '°F');
  await context.close();
});

test('choosing what is hung instead of the thickness', async () => {
  const { page, errors } = await open('/');
  await page.fill('#temp', '25');
  await page.fill('#humid', '50');
  await page.click('#btncalc');
  assert.equal(await page.textContent('#result'), '9 hours and 40 minutes'); // towel, the default
  await page.click('label:has(input[name=fabric][value="1"])');
  await page.click('#btncalc');
  assert.equal(await page.textContent('#result'), '4 hours and 50 minutes'); // T-shirt
  assert.equal(await page.isVisible('#width'), false);
  await page.click('label:has(input[name=fabric][value=jeans])');
  assert.equal(await page.textContent('#result'), '14 hours and 35 minutes'); // 1.5 times the towel, because of the seams
  await page.click('label:has(input[name=fabric][value=other])');
  assert.equal(await page.isVisible('#width'), true);
  await page.fill('#width', '1');
  await page.click('#btncalc');
  assert.equal(await page.textContent('#result'), '4 hours and 50 minutes');
  assert.deepEqual(errors, []);
  await page.close();

  const he = await open('/he/');
  assert.equal(await he.page.textContent('[data-i18n="fabric1"]'), 'חולצה קצרה');
  assert.equal(await he.page.textContent('[data-i18n="mm2"]'), '2 מ"מ');
  await he.page.close();
});

test('the hanging time is now by default and can be changed', async () => {
  const { page, errors } = await open('/');
  const now = await page.evaluate(() => [hangInput.value, localInputValue(new Date())]);
  assert.equal(now[0], now[1]);
  // hang tomorrow at 08:00: a towel at 25°C and 50% takes about 9.7 hours, dry around 17:42
  const tomorrow = await page.evaluate(() => {
    const d = new Date(Date.now() + 24 * 3600 * 1000);
    return localInputValue(d).slice(0, 10) + 'T08:00';
  });
  await page.fill('#hangtime', tomorrow);
  await page.fill('#temp', '25');
  await page.fill('#humid', '50');
  await page.click('#btncalc');
  assert.match(await page.textContent('#statusmsg'), /17:42/);
  // back to now
  await page.click('#hangnow');
  assert.equal(await page.evaluate(() => hangInput.dataset.chosen), '');
  assert.deepEqual(errors, []);
  await page.close();
});

// the width and height written in a PNG file
function pngSize(file) {
  const data = fs.readFileSync(file);
  return `${data.readUInt32BE(16)}x${data.readUInt32BE(20)}`;
}

test('each page has an app manifest with icons of the right size', async () => {
  for (const [url, manifestFile, lang] of [['/', 'manifest.webmanifest', 'en'], ['/he/', 'he/manifest.webmanifest', 'he']]) {
    const { page, missing } = await open(url);
    const href = await page.evaluate(() => document.querySelector('link[rel=manifest]').href);
    assert.equal(href, base + '/' + manifestFile);
    const manifest = JSON.parse(fs.readFileSync(path.join(root, manifestFile), 'utf8'));
    assert.equal(manifest.lang, lang);
    assert.equal(manifest.display, 'standalone');
    assert.ok(manifest.icons.some(icon => icon.sizes === '512x512' && icon.purpose === 'maskable'));
    for (const icon of manifest.icons) {
      const file = path.join(root, path.dirname(manifestFile), icon.src);
      assert.equal(pngSize(file), icon.sizes, icon.src);
    }
    // the iPhone icon
    const appleIcon = await page.evaluate(() => document.querySelector('link[rel=apple-touch-icon]').href);
    assert.equal((await page.request.get(appleIcon)).status(), 200);
    assert.equal(await page.getAttribute('meta[name=theme-color]', 'content'), '#3d8fd9');
    assert.deepEqual(missing, []);
    await page.close();
  }
});

test('the service worker covers both pages', async () => {
  for (const url of ['/', '/he/']) {
    const { page } = await open(url);
    const scope = await page.evaluate(() => navigator.serviceWorker.ready.then(registration => registration.scope));
    assert.equal(scope, base + '/');
    await page.close();
  }
});

test('the install button uses the browser install prompt when there is one', async () => {
  const { page, errors } = await open('/');
  // what Chrome and Edge send when the site can be installed
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt');
    event.prompt = () => { window.prompted = true; };
    event.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(event);
  });
  assert.equal(await page.isVisible('#install'), true);
  await page.click('#install');
  assert.equal(await page.evaluate(() => window.prompted), true);
  assert.equal(await page.isVisible('#install'), false);
  assert.deepEqual(errors, []);
  await page.close();
});

test('without an install prompt the install button shows how to install from the browser menu', async () => {
  // Chrome after the prompt was dismissed, Firefox and Samsung Internet on Android: no beforeinstallprompt event
  const { page, errors } = await open('/he/');
  assert.equal(await page.isVisible('#install'), true);
  assert.equal(await page.isVisible('#installmenu'), false);
  await page.click('#install');
  assert.equal(await page.isVisible('#installmenu'), true);
  assert.equal(await page.isVisible('#installhint'), false);
  assert.match(await page.textContent('#installmenu'), /בתפריט של הדפדפן/);
  assert.deepEqual(errors, []);
  await page.close();
});

for (const [name, userAgent, visible, hint] of [
  ['Firefox on a computer', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0', false],
  ['Safari on a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', false],
  ['Firefox on Android', 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0', true, '#installmenu'],
  ['Facebook on iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0.0]', true, '#installmenu'],
  ['WhatsApp on Android', 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36', true, '#installmenu'],
]) {
  test(`the install button in ${name}`, async () => {
    const context = await browser.newContext({ userAgent, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.route(url => !url.href.startsWith(base), route => route.abort());
    await page.goto(base + '/');
    assert.equal(await page.isVisible('#install'), visible);
    if (visible) {
      await page.click('#install');
      assert.equal(await page.isVisible(hint), true);
    }
    await context.close();
  });
}

test('on iPhone the install button shows how to add the site from Safari', async () => {
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.route(url => !url.href.startsWith(base), route => route.abort());
  await page.goto(base + '/he/');
  assert.equal((await page.textContent('#install')).trim(), 'הוספה למסך הבית');
  assert.equal(await page.isVisible('#installhint'), false);
  await page.click('#install');
  assert.equal(await page.isVisible('#installhint'), true);
  assert.match(await page.textContent('#installhint'), /הוסף למסך הבית/);
  await context.close();
});

test('after the forecast the page goes to the answer, and a different item is calculated right away', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem', geolocation: { latitude: 32, longitude: 35 }, permissions: ['geolocation'] });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(url => !url.href.startsWith(base) && !url.href.includes('open-meteo'), route => route.abort());
  const n = 168;
  await page.route(/open-meteo/, route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ hourly: {
    temperature_2m: Array(n).fill(25), relative_humidity_2m: Array(n).fill(50), precipitation: Array(n).fill(0),
    precipitation_probability: Array(n).fill(0), wind_speed_10m: Array(n).fill(0), shortwave_radiation: Array(n).fill(0) } }) }));
  await page.goto(base + '/he/');
  await page.click('#find-me');
  await page.waitForFunction(() => document.getElementById('result').textContent === '9 שעות ו-40 דקות');
  // the answer and the hanging times are on the screen
  await page.waitForFunction(() => window.scrollY === 0);
  for (const id of ['ans', 'livewhen']) {
    assert.ok(await page.evaluate(i => document.getElementById(i).getBoundingClientRect().bottom <= window.innerHeight, id), id);
  }
  // the fields are folded, one press away
  assert.equal(await page.isVisible('#temp'), false);
  await page.click('#livemore');
  assert.equal(await page.isVisible('#temp'), true);
  assert.notEqual(await page.evaluate(() => document.activeElement.id), 'hangtime');
  // a T-shirt, without pressing "calculate"
  await page.click('label:has(input[name=fabric][value="1"])');
  assert.equal(await page.textContent('#result'), '4 שעות ו-50 דקות');
  assert.deepEqual(errors, []);
  await context.close();
});

test('the result says until when to take the laundry down before the rain, and when it is dry again', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem', geolocation: { latitude: 32, longitude: 35 }, permissions: ['geolocation'] });
  const page = await context.newPage();
  await page.clock.install({ time: new Date('2026-11-09T06:00:00Z') }); // 08:00 in Israel
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(url => !url.href.startsWith(base) && !url.href.includes('open-meteo'), route => route.abort());
  const n = 168;
  // humid at night (it still dries), and rain from 17:00 to 19:00 UTC (19:00 to 21:00 in Israel)
  const humid = Array.from({ length: n }, (_, i) => (i >= 17 && i < 30 ? 92 : 50));
  const rain = Array.from({ length: n }, (_, i) => (i === 18 || i === 19 ? 2 : 0));
  await page.route(/open-meteo/, route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ hourly: {
    temperature_2m: Array(n).fill(25), relative_humidity_2m: humid, precipitation: rain,
    precipitation_probability: Array(n).fill(0), wind_speed_10m: Array(n).fill(0), shortwave_radiation: Array(n).fill(0) } }) }));
  await page.goto(base + '/he/');
  await page.click('#find-me');
  await page.waitForFunction(() => document.getElementById('result').textContent === '9 שעות ו-40 דקות');
  const notes = await page.textContent('#statusmsg');
  assert.match(notes, /17:4\d/); // dry
  assert.match(notes, /כדאי להוריד את הכביסה עד 19:00, לפני הגשם/);
  assert.match(notes, /היא תתייבש שוב בסביבות/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('the weather fields and the sun and forecast switches change the result right away', async () => {
  const context = await browser.newContext({ locale: 'en-GB', timezoneId: 'Europe/London', geolocation: { latitude: 32, longitude: 35 }, permissions: ['geolocation'] });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(url => !url.href.startsWith(base) && !url.href.includes('open-meteo'), route => route.abort());
  const n = 168;
  await page.route(/open-meteo/, route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ hourly: {
    temperature_2m: Array(n).fill(25), relative_humidity_2m: Array(n).fill(50), precipitation: Array(n).fill(0),
    precipitation_probability: Array(n).fill(0), wind_speed_10m: Array(n).fill(0), shortwave_radiation: Array(n).fill(600) } }) }));
  await page.goto(base + '/');
  const result = () => page.textContent('#result');
  // typed by hand, without pressing "calculate"
  await page.fill('#temp', '25');
  assert.equal(await page.textContent('#statusmsg'), ''); // no error before the humidity is typed
  await page.fill('#humid', '50');
  assert.equal(await result(), '9 hours and 40 minutes');
  await page.fill('#wind', '10');
  const windy = await result();
  assert.notEqual(windy, '9 hours and 40 minutes');
  // the forecast, and the sun on and off
  await page.click('#find-me');
  await page.waitForFunction(() => document.getElementById('result').textContent === '9 hours and 40 minutes');
  await page.click('label:has(#sun)');
  assert.notEqual(await result(), '9 hours and 40 minutes');
  await page.click('label:has(#sun)');
  assert.equal(await result(), '9 hours and 40 minutes');
  // other values by hand, and back to the forecast
  await page.click('#livemore');
  await page.fill('#temp', '15');
  assert.notEqual(await result(), '9 hours and 40 minutes');
  await page.click('label:has(#useforecast)');
  assert.equal(await result(), '9 hours and 40 minutes');
  assert.deepEqual(errors, []);
  await context.close();
});

test('in very humid air there is a drying time, and a note that the laundry still feels a little damp', async () => {
  const { page, errors } = await open('/');
  await page.fill('#temp', '15');
  await page.fill('#humid', '90');
  assert.notEqual(await page.textContent('#result'), '-');
  assert.match(await page.textContent('#statusmsg'), /still feel a little damp/);
  await page.fill('#humid', '60');
  assert.doesNotMatch(await page.textContent('#statusmsg'), /still feel a little damp/);
  assert.deepEqual(errors, []);
  await page.close();
});

// a week of forecast by the UTC hour, opened at 09:10 in Israel on 9 November 2026
async function openLive({ url = '/he/', rain = () => 0, storage = null, locate = true } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL', timezoneId: 'Asia/Jerusalem',
    reducedMotion: 'reduce', geolocation: { latitude: 32.0853, longitude: 34.7818 }, permissions: ['geolocation'] });
  const page = await context.newPage();
  await page.clock.install({ time: new Date('2026-11-09T07:10:00Z') });
  const errors = [], asked = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(u => !u.href.startsWith(base) && !u.href.includes('open-meteo'), route => route.abort());
  const n = 168, fill = f => Array.from({ length: n }, (_, i) => f(i));
  await page.route(/open-meteo/, route => { asked.push(route.request().url()); return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ hourly: {
    temperature_2m: fill(() => 25), relative_humidity_2m: fill(() => 50), precipitation: fill(rain), precipitation_probability: fill(i => rain(i) ? 80 : 0),
    wind_speed_10m: fill(() => 10), shortwave_radiation: fill(i => (i % 24 > 4 && i % 24 < 16 ? 400 : 0)), cloud_cover: fill(() => 20) } }) }); });
  if (storage) {await context.addInitScript(value => localStorage.setItem('place', value), storage);}
  await page.goto(base + url);
  if (locate) {
    await page.click('#find-me');
    await page.waitForFunction(() => document.body.classList.contains('live'));
  }
  return { context, page, errors, asked, text: id => page.evaluate(i => document.getElementById(i).textContent, id) };
}

test('with the forecast the header answers when it is dry if hung now, and compares the evening and the morning', async () => {
  const { context, page, errors, text } = await openLive();
  const hours = item => page.evaluate(i => forecastcalc(i, false, new Date()).hours, item);
  const at = async item => {
    const d = new Date(Math.round((Date.UTC(2026, 10, 9, 9, 10) + await hours(item) * 3600000) / 300000) * 300000); // Israel is UTC+2
    return d.toISOString().slice(11, 16);
  };
  assert.match(await text('ans'), new RegExp('^יבש ב' + await at('jeans') + '$')); // the last item to dry
  assert.match(await text('why'), /^עכשיו: /);
  assert.deepEqual(await page.$$eval('#livewhen button span', s => s.map(x => x.textContent)), ['עכשיו', 'הערב', 'מחר בבוקר']);
  assert.equal(await page.getAttribute('#livewhen0', 'aria-pressed'), 'true');
  // without the jeans the towel is the last one
  await page.click('#livewhat2');
  assert.match(await text('ans'), new RegExp(await at(2)));
  assert.equal(await page.isVisible('#liveitem2'), false);
  // tomorrow morning is also the hanging time of the calculator
  await page.click('#livewhen2');
  assert.equal(await page.inputValue('#hangtime'), '2026-11-10T08:00');
  assert.match(await text('why'), /^מחר בבוקר: /);
  // another time
  await page.fill('#liveat', '2026-11-10T12:00');
  await page.dispatchEvent('#liveat', 'change');
  assert.equal(await page.inputValue('#hangtime'), '2026-11-10T12:00');
  assert.equal(await page.locator('#livewhen [aria-pressed=true]').count(), 0);
  // the message has the answer, with the name of the day, and the page of this language
  const message = new URL(await page.getAttribute('#livesend', 'href')).searchParams.get('text');
  assert.match(message, /יבש ב יום שלישי/);
  assert.ok(message.endsWith('https://bambiker.github.io/drycloth/he/'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('rain before the laundry is dry is the answer, with what dries before it and a better time', async () => {
  const { context, page, errors, text } = await openLive({ rain: i => (i === 14 ? 2 : 0) }); // 13:00 to 14:00 UTC, 15:00 to 16:00 in Israel
  assert.match(await text('ans'), /^גשם ב.*15:00$/);
  assert.match(await text('livenotes'), /יספיקו להתייבש לפני הגשם: חולצה קצרה, .*עדיף לתלות: הערב/);
  assert.match(await text('livewhat2'), /יירטב/);
  assert.equal(await page.isVisible('#liverain'), true);
  // only the T-shirt: dry before the rain, and until when to take it down
  for (const i of [1, 2, 3]) {await page.click('#livewhat' + i);}
  assert.match(await text('ans'), /^יבש ב/);
  assert.match(await text('livenotes'), /עד 15:00, לפני הגשם/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('values by hand and drying indoors bring back the plain calculator', async () => {
  const { context, page, errors } = await openLive();
  await page.click('label:has(#indoor)');
  assert.equal(await page.isVisible('#ans'), false);
  assert.equal(await page.isVisible('#result'), true);
  await page.click('label:has(#indoor)');
  assert.equal(await page.isVisible('#ans'), true);
  await page.click('#livemore');
  await page.fill('#temp', '15');
  assert.equal(await page.isVisible('#ans'), false);
  assert.equal(await page.isVisible('.hero .scene'), true);
  assert.equal(await page.locator('.hero #install').count(), 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test('the next visit starts with the answer, from the place kept in the browser', async () => {
  const first = await openLive();
  assert.equal(await first.page.evaluate(() => localStorage.getItem('place')), '[32.09,34.78]');
  await first.context.close();
  const next = await openLive({ storage: '[32.09,34.78]', locate: false });
  await next.page.waitForFunction(() => document.body.classList.contains('live'));
  assert.equal(next.asked.length, 1);
  assert.match(next.asked[0], /latitude=32.09&longitude=34.78/);
  assert.match(await next.text('ans'), /^יבש ב/);
  assert.deepEqual(next.errors, []);
  await next.context.close();
  const broken = await openLive({ storage: 'x', locate: false });
  assert.equal(await broken.page.isVisible('#find-me'), true);
  assert.deepEqual(broken.errors, []);
  await broken.context.close();
});

test('choosing an item before typing the weather does not show an error', async () => {
  const { page, errors } = await open('/');
  await page.click('label:has(input[name=fabric][value="1"])');
  assert.equal(await page.textContent('#statusmsg'), '');
  await page.fill('#temp', '25');
  await page.fill('#humid', '50');
  await page.click('label:has(input[name=fabric][value="0.5"])');
  assert.notEqual(await page.textContent('#result'), 'Please enter the data and press "calculate"');
  assert.deepEqual(errors, []);
  await page.close();
});

test('drying indoors without the forecast: no wind, and the wind comes back when it is turned off', async () => {
  const { page, errors } = await open('/');
  await page.fill('#temp', '25');
  await page.fill('#humid', '50');
  await page.fill('#wind', '10');
  await page.click('label:has(#indoor)');
  assert.equal(await page.inputValue('#wind'), '0');
  assert.equal(await page.isDisabled('#sun'), true);
  assert.equal(await page.textContent('#result'), '9 hours and 40 minutes'); // 25°C, 50%, no wind, towel
  assert.match(await page.textContent('#statusmsg'), /check heating/);
  // a fan, calculated right away
  await page.fill('#wind', '5');
  assert.equal(await page.evaluate(() => document.getElementById('result').textContent), await page.evaluate(() => formatDuration(calc(25, 50, 5, 2))));
  await page.click('label:has(#indoor)');
  assert.equal(await page.inputValue('#wind'), '10');
  assert.equal(await page.isDisabled('#sun'), false);
  assert.deepEqual(errors, []);
  await page.close();
});

test('drying indoors takes the 24 hour average from the forecast once, then heating and a fan can be checked', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem', geolocation: { latitude: 32, longitude: 35 }, permissions: ['geolocation'] });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(url => !url.href.startsWith(base) && !url.href.includes('open-meteo'), route => route.abort());
  const n = 168;
  await page.route(/open-meteo/, route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ hourly: {
    temperature_2m: Array.from({ length: n }, (v, i) => (i % 2 ? 30 : 20)),        // average 25
    relative_humidity_2m: Array.from({ length: n }, (v, i) => (i % 2 ? 40 : 60)),  // average 50
    precipitation: Array(n).fill(0), precipitation_probability: Array(n).fill(0),
    wind_speed_10m: Array(n).fill(30), shortwave_radiation: Array(n).fill(500) } }) }));
  await page.goto(base + '/he/');
  // turning it on loads the forecast and fills its average once
  await page.click('label:has(#indoor)');
  await page.waitForFunction(() => document.getElementById('result').textContent === '9 שעות ו-40 דקות');
  assert.equal(await page.inputValue('#temp'), '25');
  assert.equal(await page.inputValue('#humid'), '50');
  assert.equal(await page.inputValue('#wind'), '0');
  assert.equal(await page.isChecked('#useforecast'), false);
  assert.match(await page.textContent('#statusmsg'), /ממוצע הטמפרטורה והלחות ב-24 השעות/);
  // heating: warmer, dries faster, right away
  await page.fill('#temp', '28');
  const heated = await page.textContent('#result');
  assert.equal(heated, await page.evaluate(() => formatDuration(calc(28, 50, 0, 2))));
  // and a fan
  await page.fill('#wind', '5');
  assert.equal(await page.textContent('#result'), await page.evaluate(() => formatDuration(calc(28, 50, 5, 2))));
  assert.equal(await page.inputValue('#temp'), '28'); // the forecast does not change the fields
  // turned off: back to the forecast, with its wind
  await page.click('label:has(#indoor)');
  assert.equal(await page.isChecked('#useforecast'), true);
  assert.notEqual(await page.inputValue('#wind'), '5');
  assert.deepEqual(errors, []);
  await context.close();
});

test('in the header drawing every clothespin is on the clothesline, and the clothes are whole', async () => {
  for (const width of [390, 768, 1100, 1600]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    await page.route(url => !url.href.startsWith(base), route => route.abort());
    await page.goto(base + '/');
    const pegs = await page.evaluate(() => {
      // the points of all the ropes (the side ropes and the round one), on the screen
      const points = [];
      for (const rope of document.querySelectorAll('.scene .rope')) {
        const matrix = rope.getScreenCTM();
        for (let l = 0; l <= rope.getTotalLength(); l += 0.5) {
          const p = rope.getPointAtLength(l);
          points.push({ x: matrix.a * p.x + matrix.c * p.y + matrix.e, y: matrix.b * p.x + matrix.d * p.y + matrix.f });
        }
      }
      // each clothespin must have a rope point inside it
      return [...document.querySelectorAll('.scene rect[fill="#8d6e63"]')].map(peg => {
        const box = peg.getBoundingClientRect();
        return { box: [box.left, box.top, box.right, box.bottom].map(v => Math.round(v)),
                 onRope: points.some(p => p.x >= box.left - 0.5 && p.x <= box.right + 0.5 && p.y >= box.top - 0.5 && p.y <= box.bottom + 0.5) };
      });
    });
    assert.ok(pegs.length >= 20);
    // the clothes are not cut at the top or the bottom of the drawing
    const cut = await page.evaluate(() => {
      const scene = document.querySelector('.scene').getBoundingClientRect();
      return [...document.querySelectorAll('.scene g')].map(item => item.getBoundingClientRect())
        .filter(box => box.top < scene.top - 0.5 || box.bottom > scene.bottom + 0.5).length;
    });
    assert.equal(cut, 0, `clothes cut at width ${width}`);
    for (const peg of pegs) {
      assert.ok(peg.onRope, `the clothespin at ${peg.box} is not on a rope (width ${width})`);
    }
    await page.close();
  }
});

// the Google Analytics events the page sent (gtag puts them in window.dataLayer)
async function analyticsEvents(page) {
  return page.evaluate(() => window.dataLayer
    .map(entry => Array.from(entry))
    .filter(entry => entry[0] === 'event')
    .map(entry => ({ name: entry[1], ...entry[2] })));
}

test('Google Analytics events for sections, fabric, units, indoors and calculating', async () => {
  const { page, errors } = await open('/he/');
  await page.click('details[data-section="tips"] summary');
  await page.click('details[data-section="checkdry"] summary');
  await page.click('label:has(input[name=fabric][value="1"])');
  await page.click('label:has(input[name=units][value=imperial])');
  await page.click('label:has(input[name=units][value=metric])');
  await page.fill('#temp', '25');
  await page.fill('#humid', '50');
  await page.click('label:has(#indoor)');
  await page.click('#btncalc');
  await page.click('#hangnow');
  // calculating is sent once, after a short pause
  await page.waitForFunction(() => window.dataLayer.some(entry => entry[0] === 'event' && entry[1] === 'calculate'), null, { timeout: 4000 });
  const events = await analyticsEvents(page);
  const has = (name, params) => events.some(e => e.name === name && Object.entries(params).every(([k, v]) => e[k] === v));
  assert.ok(has('open_section', { section: 'tips', language: 'he' }));
  assert.ok(has('open_section', { section: 'checkdry' }));
  assert.ok(has('choose_fabric', { fabric: '1' }));
  assert.ok(has('units', { units: 'imperial' }));
  assert.ok(has('indoor', { on: true }));
  assert.ok(has('hang_time', { hours_ahead: 0 }));
  assert.ok(has('calculate', { mode: 'manual', indoor: true, fabric: '1', dries: true }));
  assert.equal(events.filter(e => e.name === 'calculate').length, 1);
  // closing a section is not an event
  await page.click('details[data-section="tips"] summary');
  assert.equal((await analyticsEvents(page)).filter(e => e.name === 'open_section' && e.section === 'tips').length, 1);
  assert.deepEqual(errors, []);
  await page.close();
});

test('Google Analytics events for the forecast button and installing', async () => {
  // no location
  const denied = await browser.newPage();
  await denied.route(url => !url.href.startsWith(base), route => route.abort());
  await denied.goto(base + '/');
  await denied.click('#find-me');
  await denied.waitForFunction(() => window.dataLayer.some(entry => entry[1] === 'use_forecast'));
  assert.equal((await analyticsEvents(denied)).find(e => e.name === 'use_forecast').result, 'no_location');
  // the install prompt
  await denied.evaluate(() => {
    const event = new Event('beforeinstallprompt');
    event.prompt = () => {};
    event.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(event);
  });
  await denied.click('#install');
  const install = (await analyticsEvents(denied)).find(e => e.name === 'install');
  assert.equal(install.platform, 'prompt');
  assert.equal(install.outcome, 'accepted');
  await denied.close();

  // the forecast loaded
  const context = await browser.newContext({ geolocation: { latitude: 32, longitude: 35 }, permissions: ['geolocation'] });
  const page = await context.newPage();
  await page.route(url => !url.href.startsWith(base) && !url.href.includes('open-meteo'), route => route.abort());
  const n = 168;
  await page.route(/open-meteo/, route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ hourly: {
    temperature_2m: Array(n).fill(25), relative_humidity_2m: Array(n).fill(50), precipitation: Array(n).fill(0),
    precipitation_probability: Array(n).fill(0), wind_speed_10m: Array(n).fill(0), shortwave_radiation: Array(n).fill(0) } }) }));
  await page.goto(base + '/');
  await page.click('#find-me');
  await page.waitForFunction(() => window.dataLayer.some(entry => entry[1] === 'calculate'), null, { timeout: 4000 });
  const events = await analyticsEvents(page);
  assert.equal(events.find(e => e.name === 'use_forecast').result, 'ok');
  assert.equal(events.find(e => e.name === 'calculate').mode, 'forecast');
  await context.close();
});

test('a large share and search image for each language', async () => {
  for (const [url, file] of allLanguages.map(l => [pageOf(l), `share-${l}.png`])) {
    const { page, missing } = await open(url);
    assert.equal(await page.getAttribute('meta[property="og:image"]', 'content'), 'https://bambiker.github.io/drycloth/' + file);
    assert.equal(pngSize(path.join(root, file)), '1200x630');
    assert.equal(await page.getAttribute('meta[name="twitter:card"]', 'content'), 'summary_large_image');
    const data = await page.evaluate(() => JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent));
    assert.equal(data.image[0], 'https://bambiker.github.io/drycloth/' + file);
    assert.deepEqual(missing, []);
    await page.close();
  }
});

test('every question in the FAQ structured data is on the page, and the short answer is visible', async () => {
  for (const url of ['/', '/he/']) {
    const { page } = await open(url);
    const result = await page.evaluate(() => {
      const faq = [...document.querySelectorAll('script[type="application/ld+json"]')]
        .map(s => JSON.parse(s.textContent)).find(d => d['@type'] === 'FAQPage');
      const text = document.body.textContent.replace(/\s+/g, ' ');
      return { count: faq.mainEntity.length,
               missing: faq.mainEntity.flatMap(q => [q.name, q.acceptedAnswer.text]).filter(t => !text.includes(t.replace(/\s+/g, ' '))) };
    });
    assert.ok(result.count >= 10);
    assert.deepEqual(result.missing, [], `questions or answers not on the page ${url}`);
    assert.ok(await page.isVisible('.answer h2'));
    await page.close();
  }
});

test('the Hebrew page opened from the USA (like Google\'s crawler) is in Celsius', async () => {
  const page = await browser.newPage({ locale: 'en-US', timezoneId: 'America/Los_Angeles' });
  await page.route(url => !url.href.startsWith(base), route => route.abort());
  await page.goto(base + '/he/');
  assert.equal(await page.textContent('#temp-unit'), 'צלזיוס');
  assert.equal(await page.textContent('#wind-unit'), 'קמ"ש');
  await page.goto(base + '/');
  assert.equal(await page.textContent('#temp-unit'), '°F');
  await page.close();
});

// the pages of the other languages (the Hebrew page has its own tests above)
const vm = require('node:vm');
const texts = {};
vm.createContext(texts);
vm.runInContext(fs.readFileSync(path.join(root, 'lang.js'), 'utf8') + '\nthis.translations = translations;', texts);
for (const [lang, duration] of [
  ['de', '9 Stunden und 40 Minuten'], ['it', '9 ore e 40 minuti'], ['es', '9 horas y 40 minutos'], ['pt', '9 horas e 40 minutos'],
  ['fr', '9 heures et 40 minutes'], ['ja', '9時間40分'], ['pl', '9 godzin i 40 minut'], ['el', '9 ώρες και 40 λεπτά'],
  ['tr', '9 saat 40 dakika'], ['ar', '9 ساعات و40 دقيقة'], ['tl', '9 oras at 40 minuto'], ['hi', '9 घंटे 40 मिनट'],
  ['id', '9 jam 40 menit'], ['vi', '9 giờ 40 phút'], ['th', '9 ชั่วโมง 40 นาที'], ['nl', '9 uur en 40 minuten'],
  ['zh', '9小时40分钟'], ['zh-tw', '9小時40分鐘'], ['ru', '9 часов и 40 минут'], ['uk', '9 годин і 40 хвилин'],
  ['ko', '9시간 40분'], ['ur', '9 گھنٹے اور 40 منٹ'], ['bn', '9 ঘণ্টা 40 মিনিট'],
]) {
  const { title, heading } = texts.translations[lang];
  test(`/${lang}/ is in its language, in Celsius, and the calculator works`, async () => {
    // opened from the USA, like Google's crawler: still Celsius
    const page = await browser.newPage({ locale: 'en-US', timezoneId: 'America/Los_Angeles' });
    const errors = [], missing = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.url().startsWith(base) && r.status() >= 400) {missing.push(r.url());} });
    await page.route(url => !url.href.startsWith(base), route => route.abort());
    await page.goto(base + `/${lang}/`);
    const l = await language(page);
    assert.equal(l.lang, htmlLangOf(lang));
    assert.equal(l.dir, languages[lang].dir);
    assert.equal(l.title, title);
    assert.equal(l.heading, heading);
    assert.equal(await page.textContent('#temp-unit'), '°C');
    assert.equal(await page.getAttribute('link[rel=canonical]', 'href'), `https://bambiker.github.io/drycloth/${lang}/`);
    assert.equal(await page.getAttribute('meta[property="og:image"]', 'content'), `https://bambiker.github.io/drycloth/share-${lang}.png`);
    assert.equal(await page.locator('link[rel=alternate][hreflang]').count(), allLanguages.length + 2); // and x-default, and zh-HK for the Traditional Chinese page
    // the contact form is the English one
    assert.equal(await page.getAttribute('[data-i18n="contact"]', 'href'), 'https://forms.gle/1oiFPe4BZNYsyZLv7');
    await page.fill('#temp', '25');
    await page.fill('#humid', '50');
    await page.click('#btncalc');
    assert.equal(await page.textContent('#result'), duration);
    assert.deepEqual(errors, []);
    assert.deepEqual(missing, []);
    await page.close();
  });
}
