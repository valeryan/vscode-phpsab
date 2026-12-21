# Security Policy

As an extension that interacts with external tools and dependencies, we take security seriously and encourage responsible reporting of vulnerabilities.

The extension itself, has various security measures in place to minimize risks, including input validation, whitelist filtering of allowed PHPCS arguments, command injection prevention and special character escaping. However, no software is completely immune to vulnerabilities. Users are encouraged to follow best practices and report any security issues they encounter.

## Supported Versions

Only the [latest published release](https://github.com/valeryan/vscode-phpsab/releases/latest) of this extension receives security fixes. Security fixes may be backported to earlier major/minor releases at the maintainers' discretion depending on the severity and impact of the issue.

Please always install the latest version from the [Visual Studio Code Marketplace](https://marketplace.visualstudio.com/items?itemName=ValeryanM.vscode-phpsab) or [Open VSX Registry](https://open-vsx.org/extension/ValeryanM/vscode-phpsab) to receive security fixes. Turn on automatic updates to ensure you are always using the most up-to-date version.

The extension also depends on external tools including PHPCS/PHPCBF and PHP, and Node.js packages. Security issues in those dependencies should be reported to the relevant upstream project, although we welcome reports that describe how such an issue affects this extension.

## Reporting a Vulnerability

Please report suspected security vulnerabilities using GitHub's private [Report a vulnerability](https://github.com/valeryan/vscode-phpsab/security/advisories/new) feature. Include enough detail for maintainers to understand and reproduce the issue.

**Do not report security vulnerabilities through public GitHub issues or pull requests.**

Please include:

- A clear description of the vulnerability;
- Steps to reproduce or a proof of concept, with any relevant configuration details;
- A description of the potential impact of the vulnerability;
- Any suggested mitigation or fix, if available;
- The affected extension versions and/or relevant dependency versions.

Once a vulnerability report is received, maintainers will acknowledge it as soon as possible and start investigating the issue. Then they will proceed to work on a fix or mitigation.

After reporting a vulnerability, please do not publicly disclose it and keep all related details private until maintainers confirm a fix or mitigation and disclose it as a [security advisory](https://github.com/valeryan/vscode-phpsab/security/advisories).
