// Code documentation as a source: Markdown files a documentation pipeline generates from the repositories, and the
// dependency graph between them (docs/05-code-docs-source.md). The pipeline (CI) puts the files in the data bucket,
// repos/<domain>/<repo>/... and graph/..., and next to them one manifest per source, manifests/<source name>.json:
// { source, generatedAt, files: [{ key, repo, domain, commit, url, title, sha256, bytes }] }.
//
// A source of this kind is a CUSTOM data source named repos-<something>. The monitor calls syncRepos every run: it
// reads the manifest, sends the files whose sha256 changed (S3_LOCATION documents, identified by their link in
// git, so a passage cites the file in git) and deletes from the knowledge base the files the manifest no longer
// lists. The files themselves belong to the pipeline: the sync never writes or deletes them.
// State per file in DynamoDB: REPO#<source id> / FILE#<key> = { key, docId, sha256, commit, repo, domain, title }.
//
// The dependency graph is also asked as data: dependencies() reads graph/edges.csv from the knowledge base and
// walks it, for "who calls X", "who consumes this event" and "what breaks if X is down" over several hops.

import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { config } from './config.mjs';
import { get, put, del, query, now } from './store.mjs';
import { fileDocument, ingest, remove, states } from './custom.mjs';

const s3 = new S3Client({ region: config.region });
const pkOf = (source) => `REPO#${source.id}`;
export const manifestKey = (source) => `manifests/${source.name}.json`;
const EDGES = /(^|\/)edges\.csv$/;

async function manifest(source) {
  try {
    const r = await s3.send(new GetObjectCommand({ Bucket: config.dataBucket, Key: manifestKey(source) }));
    const m = JSON.parse(await r.Body.transformToString());
    if (!Array.isArray(m.files)) throw new Error('The manifest has no files list');
    return m;
  } catch (error) {
    if (error.name === 'NoSuchKey') return null;
    throw error;
  }
}

// One sync run. Returns a job in the shape of the knowledge base's own ingestion jobs (kb.mjs jobView).
export async function syncRepos(source, { deadline = Date.now() + 480_000 } = {}) {
  const startedAt = now();
  const pk = pkOf(source);
  const m = await manifest(source);
  const stats = { scanned: 0, indexed: 0, deleted: 0, failed: 0 };
  const errors = [];
  if (!m) {
    return { jobId: `repos-${startedAt}`, status: 'COMPLETE', startedAt, updatedAt: now(), ...stats, metadataIndexed: 0, partial: false,
      errors: [], warnings: [`No manifest at ${manifestKey(source)} yet: the documentation pipeline has not run`] };
  }
  const known = new Map((await query(pk, 'FILE#')).map((x) => [x.key, x]));
  const listed = new Set();
  let complete = true;
  const changed = [];
  for (const f of m.files) {
    if (!f.key || !f.url) continue;
    listed.add(f.key);
    stats.scanned++;
    const before = known.get(f.key);
    if (before && before.sha256 === f.sha256 && before.docId === f.url) continue;
    changed.push({ f, before });
  }
  // Ten documents per call; the state is saved after each batch, so a run cut short goes on where it stopped.
  for (let i = 0; i < changed.length; i += 10) {
    if (Date.now() > deadline) {
      complete = false;
      break;
    }
    const batch = changed.slice(i, i + 10);
    try {
      // A file that moved to another link is a new document: the old one goes.
      const moved = batch.filter((x) => x.before && x.before.docId !== x.f.url).map((x) => ({ docId: x.before.docId }));
      if (moved.length) await remove(source, moved);
      await ingest(source, batch.map(({ f }) => fileDocument(f.url, f.key, {
        title: f.title, url: f.url, repo: f.repo, domain: f.domain, commit: f.commit, path: f.key, kind: EDGES.test(f.key) ? 'graph-edges' : f.key.startsWith('graph/') ? 'graph' : 'code-doc' })));
      for (const { f } of batch) {
        await put({ pk, sk: `FILE#${f.key}`, key: f.key, docId: f.url, sha256: f.sha256, commit: f.commit, repo: f.repo, domain: f.domain, title: f.title, bytes: f.bytes, at: startedAt });
      }
      stats.indexed += batch.length;
    } catch (error) {
      stats.failed += batch.length;
      errors.push(`${batch[0].f.key} and ${batch.length - 1} more: ${error.name || ''} ${String(error.message).replace(/\d{12}/g, '<acct>')}`.slice(0, 300));
    }
  }
  // A file the manifest no longer lists was removed from the repository, or the repository was archived.
  if (complete) {
    const gone = [...known.values()].filter((x) => !listed.has(x.key));
    for (let i = 0; i < gone.length; i += 10) {
      const batch = gone.slice(i, i + 10);
      try {
        await remove(source, batch.map((x) => ({ docId: x.docId })));
        for (const x of batch) await del(pk, x.sk);
        stats.deleted += batch.length;
      } catch (error) {
        errors.push(`removing ${batch[0].key}: ${error.name || ''} ${error.message}`.slice(0, 300));
      }
    }
  }
  if (complete && !errors.length) await put({ pk, sk: 'STATE', generatedAt: m.generatedAt, syncedAt: startedAt });
  return { jobId: `repos-${startedAt}`, status: errors.length && !stats.indexed ? 'FAILED' : 'COMPLETE', startedAt, updatedAt: now(), ...stats, metadataIndexed: 0,
    mode: 'manifest', manifestAt: m.generatedAt, partial: !complete, errors: errors.slice(0, 20), warnings: [] };
}

// The documents of a code documentation source, with the state the knowledge base reports for each.
// { uri, title, kind, modified, repo, domain, commit, status, kbStatus, reason? }
export async function reposDocuments(source) {
  const stateOf = await states(source);
  return (await query(pkOf(source), 'FILE#')).map((x) => ({
    uri: x.docId, title: x.title, kind: EDGES.test(x.key) ? 'csv' : 'md', modified: x.at, repo: x.repo, domain: x.domain, commit: x.commit,
    parent: x.repo, ...stateOf(x.docId),
  }));
}

export async function reposDetail(source) {
  const state = await get(pkOf(source), 'STATE');
  return { manifest: manifestKey(source), manifestAt: state?.generatedAt || null };
}

// ---------- the dependency graph as data

let cachedEdges = { at: 0, key: '', edges: [] };

// The edges.csv files of the sources this caller may read: [{ source, uri }].
export async function edgeFiles(sources) {
  const out = [];
  for (const s of sources.filter((x) => x.type === 'REPOS')) {
    for (const x of await query(pkOf(s), 'FILE#')) if (EDGES.test(x.key)) out.push({ source: s, uri: x.docId, sha256: x.sha256 });
  }
  return out;
}

// edges: [{ from, to, via, name, ... }]. One walk, outward from a service:
// direction "callers": who depends on it (an event edge goes from the consumer to the publisher, so the consumers of
// its events are among its callers); "callees": what it depends on. depth: hops. via: only these kinds of edge.
export function walk(edges, service, { direction = 'callers', depth = 1, via = [] } = {}) {
  const fold = (x) => String(x || '').trim().toLowerCase();
  const target = fold(service);
  const kinds = via.map(fold);
  const usable = edges.filter((e) => !kinds.length || kinds.includes(fold(e.via)));
  const known = new Set(edges.flatMap((e) => [fold(e.from), fold(e.to)]));
  if (!known.has(target)) return { found: false, near: [...known].filter((n) => n.includes(target) || target.includes(n.split('-')[0])).slice(0, 10) };
  const levels = [];
  const seen = new Set([target]);
  let frontier = [target];
  for (let d = 1; d <= depth && frontier.length; d++) {
    const rows = [];
    for (const node of frontier) {
      for (const e of usable) {
        const [here, there] = direction === 'callers' ? [fold(e.to), e.from] : [fold(e.from), e.to];
        if (here !== node) continue;
        rows.push({ hop: d, service: there, via: e.via, name: e.name, through: node, domain: direction === 'callers' ? e.from_domain : e.to_domain });
      }
    }
    const next = [...new Set(rows.map((r) => fold(r.service)))].filter((n) => !seen.has(n));
    for (const n of next) seen.add(n);
    levels.push({ hop: d, rows, services: next });
    frontier = next;
  }
  return { found: true, levels, all: [...seen].filter((n) => n !== target).sort() };
}

// Reads the edges once per five minutes (or when the file changes). read(source, uri) gives the tables of the file
// (tables.mjs tablesOf): the knowledge base returns a CSV file as a table, not as text.
export async function loadEdges(files, read) {
  const key = files.map((f) => `${f.uri}|${f.sha256}`).join(',');
  if (key && key === cachedEdges.key && Date.now() - cachedEdges.at < 300_000) return cachedEdges.edges;
  const edges = [];
  for (const f of files) {
    const table = (await read(f.source, f.uri)).find((t) => ['from', 'to'].every((c) => t.header.map((h) => h.toLowerCase()).includes(c)));
    if (!table) throw new Error(`${f.uri} has no table with the columns from and to`);
    const header = table.header.map((h) => h.trim().toLowerCase());
    for (const row of table.rows) edges.push(Object.fromEntries(header.map((h, i) => [h, (row[i] || '').trim()])));
  }
  cachedEdges = { at: Date.now(), key, edges };
  return edges;
}
