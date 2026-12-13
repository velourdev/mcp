<p align="center">
  <a href="https://velour.sh"><img src="https://raw.githubusercontent.com/velourdev/velour/main/assets/banner.png" alt="Velour" width="100%"></a>
</p>

<h1 align="center">Velour MCP</h1>

<p align="center">
  Give your agent every model on Velour.<br>
  Search the catalogue and talk to uncensored models over the Model Context Protocol.
</p>

<p align="center">
  <a href="https://velour.sh">velour.sh</a> · <a href="https://x.com/useVelour">@useVelour</a>
</p>

## What it does

A remote MCP server. Connect it to any MCP client and the agent gets four tools:

| Tool | What it does | Needs a key |
|---|---|---|
| `list_models` | Search the catalogue by name, output type, price or moderation | No |
| `get_model` | Full details for one model | No |
| `chat` | Send a prompt to a model and get its reply | Yes |
| `account` | Credit left and spent for the wallet behind the key | Yes |

## Connect

Server address:

```
https://mcp.velour.sh/mcp
```

You need an access key for `chat` and `account`. Make one at [velour.sh/keys](https://velour.sh/keys) after your wallet is off the waitlist.

**Claude Code**

```bash
claude mcp add --transport http velour https://mcp.velour.sh/mcp --header "Authorization: Bearer YOUR_KEY"
```

**Other clients**

```json
{
  "mcpServers": {
    "velour": {
      "type": "http",
      "url": "https://mcp.velour.sh/mcp",
      "headers": { "Authorization": "Bearer YOUR_KEY" }
    }
  }
}
```

For a client that only supports local servers, bridge it with `mcp-remote`:

```json
{
  "mcpServers": {
    "velour": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://mcp.velour.sh/mcp", "--header", "Authorization: Bearer YOUR_KEY"]
    }
  }
}
```

## How it works

The server is a single Cloudflare Worker. It speaks MCP over Streamable HTTP, keeps no state and stores nothing. Each tool call is forwarded to the Velour API with the key you connected with, so usage is billed to your own wallet's credit. Models whose id ends in `:free` cost nothing.

## Run it yourself

```bash
npm install
npm run dev
```

The server listens on `http://localhost:8787/mcp`. Set `VELOUR_API` in `wrangler.jsonc` to point it at a different API address.

## Contact

arez@velour.sh · [@useVelour](https://x.com/useVelour)
