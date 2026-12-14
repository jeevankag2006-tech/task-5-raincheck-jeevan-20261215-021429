// Rain Check: asking Open-Meteo for a forecast, and reading its answer. Plain JavaScript, so node check.mjs
// can test it without a phone or the internet.

export const API = 'https://api.open-meteo.com/v1/forecast';
export const DAILY = ['weather_code', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_probability_max'];
export const DAYS = 16;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// forecastUrl(city): the web address that asks for the city's forecast, for example
// https://api.open-meteo.com/v1/forecast?latitude=19.08&longitude=72.88&daily=weather_code,...&timezone=auto&forecast_days=16
export function forecastUrl(city) {
  // TODO 1: join API, a question mark, and five parameters as name=value, separated by &: latitude and
  // longitude (from city), daily (the names in DAILY joined with commas), timezone=auto (days in the
  // city's own time) and forecast_days (DAYS).
  return `${API}?latitude=${city.latitude}&longitude=${city.longitude}&daily=${DAILY.join(',')}&timezone=auto&forecast_days=${DAYS}`;
}

// parseForecast(json): Open-Meteo's answer as a list of days, each { day, code, max, min, rain }: the day as
// 'YYYY-MM-DD', the weather code, the highest and lowest temperature in whole degrees, and the chance of
// rain in per cent (null when Open-Meteo does not know it). It throws an Error with a clear message when the
// answer is not in the shape the app expects.
export function parseForecast(json) {
  // TODO 2: the answer has json.daily, an object of lists that line up: daily.time[i] is the day,
  // daily.weather_code[i] its code, and so on. Throw new Error('The forecast came back in a shape the app
  // does not know.') when json.daily or daily.time is missing, or a list is shorter than daily.time. Then
  // make one object per day with daily.time.map((day, i) => ...), rounding the temperatures with
  // Math.round. A missing chance of rain (null) stays null.
  const d = json?.daily;
  if (!d || !Array.isArray(d.time) || DAILY.some(k => !Array.isArray(d[k]) || d[k].length < d.time.length)) throw new Error('The forecast came back in a shape the app does not know.');
  return d.time.map((day,i) => ({day, code:d.weather_code[i], max:Math.round(d.temperature_2m_max[i]), min:Math.round(d.temperature_2m_min[i]), rain:d.precipitation_probability_max[i] === null ? null : d.precipitation_probability_max[i]}));
}

// dayLabel(day, today): 'Today', 'Tomorrow', or the day written short, like 'Wed 10 Dec'. Both are
// 'YYYY-MM-DD' text.
export function dayLabel(day, today) {
  // TODO 3: compare the two days as dates: new Date(Date.UTC(year, month - 1, date)) for each, then the
  // difference in milliseconds divided by 86400000 (one day) is the number of days between them. 0 is
  // 'Today', 1 is 'Tomorrow'. Otherwise build the text from WEEKDAYS[...getUTCDay()], the date and
  // MONTHS[month - 1].
  const parse = key => { const [y,m,d] = key.split('-').map(Number); return new Date(Date.UTC(y,m-1,d)); };
  const date = parse(day); const diff = (date - parse(today))/86400000;
  return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

// timeText(iso): when a copy was saved, as '7:40 am on 8 Dec', in the phone's own time. Done for you.
export function timeText(iso) {
  const when = new Date(iso);
  const hours = when.getHours();
  const minutes = String(when.getMinutes()).padStart(2, '0');
  const half = hours < 12 ? 'am' : 'pm';
  const clock = `${hours % 12 === 0 ? 12 : hours % 12}:${minutes} ${half}`;
  return `${clock} on ${when.getDate()} ${MONTHS[when.getMonth()]}`;
}
