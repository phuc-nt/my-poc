# Code documentation as a source

How Project Notebook answers questions about a large set of code repositories: who owns a service, how it is configured, where it keeps its data, who calls it, and what breaks if it goes down. The answers come from Markdown documentation generated from the repositories, plus one dependency graph between them.

This document is for engineers who would build the documentation pipeline or run the app. Section 7 has the results of the PoC test, which used 150 invented repositories.

## 1. The idea

The repositories are not read directly. A documentation pipeline (CI) generates Markdown files from each repository and a dependency graph across all of them, then puts the files in the app's data bucket with one manifest per source. The app reads the manifests and indexes what changed.

The two sides have separate jobs:

- **The pipeline** decides what a repository's documentation says. It owns the files: it writes them, changes them and deletes them.
- **The app** never writes or deletes those files. It indexes them, keeps the index in step with the manifests, and answers from them.

Two kinds of question need two kinds of reading:

| Question | How it is answered |
|---|---|
| A fact about one repository: owner, on-call channel, a config default, the main table | Search: the passage is in one file of that repository |
| A relation across repositories: who calls X, who consumes an event, what X's outage reaches in two hops, how many dependencies go from one domain to another | Data: the graph file `graph/edges.csv` is read whole and walked or counted. Search returns only the closest passages, so it cannot give a complete list or an exact count |

## 2. Storage layout

Everything is in the data bucket of the PoC (the bucket that also holds the function code).

```
repos/<domain>/<repo>/README.md            owner, team, on-call, stack, events published and consumed
repos/<domain>/<repo>/docs/api.md          endpoints
repos/<domain>/<repo>/docs/data-model.md   database, tables, retention (not for libraries)
repos/<domain>/<repo>/docs/config.md       settings and their defaults
graph/edges.csv                            every dependency: from, to, via, name, from_domain, to_domain
graph/services/<repo>.md                   one service's callers and callees, in prose
graph/overview.md                          domains, counts, the most depended-on services
manifests/<source>.json                    one per source, written last by the pipeline
```

In `edges.csv`, `via` is `REST`, `gRPC`, `event` or `library`. An event edge goes from the consumer to the publisher, so "who depends on X" also returns the consumers of X's events.

Each heading in a generated file repeats the repository name (for example `## coupon-service · Configuration`). Most repositories have files with the same names, so without this a passage of `docs/config.md` would not say which repository it is from.

### The manifest

```json
{
  "source": "repos-payments",
  "generatedAt": "2026-12-08T09:00:00Z",
  "files": [
    { "key": "repos/payments/ledger-service/docs/config.md", "repo": "ledger-service", "domain": "payments",
      "commit": "3f2a9c1d07be", "url": "https://git.example.invalid/<org>/ledger-service/blob/main/docs/config.md",
      "title": "ledger-service · config.md", "sha256": "…", "bytes": 2310 }
  ]
}
```

- `url` is the file's stable link in git (`blob/main`, not a commit). It is the document's identity in the knowledge base and the link a citation opens.
- `commit` is kept as metadata, so an answer can say which commit it came from.
- `sha256` is how the app decides that a file changed.

The pipeline writes the files first and the manifest last. A sync that runs between the two sees the previous manifest, which still describes files that are all there.

## 3. Sources and knowledge base

The repositories are split by domain into five CUSTOM data sources in one knowledge base, `poc3-kb-code`, configured in `infra/sources.json` (`repos` list):

| Source | Content |
|---|---|
| `repos-commerce`, `repos-payments`, `repos-logistics`, `repos-identity` | The files of one domain's repositories |
| `repos-graph` | `graph/` |

Splitting by domain is what makes permissions possible: a grant is given per source, so a team can be given its own domain and the graph without the others. One knowledge base holds all five, because a search runs against one knowledge base and the code questions often cross domains.

A data source name starting with `repos` is what makes it this kind of source (`infra/kb.mjs`, `src/lib/kb.mjs`).

## 4. Sync

The monitor function runs every 15 minutes. For each code source it calls `syncRepos` ([src/lib/repos.mjs](../src/lib/repos.mjs)):

1. Read `manifests/<source>.json`. If there is none yet, the run ends with a warning and changes nothing.
2. Compare each file's `sha256` and `url` with the state in DynamoDB (`REPO#<source id>` / `FILE#<key>`).
3. Send the new and changed files to the knowledge base with `IngestKnowledgeBaseDocuments`, ten per call, as `S3_LOCATION` documents. Each carries the metadata `title`, `url`, `repo`, `domain`, `commit`, `path` and `kind` (`code-doc`, `graph`, `graph-edges`). The state is saved after each batch, so a run cut short by the function's time limit continues where it stopped.
4. If a file's `url` changed (it moved), the old document is deleted.
5. Files the manifest no longer lists are deleted from the knowledge base, and their state goes. This step runs only when the whole manifest was processed.

An admin can start the same run from the sync page (`POST /api/sources/:id/sync` invokes the monitor with `{ repos: <source id> }`). The sync page and the document list show these sources like the Jira source: the run's counts, the documents with their state in the knowledge base, and the reason for a failure.

## 5. Tools

The chat agent and the MCP server share the tools ([src/lib/tools.mjs](../src/lib/tools.mjs)). For code documentation:

| Tool | Use |
|---|---|
| `search` | Facts about one repository |
| `get_document` | A whole file, for example `docs/config.md` of one repository. 30,000 characters by default, up to 100,000 |
| `query_table` | Counts and filters on `edges.csv`: "how many dependencies from payments to commerce", "how many gRPC edges" |
| `query_dependencies` | New. Walks `edges.csv` from one service: `direction` `callers` (who depends on it) or `callees` (what it depends on), `depth` 1 to 5 hops, optional `via` filter. Returns each hop's services and edges, and the complete list |

`query_dependencies` reads `edges.csv` through the knowledge base (`GetDocumentContent`), the same way `get_document` does, so the API function needs no access to the bucket. The parsed edges are cached for five minutes, keyed by the file's `sha256`. It reads only the graph files of the sources the person may read: without a grant on `repos-graph`, the tool has no graph.

## 6. Permissions

- **People.** Grants are per source and set by an admin. The code sources are not in Confluence or Jira, so the daily permission import does not cover them.
- **Monitor function.** `s3:GetObject` on `manifests/*` and `s3:ListBucket` limited to the `manifests/` prefix of the data bucket. Without `ListBucket`, a manifest not written yet reads as "access denied" instead of "no such key".
- **Knowledge base role.** It already reads the whole data bucket. It fetches the files themselves when it indexes them.
- **API function.** Nothing new.
- **Pipeline.** Needs `s3:PutObject` and `s3:DeleteObject` on `repos/*`, `graph/*` and `manifests/*` of the data bucket, nothing else. In the PoC the test script plays this role with the operator's credentials.

## 7. PoC test

`scripts/repos-fixtures.mjs` generates the test content, and `scripts/repos-test.mjs` runs the test against the deployed app.

### The content

The content is generated, so the right answer to every question is known exactly (`eval/out/repos/truth.json`). It covers:

- 150 invented repositories: 121 services and 29 libraries, in four domains;
- 531 dependency edges;
- 723 files across the five sources, about 570 KB in total. The largest file is `edges.csv` at 42 KB.

The output of both scripts is in `eval/out/`, which is not committed.

### The test steps

The test plays the pipeline: it copies the files and manifests to the bucket, starts the sync, and waits until every file is indexed. It then asks 26 questions in fast mode and again in agent mode:

- 13 facts about single repositories;
- 11 relation questions: direct callers, users of a library, consumers of an event, and the two-hop reach of an outage;
- 2 exact counts.

It also checks the following:

- **MCP:** the graph tools give exact answers without the model.
- **Grants:** a member granted one domain gets nothing from another domain or from the graph.
- **A second commit:** one config value changed and one repository removed. After the next sync, the answer has the new value and the removed repository is no longer used.

### Results

Measured on 2026-12-08. The chat model was Claude Sonnet 5.5, reached through OpenRouter for this run (section 9).

**Indexing.** All 723 files were indexed 2.3 minutes after the sync started, with no failures. The first monitor run sent every file, in batches of ten.

**Questions.** "Extra names" means the answer named more services than expected. In every case checked, the extra names were context the answer added (for example "three more services relate to it through an event"), and the requested list itself was correct.

| Kind of question | Asked | Fast mode | Agent mode |
|---|---|---|---|
| Fact about one repository: owner, on-call, config default, data store | 13 | 13 | 13, one search each |
| Direct callers, users of a library | 5 | 5, 4 with extra names | 5, through `query_dependencies` |
| Consumers of an event | 3 | 3, all with extra names | 3, all with extra names, through search |
| Services reached by an outage, two hops | 3 | 0: each list missed 2 to 5 services and added others | 3, through `query_dependencies` |
| Exact count over the whole graph | 2 | 1: the overview's domain table gave one count, the gRPC total was missed | 2, through `query_table` |
| **All** | **26** | **22** | **26** |

**Speed.** An agent answer took 4.2 seconds (median) and at most 8.6 seconds. A count took the longest, because the agent first lists the sources and finds `edges.csv`. An agent question used about 8,800 tokens on average.

**MCP, without the model.** 14 of 14 checks passed:

- `query_dependencies` returned exactly the expected list for all 8 caller, library and outage questions.
- `query_table` counted 26 and 108, the expected numbers.
- `get_document` read the whole `edges.csv` (531 rows).

**Grants.** A member granted only `repos-payments`:

- got answers about a payments repository;
- got nothing from a commerce repository, in fast or agent mode;
- got no graph: the agent's `query_dependencies` call found no graph, and no passage came from `repos-graph`;
- was refused the commerce document list (403).

**A second commit.** One config default was changed and one repository (4 files) was removed. The next manual sync sent 1 file and deleted 4, and took 54 seconds to settle. The answer then gave the new value with a citation, and a question about the removed repository no longer used any of its passages.

**What this shows.** Search answers facts about one repository, and in this test it also listed direct callers and consumers well, because `graph/services/<repo>.md` states them in prose. Fast mode, which is search only, cannot answer questions that need the whole graph: reach over several hops and exact counts. The agent answers them with the graph tools.

## 8. Limits

- **Size.** One `IngestKnowledgeBaseDocuments` call takes ten documents, and the monitor has about eight minutes per run. A first sync of thousands of files takes several runs. The sync continues where it stopped, so it needs no extra handling, only time.
- **Graph quality.** The graph tools are only as complete as `edges.csv`. A dependency the pipeline does not detect (a URL built at run time, a queue named in configuration) is not in the graph.
- **Service names.** `query_dependencies` matches the exact service name, case ignored. For an unknown name it suggests close names. It does not resolve aliases.
- **The graph follows the pipeline.** In the test's second commit the removed repository's files left, but the test pipeline did not rewrite `edges.csv`, so the graph still named it. A real pipeline must regenerate the graph in the same commit.
- **One graph.** With several graph files (for example one per domain), the tool merges every one the person may read. A person granted only part of the graph gets only part of the answer, and the answer does not say so.

## 9. Model access through a gateway

The app calls Claude through the Claude API. For a test without a Claude API key, `node infra/deploy.mjs openrouter-key` stores an OpenRouter key in the same secret, together with OpenRouter's address. The app then calls the same models under OpenRouter's names (`anthropic/claude-sonnet-5.5`) through OpenRouter's Messages API, and leaves out the Claude API's server-side fallback beta. `node infra/deploy.mjs claude-key` switches back to the Claude API.
