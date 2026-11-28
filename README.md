# Anil Lama API Hub v1.0

A starter collection of public utility APIs built with Hono + TypeScript on Cloudflare Workers.

## Included endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | API Hub landing page |
| GET | `/docs` | Swagger UI |
| GET | `/openapi.json` | OpenAPI 3.0 specification |
| GET | `/api/v1` | API index |
| GET | `/api/v1/health` | Health status |
| POST | `/api/v1/nepali/convert` | Starter Preeti/Unicode mapping |
| POST | `/api/v1/text` | Analyze, uppercase, lowercase, titlecase, reverse |
| GET | `/api/v1/random` | Random numbers or strings |
| GET | `/api/v1/time` | Current time in IANA timezone |
| POST | `/api/v1/calculate` | Safe arithmetic calculator |
| GET | `/api/v1/qr` | QR PNG via QRServer upstream |
| POST | `/api/v1/json` | JSON validation/formatting/minification |

## Requirements

- Node.js 20.19+ or 22+
- npm
- Cloudflare account
- `anillama.com.np` active as a Cloudflare zone for the custom domain

## Local development (Windows PowerShell)

```powershell
cd anil-lama-api-hub
npm install
npm run dev
```

Open `http://localhost:8787` and `http://localhost:8787/docs`.

## Test and type-check

```powershell
npm test
npm run typecheck
```

## Deploy to Cloudflare Workers

1. Sign in:

   ```powershell
   npx wrangler login
   ```

2. Confirm `anillama.com.np` is an active zone in the same Cloudflare account.
3. Check `wrangler.toml`. It is configured for `api.anillama.com.np` as a Workers Custom Domain.
4. Deploy:

   ```powershell
   npm run deploy
   ```

5. Wrangler should provision the Custom Domain and certificate. If it reports a DNS record conflict, open Cloudflare Dashboard → `anillama.com.np` → DNS and remove/resolve any existing `api` record before retrying. Do not delete unrelated DNS records.
6. Test `https://api.anillama.com.np/api/v1/health` and `/docs`.

If you prefer dashboard setup, deploy first without the `routes` block, then open Workers & Pages → your Worker → Settings → Domains & Routes → Add → Custom Domain and enter `api.anillama.com.np`.

## Test with PowerShell

```powershell
# Health
Invoke-RestMethod https://api.anillama.com.np/api/v1/health

# Text tools
$body = @{ text = 'Hello from Nepal'; action = 'uppercase' } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri https://api.anillama.com.np/api/v1/text -ContentType 'application/json' -Body $body

# Calculator
$body = @{ expression = '(12 + 8) * 3' } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri https://api.anillama.com.np/api/v1/calculate -ContentType 'application/json' -Body $body

# Random number
Invoke-RestMethod 'https://api.anillama.com.np/api/v1/random?min=1&max=100&count=5'

# Kathmandu time
Invoke-RestMethod 'https://api.anillama.com.np/api/v1/time?timezone=Asia/Kathmandu'

# JSON tools
$body = @{ json = '{"hello":"world"}'; indent = 2 } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri https://api.anillama.com.np/api/v1/json -ContentType 'application/json' -Body $body

# QR PNG (open in browser)
Start-Process 'https://api.anillama.com.np/api/v1/qr?data=https%3A%2F%2Fanillama.com.np&size=300'
```

## API examples

### Nepali conversion

```json
POST /api/v1/nepali/convert
{
  "text": "g",
  "from": "preeti",
  "to": "unicode"
}
```

**Important:** The included Preeti mapping is intentionally incomplete. Preeti is a legacy font encoding; correct conversion needs a complete, verified character map, conjunct handling, and matra reordering. Do not treat this starter endpoint as production-accurate for official documents.

### Random strings

`GET /api/v1/random?type=string&count=3&length=12`

### Calculator

```json
POST /api/v1/calculate
{ "expression": "(12 + 8) * 3" }
```

The calculator uses a small arithmetic parser and does not use `eval`.

## Important operational notes

- The included rate limiter is **best-effort per Worker isolate**, not a globally coordinated quota. Cloudflare may run multiple isolates, so it is not suitable as a strict abuse-prevention or billing quota. Add a Cloudflare Rate Limiting binding or Durable Object before offering paid API keys or strict quotas.
- CORS is open (`*`) because these are intended as public APIs. Restrict origins if you later add private endpoints.
- QR generation calls `api.qrserver.com`; QR availability depends on that external provider and its terms/limits.
- Do not place secrets in source code or commit `.dev.vars`.
- Workers Free currently documents 100,000 requests/day and 10 ms CPU per request. Plan limits can change; check Cloudflare's current limits before launch.
- This starter does not store request logs or user data.

## Custom domain prerequisites

The domain must be an active Cloudflare zone in the account used by Wrangler. Workers Custom Domains create the DNS record and certificate automatically. A pre-existing DNS record on `api.anillama.com.np` may need to be removed first.

## License

Choose and add a license before publishing the repository publicly.

## Optional GitHub auto-deployment

1. Push this project to a GitHub repository on branch `main`.
2. In Cloudflare, create an API token using the **Edit Cloudflare Workers** permission template.
3. In GitHub → repository → Settings → Secrets and variables → Actions, add a repository secret named `CLOUDFLARE_API_TOKEN`.
4. Push to `main`. GitHub Actions will install dependencies, run tests and type-check, then deploy.

Never paste the token into source files or commit it.
