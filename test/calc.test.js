// Tests for calc.js. Run with: npm test
// calc.js is a browser script, so it is loaded into a sandbox with a fake browser environment.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'calc.js'), 'utf8');

function load({ languages = ['en-GB'], timeZone = 'Europe/London', he = false, lang = he ? 'he' : 'en', saved = null } = {}) {
  const sandbox = {
    pageLang: lang,
    localStorage: { getItem: () => saved, setItem: () => {} },
    navigator: { languages, language: languages[0] },
    Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone }) }) },
    Date,
    Math,
    Number,
  };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  return sandbox;
}

// a constant 7 day forecast, starting at hour 0
function forecast(c, { temp = 25, humid = 50, wind10 = 0, precip = 0, prob = 0, radiation = 0, hours = 168 } = {}) {
  c.weekt2 = Array(hours).fill(temp);
  c.weekrh2 = Array(hours).fill(humid);
  c.weekwind10 = Array(hours).fill(wind10);
  c.weekprecipitation = Array(hours).fill(precip);
  c.weekprob = Array(hours).fill(prob);
  c.weekradiation = Array(hours).fill(radiation);
  c.forecastStartHour = 0;
}

const close = (actual, expected, tolerance = 0.01) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not close to ${expected}`);

test('dryingRate is faster with heat, wind and dry air, and zero at 100% humidity', () => {
  const c = load();
  close(c.dryingRate(25, 50, 0), 0.046, 0.002);
  assert.ok(c.dryingRate(30, 50, 0) > c.dryingRate(20, 50, 0));
  assert.ok(c.dryingRate(25, 50, 10) > c.dryingRate(25, 50, 0));
  assert.ok(c.dryingRate(25, 30, 0) > c.dryingRate(25, 70, 0));
  assert.equal(c.dryingRate(25, 100, 0), 0);
});

test('an outer clothesline dries faster than the middle one, also without sun, and faster in the sun', () => {
  const c = load();
  assert.ok(c.dryingRate(25, 50, 10, 0) > c.dryingRate(25, 50, 10));
  assert.ok(c.dryingRate(25, 50, 10, 600) > c.dryingRate(25, 50, 10, 0));
});

test('below zero the laundry dries by sublimation: slower, without a jump at 0°C, and not at all in very humid air', () => {
  const c = load();
  close(c.vaporPressure(-10, true) / c.vaporPressure(-10, false), 0.907, 0.003);
  close(c.dryingRate(-0.01, 70, 7), c.dryingRate(0.01, 70, 7), 1e-3);
  const ratio = c.dryingRate(5, 70, 7.2) / c.dryingRate(-5, 70, 7.2);
  assert.ok(ratio > 1.5 && ratio < 3, `ratio ${ratio}`);
  assert.equal(c.dryingRate(-10, 92, 10), 0);
  assert.equal(c.calc(-10, 92, 10, 2), Infinity);
});

test('the slowest part of each item: jeans, towel, T-shirt, moisture-wicking shirt', () => {
  const c = load();
  close(c.waterLoad('jeans'), 0.45, 1e-9);
  close(c.waterLoad(2), 0.3, 1e-9);
  close(c.waterLoad(1), 0.15, 1e-9);
  close(c.waterLoad(0.5), 0.075, 1e-9);
  assert.ok(c.waterLoad(1.01) > c.waterLoad(1) && c.waterLoad(2.01) > c.waterLoad(2));
  assert.ok(Number.isNaN(c.waterLoad('x')));
});

test('drying slows down at the end, and splitting the time does not change it', () => {
  const c = load();
  const rate = 0.1, load1 = 0.2;
  const whole = c.dryStep(c.SPIN_MOISTURE, rate, 50, load1, 0).hours;
  assert.ok(whole > (c.SPIN_MOISTURE - 0.08) / (rate * c.SPIN_MOISTURE / load1)); // longer than at a constant rate
  let moisture = c.SPIN_MOISTURE, hours = 0;
  for (;;) {
    const step = c.dryStep(moisture, rate, 50, load1, 0.25);
    if (step.hours <= 0.25) {hours += step.hours; break;}
    hours += 0.25;
    moisture = step.moisture;
  }
  close(hours, whole, 1e-9);
});

test('damp laundry is not dry just because the night gets humid, and it takes some water back', () => {
  const c = load();
  const step = c.dryStep(0.13, 0.02, 95, 0.2, 5, true); // a humid hour
  assert.equal(step.hours, Infinity);
  assert.ok(step.moisture > 0.13 && step.moisture < c.airMoisture(95));
  // humid nights and dry days: it is dry in a dry hour
  forecast(c, { temp: 20, humid: 50 });
  c.weekrh2 = c.weekrh2.map((h, i) => (i % 24 < 12 ? 95 : 45));
  for (const item of ['jeans', 2, 1, 0.5]) {
    const hour = c.forecastcalc(item, false, c.forecastTime(17)).hours + 17;
    assert.ok(hour % 24 >= 12, `${item} dry at hour ${hour}`);
  }
});

test('a humid night after a dry day does not make the laundry dry earlier', () => {
  const c = load();
  forecast(c);
  c.weekrh2 = c.weekrh2.map((h, i) => (i >= 17 && i < 30 ? 92 : 50));
  close(c.forecastcalc(2, false, c.forecastTime(6)).hours, c.calc(25, 50, 0, 2), 1e-9);
});

test('where the air is always humid the laundry dries slowly, as much as the air allows, and it says so', () => {
  const c = load();
  assert.ok(c.calc(15, 90, 5, 1) < Infinity);
  assert.ok(c.calc(15, 90, 5, 1) > c.calc(15, 80, 5, 1));
  assert.ok(c.calc(15, 95, 5, 1) > c.calc(15, 90, 5, 1));
  forecast(c, { temp: 15, humid: 90, wind10: 10 });
  const result = c.forecastcalc(1, false);
  close(result.hours, c.calc(15, 90, 5, 1), 1e-9);
  assert.equal(result.damp, true);
  forecast(c);
  assert.equal(c.forecastcalc(1, false).damp, false);
});

test('forecastcalc says when it is below zero while drying', () => {
  const c = load();
  forecast(c, { temp: -3, humid: 60, wind10: 20 });
  const result = c.forecastcalc(1, false);
  assert.ok(result.hours < Infinity);
  assert.equal(result.frost, true);
  forecast(c);
  assert.equal(c.forecastcalc(1, false).frost, false);
});

test('calc returns hours, proportional to the water in the item', () => {
  const c = load();
  close(c.calc(25, 50, 0, 1), 4.85, 0.05);
  close(c.calc(25, 50, 0, 2), 2 * c.calc(25, 50, 0, 1), 1e-9);
  close(c.calc(25, 50, 0, 'jeans'), 3 * c.calc(25, 50, 0, 1), 1e-9);
});

test('calc returns Infinity when the laundry will not dry', () => {
  const c = load();
  assert.equal(c.calc(25, 100, 0, 1), Infinity);
});

test('forecastcalc with constant weather matches calc', () => {
  const c = load();
  forecast(c, { temp: 25, humid: 50, wind10: 10 });
  const result = c.forecastcalc(1, false);
  close(result.hours, c.calc(25, 50, 5, 1), 1e-9); // wind at 1.5 meters is half of the 10 meters wind
  assert.equal(result.rain, false);
  assert.equal(result.rainStart, null);
  assert.equal(result.windy, false);
});

test('forecastcalc starts at the current hour', () => {
  const c = load();
  forecast(c, { humid: 100 });
  c.weekrh2.fill(50, 5); // drying weather only from hour 5
  c.forecastStartHour = 5;
  close(c.forecastcalc(1, false).hours, c.calc(25, 50, 0, 1), 1e-9);
});

test('forecastcalc uses the weather of each hour', () => {
  const c = load();
  forecast(c, { humid: 100 }); // nothing dries in the first 3 hours
  c.weekrh2.fill(50, 3);
  close(c.forecastcalc(1, false).hours, 3 + c.calc(25, 50, 0, 1), 1e-9);
});

test('forecastcalc returns Infinity when it will not dry within the forecast', () => {
  const c = load();
  forecast(c, { humid: 100 });
  assert.equal(c.forecastcalc(1, false).hours, Infinity);
});

test('forecastcalc warns about rain only while drying, with its start time', () => {
  const c = load();
  forecast(c);
  c.weekprecipitation[2] = 1;
  const result = c.forecastcalc(1, false);
  assert.equal(result.rain, true);
  // precipitation is the sum of the preceding hour, so the rain starts at hour 1 (or now, if that has passed)
  const hour1 = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()) + 3600 * 1000;
  assert.ok(Math.abs(result.rainStart.getTime() - Math.max(hour1, Date.now())) < 5000);

  forecast(c);
  c.weekprecipitation[10] = 5; // after the laundry is dry
  assert.equal(c.forecastcalc(1, false).rain, false);
});

test('afterDry: take the laundry down before rain that comes after it is dry, and when it is dry again', () => {
  const c = load();
  forecast(c);
  c.weekprecipitation[8] = 2; // the rain of hour 7 to 8
  c.weekprecipitation[9] = 1; // and of hour 8 to 9
  const after = c.afterDry(1, false, c.forecastTime(4));
  assert.equal(after.takeDownBy.getTime(), c.forecastTime(7).getTime());
  // the rain ends at hour 9, and from there it dries again like freshly hung laundry
  const expected = c.forecastTime(9).getTime() + c.calc(25, 50, 0, 1) * 3600 * 1000;
  assert.ok(Math.abs(after.dryAgain.getTime() - expected) < 1000);
});

test('afterDry: humidity alone gives no take-down time, and far rain is not mentioned', () => {
  const c = load();
  // dry at 04:18 on a humid night: it dried in this humidity, so there is nothing to take it down for
  forecast(c, { humid: 90 });
  const humid = c.afterDry(1, false, new Date(c.forecastTime(4).getTime() + 18 * 60 * 1000));
  assert.equal(humid.takeDownBy, null);
  assert.equal(humid.dryAgain, null);

  forecast(c);
  c.weekprecipitation[40] = 3; // more than a day after the laundry is dry
  assert.equal(c.afterDry(1, false, c.forecastTime(4)).takeDownBy, null);

  forecast(c);
  assert.equal(c.afterDry(1, false, c.forecastTime(4)).takeDownBy, null);
});

test('forecastcalc reports the highest chance of rain while drying', () => {
  const c = load();
  forecast(c, { prob: 10 });
  c.weekprob[1] = 40;
  c.weekprob[50] = 90; // after the laundry is dry
  assert.equal(c.forecastcalc(1, false).maxProb, 40);
});

test('forecastcalc warns about wind above 12 km/h', () => {
  const c = load();
  forecast(c, { wind10: 12 });
  assert.equal(c.forecastcalc(1, false).windy, false);
  forecast(c, { wind10: 13 });
  assert.equal(c.forecastcalc(1, false).windy, true);
});

test('forecastcalc starts when the laundry is hung', () => {
  const c = load();
  forecast(c, { humid: 100 });
  c.weekrh2.fill(50, 5); // drying weather only from hour 5
  close(c.forecastcalc(1, false, c.forecastTime(5)).hours, c.calc(25, 50, 0, 1), 1e-9);
  // hung at 2:30, nothing dries until 5:00
  close(c.forecastcalc(1, false, c.forecastTime(2.5)).hours, 2.5 + c.calc(25, 50, 0, 1), 1e-9);
});

test('forecastcalc counts only the part of the first hour after hanging', () => {
  const c = load();
  forecast(c);
  close(c.forecastcalc(1, false, c.forecastTime(3.25)).hours, c.calc(25, 50, 0, 1), 1e-9);
  // a thin item that dries in less than the rest of the first hour
  close(c.forecastcalc(0.05, false, c.forecastTime(3.5)).hours, c.calc(25, 50, 0, 0.05), 1e-9);
});

test('forecastcalc says when the hanging time is after the forecast', () => {
  const c = load();
  forecast(c);
  const result = c.forecastcalc(1, false, c.forecastTime(200));
  assert.equal(result.outOfRange, true);
  assert.equal(result.hours, Infinity);
});

test('rain that started before hanging is reported from the hanging time', () => {
  const c = load();
  forecast(c);
  c.weekprecipitation.fill(1, 9, 13);
  const start = c.forecastTime(10);
  const result = c.forecastcalc(1, false, start);
  assert.equal(result.rain, true);
  assert.equal(result.rainStart.getTime(), start.getTime());
});

test('forecastAverage gives the average of the 24 hours from hanging', () => {
  const c = load();
  forecast(c, { temp: 20, humid: 60 });
  c.weekt2 = c.weekt2.map((t, i) => (i % 2 ? 30 : 20)); // day and night
  c.weekrh2 = c.weekrh2.map((h, i) => (i % 2 ? 40 : 80));
  const average = c.forecastAverage(c.forecastTime(10), 24);
  close(average.temp, 25, 1e-9);
  close(average.humid, 60, 1e-9);
  // only the 24 hours from hanging count
  c.weekt2.fill(0, 34);
  close(c.forecastAverage(c.forecastTime(10), 24).temp, 25, 1e-9);
  // near the end of the forecast: the hours that are left
  close(c.forecastAverage(c.forecastTime(166), 24).temp, 0, 1e-9);
  assert.equal(c.forecastAverage(c.forecastTime(200), 24).outOfRange, true);
});

test('direct sunlight is optional and shortens drying', () => {
  const c = load();
  forecast(c, { radiation: 600 });
  const shade = c.forecastcalc(1, false).hours;
  const sun = c.forecastcalc(1, true).hours;
  close(shade, c.calc(25, 50, 0, 1), 1e-9);
  assert.ok(sun < shade);
  close(sun, c.dryStep(c.SPIN_MOISTURE, c.dryingRate(25, 50, 0, 600), 50, c.waterLoad(1), 0).hours, 1e-9);
});

test('formatDuration in English', () => {
  const c = load();
  assert.equal(c.formatDuration(3.42), '3 hours and 25 minutes');
  assert.equal(c.formatDuration(1), '1 hour');
  assert.equal(c.formatDuration(0.5), '30 minutes');
  assert.equal(c.formatDuration(0.01), '5 minutes');
  assert.equal(c.formatDuration(1.999), '2 hours');
});

test('formatDuration in Hebrew', () => {
  const c = load({ he: true });
  assert.equal(c.formatDuration(3.42), '3 שעות ו-25 דקות');
  assert.equal(c.formatDuration(1.75), 'שעה ו-45 דקות');
  assert.equal(c.formatDuration(2), 'שעתיים');
  assert.equal(c.formatDuration(0.25), '15 דקות');
});

test('formatDuration in German, Italian and Spanish', () => {
  assert.equal(load({ lang: 'de' }).formatDuration(3.42), '3 Stunden und 25 Minuten');
  assert.equal(load({ lang: 'de' }).formatDuration(1), '1 Stunde');
  assert.equal(load({ lang: 'it' }).formatDuration(1.75), '1 ora e 45 minuti');
  assert.equal(load({ lang: 'it' }).formatDuration(2), '2 ore');
  assert.equal(load({ lang: 'es' }).formatDuration(6.9), '6 horas y 55 minutos');
  assert.equal(load({ lang: 'es' }).formatDuration(0.25), '15 minutos');
});

test('formatDuration in the other languages', () => {
  const cases = {
    pt: [[1, '1 hora'], [3.42, '3 horas e 25 minutos']],
    fr: [[1.5, '1 heure et 30 minutes'], [2, '2 heures']],
    ja: [[3.42, '3時間25分'], [0.25, '15分'], [2, '2時間']],
    pl: [[1, '1 godzina'], [3.42, '3 godziny i 25 minut'], [5, '5 godzin'], [12, '12 godzin'], [22.5, '22 godziny i 30 minut']],
    el: [[1, '1 ώρα'], [3.42, '3 ώρες και 25 λεπτά']],
    tr: [[1, '1 saat'], [3.42, '3 saat 25 dakika']],
    tl: [[1, '1 oras'], [3.42, '3 oras at 25 minuto']],
    hi: [[1, '1 घंटा'], [3.42, '3 घंटे 25 मिनट']],
    id: [[1, '1 jam'], [3.42, '3 jam 25 menit']],
    vi: [[3.42, '3 giờ 25 phút']],
    th: [[3.42, '3 ชั่วโมง 25 นาที']],
    nl: [[1, '1 uur'], [3.42, '3 uur en 25 minuten']],
    zh: [[3.42, '3小时25分钟'], [0.25, '15分钟']],
    'zh-tw': [[3.42, '3小時25分鐘']],
    ko: [[3.42, '3시간 25분'], [2, '2시간']],
    ru: [[1, '1 час'], [3.42, '3 часа и 25 минут'], [5, '5 часов'], [11, '11 часов'], [21, '21 час'], [22.5, '22 часа и 30 минут']],
    uk: [[1, '1 година'], [3.42, '3 години і 25 хвилин'], [12, '12 годин'], [24, '24 години']],
    ur: [[1, '1 گھنٹہ'], [3.42, '3 گھنٹے اور 25 منٹ']],
    bn: [[3.42, '3 ঘণ্টা 25 মিনিট']],
    ar: [[1, 'ساعة واحدة'], [2.25, 'ساعتان و15 دقيقة'], [3.08, '3 ساعات و5 دقائق'], [11, '11 ساعة']],
  };
  for (const [lang, list] of Object.entries(cases)) {
    for (const [hours, text] of list) {
      assert.equal(load({ lang }).formatDuration(hours), text, `${lang} ${hours}`);
    }
  }
});

test('every message is in every language', () => {
  const c = load();
  for (const [key, texts] of Object.entries(c.messages)) {
    for (const lang of ['en', 'he', 'de', 'it', 'es', 'pt', 'fr', 'ja', 'pl', 'el', 'tr', 'ar', 'tl', 'hi', 'id', 'vi', 'th', 'nl', 'zh', 'zh-tw', 'ru', 'uk', 'ko', 'ur', 'bn']) {
      assert.ok(texts[lang], `message "${key}" has no ${lang} text`);
      // the same parameters as the English text
      assert.deepEqual(texts[lang].match(/\{\d\}/g), texts.en.match(/\{\d\}/g), `message "${key}" in ${lang}`);
    }
  }
  assert.equal(load({ lang: 'de' }).msg('rainprob', 40), 'Höchste Regenwahrscheinlichkeit während des Trocknens: 40 %.');
});

test('msg replaces the parameters in the right language', () => {
  assert.equal(load().msg('rainprob', 40), 'Highest chance of rain while drying: 40%.');
  assert.equal(load({ he: true }).msg('rainprob', 40), 'הסיכוי הגבוה ביותר לגשם בזמן הייבוש: 40%.');
});

test('the Hebrew wind warning says strong wind, not a storm', () => {
  assert.equal(load({ he: true }).msg('windy'), 'נראה שתהיה רוח חזקה. כדאי להשתמש ביותר אטבי כביסה.');
  assert.equal(load().msg('windy'), 'It looks like it will be windy. Please use extra clothespins (clothes pegs).');
});

test('default units by where the user is', () => {
  // the time zone decides, not the browser language (many browsers in Israel are in English (US))
  assert.equal(load({ languages: ['en-US'], timeZone: 'Asia/Jerusalem' }).units, 'metric');
  assert.equal(load({ languages: ['he-IL'], timeZone: 'Asia/Jerusalem' }).units, 'metric');
  assert.equal(load({ languages: ['en-US'], timeZone: 'America/New_York' }).units, 'imperial');
  assert.equal(load({ languages: ['he-IL'], timeZone: 'America/Los_Angeles' }).units, 'imperial');
  assert.equal(load({ languages: ['en'], timeZone: 'America/Chicago' }).units, 'imperial');
  assert.equal(load({ languages: ['en'], timeZone: 'America/Indiana/Indianapolis' }).units, 'imperial');
  assert.equal(load({ languages: ['es'], timeZone: 'America/Puerto_Rico' }).units, 'imperial');
  assert.equal(load({ languages: ['en-US'], timeZone: 'America/Toronto' }).units, 'metric');
  assert.equal(load({ languages: ['en-US'], timeZone: 'Europe/London' }).units, 'metric');
  // no real time zone: by the country in the browser language
  assert.equal(load({ languages: ['en-US'], timeZone: 'UTC' }).units, 'imperial');
  assert.equal(load({ languages: ['en', 'en-US'], timeZone: 'Etc/UTC' }).units, 'imperial');
  assert.equal(load({ languages: ['he-IL'], timeZone: 'UTC' }).units, 'metric');
  assert.equal(load({ languages: ['en'], timeZone: '' }).units, 'metric');
});

test('the Hebrew page is in Celsius, also from abroad, unless the user chose Fahrenheit', () => {
  assert.equal(load({ he: true, languages: ['en-US'], timeZone: 'America/Los_Angeles' }).units, 'metric');
  assert.equal(load({ he: true, languages: ['he-IL'], timeZone: 'America/New_York' }).units, 'metric');
  assert.equal(load({ he: true, timeZone: 'America/New_York', saved: 'imperial' }).units, 'imperial');
  // the other languages too
  for (const lang of ['de', 'it', 'es', 'pt', 'fr', 'ja', 'pl', 'el', 'tr', 'ar', 'tl', 'hi', 'id', 'vi', 'th', 'nl', 'zh', 'zh-tw', 'ru', 'uk', 'ko', 'ur', 'bn']) {
    assert.equal(load({ lang, languages: ['en-US'], timeZone: 'America/New_York' }).units, 'metric');
  }
  // the English page still follows where the user is
  assert.equal(load({ languages: ['en-US'], timeZone: 'America/Los_Angeles' }).units, 'imperial');
});

test('the units the user chose are remembered', () => {
  assert.equal(load({ languages: ['en-US'], timeZone: 'America/New_York', saved: 'metric' }).units, 'metric');
  assert.equal(load({ languages: ['he-IL'], timeZone: 'Asia/Jerusalem', saved: 'imperial' }).units, 'imperial');
  assert.equal(load({ languages: ['he-IL'], timeZone: 'Asia/Jerusalem', saved: 'nonsense' }).units, 'metric');
});

test('unit conversions', () => {
  const c = load({ languages: ['en-US'], timeZone: 'America/New_York' });
  close(c.toCelsius(212), 100, 1e-9);
  close(c.fromCelsius(-40), -40, 1e-9);
  close(c.toKmh(10), 16.09344, 1e-9);
  close(c.fromKmh(c.toKmh(7)), 7, 1e-9);
  const m = load({ languages: ['he-IL'], timeZone: 'Asia/Jerusalem' });
  assert.equal(m.toCelsius('25'), 25);
  assert.equal(m.toKmh('10'), 10);
});
