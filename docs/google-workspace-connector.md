# Google Workspace connector

The Google Workspace connector uses the Admin SDK Reports API OAuth token activity report to read third-party authorization and revocation events. It does not request write or delete scopes.

## Required Google setup

1. In Google Cloud Console, enable the Admin SDK API for the project that will own the OAuth client.
2. Create an OAuth 2.0 Client ID with application type `Web application`.
3. Add the authorized redirect URI:

   ```text
   http://localhost:3000/api/connectors/google/callback
   ```

   For a deployed app, use:

   ```text
   https://YOUR_APP_HOST/api/connectors/google/callback
   ```

4. Configure these environment variables:

   ```text
   CONNECTOR_TOKEN_ENCRYPTION_KEY=
   GOOGLE_WORKSPACE_OAUTH_CLIENT_ID=
   GOOGLE_WORKSPACE_OAUTH_CLIENT_SECRET=
   GOOGLE_WORKSPACE_OAUTH_REDIRECT_URI=http://localhost:3000/api/connectors/google/callback
   ```

   Generate `CONNECTOR_TOKEN_ENCRYPTION_KEY` with:

   ```sh
   openssl rand -base64 32
   ```

5. Sign in to AI Passport with a Google Workspace admin account that can view audit reports.
6. Open `/dashboard/connectors` and choose `Connect Google Workspace`.

## Scope

The connector requests only:

```text
https://www.googleapis.com/auth/admin.reports.audit.readonly
```

This read-only scope allows viewing Google Workspace domain audit reports. The connector uses it to call:

```text
GET https://admin.googleapis.com/admin/reports/v1/activity/users/all/applications/token
```

The token activity report can include third-party app authorization and revocation events for up to the last 180 days, depending on Workspace edition, audit availability, and admin permissions.

## Data collected

When available from the Reports API, AI Passport stores normalized records for:

- OAuth app or client id
- App name
- User email
- Authorization event type
- Event timestamp
- Scopes or permissions
- Raw event metadata with token-like and secret-like fields redacted

The connector gracefully fails a scan when Google returns missing admin access, missing permissions, expired or revoked authorization, or API quota errors. Reconnect the account when the connector status becomes `REAUTH_REQUIRED`.

## Security notes

- Access and refresh tokens are encrypted before being stored.
- Refresh tokens are never logged.
- Token-like fields are redacted from raw connector metadata.
- The connector does not request write, delete, Directory write, Gmail write, Drive write, or domain-wide delegation scopes.
- Mock connector scans continue to work without Google credentials.

## References

- [Admin SDK Reports API activities.list](https://developers.google.com/workspace/admin/reports/reference/rest/v1/activities/list)
- [OAuth token audit activity events](https://developers.google.com/workspace/admin/reports/v1/appendix/activity/token)
- [Admin SDK API OAuth scopes](https://developers.google.com/identity/protocols/oauth2/scopes#admin-reports)
- [OAuth 2.0 for web server applications](https://developers.google.com/identity/protocols/oauth2/web-server)
