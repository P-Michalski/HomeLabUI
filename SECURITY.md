# Security

## Reporting a vulnerability

Please do not describe a vulnerability in a public issue. Open the **Security** tab of this repository and choose **Report a vulnerability**. If that button is missing, open an issue that only asks for a private contact, without details.

Useful to include: the version (at the bottom of the side menu), what an attacker needs, the steps to reproduce it, and what they gain.

## Supported versions

Fixes go into `main` and the newest release. Running the installer again updates an installation.

## How HomeLabUI is protected

- [Security review](docs/security-audit.md): a review against the OWASP Top 10, with findings and fixes.
- [Host agents](docs/agents.md#security): what an agent may do on a host and who decides.
- [Settings and features](docs/deployment.md): HTTPS, reverse proxies and secrets.
