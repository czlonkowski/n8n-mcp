# Fly.io Deployment Guide for n8n-MCP

Run the n8n-MCP app on a [Fly Machine](https://docs.fly.io/machines).

## Prerequisites

- A [Fly.io account](https://fly.io/app/sign-up)
- [flyctl](https://docs.fly.io/flyctl/install) installed and logged in (`fly auth login`)

## Step-by-Step Deployment

### 1. Create `fly.toml`

```toml
[build]
  image = "ghcr.io/czlonkowski/n8n-mcp:latest"

[env]
  MCP_MODE = "http"
  NODE_ENV = "production"
  PORT = "3000"
  TRUST_PROXY = "2" # Fly.io adds two IPs to X-Forwarded-For

[http_service]
  internal_port = 3000
  force_https = true
  auto_stop_machines = "suspend"
  auto_start_machines = true
  min_machines_running = 0

  [[http_service.checks]]
    method = "GET"
    path = "/health"
    grace_period = "30s"
    interval = "30s"
    timeout = "5s"

[[vm]]
  size = "shared-cpu-1x"
  memory = "512mb"
```

### 2. Create the app

```bash
fly launch --copy-config --no-deploy --name <your-app-name>
```

### 3. Set the auth token

You need it for your MCP client.

```bash
openssl rand -hex 32
```

```bash
fly secrets set AUTH_TOKEN=<your-token>
```

### 4. Deploy

```bash
# one Machine, sessions are stored in memory
fly deploy --ha=false
```

```bash
curl https://<your-app-name>.fly.dev/health
```

### 5. Connect your n8n instance (optional)

You need this for the workflows. The API key is in n8n under Settings > API.

```bash
# base URL only, no /api/v1
fly secrets set N8N_API_URL=<your-n8n-url> N8N_API_KEY=<your-n8n-api-key>
```

## Connect Your MCP Client

Claude Code:

```bash
claude mcp add --transport http n8n-mcp https://<your-app-name>.fly.dev/mcp \
  --header "Authorization: Bearer <your-token>"
```

Claude Desktop:

```json
{
  "mcpServers": {
    "n8n-fly": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://<your-app-name>.fly.dev/mcp",
        "--header",
        "Authorization: Bearer <your-token>"
      ]
    }
  }
}
```

## Updating

```bash
fly deploy --ha=false
```

## Logs

```bash
fly logs --no-tail
```

## More

- [HTTP Deployment](./HTTP_DEPLOYMENT.md)
- [Privacy and telemetry](../PRIVACY.md)
