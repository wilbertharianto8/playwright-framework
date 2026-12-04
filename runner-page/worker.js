// Cloudflare Worker: a no-login "Run tests" page that starts, watches and stops the
// GitHub Actions workflow. Always runs all tests in Chrome (chromium).

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    try {
      if (pathname === '/' && req.method === 'GET') return html(page(env));
      if (pathname === '/api/run' && req.method === 'POST') return run(req, env);
      if (pathname === '/api/status' && req.method === 'GET') return status(req, env);
      if (pathname === '/api/history' && req.method === 'GET') return history(env);
      if (pathname === '/api/cancel' && req.method === 'POST') return cancel(req, env);
      if (pathname === '/api/progress' && req.method === 'POST') return saveProgress(req, env);
      return new Response('Not found', { status: 404 });
    } catch (e) {
      return json({ error: 'Something went wrong. Please tell the QA team.' }, 500);
    }
  },
};

function safeEqual(a = '', b = '') {
  if (!b || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const authorized = () => true; // passcode removed (open page)

function gh(env, path, init = {}) {
  return fetch(`https://api.github.com/repos/${env.GH_OWNER}/${env.GH_REPO}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.GH_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'test-runner-page',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
}

async function latestRun(env) {
  const r = await gh(env, `/actions/workflows/${env.WORKFLOW_FILE}/runs?per_page=1`);
  if (!r.ok) throw new Error(`github ${r.status}`);
  return ((await r.json()).workflow_runs || [])[0] || null;
}

async function run(req, env) {
  if (!authorized(req, env)) return json({ error: 'Wrong passcode.' }, 401);
  const r = await gh(env, `/actions/workflows/${env.WORKFLOW_FILE}/dispatches`, {
    method: 'POST',
    body: JSON.stringify({ ref: env.BRANCH || 'main', inputs: { suite: 'all', browser: 'chromium' } }),
  });
  if (r.status !== 204) return json({ error: `Could not start the tests (GitHub said ${r.status}).` }, 502);
  return json({ ok: true });
}

async function cancel(req, env) {
  if (!authorized(req, env)) return json({ error: 'Wrong passcode.' }, 401);
  const w = await latestRun(env);
  if (!w || w.status === 'completed') return json({ error: 'No run is in progress.' }, 409);
  const r = await gh(env, `/actions/runs/${w.id}/cancel`, { method: 'POST' });
  if (r.status !== 202) return json({ error: `Could not stop the run (GitHub said ${r.status}).` }, 502);
  return json({ ok: true });
}

async function saveProgress(req, env) {
  if (!safeEqual(req.headers.get('x-progress-token') || '', env.PROGRESS_TOKEN || '')) {
    return json({ error: 'unauthorized' }, 401);
  }
  const b = await req.json().catch(() => null);
  if (!b || !/^\d+$/.test(String(b.run_id))) return json({ error: 'bad request' }, 400);
  const n = (v) => Math.max(0, Math.min(100000, parseInt(v, 10) || 0));
  const current = JSON.stringify((Array.isArray(b.current) ? b.current : []).slice(0, 10).map((t) => String(t).slice(0, 200)));
  await env.DB.prepare(
    `INSERT INTO progress (run_id,total,done,passed,failed,current,updated) VALUES (?1,?2,?3,?4,?5,?6,?7)
     ON CONFLICT(run_id) DO UPDATE SET total=?2,done=?3,passed=?4,failed=?5,current=?6,updated=?7`
  ).bind(String(b.run_id), n(b.total), n(b.done), n(b.passed), n(b.failed), current, new Date().toISOString()).run();
  // keep the table small
  await env.DB.prepare(`DELETE FROM progress WHERE updated < ?1`).bind(new Date(Date.now() - 7 * 864e5).toISOString()).run();
  return json({ ok: true });
}

async function status(req, env) {
  if (!authorized(req, env)) return json({ error: 'Wrong passcode.' }, 401);
  let w;
  try {
    w = await latestRun(env);
  } catch (e) {
    return json({ error: 'Could not read the test status from GitHub.' }, 502);
  }
  if (!w) return json({ run: null, reportUrl: env.REPORT_URL });

  const p = await env.DB.prepare(`SELECT total,done,passed,failed,current FROM progress WHERE run_id=?1`)
    .bind(String(w.id)).first();

  // Before tests start, show which preparation step GitHub is on.
  let step = null;
  if (w.status !== 'completed' && !(p && p.total)) {
    const jr = await gh(env, `/actions/runs/${w.id}/jobs`);
    if (jr.ok) {
      const job = ((await jr.json()).jobs || [])[0];
      const s = job && (job.steps || []).find((x) => x.status === 'in_progress');
      step = s ? s.name : job && job.status === 'queued' ? 'Waiting for a test machine' : null;
    }
  }

  return json({
    run: {
      id: w.id,
      status: w.status, // queued | in_progress | completed
      conclusion: w.conclusion, // success | failure | cancelled | null
      started: w.run_started_at || w.created_at,
      updated: w.updated_at,
      step,
      progress: p ? { ...p, current: JSON.parse(p.current || '[]') } : null,
    },
    reportUrl: env.REPORT_URL,
  });
}

// Last 10 finished runs that made a report, each with its own copy at https://run-<id>.<pages host>
async function history(env) {
  const r = await gh(env, `/actions/workflows/${env.WORKFLOW_FILE}/runs?status=completed&per_page=40`);
  if (!r.ok) return json({ error: 'Could not read the run history from GitHub.' }, 502);
  const runs = ((await r.json()).workflow_runs || []).filter((w) => w.conclusion === 'success' || w.conclusion === 'failure').slice(0, 10);
  const host = new URL(env.REPORT_URL).host;
  const out = [];
  for (const w of runs) {
    const p = await env.DB.prepare(`SELECT total,passed,failed FROM progress WHERE run_id=?1`).bind(String(w.id)).first();
    out.push({ id: w.id, conclusion: w.conclusion, started: w.run_started_at || w.created_at, updated: w.updated_at,
      counts: p && p.total ? p : null, url: `https://run-${w.id}.${host}`, github: w.html_url });
  }
  return json({ runs: out });
}

const json = (o, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const html = (s) =>
  new Response(s, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

function page(env) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Test Runner</title>
<style>
:root{--bg:#f6f7f9;--card:#fff;--text:#1d2330;--muted:#667085;--line:#e4e7ec;--accent:#2563eb;--ok:#15803d;--bad:#b42318;--track:#e4e7ec}
@media (prefers-color-scheme:dark){:root{--bg:#0f1218;--card:#181c24;--text:#e6e8ec;--muted:#98a2b3;--line:#2a303b;--accent:#5b8def;--ok:#4ade80;--bad:#f97066;--track:#2a303b}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:640px;margin:0 auto;padding:32px 16px}
h1{font-size:26px;margin:0 0 4px}p.sub{color:var(--muted);margin:0 0 24px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px;margin-bottom:16px}
label{display:block;font-weight:600;margin:0 0 6px}input{width:100%;padding:10px 12px;font-size:16px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--text)}
button{width:100%;padding:14px;font-size:18px;font-weight:700;border:0;border-radius:10px;background:var(--accent);color:#fff;cursor:pointer}
button:disabled{opacity:.6;cursor:not-allowed}
button.stop{margin-top:12px;background:transparent;color:var(--bad);border:1.5px solid var(--bad);font-size:16px;padding:11px}
#save{margin-top:16px}
.msg{margin-top:12px;font-weight:600}.msg:empty{display:none}
a.report{display:block;text-align:center;padding:12px;border:1px solid var(--accent);border-radius:10px;color:var(--accent);font-weight:700;text-decoration:none}
.panel{margin-top:16px;padding:14px;border-radius:10px;background:var(--bg)}
.row{display:flex;align-items:center;gap:12px;font-weight:600}
.time{margin-left:auto;font-variant-numeric:tabular-nums;font-size:20px;font-weight:700}
.spin{flex:none;width:22px;height:22px;border:3px solid var(--track);border-top-color:var(--accent);border-radius:50%;animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.spin{animation-duration:2.4s}}
.bar{height:10px;border-radius:5px;background:var(--track);overflow:hidden;margin:14px 0 8px}
.bar>div{height:100%;width:0;background:var(--accent);border-radius:5px;transition:width .4s}
.count{font-variant-numeric:tabular-nums}
.small{font-size:14px;color:var(--muted);margin-top:6px}.small:empty{display:none}
.now{margin-top:10px;font-size:14px}.now b{display:block;color:var(--muted);font-weight:600}
.now ul{margin:2px 0 0;padding-left:18px}
.ok{color:var(--ok)}.bad{color:var(--bad)}
[hidden]{display:none!important}
.hist{margin:0;padding-left:22px}.hist li{margin:6px 0}.hist a{color:var(--accent)}
</style></head><body><main>
<h1>Automated Tests</h1><p class="sub">Press the button to run all tests in Chrome, then check the report when it finishes.</p>

<div class="card" id="login" hidden>
  <label for="pc">Passcode</label><input id="pc" type="password" autocomplete="current-password">
  <button id="save">Continue</button><div class="msg bad" id="loginMsg"></div>
</div>

<div id="app" hidden>
  <div class="card">
    <button id="run">▶ Run tests</button>

    <div class="panel" id="live" role="status" aria-live="polite" hidden>
      <div class="row"><span class="spin"></span><span id="phase">Starting the tests…</span><span class="time" id="elapsed">00:00</span></div>
      <div id="prog" hidden>
        <div class="bar"><div id="fill"></div></div>
        <div class="count" id="count"></div>
        <div class="now" id="now" hidden><b>Now running</b><ul id="nowList"></ul></div>
      </div>
      <div class="small" id="stepText"></div>
      <button class="stop" id="stop">⏹ Force stop</button>
    </div>

    <div class="panel" id="result" hidden></div>
    <div class="msg" id="msg"></div>
  </div>
  <div class="card"><a class="report" href="${env.REPORT_URL}" target="_blank" rel="noopener">📊 Open latest test report</a></div>
  <div class="card"><h2 style="font-size:17px;margin:0 0 8px">Last 10 reports</h2><ol class="hist" id="hist"><li class="small">Loading…</li></ol></div>
</div>

<script>
const $=id=>document.getElementById(id);
let pass='';try{pass=localStorage.getItem('pc')||''}catch(e){}
const api=(p,o={})=>fetch(p,{...o,headers:{'x-passcode':pass,'content-type':'application/json'}});
const show=ok=>{$('login').hidden=ok;$('app').hidden=!ok};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const mmss=ms=>{const t=Math.max(0,Math.floor(ms/1000)),h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60;
  return (h?h+':':'')+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')};

let poll,tick,startedAt=0,pendingSince=0,watching=false,stopping=false;

function startTick(from){startedAt=from;clearInterval(tick);
  const f=()=>{$('elapsed').textContent=mmss(Date.now()-startedAt)};f();tick=setInterval(f,1000)}
function stopTick(){clearInterval(tick)}

function renderRunning(r){
  watching=true;$('result').hidden=true;$('msg').textContent='';
  $('live').hidden=false;$('run').disabled=true;$('run').textContent='Tests are running…';
  if(r){const s=new Date(r.started).getTime();if(!startedAt||Math.abs(startedAt-s)>2000)startTick(s)}
  const p=r&&r.progress;
  if(stopping){$('phase').textContent='Stopping…';$('stop').disabled=true}
  else if(p&&p.total){$('phase').textContent='Running test cases'}
  else{$('phase').textContent=r?'Preparing the test machine…':'Starting the tests…'}
  $('stepText').textContent=(!p||!p.total)&&r&&r.step?'Step: '+r.step:'';
  if(p&&p.total){
    $('prog').hidden=false;
    $('fill').style.width=Math.round(p.done/p.total*100)+'%';
    $('count').innerHTML='<b>'+p.done+' of '+p.total+'</b> test cases finished · <span class="ok">'+p.passed+' passed</span> · <span class="'+(p.failed?'bad':'')+'">'+p.failed+' failed</span>';
    const cur=p.current||[];$('now').hidden=!cur.length;
    $('nowList').innerHTML=cur.map(t=>'<li>'+esc(t)+'</li>').join('');
  } else $('prog').hidden=true;
}

function renderDone(r){
  watching=false;stopping=false;stopTick();$('live').hidden=true;
  $('run').disabled=false;$('run').textContent='▶ Run tests';$('stop').disabled=false;
  const p=r.progress,dur=mmss(new Date(r.updated)-new Date(r.started));
  const counts=p&&p.total?' · '+p.passed+' of '+p.total+' passed'+(p.failed?', '+p.failed+' failed':''):'';
  let head;
  if(r.conclusion==='success')head='<span class="ok">✅ Finished: all tests passed.</span>';
  else if(r.conclusion==='cancelled')head='<span class="bad">⏹ Stopped before finishing.</span>';
  else head='<span class="bad">❌ Finished: some tests failed.</span>';
  $('result').innerHTML='<div class="row">'+head+'</div><div class="small">Took '+dur+counts+(r.conclusion==='cancelled'?'. No new report was made.':'. Open the report for details.')+'</div>';
  $('result').hidden=false;
}

async function loadHistory(){
  let d;try{d=await (await api('/api/history')).json()}catch(e){return}
  const runs=d.runs||[];
  $('hist').innerHTML=runs.length?runs.map(r=>{
    const when=new Date(r.started).toLocaleString([], {dateStyle:'medium',timeStyle:'short'});
    const c=r.counts?' · '+r.counts.passed+' of '+r.counts.total+' passed'+(r.counts.failed?', '+r.counts.failed+' failed':''):'';
    const icon=r.conclusion==='success'?'<span class="ok">✅</span>':'<span class="bad">❌</span>';
    return '<li>'+icon+' <a href="'+esc(r.url)+'" target="_blank" rel="noopener">'+esc(when)+'</a><span class="small">'+esc(c)+' · took '+mmss(new Date(r.updated)-new Date(r.started))+'</span></li>'}).join('')
    :'<li class="small">No finished runs yet.</li>';
}

function renderIdle(){watching=false;stopTick();$('live').hidden=true;$('run').disabled=false;$('run').textContent='▶ Run tests'}

async function load(){
  clearTimeout(poll);
  let res;try{res=await api('/api/status')}catch(e){poll=setTimeout(load,10000);return}
  if(res.status===401){show(false);return}
  show(true);
  const d=await res.json().catch(()=>({}));const r=d.run;
  const ourRunVisible=r&&new Date(r.started).getTime()>=pendingSince-30000;
  if(r&&r.status!=='completed'){pendingSince=0;renderRunning(r)}
  else if(pendingSince&&!ourRunVisible&&Date.now()-pendingSince<180000){renderRunning(null)}
  else if(watching&&r){pendingSince=0;renderDone(r);loadHistory()}
  else{pendingSince=0;renderIdle()}
  poll=setTimeout(load,watching?5000:30000);
}

$('save').onclick=async()=>{pass=$('pc').value;try{localStorage.setItem('pc',pass)}catch(e){}
  const r=await api('/api/status');if(r.status===401){$('loginMsg').textContent='Wrong passcode.';return}load()};

$('run').onclick=async()=>{
  startTick(Date.now());renderRunning(null);
  const r=await api('/api/run',{method:'POST',body:'{}'});const d=await r.json().catch(()=>({}));
  if(r.ok){pendingSince=Date.now();clearTimeout(poll);poll=setTimeout(load,6000)}
  else{renderIdle();$('msg').textContent=d.error||'Could not start.';$('msg').className='msg bad'}
};

$('stop').onclick=async()=>{
  if(!confirm('Stop the test run now? Tests that have not finished will not run.'))return;
  stopping=true;$('stop').disabled=true;$('phase').textContent='Stopping…';
  const r=await api('/api/cancel',{method:'POST',body:'{}'});const d=await r.json().catch(()=>({}));
  if(!r.ok){stopping=false;$('stop').disabled=false;$('msg').textContent=d.error||'Could not stop.';$('msg').className='msg bad'}
  clearTimeout(poll);poll=setTimeout(load,3000);
};

load();loadHistory();
</script></main></body></html>`;
}
