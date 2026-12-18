<p align="center">
  <a href="https://velour.sh"><img src="https://cdn.jsdelivr.net/gh/velourdev/velour@595d041726bd/assets/banner.png" alt="Velour" width="100%"></a>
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

An MCP server, hosted for you or run locally. Connect it to any MCP client and the agent gets four tools:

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

You need an access key for `chat` and `account`. Make one at [velour.sh/keys](https://velour.sh/keys) after you connect a wallet.

**Claude Desktop**

Download [velour.mcpb](https://github.com/velourdev/mcp/releases/latest/download/velour.mcpb) and open it. Claude Desktop shows an install window: click Install, then paste your key in the extension's settings.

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

The hosted server is a single Cloudflare Worker. It speaks MCP over Streamable HTTP, keeps no state and stores nothing. Each tool call is forwarded to the Velour API with the key you connected with, so usage is billed to your own wallet's credit. Models whose id ends in `:free` cost nothing.

## Run it locally

The same server also runs on your own machine over stdio, for clients that only start local servers. It is on npm as [`@veloursh/mcp`](https://www.npmjs.com/package/@veloursh/mcp), needs Node 18 or newer and has no dependencies.

```json
{
  "mcpServers": {
    "velour": {
      "command": "npx",
      "args": ["-y", "@veloursh/mcp"],
      "env": { "VELOUR_API_KEY": "YOUR_KEY" }
    }
  }
}
```

**Claude Code**

```bash
claude mcp add velour --env VELOUR_API_KEY=YOUR_KEY -- npx -y @veloursh/mcp
```

| Setting | What it is |
|---|---|
| `VELOUR_API_KEY` | Your access key. Needed for `chat` and `account`. |
| `VELOUR_API` | API address. Defaults to `https://api.velour.sh`. |

## Develop

```bash
npm install
npm run dev
```

The hosted version then listens on `http://localhost:8787/mcp`.

| Path | Contents |
|---|---|
| `src/core.js` | The tools and the protocol handling, shared by both versions |
| `src/index.js` | Hosted version: a Cloudflare Worker over Streamable HTTP |
| `bin/velour-mcp.js` | Local version: a command over stdio |
| `mcpb/` | Manifest and icon for the Claude Desktop extension. `npm run mcpb` builds `dist/velour.mcpb` |
| `server.json` | The entry in the official MCP Registry, as `io.github.velourdev/mcp` |

## Contact

arez@velour.sh · [@useVelour](https://x.com/useVelour)

## Licence

[MIT](LICENSE)
