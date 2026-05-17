# Security

## Reporting

Do not open public issues for sensitive vulnerabilities. Share details privately with the project maintainers.

## Secrets

- Keep real secrets out of git.
- Use `.env.example` only for safe defaults and documentation.
- Store production secrets in the deployment platform secret manager.

## Local Development

The Docker Compose services use development credentials only. Do not reuse them in shared or production environments.

## Connector Boundary

Connectors are intentionally not implemented in Phase 1. When added, each connector should document required scopes, token storage behavior, and data retention expectations.

