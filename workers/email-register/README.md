# Email Alias Registration Worker

A Cloudflare Worker that provides a web interface for registering email aliases in the Workers KV namespace used by the email-triage worker.

## Features

- Simple web interface for registering email aliases
- Validates email prefix format (lowercase letters, numbers, dots, hyphens, underscores)
- Prevents duplicate alias registration
- Auto-fills "DEFAULT" as the target address for registration
- Loads and edits an existing alias by prefix or full @jeffpowell.dev address
- One-click DEFAULT and DROP routing buttons, plus a custom email address with Save
- Real-time feedback on success/failure
- **Requires authentication via Cloudflare Zero Trust**

## Setup

```bash
# Install dependencies
pnpm install

# Login to Cloudflare; SEE WORKAROUND NOTES BELOW
pnpm wrangler login --callback-host 0.0.0.0

# Start local dev server
pnpm dev
```

Visit http://localhost:8787 (spot-check that the URI matches what's in the terminal output)

### Login workaround

Until https://github.com/cloudflare/workers-sdk/issues/10603 and/or https://github.com/cloudflare/workers-sdk/issues/5937 are resolved, you have to perform the following workaround to get wrangler to login:

1. `pnpm wrangler login --callback-host 0.0.0.0`
2. Copy-paste the URL
3. Manually change "0.0.0.0" to "localhost"
4. Open your modified link in your browser
5. Click the `Allow` button

ALTERNATIVELY

Follow the instructions in `.env.example` to supply Wrangler with an API token from your account. This will make it so that you do not need to do the manual login step.

## Usage

1. Navigate to the protected subdomain (e.g., `https://email-register.jeffpowell.dev`)
2. Authenticate via Cloudflare Zero Trust
3. Enter the email prefix (the part before @jeffpowell.dev)
4. The target defaults to "DEFAULT" which routes to your primary/backup email based on health status
5. Click "Register Alias"
6. Receive confirmation or error feedback

### Editing an existing alias

1. In **Edit an existing alias**, enter its prefix or full @jeffpowell.dev address and click **Load Alias**.
2. The stored target is displayed; DEFAULT or DROP is highlighted when selected.
3. Click **DEFAULT** to use primary/backup routing, or **DROP** to reject incoming mail. These buttons save immediately.
4. Alternatively, enter a valid destination in **Custom email address** and click **Save Custom Address**.

Changing the alias input hides the editor until the new alias is loaded. Updates only affect existing aliases; register new aliases with the registration form. KV changes can take time to propagate to email-triage, which reads the same namespace. DROP is already supported by email-triage and rejects mail rather than forwarding it.

## Tests

Run `pnpm test` from this worker directory. Tests use Node's built-in test runner and mocked KV/browser elements, without Cloudflare credentials or remote KV access. They cover lookup/update validation, routing values, registration regression, and editor interactions. No linter is configured.

## API Endpoints

### `GET /`
Returns the HTML registration interface.

### `POST /api/register`
Registers a new email alias.

**Request body:**
```json
{
  "prefix": "myalias",
  "target": "DEFAULT"
}
```

**Success response (200):**
```json
{
  "success": true,
  "email": "myalias@jeffpowell.dev",
  "target": "DEFAULT",
  "message": "Successfully registered myalias@jeffpowell.dev → DEFAULT"
}
```

**Error response (409 - Already exists):**
```json
{
  "error": "Email alias myalias@jeffpowell.dev already exists with target: DEFAULT",
  "exists": true
}
```

**Error response (400 - Invalid input):**
```json
{
  "error": "Invalid email prefix. Use only lowercase letters, numbers, dots, hyphens, and underscores."
}
```

### `GET /api/alias?prefix=myalias`

Loads an existing alias. `prefix` accepts a prefix or full @jeffpowell.dev address, is trimmed and lowercased, and must use the same prefix characters as registration.

**Success response (200):**
```json
{
  "email": "myalias@jeffpowell.dev",
  "target": "DEFAULT"
}
```

### `PUT /api/alias`

Updates an existing alias without creating a missing alias.

**Request body:**
```json
{
  "prefix": "myalias@jeffpowell.dev",
  "target": "DROP"
}
```

`target` must be exactly `DEFAULT`, `DROP`, or a valid custom email address. Leading/trailing whitespace is removed. The success response (200) contains `success`, `email`, `target`, and a confirmation `message`.

Both alias endpoints return `{ "error": "..." }` with status 400 for invalid input, 404 for a missing alias, or 500 for a storage failure. JSON responses are marked `Cache-Control: no-store`. Like registration, these endpoints depend on Cloudflare Zero Trust protecting the worker, including `/api/*`.

## License

MIT License - see [LICENSE](../../LICENSE) for details
