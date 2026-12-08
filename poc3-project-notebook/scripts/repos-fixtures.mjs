#!/usr/bin/env node
// Invented code documentation for 150 repositories, the way a documentation generator in CI would leave it, to test
// the code documentation sources (docs/05-code-docs-source.md). Deterministic: the same files every run.
//
//   node scripts/repos-fixtures.mjs            writes eval/out/repos/ (gitignored)
//   node scripts/repos-fixtures.mjs --change   the same, plus a second commit: one file changed, one repository removed
//
// What it writes:
//   files/repos/<domain>/<repo>/README.md, docs/api.md, docs/data-model.md, docs/config.md   the docs of each repository
//   files/graph/edges.csv                     every dependency: from, to, via (REST, gRPC, event, library), name
//   files/graph/services/<repo>.md            one page per service: what it calls, who calls it, events in and out
//   files/graph/overview.md                   the domains, their services and the edges between domains
//   files/manifests/<source>.json             what the CI pipeline hands the monitor: per file its key, repository,
//                                             domain, commit, link and sha256
//   truth.json                                questions with the facts their answer must hold, computed from the graph
//
// Every repository carries planted facts no other one has (a service code, a port, a config default, a table's
// retention), so a question about one repository can only be answered from that repository's documents.

import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'eval', 'out', 'repos');
const ORG = 'moclan';
const GIT = `https://git.example.invalid/${ORG}`;

// ---------- a seeded random, so every run writes the same

let seed = 20261208;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const pick = (list) => list[Math.floor(rand() * list.length)];
const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
const sample = (list, n) => {
  const copy = [...list];
  const out = [];
  while (out.length < n && copy.length) out.push(copy.splice(Math.floor(rand() * copy.length), 1)[0]);
  return out;
};
const sha = (text) => createHash('sha256').update(text).digest('hex');
const commitOf = (text) => sha(`commit|${text}`).slice(0, 12);

// ---------- the repositories

const DOMAINS = {
  commerce: { count: 38, title: 'Commerce', nouns: ['cart', 'catalog', 'pricing', 'promotion', 'order', 'checkout', 'wishlist', 'review', 'search', 'recommendation', 'bundle', 'coupon', 'gift-card', 'loyalty', 'storefront', 'merchandising', 'subscription', 'quote', 'tax'] },
  payments: { count: 38, title: 'Payments', nouns: ['payment', 'refund', 'ledger', 'invoice', 'settlement', 'payout', 'wallet', 'card-vault', 'fraud', 'chargeback', 'billing', 'fx-rate', 'reconciliation', 'installment', 'bank-transfer', 'qr-pay', 'dunning', 'fee', 'risk-score'] },
  logistics: { count: 37, title: 'Logistics', nouns: ['shipment', 'warehouse', 'inventory', 'routing', 'carrier', 'tracking', 'pickup', 'return', 'label', 'slotting', 'fleet', 'dock', 'packing', 'cross-dock', 'eta', 'address-check', 'customs', 'cold-chain', 'last-mile'] },
  identity: { count: 37, title: 'Identity & Customer', nouns: ['account', 'auth', 'session', 'profile', 'consent', 'kyc', 'otp', 'device', 'role', 'audit', 'notification', 'preference', 'address-book', 'segment', 'support-ticket', 'sso', 'token', 'membership', 'referral'] },
};
const KINDS = ['service', 'worker', 'api', 'gateway', 'lib'];
const TEAMS = ['Team Sen', 'Team Mai', 'Team Đào', 'Team Cúc', 'Team Lan', 'Team Tre', 'Team Tùng', 'Team Bách', 'Team Trúc', 'Team Quế', 'Team Hồi', 'Team Sả'];
const STACKS = [
  { lang: 'Java 21', framework: 'Spring Boot 3.3', db: 'PostgreSQL 16' },
  { lang: 'Kotlin 2.0', framework: 'Spring Boot 3.3', db: 'PostgreSQL 16' },
  { lang: 'Go 1.23', framework: 'chi', db: 'PostgreSQL 16' },
  { lang: 'TypeScript 5.6', framework: 'NestJS 10', db: 'MongoDB 7' },
  { lang: 'Python 3.12', framework: 'FastAPI 0.115', db: 'PostgreSQL 16' },
  { lang: 'Java 17', framework: 'Quarkus 3.15', db: 'MySQL 8.4' },
  { lang: 'Go 1.22', framework: 'gRPC-Go', db: 'Redis 7' },
];
const DEPLOY = ['EKS cluster shop-prod', 'EKS cluster core-prod', 'ECS service on Fargate', 'Lambda functions'];
const VERBS = ['create', 'get', 'list', 'update', 'cancel', 'confirm', 'search', 'recalculate', 'export', 'approve'];

const repos = [];
const names = new Set();
for (const [domain, d] of Object.entries(DOMAINS)) {
  let made = 0;
  while (made < d.count) {
    const noun = pick(d.nouns);
    const kind = pick(KINDS);
    const name = `${noun}-${kind}`;
    if (names.has(name)) continue;
    names.add(name);
    const n = repos.length + 1;
    repos.push({
      name, domain, kind, noun, n,
      code: `SVC-${String(1000 + n * 37).padStart(4, '0')}`,
      team: pick(TEAMS), channel: `#oncall-${noun}-${100 + n}`,
      stack: pick(STACKS), deploy: kind === 'lib' ? 'published to the internal Maven/npm registry' : pick(DEPLOY),
      port: kind === 'lib' ? null : 8000 + n * 3,
      retries: int(2, 9), timeoutMs: int(5, 60) * 100, rateLimit: int(5, 120) * 10,
      flag: `${noun.replace(/-/g, '_').toUpperCase()}_${pick(['V2_FLOW', 'FAST_PATH', 'SHADOW_MODE', 'BATCH_MODE', 'STRICT_CHECK'])}`,
      table: `${noun.replace(/-/g, '_')}_${pick(['records', 'events', 'snapshots', 'items', 'entries'])}`,
      retention: int(3, 36) * 30,
      sla: `${pick(['99.9', '99.95', '99.5', '99.99'])}%`,
      events: [],
    });
    made++;
  }
}
const byName = new Map(repos.map((r) => [r.name, r]));
const services = repos.filter((r) => r.kind !== 'lib');
const libs = repos.filter((r) => r.kind === 'lib');

// ---------- the dependency graph

// Each service publishes 0 to 2 events; a service calls 1 to 4 others (mostly in its own domain), consumes some
// events of other services and uses 0 to 2 libraries.
for (const r of services) {
  const count = r.kind === 'worker' ? int(1, 2) : int(0, 2);
  for (let i = 0; i < count; i++) {
    const topic = `${r.domain}.${r.noun}.${pick(['created', 'updated', 'completed', 'failed', 'expired', 'approved'])}`;
    if (!repos.some((x) => x.events.includes(topic))) r.events.push(topic);
  }
}
const edges = [];
const edgeKey = new Set();
const addEdge = (from, to, via, name) => {
  const key = `${from}|${to}|${via}|${name}`;
  if (from === to || edgeKey.has(key)) return;
  edgeKey.add(key);
  edges.push({ from, to, via, name, from_domain: byName.get(from).domain, to_domain: byName.get(to).domain });
};
for (const r of services) {
  const same = services.filter((x) => x.domain === r.domain && x !== r);
  const other = services.filter((x) => x.domain !== r.domain);
  const calls = int(1, 4);
  for (let i = 0; i < calls; i++) {
    const target = rand() < 0.75 ? pick(same) : pick(other);
    const via = rand() < 0.6 ? 'REST' : 'gRPC';
    const verb = pick(VERBS);
    addEdge(r.name, target.name, via, via === 'REST' ? `${verb === 'get' || verb === 'list' || verb === 'search' ? 'GET' : 'POST'} /v1/${target.noun}s${verb === 'get' ? '/{id}' : verb === 'list' ? '' : `/${verb}`}` : `${target.noun.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase())}Service.${verb.charAt(0).toUpperCase()}${verb.slice(1)}`);
  }
  for (const lib of sample(libs.filter((l) => l.domain === r.domain || rand() < 0.2), int(0, 2))) addEdge(r.name, lib.name, 'library', `${lib.name} ${int(1, 4)}.${int(0, 12)}.${int(0, 9)}`);
}
const publishers = services.filter((r) => r.events.length);
for (const r of services) {
  for (const p of sample(publishers.filter((x) => x !== r), int(0, 2))) addEdge(r.name, p.name, 'event', pick(p.events));
}
// Two named chains for the multi-hop questions: checkout-like flows across domains.
const callersOf = (name, vias = ['REST', 'gRPC', 'event']) => [...new Set(edges.filter((e) => e.to === name && vias.includes(e.via)).map((e) => e.from))].sort();
const calleesOf = (name) => [...new Set(edges.filter((e) => e.from === name).map((e) => e.to))].sort();
const consumersOf = (topic) => [...new Set(edges.filter((e) => e.via === 'event' && e.name === topic).map((e) => e.from))].sort();
function impact(name, depth) {
  const seen = new Set([name]);
  let frontier = [name];
  for (let d = 0; d < depth; d++) {
    const next = [];
    for (const x of frontier) for (const c of callersOf(x)) if (!seen.has(c)) { seen.add(c); next.push(c); }
    frontier = next;
  }
  seen.delete(name);
  return [...seen].sort();
}

// ---------- the documents

const outgoing = (r) => edges.filter((e) => e.from === r.name);
const incoming = (r) => edges.filter((e) => e.to === r.name);
const table = (head, rows) => (!rows.length ? 'none' : [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((row) => `| ${row.join(' | ')} |`)].join('\n'));

function readme(r) {
  return `# ${r.name} — overview

Repository \`${ORG}/${r.name}\`, domain ${DOMAINS[r.domain].title}. Generated from the code by the documentation pipeline.

## ${r.name}: purpose

${r.name} is the ${r.kind} that handles ${r.noun.replace(/-/g, ' ')} in the ${DOMAINS[r.domain].title} domain. ${r.kind === 'lib'
    ? `It is a shared library: other repositories link it at build time; it runs inside them and has no deployment of its own.`
    : r.kind === 'worker' ? `It runs in the background: it consumes events and does the slow part of the ${r.noun.replace(/-/g, ' ')} flow.`
      : `It serves the ${r.noun.replace(/-/g, ' ')} API to the other services${r.kind === 'gateway' ? ' and to the mobile and web clients' : ''}.`}

## ${r.name}: ownership

- Service code: ${r.code}
- Owner team: ${r.team}
- On-call channel: ${r.channel}
- Availability target (SLA): ${r.sla}

## ${r.name}: technology

- Language: ${r.stack.lang}
- Framework: ${r.stack.framework}
- Database: ${r.kind === 'lib' ? 'none' : r.stack.db}
- Deployment: ${r.deploy}${r.port ? `\n- Port: ${r.port}` : ''}

## ${r.name}: build and run

\`\`\`
make build      # compile and run the unit tests
make run        # start ${r.name} locally${r.port ? ` on port ${r.port}` : ''}
make contract   # run the consumer contract tests
\`\`\`
`;
}

function api(r) {
  if (r.kind === 'lib') {
    return `# ${r.name} — public interface

## ${r.name}: exported modules

${table(['Module', 'What it does'], [[`${r.noun}.core`, `the ${r.noun.replace(/-/g, ' ')} model and its validation`], [`${r.noun}.client`, 'a typed client with retries'], [`${r.noun}.testkit`, 'fakes for the tests of the repositories that use it']])}

## ${r.name}: used by

${incoming(r).map((e) => `- ${e.from} (${e.name})`).join('\n') || '- no repository links it yet'}
`;
  }
  const own = [...new Set(edges.filter((e) => e.to === r.name && (e.via === 'REST' || e.via === 'gRPC')).map((e) => `${e.via}|${e.name}`))];
  const endpoints = own.length ? own : [`REST|GET /v1/${r.noun}s/{id}`];
  return `# ${r.name} — API

## ${r.name}: endpoints

${table(['Protocol', 'Endpoint', 'Purpose'], endpoints.map((x) => { const [via, name] = x.split('|'); return [via, `\`${name}\``, `${name.split(/[ .]/).pop().replace(/[{}/]/g, ' ').trim() || 'read'} on ${r.noun.replace(/-/g, ' ')}`]; }))}

## ${r.name}: events published

${r.events.map((t) => `- \`${t}\`, Kafka topic, Avro schema \`${t.replace(/\./g, '_')}_v${(r.n % 4) + 1}\``).join('\n') || '- none'}

## ${r.name}: calls to other services

${table(['Service', 'Via', 'Call'], outgoing(r).filter((e) => e.via !== 'event' && e.via !== 'library').map((e) => [e.to, e.via, `\`${e.name}\``])) }

## ${r.name}: events consumed

${outgoing(r).filter((e) => e.via === 'event').map((e) => `- \`${e.name}\` from ${e.to}`).join('\n') || '- none'}

## ${r.name}: libraries

${outgoing(r).filter((e) => e.via === 'library').map((e) => `- ${e.name}`).join('\n') || '- none'}
`;
}

function dataModel(r) {
  if (r.kind === 'lib') return null;
  return `# ${r.name} — data model

## ${r.name}: storage

${r.name} keeps its data in ${r.stack.db}. Nothing outside ${r.name} reads its database: other services use its API.

## ${r.name}: table ${r.table}

${table(['Column', 'Type', 'Note'], [['id', 'uuid', 'primary key'], [`${r.noun.replace(/-/g, '_')}_ref`, 'varchar(64)', 'the business reference'], ['status', 'varchar(20)', 'NEW, ACTIVE, DONE, FAILED'], ['payload', 'jsonb', 'the last request'], ['created_at', 'timestamptz', ''], ['updated_at', 'timestamptz', '']])}

Retention of ${r.table}: ${r.retention} days, then archived to cold storage.

## ${r.name}: table ${r.table}_audit

${table(['Column', 'Type', 'Note'], [['id', 'bigserial', 'primary key'], ['record_id', 'uuid', `references ${r.table}.id`], ['action', 'varchar(20)', ''], ['actor', 'varchar(120)', 'service or person'], ['at', 'timestamptz', '']])}
`;
}

function configDoc(r) {
  const prefix = r.name.replace(/-/g, '_').toUpperCase();
  return `# ${r.name} — configuration

## ${r.name}: environment variables

${table(['Variable', 'Default', 'Meaning'], [
    [`${prefix}_RETRY_LIMIT`, String(r.retries), 'retries of a failed downstream call'],
    [`${prefix}_TIMEOUT_MS`, String(r.timeoutMs), 'timeout of a downstream call, in milliseconds'],
    [`${prefix}_RATE_LIMIT_RPS`, String(r.rateLimit), 'requests per second accepted per client'],
    ...(r.port ? [[`${prefix}_PORT`, String(r.port), 'the HTTP port']] : []),
  ])}

## ${r.name}: feature flags

- \`${r.flag}\`: off by default; turned on per market by the owner team (${r.team}).
`;
}

const files = [];
const addFile = (key, text, meta) => files.push({ key, text, ...meta });
function writeRepo(r, change = null) {
  const docs = [['README.md', readme(r)], ['docs/api.md', api(r)], ['docs/data-model.md', dataModel(r)], ['docs/config.md', configDoc(r)]].filter(([, t]) => t);
  const text = (path, t) => (change && change.repo === r.name && change.path === path ? change.edit(t) : t);
  const body = docs.map(([p, t]) => text(p, t)).join('\n');
  const commit = commitOf(body);
  for (const [path, t] of docs) {
    addFile(`repos/${r.domain}/${r.name}/${path}`, text(path, t), { source: `repos-${r.domain}`, repo: r.name, domain: r.domain, commit,
      url: `${GIT}/${r.name}/blob/main/${path}`, title: `${r.name} · ${path.replace(/^docs\//, '')}` });
  }
}

function servicePage(r) {
  const out = outgoing(r);
  const inn = incoming(r);
  return `# ${r.name} — dependencies

Domain ${DOMAINS[r.domain].title}. ${r.kind}. Owner ${r.team}. Generated from the dependency graph (graph/edges.csv).

## ${r.name}: calls (outgoing)

${table(['Target', 'Via', 'Name'], out.filter((e) => e.via !== 'event').map((e) => [e.to, e.via, e.name]))}

## ${r.name}: events consumed

${table(['Publisher', 'Topic'], out.filter((e) => e.via === 'event').map((e) => [e.to, e.name]))}

## ${r.name}: called by (incoming)

${table(['Caller', 'Via', 'Name'], inn.map((e) => [e.from, e.via, e.name]))}

## ${r.name}: events published and their consumers

${r.events.map((t) => `- \`${t}\`: ${consumersOf(t).join(', ') || 'no consumer'}`).join('\n') || '- none'}
`;
}

function overview() {
  const lines = [`# Service landscape — overview

${repos.length} repositories in ${Object.keys(DOMAINS).length} domains, ${edges.length} dependencies. The complete list of dependencies is graph/edges.csv (columns from, to, via, name, from_domain, to_domain); each service has its own page under graph/services/.
`];
  for (const [domain, d] of Object.entries(DOMAINS)) {
    const list = repos.filter((r) => r.domain === domain);
    lines.push(`## Domain ${d.title}\n\n${list.length} repositories: ${list.map((r) => r.name).join(', ')}.\n`);
  }
  const cross = {};
  for (const e of edges) if (e.from_domain !== e.to_domain) cross[`${e.from_domain} → ${e.to_domain}`] = (cross[`${e.from_domain} → ${e.to_domain}`] || 0) + 1;
  lines.push(`## Dependencies between domains\n\n${table(['From → to', 'Dependencies'], Object.entries(cross).sort().map(([k, v]) => [k, String(v)]))}\n`);
  const fanIn = services.map((r) => [r.name, callersOf(r.name).length]).sort((a, b) => b[1] - a[1]).slice(0, 10);
  lines.push(`## Most depended-on services\n\n${table(['Service', 'Direct callers'], fanIn.map(([n, c]) => [n, String(c)]))}\n`);
  return lines.join('\n');
}

const csvCell = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
function writeGraph() {
  const graphFile = (key, text, title) => addFile(key, text, { source: 'repos-graph', repo: 'architecture-graph', domain: 'all', commit: commitOf(text),
    url: `${GIT}/architecture-graph/blob/main/${key.replace(/^graph\//, '')}`, title });
  graphFile('graph/edges.csv', ['from,to,via,name,from_domain,to_domain', ...edges.map((e) => [e.from, e.to, e.via, e.name, e.from_domain, e.to_domain].map(csvCell).join(','))].join('\n') + '\n', 'edges.csv — every dependency');
  graphFile('graph/overview.md', overview(), 'Service landscape — overview');
  for (const r of repos) graphFile(`graph/services/${r.name}.md`, servicePage(r), `${r.name} — dependencies`);
}

// ---------- the questions, with what the answer must hold

function truth() {
  const cases = [];
  const repoFacts = sample(services, 6);
  for (const [i, r] of repoFacts.entries()) {
    cases.push({ id: `R-owner-${i + 1}`, kind: 'repo-fact', repo: r.name, question: `Repo ${r.name} do team nào sở hữu, kênh on-call là gì và mã dịch vụ là gì?`, expect: [[r.team], [r.channel], [r.code]] });
  }
  for (const [i, r] of sample(services, 4).entries()) {
    const prefix = r.name.replace(/-/g, '_').toUpperCase();
    cases.push({ id: `R-config-${i + 1}`, kind: 'repo-fact', repo: r.name, question: `Giá trị mặc định của ${prefix}_TIMEOUT_MS và ${prefix}_RETRY_LIMIT trong ${r.name} là bao nhiêu?`, expect: [[String(r.timeoutMs)], [String(r.retries)]] });
  }
  for (const [i, r] of sample(services, 3).entries()) {
    cases.push({ id: `R-data-${i + 1}`, kind: 'repo-fact', repo: r.name, question: `${r.name} lưu dữ liệu ở database nào, bảng chính tên gì và giữ dữ liệu bao nhiêu ngày?`, expect: [[r.stack.db.split(' ')[0]], [r.table], [String(r.retention)]] });
  }
  // Direct callers: services with 3 to 6 callers, so the list is worth checking and still short.
  const callerTargets = sample(services.filter((r) => callersOf(r.name, ['REST', 'gRPC']).length >= 3 && callersOf(r.name, ['REST', 'gRPC']).length <= 6), 4);
  for (const [i, r] of callerTargets.entries()) {
    const list = callersOf(r.name, ['REST', 'gRPC']);
    cases.push({ id: `G-callers-${i + 1}`, kind: 'graph-callers', repo: r.name, question: `Những service nào gọi trực tiếp ${r.name} qua REST hoặc gRPC? Liệt kê đầy đủ.`, expect: list.map((x) => [x]), exact: list });
  }
  const topics = sample(publishers.flatMap((p) => p.events).filter((t) => consumersOf(t).length >= 2 && consumersOf(t).length <= 5), 3);
  for (const [i, t] of topics.entries()) {
    const list = consumersOf(t);
    cases.push({ id: `G-consumers-${i + 1}`, kind: 'graph-consumers', topic: t, question: `Service nào consume event ${t}?`, expect: list.map((x) => [x]), exact: list });
  }
  // Two hops: the services that break when this one is down, through callers of callers (REST, gRPC, events).
  const hopTargets = sample(services.filter((r) => impact(r.name, 2).length >= 4 && impact(r.name, 2).length <= 12), 3);
  for (const [i, r] of hopTargets.entries()) {
    const list = impact(r.name, 2);
    cases.push({ id: `G-impact-${i + 1}`, kind: 'graph-impact', repo: r.name, question: `Nếu ${r.name} ngừng hoạt động thì những service nào bị ảnh hưởng, tính cả service gọi trực tiếp và service gọi các service đó (2 bước, qua REST, gRPC và event)? Liệt kê đầy đủ.`, expect: list.map((x) => [x]), exact: list });
  }
  const pairs = {};
  for (const e of edges) if (e.from_domain !== e.to_domain) pairs[`${e.from_domain}|${e.to_domain}`] = (pairs[`${e.from_domain}|${e.to_domain}`] || 0) + 1;
  const [pairKey, pairCount] = Object.entries(pairs).sort((a, b) => b[1] - a[1])[0];
  const [fromD, toD] = pairKey.split('|');
  cases.push({ id: 'G-count-1', kind: 'graph-count', question: `Có bao nhiêu dependency từ domain ${fromD} sang domain ${toD} trong edges.csv?`, expect: [[String(pairCount)]] });
  const viaCount = edges.filter((e) => e.via === 'gRPC').length;
  cases.push({ id: 'G-count-2', kind: 'graph-count', question: 'Trong toàn bộ hệ thống có bao nhiêu dependency đi qua gRPC?', expect: [[String(viaCount)]] });
  const lib = libs.filter((l) => incoming(l).length >= 2).sort((a, b) => incoming(b).length - incoming(a).length)[0];
  if (lib) {
    const users = [...new Set(incoming(lib).map((e) => e.from))].sort();
    cases.push({ id: 'G-lib-1', kind: 'graph-callers', repo: lib.name, question: `Những repo nào dùng thư viện ${lib.name}?`, expect: users.map((x) => [x]), exact: users });
  }
  return cases;
}

// ---------- write

const change = process.argv.includes('--change');
const changeSpec = change ? (() => {
  const r = services[7];
  return { repo: r.name, path: 'docs/config.md', note: `${r.name}: retry limit raised from ${r.retries} to ${r.retries + 10}`,
    edit: (t) => t.replace(`_RETRY_LIMIT | ${r.retries} |`, `_RETRY_LIMIT | ${r.retries + 10} |`), retries: r.retries + 10 };
})() : null;
const removed = change ? services[11].name : null;

const cases = truth();
for (const r of repos) if (r.name !== removed) writeRepo(r, changeSpec);
writeGraph();

rmSync(OUT, { recursive: true, force: true });
for (const f of files) {
  mkdirSync(dirname(join(OUT, 'files', f.key)), { recursive: true });
  writeFileSync(join(OUT, 'files', f.key), f.text);
}
const bySource = {};
for (const f of files) (bySource[f.source] ||= []).push({ key: f.key, repo: f.repo, domain: f.domain, commit: f.commit, url: f.url, title: f.title, sha256: sha(f.text), bytes: Buffer.byteLength(f.text) });
mkdirSync(join(OUT, 'files', 'manifests'), { recursive: true });
const generatedAt = change ? '2026-12-08T12:00:00Z' : '2026-12-08T09:00:00Z';
for (const [source, list] of Object.entries(bySource)) writeFileSync(join(OUT, 'files', 'manifests', `${source}.json`), JSON.stringify({ source, generatedAt, files: list }, null, 1));
writeFileSync(join(OUT, 'truth.json'), JSON.stringify({ generatedAt, repos: repos.length, edges: edges.length, change: changeSpec && { repo: changeSpec.repo, path: changeSpec.path, retries: changeSpec.retries, note: changeSpec.note }, removed, cases }, null, 1));

const largest = Math.max(...files.map((f) => Buffer.byteLength(f.text)));
console.log(`${repos.length} repositories (${services.length} services, ${libs.length} libraries), ${edges.length} edges, ${files.length} files in ${Object.keys(bySource).length} sources; largest file ${largest} bytes; ${cases.length} questions${change ? `; change: ${changeSpec.note}; removed ${removed}` : ''}`);
for (const [s, list] of Object.entries(bySource)) console.log(`  ${s.padEnd(18)} ${String(list.length).padStart(4)} files ${String(Math.round(list.reduce((n, f) => n + f.bytes, 0) / 1024)).padStart(5)} KB`);
