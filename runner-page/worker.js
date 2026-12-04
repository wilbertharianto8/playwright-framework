// Cloudflare Worker: a no-login "Run tests" page that triggers the GitHub Actions workflow.
const SUITES = ['all'];


export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/' && req.method === 'GET') return html(page(env));
      if (url.pathname === '/api/run' && req.method === 'POST') return run(req, env);
      if (url.pathname === '/api/status' && req.method === 'GET') return status(req, env);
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

function authorized(req, env) {
  return safeEqual(req.headers.get('x-passcode') || '', env.RUN_PASSCODE || '');
}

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

async function run(req, env) {
  if (!authorized(req, env)) return json({ error: 'Wrong passcode.' }, 401);
  const body = await req.json().catch(() => ({}));
  const suite = 'all';
  const browser = 'chromium';
  const r = await gh(env, `/actions/workflows/${env.WORKFLOW_FILE}/dispatches`, {
    method: 'POST',
    body: JSON.stringify({ ref: env.BRANCH || 'main', inputs: { suite, browser } }),
  });
  if (r.status !== 204) return json({ error: `Could not start the tests (GitHub said ${r.status}).` }, 502);
  return json({ ok: true });
}

async function status(req, env) {
  if (!authorized(req, env)) return json({ error: 'Wrong passcode.' }, 401);
  const r = await gh(env, `/actions/workflows/${env.WORKFLOW_FILE}/runs?per_page=8`);
  if (!r.ok) return json({ error: `Could not read results (GitHub said ${r.status}).` }, 502);
  const data = await r.json();
  const runs = (data.workflow_runs || []).map((w) => ({
    id: w.id,
    status: w.status,          // queued | in_progress | completed
    conclusion: w.conclusion,  // success | failure | cancelled | null
    event: w.event,
    started: w.run_started_at || w.created_at,
    updated: w.updated_at,
  }));
  return json({ runs, reportUrl: env.REPORT_URL });
}

const json = (o, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const html = (s) =>
  new Response(s, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

function page(env) {
  const opt = (arr) => arr.map((v) => `<option value="${v}">${v}</option>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Test Runner</title>
<style>
:root{--bg:#f6f7f9;--card:#fff;--text:#1d2330;--muted:#667085;--line:#e4e7ec;--accent:#2563eb;--ok:#15803d;--bad:#b42318;--warn:#b54708}
@media (prefers-color-scheme:dark){:root{--bg:#0f1218;--card:#181c24;--text:#e6e8ec;--muted:#98a2b3;--line:#2a303b;--accent:#5b8def;--ok:#4ade80;--bad:#f97066;--warn:#fdb022}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:640px;margin:0 auto;padding:32px 16px}
h1{font-size:26px;margin:0 0 4px}p.sub{color:var(--muted);margin:0 0 24px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px;margin-bottom:16px}
label{display:block;font-weight:600;margin:12px 0 6px}select,input{width:100%;padding:10px 12px;font-size:16px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--text)}
button{width:100%;margin-top:20px;padding:14px;font-size:18px;font-weight:700;border:0;border-radius:10px;background:var(--accent);color:#fff;cursor:pointer}
button:disabled{opacity:.6;cursor:wait}
.msg{margin-top:12px;min-height:1.5em;font-weight:600}
a.report{display:block;text-align:center;padding:12px;border:1px solid var(--accent);border-radius:10px;color:var(--accent);font-weight:700;text-decoration:none}
ul{list-style:none;margin:0;padding:0}li{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid var(--line)}li:first-child{border-top:0}
.status{display:flex;align-items:center;gap:12px;margin-top:16px;padding:12px 14px;border-radius:10px;background:var(--bg);font-weight:600}
.status[hidden]{display:none}
.spin{flex:none;width:22px;height:22px;border:3px solid var(--line);border-top-color:var(--accent);border-radius:50%;animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.spin{animation-duration:2.4s}}
.ok{color:var(--ok)}.bad{color:var(--bad)}.warn{color:var(--warn)}.muted{color:var(--muted);font-size:14px}
</style></head><body><main>
<h1>Automated Tests</h1><p class="sub">Press the button to run all tests in Chrome, then check the report in a few minutes.</p>
<div class="card" id="login" hidden>
  <label for="pc">Passcode</label><input id="pc" type="password" autocomplete="current-password">
  <button id="save">Continue</button><div class="msg bad" id="loginMsg"></div>
</div>
<div id="app" hidden>
<div class="card">
  <button id="run">▶ Run tests</button>
  <div class="status" id="status" role="status" aria-live="polite" hidden><span class="spin" id="spin"></span><span id="statusText"></span></div>
  <div class="msg" id="msg"></div>
</div>
<div class="card"><a class="report" href="${env.REPORT_URL}" target="_blank" rel="noopener">📊 Open latest test report</a></div>
</div>
<script>
const $=id=>document.getElementById(id);
let pass='';try{pass=localStorage.getItem('pc')||''}catch(e){}
const api=(p,o={})=>fetch(p,{...o,headers:{'x-passcode':pass,'content-type':'application/json'}});
function show(ok){$('login').hidden=ok;$('app').hidden=!ok}
let timer,pendingSince=0,wasBusy=false;
function ago(t){const m=Math.max(0,Math.round((Date.now()-new Date(t))/60000));return m<1?'just now':m+' min ago'}
function setBusy(text){
  $('status').hidden=false;$('spin').hidden=false;$('statusText').textContent=text;
  $('run').disabled=true;$('run').textContent='Tests are running…';$('msg').textContent='';
}
function setIdle(){$('run').disabled=false;$('run').textContent='▶ Run tests'}
function setDone(ok){
  setIdle();$('spin').hidden=true;$('status').hidden=false;
  $('statusText').innerHTML=ok?'<span class="ok">✅ Finished: all tests passed.</span> Open the report for details.'
                             :'<span class="bad">❌ Finished: some tests failed.</span> Open the report to see which.';
}
async function load(){
  clearTimeout(timer);
  let r;try{r=await api('/api/status')}catch(e){timer=setTimeout(load,15000);return}
  if(r.status===401){show(false);return}
  show(true);
  const d=await r.json().catch(()=>({}));
  const run=(d.runs||[])[0];
  const busy=run&&run.status!=='completed';
  const ourRunVisible=run&&new Date(run.started).getTime()>=pendingSince-30000;
  if(busy){pendingSince=0;wasBusy=true;setBusy('Tests are running… started '+ago(run.started)+'. This usually takes a few minutes.')}
  else if(pendingSince&&!ourRunVisible&&Date.now()-pendingSince<180000){setBusy('Starting the tests…')}
  else if(wasBusy&&run){wasBusy=false;pendingSince=0;setDone(run.conclusion==='success')}
  else{pendingSince=0;setIdle();if(!$('spin').hidden)$('status').hidden=true}
  timer=setTimeout(load,(busy||pendingSince)?10000:30000);
}
$('save').onclick=async()=>{pass=$('pc').value;try{localStorage.setItem('pc',pass)}catch(e){}
  const r=await api('/api/status');if(r.status===401){$('loginMsg').textContent='Wrong passcode.';return}load()};
$('run').onclick=async()=>{
  setBusy('Starting the tests…');
  const r=await api('/api/run',{method:'POST',body:JSON.stringify({suite:'all',browser:'chromium'})});
  const d=await r.json().catch(()=>({}));
  if(r.ok){pendingSince=Date.now();clearTimeout(timer);timer=setTimeout(load,8000)}
  else{setIdle();$('status').hidden=true;$('msg').textContent=d.error||'Could not start.';$('msg').className='msg bad'}
};
pass?load():show(false);
</script></main></body></html>`;
}
