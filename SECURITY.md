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

Connectors must document required scopes, token storage behavior, and data retention expectations. Google Workspace OAuth tokens are encrypted at rest with `CONNECTOR_TOKEN_ENCRYPTION_KEY`; do not log access tokens, refresh tokens, OAuth authorization codes, or raw metadata fields that contain token-like values.
