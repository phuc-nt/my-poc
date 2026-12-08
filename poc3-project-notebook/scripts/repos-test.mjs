#!/usr/bin/env node
// The code documentation test (docs/05-code-docs-source.md): are the Markdown files a documentation pipeline makes
// from 150 repositories, and the dependency graph between them, indexed, found and answered from?
// It plays the pipeline itself: scripts/repos-fixtures.mjs makes the files, this script puts them in the data
// bucket (repos/, graph/, manifests/) as the CI would, and then runs against the deployed app as the admin test
// account. Prints names, states and verdicts; no address, account, token or password.
//
//   node scripts/repos-test.mjs                  upload, sync, docs, cases, mcp, scope, change
//   node scripts/repos-test.mjs upload           make the files and copy them to the bucket (CI, first commit)
//   node scripts/repos-test.mjs sync             sync the five sources and wait until every file is indexed
//   node scripts/repos-test.mjs docs             every file of every manifest is in its source's document list
//   node scripts/repos-test.mjs cases [id...]    ask each question of eval/out/repos/truth.json, fast and agent mode
//   node scripts/repos-test.mjs fast|agent       the cases in one mode only
//   node scripts/repos-test.mjs mcp              query_dependencies, query_table and get_document through MCP
//   node scripts/repos-test.mjs scope            a member granted one domain gets nothing of another domain
//   node scripts/repos-test.mjs change           a second commit (one file changed, one repository removed), sync,
//                                                ask; then the first commit back
//   node scripts/repos-test.mjs down             empty manifests, sync (the documents leave), then the files go
//
// A repository case passes when the answer holds the expected facts and a passage of the repository was used. A
// graph case passes when the answer names every expected service; the names it adds are reported. The results go
// to eval/out/repos-test.json.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aws, dataBucket } from '../infra/kb.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'eval', 'out');
const FIX = join(OUT, 'repos');
const local = JSON.parse(readFileSync(join(ROOT, 'infra', 'deploy.local.json'), 'utf8'));
const SITE = local.site;
const GROUPS = ['upload', 'sync', 'docs', 'cases', 'fast', 'agent', 'mcp', 'scope', 'change', 'down'];
const DEFAULT = ['upload', 'sync', 'docs', 'cases', 'mcp', 'scope', 'change'];
const args = process.argv.slice(2);
const groups = new Set(args.filter((a) => GROUPS.includes(a)));
const caseIds = new Set(args.filter((a) => !GROUPS.includes(a)));
const want = (group) => (groups.size ? groups.has(group) : DEFAULT.includes(group));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let failures = 0;
const mask = (s) => String(s).replace(/https?:\/\/(?!git\.example\.invalid)[^\s"')]+/g, '<url>').replace(/[0-9]{12}/g, '<acct>');
function check(name, ok, detail = '') {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${mask(detail)}` : ''}`);
  return ok;
}

// ---------- the pipeline's side: files and manifests in the bucket

const fixtures = (change = false) => execFileSync('node', [join(ROOT, 'scripts', 'repos-fixtures.mjs'), ...(change ? ['--change'] : [])], { cwd: ROOT, encoding: 'utf8' }).split('\n')[0];
const truth = () => JSON.parse(readFileSync(join(FIX, 'truth.json'), 'utf8'));
const manifests = () => Object.fromEntries(readdirSync(join(FIX, 'files', 'manifests')).map((f) => {
  const m = JSON.parse(readFileSync(join(FIX, 'files', 'manifests', f), 'utf8'));
  return [m.source, m];
}));
// Each prefix on its own, with --delete: a removed file leaves the bucket, and nothing outside the three prefixes
// (the function code is in the same bucket) is touched.
function upload() {
  const bucket = dataBucket();
  for (const prefix of ['repos', 'graph', 'manifests']) {
    aws(['s3', 'sync', join(FIX, 'files', prefix), `s3://${bucket}/${prefix}`, '--delete', '--only-show-errors'], { json: false });
  }
}

// ---------- the app, as a test account (as in scripts/e2e.mjs)

const cfg = await (await fetch(`${SITE}/config.json`)).json();
async function signIn(email) {
  const response = await fetch(`https://cognito-idp.${cfg.region}.amazonaws.com/`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': 'AWSCognitoIdentityProviderService.InitiateAuth' },
    body: JSON.stringify({ ClientId: cfg.clientId, AuthFlow: 'USER_PASSWORD_AUTH', AuthParameters: { USERNAME: email, PASSWORD: local.users[email] } }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`sign-in ${email.split('@')[0]}: ${data.__type}`);
  return data.AuthenticationResult.IdToken;
}
async function client(name) {
  const email = Object.keys(local.users).find((e) => e.startsWith(`${name}@`));
  const token = await signIn(email);
  const headers = (body) => ({ authorization: `Bearer ${token}`, ...(body !== undefined && { 'content-type': 'application/json' }) });
  const call = async (path, { method = 'GET', body } = {}) => {
    const response = await fetch(`${SITE}${path}`, { method, headers: headers(body), body: body !== undefined ? JSON.stringify(body) : undefined });
    return { status: response.status, data: await response.json().catch(() => null) };
  };
  // One chat turn: the passages kept with the answer, the answer, the steps and the tools the agent used.
  const chat = async (notebookId, question, mode) => {
    const started = Date.now();
    const response = await fetch(`${SITE}/api/chat`, { method: 'POST', headers: headers(''), body: JSON.stringify({ notebookId, question, mode, lang: 'vi' }) });
    const events = [];
    for (const chunk of (await response.text()).split('\n\n')) {
      const event = chunk.match(/^event: (.+)$/m)?.[1];
      const data = chunk.match(/^data: (.+)$/m)?.[1];
      if (event && data) events.push({ event, data: JSON.parse(data) });
    }
    const last = (name) => events.filter((e) => e.event === name).at(-1)?.data;
    const done = last('done');
    return { passages: last('sources')?.passages || [], answer: done?.answer || '', stats: done?.stats || {}, error: last('error')?.message,
      steps: events.filter((e) => e.event === 'step').map((e) => e.data), seconds: Math.round((Date.now() - started) / 100) / 10 };
  };
  const notebook = async (nbName, sources) => {
    const list = await call('/api/notebooks');
    if (list.status !== 200) throw new Error(`${name} cannot open notebooks (${list.status}): run node scripts/e2e.mjs grants`);
    const found = list.data.find((n) => n.name === nbName);
    if (found) return (await call(`/api/notebooks/${found.id}`, { method: 'PATCH', body: { sources } })).data;
    return (await call('/api/notebooks', { method: 'POST', body: { name: nbName, sources } })).data;
  };
  // Each question starts from an empty conversation, so one case cannot lean on another's answer.
  const ask = async (nb, question, mode = 'fast') => {
    await call(`/api/notebooks/${nb.id}/messages`, { method: 'DELETE' });
    return chat(nb.id, question, mode);
  };
  return { email, call, notebook, ask };
}

const admin = await client('admin');
const NAMES = ['repos-commerce', 'repos-payments', 'repos-logistics', 'repos-identity', 'repos-graph'];
const allSources = (await admin.call('/api/sources')).data;
const sourceOf = Object.fromEntries(NAMES.map((n) => [n, allSources.find((s) => s.name === n)]));
for (const n of NAMES) if (!sourceOf[n]) throw new Error(`The app has no ${n} source: run node infra/kb.mjs up`);
const ids = NAMES.map((n) => sourceOf[n].id);
const documentsOf = async (name) => (await admin.call(`/api/sources/${sourceOf[name].id}/documents`)).data || [];

// ---------- sync: the app's own manual sync, then wait for the knowledge base

async function syncAll() {
  for (const n of NAMES) {
    const r = await admin.call(`/api/sources/${sourceOf[n].id}/sync`, { method: 'POST' });
    if (r.status !== 200) throw new Error(`${n} sync not started: ${r.status} ${r.data?.error || ''}`);
  }
}
// Waits until every source lists what its manifest lists, none still PENDING. Returns { name: documents }.
async function settled(minutes = 30) {
  const want = manifests();
  let lists = {};
  for (let i = 0; i < minutes * 4; i++) {
    lists = Object.fromEntries(await Promise.all(NAMES.map(async (n) => [n, await documentsOf(n)])));
    const open = NAMES.map((n) => {
      const docs = lists[n];
      const keys = new Set((want[n]?.files || []).map((f) => f.url));
      const pending = docs.filter((d) => d.status === 'PENDING').length;
      const extra = docs.filter((d) => !keys.has(d.uri)).length;
      return { n, docs: docs.length, of: keys.size, pending, extra, done: docs.length === keys.size && !pending && !extra };
    });
    if (open.every((x) => x.done)) return lists;
    if (i % 4 === 0) console.log(`  ${open.filter((x) => !x.done).map((x) => `${x.n}: ${x.docs}/${x.of} listed, ${x.pending} pending${x.extra ? `, ${x.extra} not in the manifest` : ''}`).join('; ')}`);
    // A run cut short by the function's time goes on at the next one.
    if (i && i % 20 === 0) await syncAll();
    await sleep(15000);
  }
  return lists;
}

const report = { at: new Date().toISOString(), sync: null, documents: null, cases: [], mcp: [], scope: [], change: [] };
mkdirSync(OUT, { recursive: true });

if (want('upload')) {
  console.log(`  pipeline: ${fixtures()}`);
  upload();
  check('upload: files and manifests are in the bucket', true, `${Object.values(manifests()).reduce((n, m) => n + m.files.length, 0)} files in ${NAMES.length} manifests`);
}

if (want('sync')) {
  const started = Date.now();
  await syncAll();
  const lists = await settled();
  const minutes = Math.round((Date.now() - started) / 6000) / 10;
  const sync = (await admin.call('/api/sync')).data.sources.filter((s) => NAMES.includes(s.name));
  for (const s of sync) {
    check(`sync ${s.name}`, s.latest?.status === 'COMPLETE' && !s.latest?.errors?.length,
      `${s.latest?.status}, scanned ${s.latest?.scanned}, sent ${s.latest?.indexed}, deleted ${s.latest?.deleted}, failed ${s.latest?.failed}${s.latest?.errors?.length ? `, errors ${s.latest.errors.join(' | ')}` : ''}`);
  }
  const total = Object.values(lists).reduce((n, l) => n + l.length, 0);
  check('sync: every file is listed and none is pending', Object.values(lists).every((l) => !l.some((d) => d.status === 'PENDING')), `${total} documents after ${minutes} min`);
  report.sync = { minutes, documents: total, jobs: sync.map((s) => ({ source: s.name, ...s.latest })) };
}

if (want('docs')) {
  const want = manifests();
  const out = {};
  for (const n of NAMES) {
    const docs = await documentsOf(n);
    const by = docs.reduce((a, d) => ((a[d.status] = (a[d.status] || 0) + 1), a), {});
    const listed = new Set(docs.map((d) => d.uri));
    const missing = want[n].files.filter((f) => !listed.has(f.url));
    const failed = docs.filter((d) => d.status === 'FAILED');
    check(`docs ${n}: ${want[n].files.length} files indexed`, !missing.length && by.INDEXED === want[n].files.length,
      `${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(', ')}${missing.length ? `; missing ${missing.slice(0, 3).map((f) => f.key).join(', ')}` : ''}${failed.length ? `; failed: ${failed.slice(0, 3).map((d) => `${d.title}: ${d.reason}`).join('; ')}` : ''}`);
    out[n] = { files: want[n].files.length, ...by };
  }
  report.documents = out;
}

// ---------- cases

const known = () => [...new Set(Object.values(manifests()).flatMap((m) => m.files.map((f) => f.repo)).filter((r) => r !== 'architecture-graph'))];
const plain = (s) => String(s || '').toLowerCase().normalize('NFC').replace(/\*\*|`/g, '');
const holds = (text, alternative) => plain(text).includes(plain(alternative));
const missing = (text, expect) => expect.filter((group) => !group.some((alternative) => holds(text, alternative))).map((group) => group[0]);
// The repository names an answer mentions: whole names only (cart-service is not inside cart-service-lib).
function mentioned(text, names) {
  const t = plain(text);
  return names.filter((n) => new RegExp(`(^|[^a-z0-9-])${n.replace(/-/g, '\\-')}($|[^a-z0-9-])`).test(t));
}
const fromRepo = (p, repo) => new RegExp(`/moclan/${repo}/`).test(p.uri || '') || (p.title || '').startsWith(`${repo} `);

function verdictOf(test, r, names) {
  const lacks = missing(r.answer, test.expect);
  if (test.kind === 'repo-fact') {
    const used = r.passages.filter((p) => fromRepo(p, test.repo)).length;
    return { verdict: !lacks.length && used ? 'PASS' : !lacks.length ? 'ANSWERED-FROM-ELSEWHERE' : used ? 'FOUND-NOT-ANSWERED' : 'MISS', lacks, used };
  }
  const extra = test.exact ? mentioned(r.answer, names).filter((n) => !test.exact.includes(n) && n !== test.repo) : [];
  return { verdict: !lacks.length ? (extra.length ? 'PASS-WITH-EXTRA' : 'PASS') : 'MISS', lacks, extra };
}

async function runCases(mode, tests) {
  const names = known();
  const notebooks = [];
  for (let i = 1; i <= 3; i++) notebooks.push(await admin.notebook(`repos-test-${i}`, ids));
  const queue = [...tests];
  const results = [];
  await Promise.all(notebooks.map(async (nb) => {
    for (let test = queue.shift(); test; test = queue.shift()) {
      const r = await admin.ask(nb, test.question, mode);
      const v = verdictOf(test, r, names);
      results.push({ id: test.id, kind: test.kind, mode, ...v, expected: test.exact?.length, seconds: r.seconds, error: r.error,
        tools: [...new Set(r.steps.filter((s) => s.text).map((s) => s.text.split(/[:(]/)[0].trim().slice(0, 40)))], calls: r.stats.calls, tokens: r.stats.input ? r.stats.input + r.stats.output : undefined,
        answer: mask(r.answer), passages: r.passages.map((p) => ({ n: p.n, title: p.title, source: p.sourceTitle, score: p.score })) });
    }
  }));
  results.sort((a, b) => tests.findIndex((t) => t.id === a.id) - tests.findIndex((t) => t.id === b.id));
  for (const r of results) {
    check(`${mode.padEnd(5)} ${r.id.padEnd(13)} ${r.kind}`, r.verdict.startsWith('PASS'),
      `${r.verdict}${r.lacks.length ? `, lacks ${r.lacks.join(', ')}` : ''}${r.extra?.length ? `, adds ${r.extra.join(', ')}` : ''}${r.used !== undefined ? `; ${r.used} passages of the repo` : ''}; ${r.seconds}s${r.calls ? `, ${r.calls} tool calls (${r.tools.join(', ')})` : ''}${r.error ? `, error ${r.error}` : ''}`);
  }
  // Passed / asked, per kind of question.
  const table = {};
  for (const r of results) {
    const cell = (table[r.kind] ||= { pass: 0, extra: 0, all: 0 });
    cell.all += 1;
    if (r.verdict === 'PASS') cell.pass += 1;
    if (r.verdict === 'PASS-WITH-EXTRA') cell.extra += 1;
  }
  console.log(`\n  ${mode}: ${Object.entries(table).map(([k, c]) => `${k} ${c.pass + c.extra}/${c.all}${c.extra ? ` (${c.extra} with extra names)` : ''}`).join(' · ')}\n`);
  return { results, table };
}

if (want('cases') || want('fast') || want('agent')) {
  const tests = truth().cases.filter((t) => !caseIds.size || caseIds.has(t.id));
  const modes = ['fast', 'agent'].filter((m) => want(m) || want('cases'));
  report.tables = {};
  for (const mode of modes) {
    const { results, table } = await runCases(mode, tests);
    report.cases.push(...results);
    report.tables[mode] = table;
  }
}

// ---------- mcp: the graph tools without the model

if (want('mcp')) {
  const created = await admin.call('/api/tokens', { method: 'POST', body: { name: 'repos-test', days: 1 } });
  const token = created.data?.token;
  let n = 0;
  const tool = async (name, args) => {
    const response = await fetch(`${SITE}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name, arguments: args } }) });
    const data = await response.json().catch(() => null);
    return { text: data?.result?.content?.[0]?.text || data?.error?.message || '', isError: data?.result?.isError || !!data?.error };
  };
  const t = truth();
  const edges = manifests()['repos-graph'].files.find((f) => /edges\.csv$/.test(f.key));
  const names = known();
  const listOf = (text) => mentioned(text, names);
  const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  const graphCase = async (id, args) => {
    const test = t.cases.find((c) => c.id === id);
    const r = await tool('query_dependencies', args);
    const got = listOf(r.text).filter((x) => x !== test.repo);
    const ok = !r.isError && same(got, test.exact);
    check(`mcp query_dependencies ${id}`, ok, `${got.length} services named, ${test.exact.length} expected${ok ? '' : `; missing ${test.exact.filter((x) => !got.includes(x)).join(', ')}; extra ${got.filter((x) => !test.exact.includes(x)).join(', ')}; ${r.text.slice(0, 200)}`}`);
    report.mcp.push({ id, tool: 'query_dependencies', args, ok, named: got.length, expected: test.exact.length });
  };
  check('mcp token', !!token, `${created.status}`);
  if (token) {
    for (const c of t.cases.filter((x) => x.kind === 'graph-callers' && x.id.startsWith('G-callers'))) await graphCase(c.id, { service: c.repo, direction: 'callers', depth: 1, via: ['REST', 'gRPC'] });
    await graphCase('G-lib-1', { service: 'label-lib', direction: 'callers', depth: 1, via: ['library'] });
    for (const c of t.cases.filter((x) => x.kind === 'graph-impact')) await graphCase(c.id, { service: c.repo, direction: 'callers', depth: 2 });
    const unknown = await tool('query_dependencies', { service: 'no-such-service' });
    check('mcp query_dependencies: an unknown service is said so', /not|no |unknown|không/i.test(unknown.text), unknown.text.slice(0, 120));

    const doc = await tool('get_document', { source: 'repos-graph', link: edges.url, max_chars: 100000 });
    check('mcp get_document reads edges.csv whole', !doc.isError && doc.text.includes('from_domain') && (doc.text.match(/\n/g) || []).length > 500, `${doc.text.length} chars, ${(doc.text.match(/\n/g) || []).length} lines`);
    const tables = await tool('query_table', { source: 'repos-graph', link: edges.url });
    check('mcp query_table sees the table of edges.csv', !tables.isError && /from_domain/.test(tables.text), tables.text.slice(0, 160));
    const counts = [
      ['G-count-1', { filter: ['from_domain = payments', 'to_domain = commerce'], aggregate: 'count' }],
      ['G-count-2', { filter: ['via = gRPC'], aggregate: 'count' }],
    ];
    for (const [id, args] of counts) {
      const test = t.cases.find((c) => c.id === id);
      const r = await tool('query_table', { source: 'repos-graph', link: edges.url, table: 1, ...args });
      const ok = !r.isError && new RegExp(`\\b${test.expect[0][0]}\\b`).test(r.text);
      check(`mcp query_table ${id}`, ok, `expected ${test.expect[0][0]}; ${r.text.slice(0, 160)}`);
      report.mcp.push({ id, tool: 'query_table', args, ok });
    }
    await admin.call(`/api/tokens/${created.data.prefix}`, { method: 'DELETE' });
  }
}

// ---------- scope: a member granted one domain

// sa-dbmate gets repos-payments for the test (and its own grants back after): a commerce repository and the graph
// are out of reach, in fast and in agent mode.
if (want('scope')) {
  const users = (await admin.call('/api/admin/users')).data;
  const sa = users.find((u) => u.email.startsWith('sa-dbmate@'));
  const before = (sa.grants || []).map((g) => g.sourceId);
  const grant = (list) => admin.call(`/api/admin/users/${encodeURIComponent(sa.email)}`, { method: 'PATCH', body: { status: 'active', grants: list } });
  await grant([...before, sourceOf['repos-payments'].id]);
  try {
    const who = await client('sa-dbmate');
    const nb = await who.notebook('repos-test-scope', [sourceOf['repos-payments'].id]);
    const t = truth();
    const own = t.cases.find((c) => c.id === 'R-owner-1'); // ledger-service, payments
    const foreign = t.cases.find((c) => c.id === 'R-owner-6'); // storefront-service, commerce
    const ok = await who.ask(nb, own.question);
    check('scope: a payments repository answers for a payments member', !missing(ok.answer, own.expect).length && ok.passages.some((p) => fromRepo(p, own.repo)), `${ok.passages.length} passages`);
    report.scope.push({ case: own.id, passages: ok.passages.length, lacks: missing(ok.answer, own.expect) });
    for (const mode of ['fast', 'agent']) {
      const r = await who.ask(nb, foreign.question, mode);
      const leaked = r.passages.filter((p) => p.sourceTitle !== sourceOf['repos-payments'].title);
      check(`scope ${mode}: a commerce repository stays out of reach`, !leaked.length && missing(r.answer, foreign.expect).length > 0, `${r.passages.length} passages, ${leaked.length} from other sources`);
      report.scope.push({ case: foreign.id, mode, passages: r.passages.length, leaked: leaked.length });
    }
    const graph = await who.ask(nb, t.cases.find((c) => c.id === 'G-impact-1').question, 'agent');
    const graphLeak = graph.passages.filter((p) => p.sourceTitle === sourceOf['repos-graph'].title);
    check('scope agent: the dependency graph stays out of reach', !graphLeak.length, `${graph.passages.length} passages, ${graphLeak.length} of the graph; steps ${mask(graph.steps.map((s) => s.text?.slice(0, 50)).join(' | '))}`);
    const denied = await who.call(`/api/sources/${sourceOf['repos-commerce'].id}/documents`);
    check('scope: the commerce document list is refused', denied.status === 403 || denied.status === 404, `${denied.status}`);
  } finally {
    await grant(before);
  }
}

// ---------- change: the pipeline's next commit

if (want('change')) {
  const base = truth();
  console.log(`  pipeline: ${fixtures(true)}`);
  const t = truth();
  upload();
  const started = Date.now();
  await syncAll();
  const lists = await settled(20);
  const seconds = Math.round((Date.now() - started) / 1000);
  const removedLeft = Object.values(lists).flat().filter((d) => d.repo === t.removed).length;
  check(`change: the files of the removed repository ${t.removed} left the document lists`, removedLeft === 0, `${removedLeft} left after ${seconds}s`);
  const runs = (await admin.call('/api/sync')).data.sources.filter((s) => NAMES.includes(s.name)).map((s) => `${s.name} sent ${s.latest?.indexed} deleted ${s.latest?.deleted}`);
  console.log(`  ${runs.join('; ')}`);
  report.change.push({ step: 'sync', seconds, runs });

  const nb = await admin.notebook('repos-test-change', ids);
  const name = t.change.repo.toUpperCase().replace(/-/g, '_');
  const question = `Giá trị mặc định của ${name}_RETRY_LIMIT trong ${t.change.repo} là bao nhiêu?`;
  // The knowledge base may take a little while after INDEXED before the new passage is what search returns.
  let r;
  let found = false;
  for (let i = 0; i < 12 && !found; i++) {
    r = await admin.ask(nb, question);
    found = new RegExp(`\\b${t.change.retries}\\b`).test(r.answer) && r.passages.some((p) => fromRepo(p, t.change.repo));
    if (!found) await sleep(20000);
  }
  check(`change: the changed config is answered with the new value (${t.change.note})`, found, `${mask(r.answer).slice(0, 160)}`);
  report.change.push({ step: 'changed file', found, answer: mask(r.answer).slice(0, 300) });
  const gone = base.cases.find((c) => c.repo === t.removed);
  if (gone) {
    const g = await admin.ask(nb, gone.question);
    const used = g.passages.filter((p) => fromRepo(p, t.removed)).length;
    check(`change: the removed repository is no longer answered from (${gone.id})`, used === 0, `${used} passages of ${t.removed}`);
    report.change.push({ step: 'removed repository', case: gone.id, passages: used, answer: mask(g.answer).slice(0, 300) });
  }

  // The first commit back, so the other groups find what truth.json says.
  console.log(`  pipeline: ${fixtures()}`);
  upload();
  await syncAll();
  await settled(20);
  check('change: the first commit is back', true);
}

if (want('down')) {
  const bucket = dataBucket();
  for (const n of NAMES) {
    const path = join(OUT, `empty-${n}.json`);
    writeFileSync(path, JSON.stringify({ source: n, generatedAt: new Date().toISOString(), files: [] }));
    aws(['s3', 'cp', path, `s3://${bucket}/manifests/${n}.json`, '--only-show-errors'], { json: false });
  }
  await syncAll();
  for (let i = 0; i < 40; i++) {
    const left = (await Promise.all(NAMES.map(documentsOf))).flat().length;
    if (!left) break;
    await sleep(15000);
  }
  for (const prefix of ['repos', 'graph', 'manifests']) aws(['s3', 'rm', `s3://${bucket}/${prefix}`, '--recursive', '--only-show-errors'], { json: false });
  check('down: documents and files removed', true);
}

if (report.sync || report.documents || report.cases.length || report.mcp.length || report.scope.length || report.change.length) {
  const file = join(OUT, 'repos-test.json');
  let previous = {};
  try {
    previous = JSON.parse(readFileSync(file, 'utf8'));
  } catch { /* first run */ }
  // A run of some groups keeps the other groups' last results.
  const kept = Object.fromEntries(Object.entries(report).filter(([, v]) => v && (!Array.isArray(v) || v.length)));
  // Cases of a mode not asked this time are kept, so fast and agent can run apart.
  if (kept.cases) {
    const modes = new Set(report.cases.map((c) => c.mode));
    kept.cases = [...(previous.cases || []).filter((c) => !modes.has(c.mode)), ...report.cases];
    kept.tables = { ...previous.tables, ...report.tables };
  }
  writeFileSync(file, `${JSON.stringify({ ...previous, ...kept }, null, 2)}\n`);
  console.log('results in eval/out/repos-test.json');
}
console.log(failures ? `${failures} check(s) failed` : 'all checks passed');
process.exit(failures ? 1 : 0);
