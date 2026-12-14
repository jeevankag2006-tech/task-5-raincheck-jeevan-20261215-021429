// Rain Check: going online, and what to do when that fails. fetch and the storage are given to these
// functions as values, so the app passes the real ones, and node check.mjs passes stand-ins that can be slow,
// fail or go offline on purpose.
import { forecastUrl, parseForecast } from './forecast';

export const TIMEOUT_MS = 10000;

// fetchJson(url, fetchFn, timeoutMs): the answer from url, read as JSON. It throws an Error when the request
// fails (no internet), takes longer than timeoutMs, or the server answers with an error status such as 500.
export async function fetchJson(url, fetchFn, timeoutMs = TIMEOUT_MS) {
  // TODO 4: make an AbortController, and setTimeout(() => controller.abort(), timeoutMs). Then, inside try,
  // const response = await fetchFn(url, { signal: controller.signal }). If response.ok is false, throw
  // new Error(`The weather service answered with status ${response.status}.`); otherwise return
  // await response.json(). In finally, clearTimeout, so the timer never fires after the answer.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try { const response = await fetchFn(url, { signal: controller.signal }); if (!response.ok) throw new Error(`The weather service answered with status ${response.status}.`); return await response.json(); } finally { clearTimeout(timer); }
}

// The key a city's saved copy lives under, such as 'rain-check:pune'.
export function copyKey(city) {
  return `rain-check:${city.id}`;
}

// saveCopy and readCopy keep the last good forecast for each city, with the time it was fetched, so the app
// has something to show offline. readCopy gives back null when there is none or it cannot be read.
// Done for you: task 4 showed how.
export async function saveCopy(storage, city, days, savedAt) {
  await storage.setItem(copyKey(city), JSON.stringify({ version: 1, savedAt, days }));
}

export async function readCopy(storage, city) {
  try {
    const data = JSON.parse(await storage.getItem(copyKey(city)));
    return data && data.version === 1 && Array.isArray(data.days) ? data : null;
  } catch {
    return null;
  }
}

// loadForecast(city, { fetchFn, storage, now, timeoutMs }) gives back one of these, and never throws:
//   { source: 'live', days, savedAt }            the forecast from the internet, now saved as a copy too
//   { source: 'saved', days, savedAt, problem }   going online failed, so this is the saved copy
//   { source: 'none', days: [], problem }        going online failed, and there is no copy to show
// problem is 'offline' when the request failed or took too long, and 'server' when the server answered
// with an error, or with something parseForecast could not read.
export async function loadForecast(city, { fetchFn, storage, now = new Date(), timeoutMs = TIMEOUT_MS }) {
  // TODO 5: inside try, get the answer with fetchJson(forecastUrl(city), fetchFn, timeoutMs), and read it
  // with parseForecast. In catch, the problem is 'offline' when the error is a TypeError (the request
  // failed: fetch's way of saying there is no internet) or its name is 'AbortError' (it took too long),
  // and 'server' for anything else. Then readCopy, and give back the saved answer if there is a copy and
  // the none answer if not. After try and catch: save a copy with saveCopy (savedAt is now.toISOString()),
  // in a try and catch of its own (a copy that cannot be saved is no reason to hide the forecast), and
  // give back the live answer.
  let days;
  try { days = parseForecast(await fetchJson(forecastUrl(city), fetchFn, timeoutMs)); }
  catch (err) { const problem = err instanceof TypeError || err.name === 'AbortError' ? 'offline' : 'server'; const copy = await readCopy(storage, city); return copy ? {source:'saved',days:copy.days,savedAt:copy.savedAt,problem} : {source:'none',days:[],problem}; }
  const savedAt = now.toISOString();
  try { await saveCopy(storage, city, days, savedAt); } catch {}
  return {source:'live',days,savedAt};
}
