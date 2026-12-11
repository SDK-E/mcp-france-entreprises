import type { Server } from "node:http";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { Config } from "./config.js";
import { createServer, type Deps } from "./server.js";

type HttpOptions = Pick<Config, "httpHost" | "allowedHosts">;

const methodNotAllowed = {
  jsonrpc: "2.0",
  error: { code: -32000, message: "Method not allowed: this server is stateless, use POST." },
  id: null,
};

/**
 * Express app serving the MCP server over Streamable HTTP at /mcp, in stateless mode:
 * each POST gets its own server and transport, while the API clients (and their rate
 * limits) are shared through `deps`. GET /healthz answers for load balancers.
 */
export function createHttpApp(deps: Deps, { httpHost, allowedHosts }: HttpOptions) {
  const app = createMcpExpressApp({ host: httpHost, allowedHosts });

  app.get("/healthz", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.post("/mcp", async (req, res) => {
    const server = createServer(deps);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (e) {
      console.error(`mcp-france-entreprises: ${(e as Error).message}`);
      if (!res.headersSent) {
        res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null });
      }
    }
  });

  app.all("/mcp", (_req, res) => {
    res.status(405).set("Allow", "POST").json(methodNotAllowed);
  });

  return app;
}

/** Starts the HTTP server and resolves once it listens. */
export function listen(deps: Deps, cfg: Pick<Config, "httpHost" | "httpPort" | "allowedHosts">): Promise<Server> {
  const app = createHttpApp(deps, cfg);
  return new Promise((resolve, reject) => {
    const server = app.listen(cfg.httpPort, cfg.httpHost, (error?: Error) => (error ? reject(error) : resolve(server)));
  });
}
