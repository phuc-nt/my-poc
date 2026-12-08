# Handover: Project Notebook (PoC 3)

This file is for an engineer or a coding agent that must rebuild Project Notebook in its own Atlassian site and AWS project. Read it first and in full. It says what the system is and what state it is in. It also says which documents to read, in what order, how to rebuild the system, and the rules to keep while doing it. The details live in the documents it links. This file does not repeat them.

## 1. What it is

Project Notebook is a project knowledge assistant in the spirit of NotebookLM:

- **Content:** it answers questions from a project's Confluence pages and Jira issues, including the files attached to them. It can also answer from code documentation that a pipeline generates from many repositories, with a dependency graph between them. Every answer links to its sources.
- **Writing:** it writes study material (guides, FAQs, glossaries, timelines) and research reports.
- **Access:** it shows each person only the sources they were granted. It also respects page restrictions and issue security.
- **Where it runs:** in one AWS project and one Region:
  - Amazon Bedrock Managed Knowledge Bases index the content.
  - Two Lambda functions run the app: the API with the MCP endpoint, and a monitor that runs every 15 minutes.
  - A DynamoDB table holds the app's data, and Cognito holds the accounts.
  - CloudFront serves a single-page web UI.
- **Models:** the answers are written by Claude Sonnet 5.5 through the Claude API. For a test without a Claude API key, the same model can be reached through OpenRouter.
- **Reader model:** a Bedrock model with image input (default `qwen.qwen3-vl-235b-a22b`) reads pictures, scanned pages and the pictures inside Office and PDF files. The text it reads goes into a companion text document for each attached file.
- **Code editors:** the same tools are open to Claude Code and other MCP clients through `/mcp`.

## 2. State at handover

| Item | State |
|---|---|
| Code | Complete and tested. Everything is in this folder of the repository, on `main` |
| Tests on the last deployment | All 88 automated checks passed. The attachment test answered 38 of 38 questions. On 79 questions, the web UI and Claude Code reading the same documents scored 78 each. The code documentation test (150 invented repositories) answered 26 of 26 in agent mode and 22 of 26 in fast mode ([docs/05-code-docs-source.md](docs/05-code-docs-source.md), section 7) |
| AWS resources | None in your project. The PoC's own deployment, in the PoC's project, was rebuilt on 2026-12-08 for the code documentation test. Nothing needs to be cleaned up before you start |
| `infra/sources.json` | Holds the PoC's own test sources. Replace them with yours (section 5, step 3) |
| Test content | Invented. The figures in the documents come from it, not from a real project |
| Open work | [BACKLOG.md](BACKLOG.md), written in Vietnamese, and section 9 of this file |

## 3. What to read, in order

| # | File | Read it for | Needed to rebuild |
|---|---|---|---|
| 1 | This file | Orientation, the rebuild procedure and the rules | Yes |
| 2 | [docs/02-engineering-guide.md](docs/02-engineering-guide.md), sections 1, 2 and 7 | How the parts fit; settings, sources, command order, the first admin, the test scripts, changes, removal | Yes |
| 3 | The same guide, sections 3 to 6 | Every AWS resource, the runtime IAM, the deployer's IAM, the access needed in Confluence and Jira | Yes, before the first deploy |
| 4 | The same guide, sections 8 and 9 | Operations, known limits | Before handing the system to users |
| 5 | [README.md](README.md) | File layout; the results of the attachment and comparison tests; how the preparation step was chosen; "Things learned the hard way" | Yes, when something behaves oddly |
| 6 | [CONCEPT.md](CONCEPT.md) | What the user sees, the design choices and the measured results | For context |
| 7 | [docs/04-cost-estimate.md](docs/04-cost-estimate.md) | Use and running cost, with the assumptions behind it | For the budget |
| 7a | [docs/05-code-docs-source.md](docs/05-code-docs-source.md) | Code documentation as a source: the files and manifest a pipeline writes, the sync, the dependency graph tool, the test results | Only if you add code documentation sources |
| 8 | [docs/01-executive-overview.md](docs/01-executive-overview.md), [docs/03-architecture-c-level.html](docs/03-architecture-c-level.html) | The case for leadership | No |
| 9 | [BACKLOG.md](BACKLOG.md) | Ideas and open items, in Vietnamese | No |

## 4. Repository map

| Path | Role |
|---|---|
| [infra/kb.mjs](infra/kb.mjs) | Knowledge layer, with the AWS CLI. It creates the knowledge bases, data sources, service role, data bucket, two secrets and log delivery. Commands: `up`, `sync`, `status`, `wait`, `down`. Safe to run again |
| [infra/stack.yaml](infra/stack.yaml) | App layer, the CloudFormation stack `poc3-kb-app`. It holds the table, the user pool, the two functions, CloudFront, the alarms and the dashboard |
| [infra/deploy.mjs](infra/deploy.mjs) | Builds and deploys the stack and publishes the web UI. Commands: `claude-key`, `openrouter-key`, `up`, `web`, `monitor`, `users`, `make-admin <email>`, `down` |
| [infra/redeploy.mjs](infra/redeploy.mjs) | `npm run redeploy`: the whole build in one command, after the Claude API key is set |
| [infra/sources.json](infra/sources.json) | The sources. A source is one Confluence space, a group of Jira projects, or the code documentation of a group of repositories, and it is the unit a person is granted |
| `infra/deploy.local.json` | Written by `deploy.mjs`. It holds the origin secret, the site address and the test account passwords. Git ignores it. Never print it, commit it or share it |
| [src/api/handler.mjs](src/api/handler.mjs) | The API (`/api/*`) and the MCP endpoint (`/mcp`), one function with response streaming |
| [src/monitor/handler.mjs](src/monitor/handler.mjs) | Runs every 15 minutes: Jira sync, code documentation sync, text documents, restriction index, sync state, metrics. Once a day it also runs the permission import |
| [src/lib/](src/lib/) | The modules, listed below |
| [web/](web/) | The single-page web UI. No build step |
| [scripts/](scripts/) | The build (`build.mjs`) and the PoC's tests (section 6) |
| [eval/attachments/](eval/attachments/) | `make.py` builds the 23 invented files of the attachment test |

The modules in [src/lib/](src/lib/):

| Group | Modules |
|---|---|
| Search and documents | `kb` |
| Chat | `answer`, `claude`, `llm`, `agent`, `research` |
| Shared tools for agent mode and MCP | `tools`, `mcp` |
| The step before the knowledge base | `prepare`, `extract`, `custom`, `confluence-text` |
| Jira | `jira` |
| Code documentation and the dependency graph | `repos` |
| Access | `acl`, `restrictions`, `permissions`, `auth` |
| Study material | `studio` |
| Exact counts | `tables` |
| Data, cost and settings | `store`, `usage`, `insights`, `config` |
| Unused SharePoint code | `graph`, `connectors` |

## 5. Rebuild procedure

Run every command from this folder (`poc3-project-notebook/`). Section 7 of the engineering guide gives the detail for each step below.

1. **Check the prerequisites (guide 7.1).**
   - Node.js 22 and the AWS CLI v2, signed in to the target project.
   - A Region that offers three things: Bedrock Managed Knowledge Bases, their Confluence connector, and an image-input reader model.
   - A Confluence Cloud and Jira Cloud account that can read the chosen spaces and projects, with its API token.
   - A Claude API key (an OpenRouter key works for a test).
   - The deployer's IAM rights (guide section 5).
2. **Write the settings (guide 7.2).**
   - Put the `export` lines in a file outside the repository and `source` it.
   - Required: `AWS_REGION`, `CONFLUENCE_BASE_URL`, `CONFLUENCE_EMAIL`, `CONFLUENCE_API_TOKEN`.
   - Required for Jira sources: `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN`.
   - Recommended: `POC3_ADMIN_EMAILS`.
   - Ignore the fallback to `../poc1-slack-platform/.env` and `../poc1-slack-platform/infra/local.env`. Those files belonged to the PoC's own machine. A variable of the shell always wins.
3. **Replace [infra/sources.json](infra/sources.json) (guide 7.3).**
   - A knowledge base holds at most five data sources, and a Confluence source with `"text": true` uses two.
   - A name must not end in `-text`.
   - Name each space in one source only.
   - Code documentation sources (`repos`) are optional. They need a documentation pipeline that writes the files and one manifest per source to the data bucket ([docs/05-code-docs-source.md](docs/05-code-docs-source.md)). Until a manifest is there, the monitor logs a warning for that source and changes nothing.
4. **Enable Bedrock model access** for the reader model in the Region. A human does this once, in the console.
5. **Build the knowledge layer.** Run `npm install`, then `node infra/kb.mjs up`, then `node infra/kb.mjs sync`. Follow it with `node infra/kb.mjs wait`.
6. **Set the Claude API key.** A human runs `node infra/deploy.mjs claude-key` in their own terminal and types the key at the hidden prompt. Never ask for the key in a chat, a file or a command line. For a test with an OpenRouter key, run `node infra/deploy.mjs openrouter-key` instead. Running `claude-key` later switches back to the Claude API.
7. **Deploy the app.** Run `node infra/deploy.mjs up`, then `node infra/deploy.mjs monitor`. The first run fills the Jira sources and the text documents.
8. **Sign up the first admin (guide 7.5).**
   - The first admin signs up with an email of `POC3_ADMIN_EMAILS`.
   - The admin approves the other people on the **Users** page, or runs the permission import there.
   - Page restrictions apply only when a person's app email is their Atlassian email.

From step 5 onwards, `npm run redeploy -- --no-e2e` does the same in one command, once the key of step 6 is in place.

**Check that the rebuild worked:**

- `node infra/kb.mjs status` shows each source's last job with documents indexed and none failed.
- The **Sync** page in the web UI shows every source in sync.
- A question about a known page is answered with a link to that page.
- Optionally, run the test scripts after adapting them (section 6).

## 6. The PoC's test scripts

The tests are tied to the PoC's source names and invented content. The system itself does not depend on them. Guide section 7.6 says what to change in each one.

| Script | What ties it to the PoC | What to do |
|---|---|---|
| [scripts/e2e.mjs](scripts/e2e.mjs) | It grants `confluence-engdocs`, `jira-scrum` and `confluence-company`, and asks about their content | Change the names and the questions. Run `node infra/deploy.mjs users` first |
| [scripts/attach-fixtures.mjs](scripts/attach-fixtures.mjs) | It writes three issues, two pages and a blog post to Atlassian. It uses the first space of the source `confluence-engdocs` and the project `JIRA_PROJECT_KEY` | Point it at a test space and project only. It is the only script that writes to Atlassian. `down` removes what it wrote |
| [scripts/attach-test.mjs](scripts/attach-test.mjs) | It reads the sources `jira-scrum` and `confluence-engdocs` | Change `SOURCES` |
| [scripts/restrict-test.mjs](scripts/restrict-test.mjs) | It reads the source `confluence-engdocs`, one of its pages and a Vietnamese query | Point it at your own page |
| [scripts/repos-fixtures.mjs](scripts/repos-fixtures.mjs), [scripts/repos-test.mjs](scripts/repos-test.mjs) | They generate 150 invented repositories and play the pipeline, under the source names `repos-*` of `sources.json` | Keep the same `repos` entries to rerun them. `node scripts/repos-test.mjs down` removes the files. A real pipeline replaces the upload step |
| [scripts/eval.mjs](scripts/eval.mjs), [scripts/compare.mjs](scripts/compare.mjs) | Their question file is not in the repository | Set `POC3_QUESTIONS` to your own file |

## 7. Rules for the agent doing the rebuild

- **Secrets:** never print, log or commit an API token, the Claude API key or `infra/deploy.local.json`. The scripts move the tokens into Secrets Manager, and the running system reads them only from there.
- **One Region:** every Regional resource goes in `AWS_REGION`. Do not use Lambda@Edge, StackSets, cross-Region replication or `global.` inference profiles. CloudFront needs nothing in `us-east-1`.
- **Names and tags:**
  - Every resource is named `poc3-kb…` and tagged `Project=poc3-kb`.
  - The app finds its knowledge bases by that prefix, so one deployment fits per project and Region.
  - Do not rename the resources unless the prefix is changed everywhere.
- **Claude on Bedrock:** if a model setting names Claude on Bedrock instead of the Claude API, change the `au.anthropic.*` inference profile prefix in [infra/stack.yaml](infra/stack.yaml) to your geography's prefix (guide 3.3).
- **Re-preparing files:** after changing how files are prepared, raise `PREP` in [src/lib/custom.mjs](src/lib/custom.mjs) so that files already prepared are prepared again (guide 7.7).
- **Removal:** run `node infra/deploy.mjs down`, then `node infra/kb.mjs down`. Then check that nothing tagged `Project=poc3-kb` remains. Export the table first if it holds real users' notebooks (guide 7.8).
- **Data leaving AWS:** with a `claude-*` model, questions and the passages an answer reads go to the Claude API, outside AWS. With an OpenRouter key they go to OpenRouter as well. Tell the data owners before the system is loaded with real documents (guide section 9, "Where the data goes").

## 8. Gotchas that cost the PoC time

The full list is in the [README](README.md), "Things learned the hard way". These are the ones a rebuild hits first:

- **Agentic retrieval:** `AgenticRetrieveStream` is refused against a knowledge base ARN. Its IAM statement needs `Resource: "*"`.
- **Managed KB requests:**
  - `Retrieve` on a managed knowledge base needs `managedSearchConfiguration`.
  - The filter key for a source is `_data_source_id`.
- **Custom data sources:**
  - Only a `CUSTOM` data source takes documents from the app. A Confluence data source refuses `IngestKnowledgeBaseDocuments`.
  - That call also needs `bedrock:StartIngestionJob`.
  - The documents end in the state `TEXT_INDEXED`, not `INDEXED`.
- **CloudFormation parameters:** `aws cloudformation deploy` keeps the old value of a parameter that is not passed. That is why the deploy passes the models every time.
- **Silent gaps in the managed parser:**
  - It drops part of a document's words.
  - It indexes no PowerPoint speaker notes.
  - It gives no passage for a picture attached to a Confluence page.
  - None of this is reported as a failure. The companion text documents cover these gaps.
- **CSV files through `GetDocumentContent`:** the knowledge base returns a CSV file as table elements, not as CSV text. Read a CSV through the table reader that `query_table` uses, as `query_dependencies` does.
- **A missing S3 object reads as refused:** without `s3:ListBucket`, reading a key that does not exist gives Access Denied instead of 404. The monitor has `ListBucket` limited to `manifests/*` for that reason.
- **Hidden emails:** Confluence hides the email of people who chose to hide it. The permission import skips those people and counts them.

## 9. Open items

- **Real Atlassian restrictions:**
  - Reading real Confluence page restrictions and Jira issue security was not tested, because the PoC's site was on a plan without them.
  - The blocking itself was tested with an index written by hand.
  - On a paid site, extend [scripts/restrict-test.mjs](scripts/restrict-test.mjs) to cover them.
- **Embedded pictures:** reading pictures inside Office and PDF files was tested on the 23 fixture files with the reader model. It was not run through a deployed knowledge base before the teardown.
- **Before a wide rollout:**
  - Add a daily quota per user. There is no rate limit per person.
  - Enable point-in-time recovery on the table. It has no backups.
- **Code documentation pipeline:** only the test pipeline exists (the test script). A real one must write the files first and the manifest last, and must regenerate the dependency graph in the same commit: the test left a removed repository in `edges.csv`.
- **SharePoint code:** [src/lib/graph.mjs](src/lib/graph.mjs) and the SharePoint branches of `connectors`, `permissions`, `kb` and `infra/kb.mjs` are not reached without a `sharepoint` list in `sources.json`. They can be removed.
- **The PoC's own sources:** `confluence-company` was filled from a `$NAME` list that overlapped the space of `confluence-engdocs`. Avoid this in your own `sources.json`.

## 10. Cost

Measured costs per request are in [CONCEPT.md](CONCEPT.md), section 8. The full estimate of use and running cost is in [docs/04-cost-estimate.md](docs/04-cost-estimate.md).

In short:
- **Per question:** about 0.03 USD for the model.
- **Per research report:** 0.21 to 0.26 USD.
- **Per agent question on code documentation:** about 8,800 tokens.
- **AWS:** mostly the knowledge base storage, about 5 USD a month per GB of indexed documents.

The app's **Cost** page shows the use at the list prices in [src/lib/config.mjs](src/lib/config.mjs). Set those prices for your Region.
