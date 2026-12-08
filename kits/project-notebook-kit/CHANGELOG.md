# Changelog: project-notebook-kit

The version follows [Semantic Versioning](https://semver.org/):
- **major**: a change that needs work in an existing deployment, such as a renamed resource, a changed `sources.json` format or a changed data model;
- **minor**: a new feature, source type or tool that an existing deployment can ignore;
- **patch**: fixes and document changes.

## 1.0.0 (2026-12-08)

First release, from PoC 3.

- **Sources:** Confluence spaces through the managed connector, Jira projects through the app's own sync, and code documentation from a documentation pipeline (one manifest per source, with a dependency graph).
- **The step before the knowledge base:** a text copy of pptx, docx, xlsx, doc, pdf, scans and pictures, with the pictures inside Office and PDF files read by an image-input model.
- **Chat:** fast, deep, agent and research modes; study material (studio); seven reading tools shared with the MCP server, including exact counts in Jira and tables and the dependency graph walk.
- **Access:** grants per source, page and issue restrictions, a daily permission import from Confluence.
- **Web UI:** search palette, evidence pane, reader, notebooks, team library, sync page, KB quality page, cost page.
- **Operations:** sync monitor every 15 minutes, CloudWatch metrics, alarms and dashboard.
- **Models:** Claude Sonnet 5.5 through the Claude API, or through OpenRouter for a test, or Bedrock models in the Region.
- **Documents:** handover, executive overview, concept, engineering guide, cost estimate, code documentation design and the test results.
