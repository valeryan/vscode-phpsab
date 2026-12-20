# Security Policy

## Supported Versions

The latest published release of this extension is supported. Earlier releases
are not supported; install the latest version from the Visual Studio Code
Marketplace or Open VSX to receive security fixes.

The extension also depends on external tools and Node.js packages, including
PHPCS/PHPCBF and PHP. Security issues in those dependencies should be reported
to the relevant upstream project, although we welcome reports that describe
how such an issue affects this extension.

## Reporting a Vulnerability

Please report suspected security vulnerabilities using GitHub's private
[Report a vulnerability](https://github.com/valeryan/vscode-phpsab/security/advisories/new)
feature. Include enough detail for maintainers to understand and reproduce the
issue.

Do not report security vulnerabilities through public GitHub issues or pull
requests.

Please include:

- the affected extension and dependency versions;
- a clear description of the vulnerability and its potential impact;
- steps to reproduce or a proof of concept;
- relevant configuration, logs, or screenshots with secrets removed;
- any suggested mitigation or fix, if available.

## Response Timeline

The maintainers will aim to:

- acknowledge a new report within **3 business days**;
- provide an initial assessment within **10 business days**;
- update the reporter as investigation and remediation progress;
- publish a fix or mitigation when it is reasonably ready and tested.

Complex vulnerabilities may require more time. We will communicate any
significant delay rather than leave a report unresolved. These timelines are
targets, not guarantees, and are not a commitment to a particular fix date.

## Coordinated Disclosure

We follow coordinated disclosure:

- Give maintainers a reasonable opportunity to investigate and address the
  issue before making it public.
- Keep vulnerability details private while a fix or mitigation is being
  prepared.
- Do not access, modify, or delete data you do not own or have permission to
  use.
- Do not disrupt the extension, its users, or upstream services.
- Do not use social engineering, phishing, or physical attacks.
- Avoid actions that could harm user privacy or consume excessive resources.
- Do not publicly disclose the vulnerability until maintainers confirm a fix
  or mitigation and agree on a disclosure date.

When a report is accepted, maintainers may coordinate a public disclosure,
credit the reporter with their permission, and publish a GitHub Security
Advisory with affected versions and remediation guidance.
