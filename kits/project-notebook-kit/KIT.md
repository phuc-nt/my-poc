# Project Notebook kit

The complete source and documents of Project Notebook, built in PoC 3. Project Notebook is a project knowledge assistant in the spirit of NotebookLM. It answers questions from a project's Confluence pages, Jira issues, the files attached to them, and code documentation generated from many repositories. Every answer links to its sources. People use it in a web UI, and coding agents such as Claude Code use it through an MCP server. It runs in one AWS project and one Region, on Amazon Bedrock Managed Knowledge Bases, two Lambda functions, DynamoDB, Cognito and CloudFront. The answers are written by Claude Sonnet 5.5.

The kit is for teams that want to read how it was built, or rebuild it in their own Atlassian site and AWS project. The version is in `VERSION`, and what changed is in `CHANGELOG.md`.

## Where to start

Open `poc3-project-notebook/HANDOVER.md` first. It says what the system is, which documents to read in what order, how to rebuild it, and the rules to keep while doing it.

| Read | For |
|---|---|
| `poc3-project-notebook/HANDOVER.md` | Orientation and the rebuild procedure |
| `poc3-project-notebook/docs/01-executive-overview.md`, `docs/03-architecture-c-level.html` | The case for leadership |
| `poc3-project-notebook/CONCEPT.md` | What it does, the design choices, the measured results, the comparison with Atlassian Rovo |
| `poc3-project-notebook/docs/02-engineering-guide.md` | The architecture, every AWS resource and permission, deployment in your own environment (section 7) |
| `poc3-project-notebook/docs/04-cost-estimate.md` | Cost of use and of running |
| `poc3-project-notebook/docs/05-code-docs-source.md` | Code documentation as a source, with a dependency graph |
| `poc3-project-notebook/README.md` | File layout, test results, lessons learned |
| `poc3-project-notebook/BACKLOG.md` | Open ideas, in Vietnamese |

## Contents

| Path in `poc3-project-notebook/` | What it is |
|---|---|
| `infra/` | The deploy scripts (`kb.mjs`, `deploy.mjs`, `redeploy.mjs`), the CloudFormation template `stack.yaml`, and `sources.json` with the PoC's test sources |
| `src/` | The API with the MCP endpoint, the sync monitor, and their modules |
| `web/` | The single-page web UI, no build step |
| `scripts/` | The build and the PoC's test scripts |
| `eval/` | The invented files of the attachment test and the reviewed comparison results |
| `docs/`, `*.md` | The documents above |

## Not included

The kit holds no secret or credential, and nothing from the PoC's own environment:

- no API token, API key, password or certificate: the scripts ask for them or read them from your shell, and store them only in AWS Secrets Manager;
- no `infra/deploy.local.json` (origin secret, site address, test passwords) and no `.env` or `infra/local.env` file;
- no AWS account number, site address or email of the PoC;
- no `node_modules`, build output or test output (`dist/`, `eval/out/`).

`npm install` restores the dependencies. The test content in the documents and in `eval/` is invented.

## Requirements

- Node.js 22 and the AWS CLI v2, signed in to your AWS project.
- A Region that offers Bedrock Managed Knowledge Bases, their Confluence connector, and a model with image input.
- A Confluence Cloud and Jira Cloud account that can read your spaces and projects, with its API token.
- A Claude API key, or Bedrock model ids for the model settings (without agent and research mode).
