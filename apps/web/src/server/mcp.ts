import { Schema } from "effect"
import { AppError } from "@tracker/shared"
import { allCapabilities, invokeCapability, type Capability } from "~/server/capabilities"

// Minimal MCP server (Streamable HTTP transport, JSON responses only — no SSE).
// Every capability in the registry is exposed as a tool; nothing here is tool-specific.

export const SUPPORTED_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const
const SERVER_INFO = { name: "expenses-tracker", version: "2.0.0" }

type JsonRpcId = string | number | null
type JsonRpcRequest = { jsonrpc: "2.0"; id?: JsonRpcId; method: string; params?: Record<string, unknown> }
export type JsonRpcResponse =
  | { jsonrpc: "2.0"; id: JsonRpcId; result: unknown }
  | { jsonrpc: "2.0"; id: JsonRpcId; error: { code: number; message: string } }

const ok = (id: JsonRpcId, result: unknown): JsonRpcResponse => ({ jsonrpc: "2.0", id, result })
const fail = (id: JsonRpcId, code: number, message: string): JsonRpcResponse => ({ jsonrpc: "2.0", id, error: { code, message } })

function inputJsonSchema(cap: Capability): Record<string, unknown> {
  const doc = Schema.toJsonSchemaDocument(cap.contract.input)
  const defs = doc.definitions ?? {}
  const schema = doc.schema as Record<string, unknown>
  // An empty Struct encodes as "any non-null"; MCP requires an object schema.
  if (schema.type !== "object") return { type: "object", properties: {} }
  return { ...schema, ...(Object.keys(defs).length > 0 ? { $defs: defs } : {}) }
}

export function toMcpTool(cap: Capability) {
  const { name, description, mutates } = cap.contract
  return {
    name,
    description,
    inputSchema: inputJsonSchema(cap),
    annotations: {
      readOnlyHint: !mutates,
      destructiveHint: name.startsWith("delete_"),
      idempotentHint: !mutates,
    },
  }
}

async function callTool(caps: ReadonlyArray<Capability>, params: Record<string, unknown> | undefined) {
  const name = params?.name
  const cap = caps.find((c) => c.contract.name === name)
  if (!cap) return null
  try {
    const result = await invokeCapability(cap, params?.arguments ?? {})
    const structured = result !== null && typeof result === "object" && !Array.isArray(result) ? result : { result }
    return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: structured }
  } catch (e) {
    // Tool failures are reported in-band so the model can read and recover from them.
    const message = e instanceof AppError ? `${e.code}: ${e.message}` : e instanceof Error ? e.message : "Unknown error"
    return { content: [{ type: "text", text: message }], isError: true }
  }
}

/** Returns `null` for notifications (no response body). */
export async function handleMcpMessage(
  message: unknown,
  caps: ReadonlyArray<Capability> = allCapabilities,
): Promise<JsonRpcResponse | null> {
  if (typeof message !== "object" || message === null || Array.isArray(message)) {
    return fail(null, -32600, "Invalid Request")
  }
  const req = message as JsonRpcRequest
  if (req.jsonrpc !== "2.0" || typeof req.method !== "string") return fail(req.id ?? null, -32600, "Invalid Request")
  if (req.id === undefined) return null

  switch (req.method) {
    case "initialize": {
      const requested = req.params?.protocolVersion
      const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requested as never) ? requested : SUPPORTED_PROTOCOL_VERSIONS[0]
      return ok(req.id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions:
          "Personal finance tracker. All money amounts are integer cents (e.g. 1250 = 12.50). Dates are YYYY-MM-DD, months YYYY-MM.",
      })
    }
    case "ping":
      return ok(req.id, {})
    case "tools/list":
      return ok(req.id, { tools: caps.map(toMcpTool) })
    case "tools/call": {
      const result = await callTool(caps, req.params)
      return result ? ok(req.id, result) : fail(req.id, -32602, `Unknown tool: ${String(req.params?.name)}`)
    }
    default:
      return fail(req.id, -32601, `Method not found: ${req.method}`)
  }
}
