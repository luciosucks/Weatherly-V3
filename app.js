// Entry point
const els = {
  useLocation: document.getElementById('use-location'),
  cityForm: document.getElementById('city-form'),
  cityInput: document.getElementById('city-input'),
  locationStatus: document.getElementById('location-status'),
  summary: document.getElementById('summary'),
  recommendations: document.getElementById('recommendations'),
  clothingList: document.getElementById('clothing-list'),
  prepList: document.getElementById('prep-list'),
  headsupList: document.getElementById('headsup-list'),
  details: document.getElementById('details'),
  detailsGrid: document.getElementById('details-grid'),
};

const GEO_API = 'https://geocoding-api.open-meteo.com/v1/search';
const WEATHER_API = 'https://api.open-meteo.com/v1/forecast';

function setStatus(msg) {
  els.locationStatus.textContent = msg || '';
}

function show(el) { el.classList.remove('hidden'); }
function hide(el) { el.classList.add('hidden'); }

function degToCompass(deg) {
  const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
  return dirs[Math.round(deg / 22.5) % 16];
}

function pick(array) { return array[Math.floor(Math.random() * array.length)]; }

function summarizeWeather(data) {
  const current = data.current;
  const daily = data.daily;
  const t = current.temperature_2m;
  const feels = current.apparent_temperature;
  const precip = current.precipitation;
  const wind = current.wind_speed_10m;

  const todayIdx = 0;
  const tMax = daily.temperature_2m_max[todayIdx];
  const tMin = daily.temperature_2m_min[todayIdx];
  const uvMax = daily.uv_index_max ? daily.uv_index_max[todayIdx] : undefined;

  let lines = [];
  if (precip >= 1) lines.push('Expect rain at times.');
  if (wind >= 30) lines.push('It will be windy.');
  if (tMax >= 30) lines.push('It will get hot later.');
  if (tMin <= 0) lines.push('It will be freezing at times.');

  const headline = `${Math.round(t)}°C (feels ${Math.round(feels)}°C). High ${Math.round(tMax)}° / Low ${Math.round(tMin)}°.`;
  const uv = uvMax !== undefined ? ` UV max ${Math.round(uvMax)}.` : '';

  return `${headline}${uv} ${lines.join(' ')}`.trim();
}

function makeRecommendations(data) {
  const rec = { clothing: new Set(), prep: new Set(), headsup: new Set() };
  const c = data.current;
  const d = data.daily;

  const t = c.apparent_temperature;
  const precip = c.precipitation;
  const wind = c.wind_speed_10m;
  const uvMax = d.uv_index_max ? d.uv_index_max[0] : 0;

  // Temperature-based layers
  if (t < -5) {
    rec.clothing.add('Heavy winter coat, thermal layers, warm hat and gloves');
  } else if (t < 5) {
    rec.clothing.add('Warm coat, sweater, hat and gloves');
  } else if (t < 12) {
    rec.clothing.add('Light jacket or sweater');
  } else if (t < 20) {
    rec.clothing.add('Long sleeves or light layers');
  } else if (t < 28) {
    rec.clothing.add('Short sleeves; breathable fabrics');
  } else {
    rec.clothing.add('Very light clothing; avoid heavy fabrics');
  }

  // Rain and wind
  if (precip >= 1) {
    rec.clothing.add('Waterproof jacket or umbrella');
    rec.prep.add('Pack an umbrella or raincoat');
    rec.headsup.add('Possible wet roads and slower commutes');
  }
  if (wind >= 35) {
    rec.clothing.add('Windproof layer');
    rec.headsup.add('Secure loose items; hold onto hats');
  }

  // Sun/UV
  if (uvMax >= 6) {
    rec.prep.add('Use high SPF sunscreen and sunglasses');
    rec.clothing.add('Hat with brim for sun protection');
  } else if (uvMax >= 3) {
    rec.prep.add('Use sunscreen if outdoors for long');
  }

  // Cold/Heat extras
  if (t <= 0) {
    rec.prep.add('Wear thermal socks; consider scarf');
  }
  if (t >= 30) {
    rec.prep.add('Carry water; avoid strenuous activity midday');
    rec.headsup.add('Heat risk for pets and kids in cars');
  }

  return {
    clothing: Array.from(rec.clothing),
    prep: Array.from(rec.prep),
    headsup: Array.from(rec.headsup)
  };
}

async function geocodeCity(city) {
  const url = new URL(GEO_API);
  url.searchParams.set('name', city);
  url.searchParams.set('count', '1');
  url.searchParams.set('language', 'en');
  url.searchParams.set('format', 'json');
  const res = await fetch(url);
  if (!res.ok) throw new Error('Geocoding failed');
  const json = await res.json();
  const r = json.results && json.results[0];
  if (!r) throw new Error('City not found');
  return { lat: r.latitude, lon: r.longitude, label: `${r.name}, ${r.country_code}` };
}

async function fetchWeather({ lat, lon }) {
  const url = new URL(WEATHER_API);
  url.searchParams.set('latitude', String(lat));
  url.searchParams.set('longitude', String(lon));
  url.searchParams.set('current', ['temperature_2m','apparent_temperature','precipitation','wind_speed_10m','wind_direction_10m'].join(','));
  url.searchParams.set('hourly', ['temperature_2m','apparent_temperature','precipitation_probability','relative_humidity_2m','wind_speed_10m','uv_index'].join(','));
  url.searchParams.set('daily', ['temperature_2m_max','temperature_2m_min','uv_index_max','precipitation_sum','sunrise','sunset'].join(','));
  url.searchParams.set('timezone', 'auto');
  const res = await fetch(url);
  if (!res.ok) throw new Error('Weather fetch failed');
  return await res.json();
}

function renderSummary(text) {
  els.summary.textContent = text;
  show(els.summary);
}

function renderList(listEl, items) {
  listEl.innerHTML = '';
  if (!items || items.length === 0) {
    const li = document.createElement('li');
    li.textContent = 'No special items today.';
    listEl.appendChild(li);
    return;
  }
  for (const item of items) {
    const li = document.createElement('li');
    li.textContent = item;
    listEl.appendChild(li);
  }
}

function renderRecommendations(recs) {
  renderList(els.clothingList, recs.clothing);
  renderList(els.prepList, recs.prep);
  renderList(els.headsupList, recs.headsup);
  show(els.recommendations);
}

function renderDetails(data) {
  const c = data.current;
  const d = data.daily;
  const details = [
    { label: 'Temp', value: `${Math.round(c.temperature_2m)}°C` },
    { label: 'Feels', value: `${Math.round(c.apparent_temperature)}°C` },
    { label: 'Wind', value: `${Math.round(c.wind_speed_10m)} km/h ${degToCompass(c.wind_direction_10m)}` },
    { label: 'Precip', value: `${c.precipitation} mm` },
    { label: 'High/Low', value: `${Math.round(d.temperature_2m_max[0])}° / ${Math.round(d.temperature_2m_min[0])}°` },
    { label: 'UV max', value: d.uv_index_max ? Math.round(d.uv_index_max[0]) : '—' },
  ];
  els.detailsGrid.innerHTML = '';
  for (const item of details) {
    const div = document.createElement('div');
    div.className = 'detail';
    div.innerHTML = `<span>${item.label}</span><strong>${item.value}</strong>`;
    els.detailsGrid.appendChild(div);
  }
  show(els.details);
}

async function handleLocation(lat, lon, label) {
  try {
    setStatus(label ? `Fetching weather for ${label}…` : 'Fetching weather…');
    const data = await fetchWeather({ lat, lon });
    setStatus('');
    renderSummary(summarizeWeather(data));
    renderRecommendations(makeRecommendations(data));
    renderDetails(data);
  } catch (err) {
    console.error(err);
    setStatus('Could not fetch weather. Please try again.');
  }
}

// Event wiring
els.useLocation.addEventListener('click', async () => {
  if (!navigator.geolocation) {
    setStatus('Geolocation not supported. Please search a city.');
    return;
  }
  setStatus('Getting your location…');
  els.useLocation.disabled = true;
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const { latitude, longitude } = pos.coords;
    await handleLocation(latitude, longitude);
    els.useLocation.disabled = false;
  }, (err) => {
    console.warn(err);
    setStatus('Could not get your location. Please search a city.');
    els.useLocation.disabled = false;
  }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
});

els.cityForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const city = els.cityInput.value.trim();
  if (!city) return;
  try {
    setStatus(`Searching for ${city}…`);
    const geo = await geocodeCity(city);
    await handleLocation(geo.lat, geo.lon, geo.label);
    setStatus('');
  } catch (err) {
    console.error(err);
    setStatus('City not found. Try another search.');
  }
});
