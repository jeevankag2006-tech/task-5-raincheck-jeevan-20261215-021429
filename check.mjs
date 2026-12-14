// check.mjs: checks your app's code the way a reviewer would.
//
// Run it in your Expo project folder (the one with App.js and package.json):
//
//     node check.mjs
//
// Each line says PASS or FAIL, and a FAIL line says what came back instead. It reads your files fresh
// every time, so just run it again after a change. The checks call the functions in src/logic with values of
// their own, and read your screens as text, so they run without a phone. Trying the app on a phone is still
// your part: the test plan in the guide says what to try. You do not need to change this file.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inspect, isDeepStrictEqual } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const SECONDS = 5;                                // the most time one check may take
const HERE = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- what the checks use
const CHECKS = [];

function check(name, fn) {
  CHECKS.push({ name, fn });
}

class Failed extends Error {}

function fail(message) {
  throw new Failed(message);
}

function show(value) {
  const text = inspect(value, { depth: 5, breakLength: Infinity, maxArrayLength: 40, maxStringLength: 200 });
  return text.length > 400 ? `${text.slice(0, 400)} (and more)` : text;
}

// expect(actual, wanted): the same value, compared all the way down (arrays and objects too).
function expect(actual, wanted, what = '') {
  if (!isDeepStrictEqual(actual, wanted)) {
    fail(`${what ? `${what}: ` : ''}got ${show(actual)}, expected ${show(wanted)}`);
  }
}

// ok(test, message): fail with the message when the test is false.
function ok(test, message) {
  if (!test) fail(message);
}

// throws(fn, what): the call must throw an Error; gives back its message.
function throws(fn, what) {
  try {
    fn();
  } catch (err) {
    if (err instanceof Failed || isTodo(err)) throw err;
    return String(err && err.message);
  }
  return fail(`${what}: expected an error, but it gave an answer instead`);
}

// fakeAsyncStorage(): a stand-in for AsyncStorage. Like the real one, every call returns a Promise and every
// value is kept as text. storage.calls lists what your code asked it to do.
function fakeAsyncStorage(start = {}) {
  const data = new Map(Object.entries(start).map(([k, v]) => [k, String(v)]));
  const calls = [];
  const later = (value) => new Promise((resolve) => setTimeout(() => resolve(value), 1));
  return {
    data,
    calls,
    getItem: (k) => { calls.push(['getItem', k]); return later(data.has(k) ? data.get(k) : null); },
    setItem: (k, v) => { calls.push(['setItem', k]); data.set(k, String(v)); return later(undefined); },
    removeItem: (k) => { calls.push(['removeItem', k]); data.delete(k); return later(undefined); },
    clear: () => { calls.push(['clear']); data.clear(); return later(undefined); },
    getAllKeys: () => { calls.push(['getAllKeys']); return later([...data.keys()]); },
    multiRemove: (keys) => { calls.push(['multiRemove', keys]); for (const k of keys) data.delete(k); return later(undefined); },
  };
}

// load('./src/logic/split.js'): your module, loaded fresh, or a message that says why it would not load.
async function load(file) {
  try {
    return await import(`${pathToFileURL(path.join(HERE, file)).href}?fresh=${Date.now()}`);
  } catch (err) {
    parentPort.postMessage({ type: 'fatal', text: `${file} could not be loaded, so no check ran.\n${describe(err)}` });
    setInterval(() => {}, 60000);              // wait here until the supervisor stops this thread
    return new Promise(() => {});
  }
}

function isTodo(err) {
  return err instanceof Error && /^TODO \d+/.test(err.message);
}

// Where an error happened in your files: "split.js line 42".
function whereIn(err) {
  for (const line of String(err && err.stack).split('\n')) {
    const m = line.match(/file:\/\/\/?(.+?):(\d+):\d+\)?$/);
    if (!m) continue;
    const name = path.basename(decodeURIComponent(m[1]).replace(/\?fresh=\d+$/, ''));
    if (name !== 'check.mjs') return `${name} line ${m[2]}`;
  }
  return '';
}

function describe(err) {
  if (err instanceof Failed) return err.message;
  if (isTodo(err)) return `not written yet: ${err.message}`;
  if (!(err instanceof Error)) return `your code threw ${show(err)}, not an Error`;
  const where = whereIn(err);
  let text = `${err.name}: ${err.message}${where ? ` (${where})` : ''}`;
  if (/react-native|expo|@react-navigation|async-storage/.test(err.message) || /react-native/.test(String(err.stack))) {
    text += '\nThe checks run without a phone, so the files in src/logic must not import react-native or an '
      + 'Expo package: keep those imports in the screens, and pass values to your functions instead';
  } else if (err.name === 'SyntaxError' && !where) {
    const at = String(err.stack).split('\n')[0];
    if (at.includes('file:')) text += `\nat ${at.replace(/^file:\/\/\/?/, '')}`;
  }
  return text;
}

// ---------------------------------------------------------------- reading your files as text
// The checks read your screens the way a reviewer reads the source: what each one draws and which props it
// passes. They never run the screens, so how the app looks and feels is for you to test on a phone.

// fileText('App.js'): the text of a file in this folder, or a FAIL that says it is missing.
function fileText(file) {
  const full = path.join(HERE, file);
  if (!existsSync(full)) fail(`${file} is missing: it should be in this folder, next to check.mjs`);
  return readFileSync(full, 'utf8');
}

function fileExists(file) {
  return existsSync(path.join(HERE, file));
}

function fileSize(file) {
  return statSync(path.join(HERE, file)).size;
}

// insideString(line, i): true when position i on this line is inside a string.
function insideString(line, i) {
  let open = null;
  for (let j = 0; j < i; j += 1) {
    const c = line[j];
    if (c === '\\') {
      j += 1;
    } else if (open) {
      if (c === open) open = null;
    } else if (c === '"' || c === "'" || c === '`') {
      if (line.indexOf(c, j + 1) !== -1) open = c;
    }
  }
  return open !== null;
}

// code('App.js'): the file's text with its comments blanked out (line numbers stay the same), so a comment
// that mentions a name does not count as using it.
function code(file) {
  const text = fileText(file).replace(/\r\n/g, '\n');
  const blanked = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  return blanked.split('\n').map((line) => {
    for (let i = line.indexOf('//'); i !== -1; i = line.indexOf('//', i + 2)) {
      const before = i === 0 ? ' ' : line[i - 1];
      if (/[\s;,{}()]/.test(before) && !insideString(line, i)) return line.slice(0, i);
    }
    return line;
  }).join('\n');
}

// The end of the {...} that starts at text[i]: strings are skipped, but only within one line, so an
// apostrophe in words on the screen does not throw the count off.
function braceEnd(text, i) {
  let depth = 0;
  for (let j = i; j < text.length; j += 1) {
    const c = text[j];
    if (c === '"' || c === "'" || c === '`') {
      const lineEnd = c === '`' ? text.length : (text.indexOf('\n', j) === -1 ? text.length : text.indexOf('\n', j));
      let k = j + 1;
      while (k < lineEnd && text[k] !== c) k += text[k] === '\\' ? 2 : 1;
      if (k < lineEnd) j = k;
    } else if (c === '{') {
      depth += 1;
    } else if (c === '}') {
      depth -= 1;
      if (depth === 0) return j;
    }
  }
  return text.length - 1;
}

function lineAt(text, index) {
  return text.slice(0, index).split('\n').length;
}

// tags(text, 'TextInput'): every <TextInput ...> in the text, as { name, props, line, body }. props maps each
// prop to its value as written: "decimal-pad" for keyboardType="decimal-pad" or keyboardType={'decimal-pad'},
// the code inside the braces for anything else, and 'true' for a prop with no value. body is what sits
// between <TextInput> and </TextInput> (empty for <TextInput />).
function tags(text, name) {
  const found = [];
  const re = new RegExp(`<${name.replace(/\./g, '\\.')}(?=[\\s/>])`, 'g');
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const props = {};
    let i = m.index + m[0].length;
    let closed = false;
    while (i < text.length) {
      while (/\s/.test(text[i])) i += 1;
      if (text[i] === '/' && text[i + 1] === '>') {
        closed = true;
        i += 2;
        break;
      }
      if (text[i] === '>') {
        i += 1;
        break;
      }
      if (text[i] === '{') {
        const end = braceEnd(text, i);
        props['...'] = text.slice(i + 1, end).trim();
        i = end + 1;
        continue;
      }
      const key = /^[A-Za-z_$][\w$.:-]*/.exec(text.slice(i, i + 80));
      if (!key) {
        i += 1;
        continue;
      }
      i += key[0].length;
      while (/\s/.test(text[i])) i += 1;
      if (text[i] !== '=') {
        props[key[0]] = 'true';
        continue;
      }
      i += 1;
      while (/\s/.test(text[i])) i += 1;
      if (text[i] === '"' || text[i] === "'") {
        const end = text.indexOf(text[i], i + 1);
        props[key[0]] = text.slice(i + 1, end);
        i = end + 1;
      } else if (text[i] === '{') {
        const end = braceEnd(text, i);
        const inner = text.slice(i + 1, end).trim();
        const lone = /^(['"])([^'"]*)\1$/.exec(inner);
        props[key[0]] = lone ? lone[2] : inner;
        i = end + 1;
      }
    }
    let body = '';
    if (!closed) {
      const open = new RegExp(`<${name.replace(/\./g, '\\.')}(?=[\\s>])`, 'g');
      const shut = new RegExp(`</${name.replace(/\./g, '\\.')}\\s*>`, 'g');
      let depth = 1;
      let at = i;
      for (;;) {
        open.lastIndex = at;
        shut.lastIndex = at;
        const o = open.exec(text);
        const s = shut.exec(text);
        if (!s) {
          at = text.length;
          break;
        }
        if (o && o.index < s.index) {
          const selfClose = text.slice(o.index, text.indexOf('>', o.index) + 1).endsWith('/>');
          if (!selfClose) depth += 1;
          at = o.index + 1;
        } else {
          depth -= 1;
          at = s.index;
          if (depth === 0) break;
          at = s.index + 1;
        }
      }
      body = text.slice(i, at);
    }
    found.push({ name, props, line: lineAt(text, m.index), body });
  }
  return found;
}

// uses(text, 'useState'): true when the name is called, as in
// useState( or useState<...>(.
function uses(text, name) {
  return new RegExp(`\\b${name.replace(/\./g, '\\.')}\\s*\\(`).test(text);
}

// importsFrom(text, 'react-native'): the names a file imports from a package, as a list.
function importsFrom(text, from) {
  const names = [];
  const re = new RegExp(`import\\s+((?:(?!\\bimport\\b)[\\s\\S])*?)\\s+from\\s+['"]${from.replace(/[/.]/g, '\\$&')}['"]`, 'g');
  for (const m of text.matchAll(re)) {
    const part = m[1];
    const braces = /\{([\s\S]*?)\}/.exec(part);
    if (braces) names.push(...braces[1].split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean));
    const lead = part.replace(/\{[\s\S]*?\}/, '').replace(/,/g, ' ').trim();
    if (lead) names.push(lead.replace(/^\*\s+as\s+/, ''));
  }
  return names;
}

// appConfig(): the "expo" part of app.json. packageJson(): package.json, read as JSON.
function readJson(file) {
  const text = fileText(file);
  try {
    return JSON.parse(text);
  } catch (err) {
    return fail(`${file} is not valid JSON: ${err.message}. Look for a missing comma or quote near there`);
  }
}

function appConfig() {
  const json = readJson('app.json');
  ok(json && typeof json.expo === 'object', 'app.json has no "expo": { ... } part');
  return json.expo;
}

function packageJson() {
  return readJson('package.json');
}

// pngSize('assets/icon.png'): { width, height } from the picture's header, or a FAIL if it is not a PNG.
function pngSize(file) {
  const full = path.join(HERE, file);
  if (!existsSync(full)) fail(`${file} is missing`);
  const head = readFileSync(full).subarray(0, 24);
  ok(head.length === 24 && head.readUInt32BE(0) === 0x89504e47 && head.toString('latin1', 12, 16) === 'IHDR',
    `${file} is not a PNG picture (an app icon must be a .png file)`);
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

// ---------------------------------------------------------------- the supervisor (the first thread)
// The checks run in a second thread, so a loop that never ends can be stopped after SECONDS and the
// checks after it still run.
function runFrom(from) {
  return new Promise((resolve) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { from }, stdout: true, stderr: true });
    let total = 0;
    let passed = 0;
    let current = null;
    let logs = [];
    let timer = null;
    let settled = false;
    const finish = (stoppedAt) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      resolve({ total, passed, stoppedAt });
    };
    const report = (good, name, detail) => {
      console.log(`  ${good ? 'PASS' : 'FAIL'}  ${name}`);
      if (detail) for (const line of detail.split('\n')) console.log(`        ${line}`);
      for (const line of logs.slice(0, 5)) console.log(`        console.log in your code: ${line}`);
      if (logs.length > 5) console.log(`        (and ${logs.length - 5} more console.log lines)`);
      logs = [];
    };
    worker.stdout.on('data', (d) => process.stdout.write(d));
    worker.stderr.on('data', (d) => process.stdout.write(d));
    worker.on('message', (m) => {
      if (m.type === 'total') total = m.n;
      if (m.type === 'log') logs.push(m.text);
      if (m.type === 'done') finish(null);
      if (m.type === 'fatal') {
        console.log(m.text);
        finish(null);
      }
      if (m.type === 'start') {
        current = m;
        clearTimeout(timer);
        timer = setTimeout(() => {
          report(false, m.name, `still running after ${SECONDS} seconds: look for a loop that never ends`);
          finish(m.i);
        }, SECONDS * 1000);
      }
      if (m.type === 'result') {
        clearTimeout(timer);
        current = null;
        if (m.ok) passed += 1;
        report(m.ok, m.name, m.detail);
      }
    });
    worker.on('error', (err) => {
      if (settled) return;
      if (current) {
        report(false, current.name, describe(err));
        finish(current.i);
      } else {
        console.log(describe(err));
        finish(null);
      }
    });
    worker.on('exit', () => {
      if (current && !settled) {
        report(false, current.name, 'it waited for something that never happened (a Promise that never settles?)');
        finish(current.i);
      } else {
        finish(null);
      }
    });
  });
}

if (isMainThread) {
  console.log('Checking your app\n');
  let from = 0;
  let total = 0;
  let passed = 0;
  for (;;) {
    const r = await runFrom(from);
    total = Math.max(total, r.total);
    passed += r.passed;
    if (r.stoppedAt === null) break;
    from = r.stoppedAt + 1;
  }
  if (total > 0) console.log(`\n${passed} of ${total} checks passed.`);
  process.exit(total > 0 && passed === total ? 0 : 1);
}

// ---------------------------------------------------------------- the checks (the second thread)
// Your app's .js files use import and export, as Expo reads them, and leave out ".js" in their imports:
// these two small rules let Node.js load them the same way.
const HOOKS = `
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if (!/^[.][.]?[/]/.test(specifier)) throw err;
    const [bare, query] = specifier.split('?');
    for (const ending of ['.js', '/index.js']) {
      try {
        return await nextResolve(bare + ending + (query ? '?' + query : ''), context);
      } catch {}
    }
    throw err;
  }
}
export async function load(url, context, nextLoad) {
  if (url.startsWith('file:') && /[.]js([?]|$)/.test(url) && !url.includes('/node_modules/')) {
    return nextLoad(url, { ...context, format: 'module' });
  }
  return nextLoad(url, context);
}`;
register(`data:text/javascript,${encodeURIComponent(HOOKS)}`);

for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
  console[level] = (...args) => parentPort.postMessage({
    type: 'log', text: args.map((a) => (typeof a === 'string' ? a : show(a))).join(' ').slice(0, 300),
  });
}

const CITY = { id: 'pune', name: 'Pune', latitude: 18.52, longitude: 73.86 };
const NOW = new Date('2026-12-08T02:10:00Z');

// Open-Meteo's answer for three days, in the shape it really has (cut down to the parts the app asks for).
function answer(days = 3) {
  const time = ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'].slice(0, days);
  return {
    latitude: 18.5, longitude: 73.875, timezone: 'Asia/Kolkata',
    daily_units: { time: 'iso8601', weather_code: 'wmo code', temperature_2m_max: 'C', temperature_2m_min: 'C' },
    daily: {
      time,
      weather_code: [2, 61, 95, 0].slice(0, days),
      temperature_2m_max: [31.4, 29.6, 27.5, 30].slice(0, days),
      temperature_2m_min: [17.2, 19.5, 20.49, 18].slice(0, days),
      precipitation_probability_max: [5, 65, null, 0].slice(0, days),
    },
  };
}
const PARSED = [
  { day: '2026-12-08', code: 2, max: 31, min: 17, rain: 5 },
  { day: '2026-12-09', code: 61, max: 30, min: 20, rain: 65 },
  { day: '2026-12-10', code: 95, max: 28, min: 20, rain: null },
];

// Stand-ins for fetch: one that answers, one with no internet, one that never answers, one with a server
// error. Each records the addresses it was asked for.
function answering(json = answer()) {
  const asked = [];
  const fn = async (url, options = {}) => {
    asked.push({ url, options });
    return { ok: true, status: 200, json: async () => json };
  };
  return Object.assign(fn, { asked });
}
const offline = async () => {
  throw new TypeError('Network request failed');
};
function hanging() {
  return (url, options = {}) => new Promise((resolve, reject) => {
    if (options.signal) {
      options.signal.addEventListener('abort', () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      });
    }
  });
}
const failing = async () => ({ ok: false, status: 503, json: async () => ({ error: true, reason: 'busy' }) });

// ---------------------------------------------------------------- your project
check('This is an Expo project, with AsyncStorage installed', () => {
  const deps = { ...packageJson().dependencies };
  for (const name of ['expo', 'react', 'react-native']) {
    ok(deps[name], `package.json does not list ${name}: run node check.mjs in the folder that `
      + 'create-expo-app made, after copying the kit into it');
  }
  ok(deps['@react-native-async-storage/async-storage'] && deps['react-native-safe-area-context'],
    'run: npx expo install @react-native-async-storage/async-storage react-native-safe-area-context');
});

check('App.js and the files in src are the kit\'s', () => {
  ok(/from\s+['"]\.\/src\/logic\/network['"]/.test(code('App.js')),
    'App.js does not import ./src/logic/network: copy App.js from the kit over the one create-expo-app made');
  for (const file of ['src/logic/forecast.js', 'src/logic/network.js', 'src/logic/cities.js', 'src/logic/weather.js',
    'src/components/DayRow.js', 'src/components/CityPicker.js', 'src/components/Banner.js']) {
    ok(fileExists(file), `${file} is missing: copy the src folder from the kit`);
  }
});

check('The cities and the weather words are there (done for you)', async () => {
  const { CITIES } = await load('./src/logic/cities.js');
  const { describeWeather } = await load('./src/logic/weather.js');
  expect(CITIES.length, 8, 'the number of cities');
  expect(describeWeather(63), { text: 'Rain', kind: 'rain' }, 'describeWeather(63)');
  expect(describeWeather(1234).text, 'Unknown weather', 'describeWeather for a code not on the list');
});

// ---------------------------------------------------------------- src/logic/forecast.js
check('forecastUrl asks Open-Meteo for the city\'s place (TODO 1)', async () => {
  const { forecastUrl } = await load('./src/logic/forecast.js');
  const url = new URL(forecastUrl(CITY));
  expect(`${url.origin}${url.pathname}`, 'https://api.open-meteo.com/v1/forecast', 'the address before the ?');
  expect(url.searchParams.get('latitude'), '18.52', 'latitude');
  expect(url.searchParams.get('longitude'), '73.86', 'longitude');
});

check('forecastUrl asks for the four daily values, 16 days, in the city\'s own time (TODO 1)', async () => {
  const { forecastUrl } = await load('./src/logic/forecast.js');
  const url = new URL(forecastUrl(CITY));
  expect((url.searchParams.get('daily') || '').split(','),
    ['weather_code', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_probability_max'], 'daily');
  expect(url.searchParams.get('timezone'), 'auto', 'timezone');
  expect(url.searchParams.get('forecast_days'), '16', 'forecast_days');
});

check('parseForecast turns the lists into one object per day, in whole degrees (TODO 2)', async () => {
  const { parseForecast } = await load('./src/logic/forecast.js');
  expect(parseForecast(answer()), PARSED, 'parseForecast for three days');
});

check('parseForecast says clearly when the answer is not in the expected shape (TODO 2)', async () => {
  const { parseForecast } = await load('./src/logic/forecast.js');
  const short = answer();
  short.daily.temperature_2m_min = [17];
  const tries = [[{}, 'an answer with no daily'], [null, 'null'], [{ daily: { time: 'today' } }, 'time that is not a list'],
    [short, 'a list shorter than daily.time']];
  for (const [json, what] of tries) {
    const message = throws(() => parseForecast(json), `parseForecast for ${what}`);
    expect(message, 'The forecast came back in a shape the app does not know.', `the message for ${what}`);
  }
});

check('dayLabel says Today and Tomorrow, then the day written short (TODO 3)', async () => {
  const { dayLabel } = await load('./src/logic/forecast.js');
  expect(dayLabel('2026-12-08', '2026-12-08'), 'Today', "dayLabel('2026-12-08', '2026-12-08')");
  expect(dayLabel('2026-12-09', '2026-12-08'), 'Tomorrow', "dayLabel('2026-12-09', '2026-12-08')");
  expect(dayLabel('2026-12-10', '2026-12-08'), 'Thu 10 Dec', "dayLabel('2026-12-10', '2026-12-08')");
});

check('dayLabel counts across the end of a month and a year (TODO 3)', async () => {
  const { dayLabel } = await load('./src/logic/forecast.js');
  expect(dayLabel('2027-01-01', '2026-12-31'), 'Tomorrow', "dayLabel('2027-01-01', '2026-12-31')");
  expect(dayLabel('2027-01-03', '2026-12-31'), 'Sun 3 Jan', "dayLabel('2027-01-03', '2026-12-31')");
});

// ---------------------------------------------------------------- src/logic/network.js
check('fetchJson gives back the answer read as JSON, and passes a signal to fetch (TODO 4)', async () => {
  const { fetchJson } = await load('./src/logic/network.js');
  const fetchFn = answering({ hello: 'there' });
  expect(await fetchJson('https://example.com/a', fetchFn, 1000), { hello: 'there' }, 'await fetchJson(...)');
  ok(fetchFn.asked.length === 1 && fetchFn.asked[0].url === 'https://example.com/a', 'call fetchFn(url, ...) once');
  ok(fetchFn.asked[0].options.signal, 'pass { signal: controller.signal } to fetchFn, so the request can be stopped');
});

check('fetchJson throws an Error with the status when the server answers with an error (TODO 4)', async () => {
  const { fetchJson } = await load('./src/logic/network.js');
  let err = null;
  try {
    await fetchJson('https://example.com/a', failing, 1000);
  } catch (e) {
    err = e;
  }
  ok(err && !isTodo(err), 'fetchJson should throw when response.ok is false');
  ok(/503/.test(err.message), `the error should say the status, 503: got "${err.message}"`);
});

check('fetchJson gives up after timeoutMs, with an AbortError (TODO 4)', async () => {
  const { fetchJson } = await load('./src/logic/network.js');
  const started = Date.now();
  let err = null;
  try {
    await fetchJson('https://example.com/slow', hanging(), 80);
  } catch (e) {
    err = e;
  }
  if (err && isTodo(err)) throw err;
  ok(err, 'fetchJson waited for ever: call controller.abort() in a setTimeout of timeoutMs');
  ok(Date.now() - started < 2000, 'fetchJson took more than 2 seconds to give up with a timeout of 80 ms');
  expect(err.name, 'AbortError', 'the error\'s name');
});

check('loadForecast gives back the live forecast, and saves a copy of it (TODO 5)', async () => {
  const { loadForecast, copyKey } = await load('./src/logic/network.js');
  const storage = fakeAsyncStorage();
  const fetchFn = answering();
  const got = await loadForecast(CITY, { fetchFn, storage, now: NOW, timeoutMs: 1000 });
  expect(got, { source: 'live', days: PARSED, savedAt: NOW.toISOString() }, 'loadForecast with the internet');
  ok(/api\.open-meteo\.com/.test(fetchFn.asked[0].url), 'loadForecast should fetch forecastUrl(city)');
  const saved = JSON.parse(storage.data.get(copyKey(CITY)) || 'null');
  ok(saved && isDeepStrictEqual(saved.days, PARSED), 'save a copy with saveCopy(storage, city, days, savedAt)');
});

check('Offline with a saved copy: the copy, with when it was saved (TODO 5)', async () => {
  const { loadForecast, saveCopy } = await load('./src/logic/network.js');
  const storage = fakeAsyncStorage();
  await saveCopy(storage, CITY, PARSED, '2026-12-07T15:00:00.000Z');
  const got = await loadForecast(CITY, { fetchFn: offline, storage, now: NOW, timeoutMs: 1000 });
  expect(got, { source: 'saved', days: PARSED, savedAt: '2026-12-07T15:00:00.000Z', problem: 'offline' },
    'loadForecast offline, with a saved copy');
});

check('Offline with no copy: no days and the problem, never an error (TODO 5)', async () => {
  const { loadForecast } = await load('./src/logic/network.js');
  let got;
  try {
    got = await loadForecast(CITY, { fetchFn: offline, storage: fakeAsyncStorage(), now: NOW, timeoutMs: 1000 });
  } catch (err) {
    if (isTodo(err)) throw err;
    fail(`loadForecast threw ${err.name}: ${err.message}. Catch the error and give back the none answer`);
  }
  expect(got, { source: 'none', days: [], problem: 'offline' }, 'loadForecast offline, with nothing saved');
  const slow = await loadForecast(CITY, { fetchFn: hanging(), storage: fakeAsyncStorage(), now: NOW, timeoutMs: 60 });
  expect(slow, { source: 'none', days: [], problem: 'offline' }, 'loadForecast when the request takes too long');
});

check('A server error or an answer in the wrong shape is a server problem, not offline (TODO 5)', async () => {
  const { loadForecast } = await load('./src/logic/network.js');
  const opts = { storage: fakeAsyncStorage(), now: NOW, timeoutMs: 1000 };
  expect(await loadForecast(CITY, { ...opts, fetchFn: failing }), { source: 'none', days: [], problem: 'server' },
    'loadForecast when the server answers 503');
  expect(await loadForecast(CITY, { ...opts, fetchFn: answering({ reason: 'no data' }) }),
    { source: 'none', days: [], problem: 'server' }, 'loadForecast when the answer has no daily');
});

// ---------------------------------------------------------------- App.js
check('App keeps result, loading and refreshing in state (TODO 6)', () => {
  const app = code('App.js');
  ok(/\[\s*result\s*,\s*setResult\s*\]\s*=\s*useState\(\s*null\s*\)/.test(app), 'expected const [result, setResult] = useState(null);');
  ok(/\[\s*loading\s*,\s*setLoading\s*\]\s*=\s*useState\(\s*true\s*\)/.test(app), 'expected const [loading, setLoading] = useState(true);');
  ok(/\[\s*refreshing\s*,\s*setRefreshing\s*\]\s*=\s*useState\(\s*false\s*\)/.test(app),
    'expected const [refreshing, setRefreshing] = useState(false);');
});

check('The forecast loads in a useEffect that runs again when the city changes (TODO 6)', () => {
  const app = code('App.js');
  const at = app.search(/useEffect\(/);
  ok(at !== -1, 'add a useEffect that calls loadForecast');
  const effect = app.slice(at, braceEnd(app, app.indexOf('{', at)) + 40);
  ok(/loadForecast\(\s*city\s*,/.test(effect), 'call loadForecast(city, { fetchFn: fetch, storage: AsyncStorage }) in it');
  ok(/fetchFn\s*:\s*fetch\b/.test(effect) && /storage\s*:\s*AsyncStorage\b/.test(effect),
    'pass { fetchFn: fetch, storage: AsyncStorage } to loadForecast');
  ok(/\}\s*,\s*\[\s*(city|cityId)\s*\]\s*\)/.test(effect), 'give the useEffect the array [city], so it runs again for a new city');
  ok(/setLoading\(\s*false\s*\)/.test(effect) && /setResult\(/.test(effect), 'with the answer, setResult(answer) and setLoading(false)');
});

check('An answer for a city that is no longer chosen is ignored (TODO 6)', () => {
  const app = code('App.js');
  const at = app.search(/useEffect\(/);
  const effect = at === -1 ? '' : app.slice(at, braceEnd(app, app.indexOf('{', at)) + 40);
  ok(/return\s*\(\s*\)\s*=>/.test(effect), 'give the useEffect a clean-up function: return () => { live = false; };');
  ok(/if\s*\(\s*!\s*live\s*\)\s*return/.test(effect), 'before setResult, stop if the city changed: if (!live) return;');
});

check('Pulling the list down refreshes it: refreshing and onRefresh (TODO 7)', () => {
  const app = code('App.js');
  const list = tags(app, 'FlatList')[0];
  ok(list, 'keep the FlatList');
  expect(list.props.refreshing, 'refreshing', 'the FlatList\'s refreshing');
  expect(list.props.onRefresh, 'refresh', 'the FlatList\'s onRefresh');
  const at = app.search(/async\s+function\s+refresh\s*\(/);
  const body = app.slice(app.indexOf('{', at) + 1, braceEnd(app, app.indexOf('{', at)));
  ok(/setRefreshing\(\s*true\s*\)/.test(body) && /await\s+loadForecast\(/.test(body) && /setRefreshing\(\s*false\s*\)/.test(body),
    'refresh: setRefreshing(true), await loadForecast(...), setResult, setRefreshing(false)');
});

check('While loading, a spinner and words say what is happening (TODO 8)', () => {
  const app = code('App.js');
  const spinner = tags(app, 'ActivityIndicator')[0];
  ok(spinner, 'show an <ActivityIndicator /> while loading is true');
  const near = app.slice(Math.max(0, app.indexOf('<ActivityIndicator') - 300), app.indexOf('<ActivityIndicator') + 300);
  ok(/loading\s*\?|loading\s*&&|if\s*\(\s*loading\s*\)/.test(near), 'show the spinner only while loading is true');
  ok(/Getting the forecast/.test(near), 'add words beside it, such as Getting the forecast for {city.name}');
});

check('A saved copy gets the banner; no data gets a message and Try again (TODO 8)', () => {
  const app = code('App.js');
  ok(/source\s*===\s*['"]saved['"][\s\S]{0,80}<Banner/.test(app), "show <Banner text={bannerText(result, city)} /> when result.source === 'saved'");
  ok(/source\s*===\s*['"]none['"]/.test(app) && /noneText\(\s*result\s*,\s*city\s*\)/.test(app),
    "when result.source === 'none', show noneText(result, city)");
  const retry = tags(app, 'Pressable').find((p) => /^refresh$|refresh\(\)/.test(p.props.onPress || ''));
  ok(retry && /Try again/.test(retry.body), 'add a Try again button whose onPress is refresh');
});

check('The app says where its weather data comes from, with a link (done for you)', () => {
  const app = code('App.js');
  ok(/Weather data by Open-Meteo\.com/.test(app) && /Linking\.openURL\(\s*['"]https:\/\/open-meteo\.com/.test(app),
    'keep the Credit line: Weather data by Open-Meteo.com, which opens https://open-meteo.com/');
});

parentPort.postMessage({ type: 'total', n: CHECKS.length });
for (let i = workerData.from; i < CHECKS.length; i += 1) {
  const { name, fn } = CHECKS[i];
  parentPort.postMessage({ type: 'start', i, name });
  let detail = null;
  try {
    await fn();
  } catch (err) {
    detail = describe(err);
  }
  parentPort.postMessage({ type: 'result', i, name, ok: detail === null, detail });
}
parentPort.postMessage({ type: 'done' });
