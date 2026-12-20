const MAX_DAYS = 5
const FRESH_MS = 20 * 60 * 1000
const RETAIN_MS = 24 * 60 * 60 * 1000
const validDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T12:00:00Z')
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0,10) === value
}
const wx = n => Number.isInteger(n) && n >= 0 && n <= 99
function cleanForecast(data, key, stamp) {
  const {current, daily} = data || {}
  const length = daily?.time?.length
  if (!Number.isFinite(current?.temperature_2m) || !Number.isFinite(current.apparent_temperature) ||
      !wx(current.weather_code) || ![0,1].includes(current.is_day) ||
      !Array.isArray(daily?.time) || !length || length > MAX_DAYS ||
      !Array.from(daily.time).every((value,i,days) => validDate(value) && (!i || value > days[i-1])))
    return null
  const fields = {weather_code:wx, temperature_2m_min:Number.isFinite, temperature_2m_max:Number.isFinite}
  for (const [field,valid] of Object.entries(fields))
    if (!Array.isArray(daily[field]) || daily[field].length !== length ||
        !Array.from(daily[field]).every(valid)) return null
  return {key,stamp,current:{
    temperature_2m:current.temperature_2m, apparent_temperature:current.apparent_temperature,
    weather_code:current.weather_code, is_day:current.is_day,
  },daily:{time:daily.time.slice(),...Object.fromEntries(Object.keys(fields).map(k=>[k,daily[k].slice()]))}}
}
function cachedForecast(saved, key, now = Date.now()) {
  return saved?.key === key && Number.isSafeInteger(saved.stamp) &&
    saved.stamp <= now + 30000 && now - saved.stamp <= RETAIN_MS
    ? cleanForecast(saved,key,saved.stamp) : null
}
function cleanPlaces(data) {
  if (!Array.isArray(data?.results)) return []
  const label = value => typeof value === 'string' ? value.trim().slice(0,100) : ''
  return data.results.slice(0,6)
    .filter(x=>x && label(x.name) && Number.isFinite(x.latitude) && Math.abs(x.latitude)<=90 &&
      Number.isFinite(x.longitude) && Math.abs(x.longitude)<=180)
    .map(x=>({name:label(x.name),admin1:label(x.admin1),country:label(x.country),latitude:x.latitude,longitude:x.longitude}))
}
export { cachedForecast, cleanForecast, cleanPlaces, FRESH_MS, RETAIN_MS }
