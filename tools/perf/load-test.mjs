// Performance measurements for HomeLabUI, used for docs/performance.md. Plain Node 20+, no dependencies.
//
//   node tools/perf/load-test.mjs latency      <board>   response times of widget data, fresh vs shared, at 1/10/50 concurrent requests
//   node tools/perf/load-test.mjs refresh      <board>   calls to the services and requests from browsers: polling vs live updates
//   node tools/perf/load-test.mjs streams      <board>   many open live streams at once
//
// Settings come from the environment: HOMELAB_API (default http://localhost:8080/api), HOMELAB_LOGIN and HOMELAB_PASSWORD
// (an administrator, because /api/live/stats is for administrators), TABS (default 10), SECONDS (default 120), STREAMS (default 100).

const API = process.env.HOMELAB_API ?? 'http://localhost:8080/api';
const [scenario = 'latency', boardName = 'Infrastruktura'] = process.argv.slice(2);
const TABS = Number(process.env.TABS ?? 10);
const SECONDS = Number(process.env.SECONDS ?? 120);
const STREAMS = Number(process.env.STREAMS ?? 100);

let token;

async function call(path, options = {}) {
  const started = performance.now();
  const response = await fetch(API + path, {...options, headers: {'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(options.headers ?? {})}});
  const body = await response.text();
  return {status: response.status, ms: performance.now() - started, bytes: body.length, json: body.startsWith('{') || body.startsWith('[') ? JSON.parse(body) : null};
}

async function signIn() {
  const response = await fetch(`${API}/auth/login`, {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({login: process.env.HOMELAB_LOGIN, password: process.env.HOMELAB_PASSWORD})});
  if (!response.ok) throw new Error(`Login failed: ${response.status}`);
  token = (await response.json()).token;
}

async function boardWidgets() {
  const board = (await call('/dashboard/boards')).json.find(b => b.name === boardName);
  if (!board) throw new Error(`No board "${boardName}"`);
  return (await call(`/dashboard/boards/${board.id}/widgets`)).json;
}

const stats = async () => (await call('/live/stats')).json;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function percentile(sorted, p) {
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p / 100 * sorted.length))] : NaN;
}

function summary(times) {
  const sorted = [...times].sort((a, b) => a - b);
  const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
  return {n: sorted.length, mean: mean.toFixed(1), p50: percentile(sorted, 50).toFixed(1), p95: percentile(sorted, 95).toFixed(1), p99: percentile(sorted, 99).toFixed(1)};
}

/** Runs `total` requests with `concurrency` workers and returns the times and the wall clock. */
async function burst(paths, concurrency, total) {
  const times = [];
  let next = 0;
  let errors = 0;
  const started = performance.now();
  await Promise.all(Array.from({length: concurrency}, async () => {
    while (next < total) {
      const path = paths[next++ % paths.length];
      const result = await call(path);
      if (result.status !== 200) errors++;
      times.push(result.ms);
    }
  }));
  return {times, errors, seconds: (performance.now() - started) / 1000};
}

async function latency() {
  const widgets = (await boardWidgets()).filter(w => w.type !== 'CUSTOM');
  console.log(`# Widget data response times (${widgets.length} widgets of "${boardName}")`);
  console.log('| Mode | Concurrent | Requests | Mean ms | p50 ms | p95 ms | p99 ms | Requests/s | Errors | Service calls |');
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  for (const fresh of [true, false]) {
    for (const concurrency of [1, 10, 50]) {
      const paths = widgets.map(w => `/widgets/${w.id}/data${fresh ? '?fresh=true' : ''}`);
      const total = Math.max(widgets.length * 3, concurrency * 4);
      const before = await stats();
      const {times, errors, seconds} = await burst(paths, concurrency, total);
      const after = await stats();
      const s = summary(times);
      console.log(`| ${fresh ? 'fresh (asks the service)' : 'shared (10 s memory)'} | ${concurrency} | ${s.n} | ${s.mean} | ${s.p50} | ${s.p95} | ${s.p99} | ${(s.n / seconds).toFixed(1)} | ${errors} | ${after.serviceCalls - before.serviceCalls} |`);
      await sleep(2000);
    }
  }
}

/** Reads an SSE stream, counting events and bytes, until aborted. */
function openStream(counters) {
  const abort = new AbortController();
  const ready = (async () => {
    const response = await fetch(`${API}/live`, {headers: {Authorization: `Bearer ${token}`, Accept: 'text/event-stream'}, signal: abort.signal});
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let streamId = null;
    return {
      streamId: await (async () => {
        while (!streamId) {
          const {value, done} = await reader.read();
          if (done) throw new Error('stream ended');
          buffer += decoder.decode(value, {stream: true});
          const match = buffer.match(/event:hello\ndata:(\{.*\})/);
          if (match) streamId = JSON.parse(match[1]).streamId;
        }
        return streamId;
      })(),
      pump: (async () => {
        try {
          for (; ;) {
            const {value, done} = await reader.read();
            if (done) return;
            const text = decoder.decode(value, {stream: true});
            counters.bytes += value.length;
            counters.events += (text.match(/event:widget/g) ?? []).length;
          }
        } catch {
          // Aborted.
        }
      })(),
    };
  })();
  return {abort, ready};
}

async function refresh() {
  const widgets = await boardWidgets();
  const ids = widgets.map(w => w.id);
  console.log(`# ${TABS} tabs with "${boardName}" (${ids.length} widgets) for ${SECONDS} s`);
  console.log('| Model | Requests from browsers | Data received | Calls to the services | Calls per minute |');
  console.log('|---|---|---|---|---|');
  const report = (name, requests, bytes, calls) => console.log(`| ${name} | ${requests} | ${(bytes / 1024).toFixed(0)} KiB | ${calls} | ${(calls / (SECONDS / 60)).toFixed(0)} |`);

  // 1. Before #77: every tab asks for every widget every 30 s, and every request calls the service.
  // 2. Polling with the shared 10-second memory from #77 (what happens while the live stream is down).
  for (const [name, fresh] of [['Polling, no sharing (before #77)', true], ['Polling with shared answers', false]]) {
    const before = await stats();
    let requests = 0;
    let bytes = 0;
    const end = Date.now() + SECONDS * 1000;
    await Promise.all(Array.from({length: TABS}, async (_, tab) => {
      await sleep(tab * 3000 / TABS);
      while (Date.now() < end) {
        const round = Date.now();
        await Promise.all(ids.map(async id => {
          const result = await call(`/widgets/${id}/data${fresh ? '?fresh=true' : ''}`);
          requests++;
          bytes += result.bytes;
        }));
        await sleep(Math.max(0, 30_000 - (Date.now() - round)));
      }
    }));
    const after = await stats();
    report(name, requests, bytes, after.serviceCalls - before.serviceCalls);
    await sleep(35_000);
  }

  // 3. Live updates: one stream per tab, the server refreshes each source once per interval and sends only changes.
  const before = await stats();
  const counters = {events: 0, bytes: 0};
  let requests = 0;
  const streams = [];
  for (let tab = 0; tab < TABS; tab++) {
    const stream = openStream(counters);
    const {streamId} = await stream.ready;
    await call(`/live/${streamId}/widgets`, {method: 'PUT', body: JSON.stringify({widgetIds: ids})});
    requests += 2;
    streams.push(stream);
  }
  await sleep(SECONDS * 1000);
  streams.forEach(stream => stream.abort.abort());
  const after = await stats();
  report(`Live updates (${counters.events} pushed events)`, requests, counters.bytes, after.serviceCalls - before.serviceCalls);
  console.log(`\nUnchanged data not sent during the run: ${after.unchangedNotSent - before.unchangedNotSent}`);
}

async function manyStreams() {
  const ids = (await boardWidgets()).map(w => w.id);
  const counters = {events: 0, bytes: 0};
  const opened = [];
  const started = performance.now();
  // Ten per user is the limit (#77), so this uses the stats endpoint to show the cap and how quickly streams open.
  for (let i = 0; i < STREAMS; i++) {
    const stream = openStream(counters);
    const t = performance.now();
    const {streamId} = await stream.ready;
    await call(`/live/${streamId}/widgets`, {method: 'PUT', body: JSON.stringify({widgetIds: ids})});
    opened.push({stream, ms: performance.now() - t});
  }
  const openTimes = summary(opened.map(o => o.ms));
  await sleep(5000);
  const s = await stats();
  console.log(`# ${STREAMS} streams opened by one user in ${((performance.now() - started) / 1000).toFixed(1)} s`);
  console.log(`Open + watch, ms: mean ${openTimes.mean}, p50 ${openTimes.p50}, p95 ${openTimes.p95}`);
  console.log(`Streams the server keeps: ${s.openStreams} (limit per user: 10), watched widgets: ${s.watchedWidgets}`);
  opened.forEach(o => o.stream.abort.abort());
}

await signIn();
if (scenario === 'latency') await latency();
else if (scenario === 'refresh') await refresh();
else if (scenario === 'streams') await manyStreams();
else throw new Error(`Unknown scenario ${scenario}`);
