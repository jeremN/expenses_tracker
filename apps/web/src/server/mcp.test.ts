import { describe, it, expect, vi, afterEach } from 'vitest'

vi.mock('~/server/db', () => ({ getDB: vi.fn(() => ({})) }))
vi.mock('@tracker/db', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  const mocked = Object.fromEntries(
    Object.entries(actual).map(([k, v]) => [k, typeof v === 'function' ? vi.fn() : v]),
  )
  return mocked
})

import { getCategories, createCategory, deleteCategory } from '@tracker/db'
import { handleMcpMessage, SUPPORTED_PROTOCOL_VERSIONS } from './mcp'
import { allCapabilities } from './capabilities'

afterEach(() => vi.clearAllMocks())

const call = (method: string, params?: Record<string, unknown>, id: number | undefined = 1) =>
  handleMcpMessage({ jsonrpc: '2.0', id, method, params })

describe('capability registry', () => {
  it('has unique snake_case tool names', () => {
    const names = allCapabilities.map((c) => c.contract.name)
    expect(new Set(names).size).toBe(names.length)
    for (const n of names) expect(n).toMatch(/^[a-z][a-z0-9_]*$/)
  })
})

describe('MCP handler', () => {
  it('negotiates a supported protocol version on initialize', async () => {
    const res = (await call('initialize', { protocolVersion: '2025-03-26' })) as { result: { protocolVersion: string; capabilities: unknown } }
    expect(res.result.protocolVersion).toBe('2025-03-26')
    expect(res.result.capabilities).toEqual({ tools: { listChanged: false } })
  })

  it('falls back to the latest version for unknown requests', async () => {
    const res = (await call('initialize', { protocolVersion: '1999-01-01' })) as { result: { protocolVersion: string } }
    expect(res.result.protocolVersion).toBe(SUPPORTED_PROTOCOL_VERSIONS[0])
  })

  it('returns no response for notifications', async () => {
    expect(await handleMcpMessage({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull()
  })

  it('lists every capability with an object input schema and hints', async () => {
    const res = (await call('tools/list')) as { result: { tools: Array<{ name: string; inputSchema: { type: string }; annotations: { readOnlyHint: boolean; destructiveHint: boolean } }> } }
    const tools = res.result.tools
    expect(tools).toHaveLength(allCapabilities.length)
    for (const t of tools) expect(t.inputSchema.type).toBe('object')
    const create = tools.find((t) => t.name === 'create_category')!
    expect(create.annotations.readOnlyHint).toBe(false)
    expect(tools.find((t) => t.name === 'list_categories')!.annotations.readOnlyHint).toBe(true)
    expect(tools.find((t) => t.name === 'delete_category')!.annotations.destructiveHint).toBe(true)
  })

  it('calls a read capability and returns text + structured content', async () => {
    vi.mocked(getCategories).mockResolvedValue([{ id: 1, name: 'Food' }] as never)
    const res = (await call('tools/call', { name: 'list_categories', arguments: {} })) as { result: { content: Array<{ text: string }>; structuredContent: unknown; isError?: boolean } }
    expect(res.result.isError).toBeUndefined()
    expect(JSON.parse(res.result.content[0].text)).toEqual([{ id: 1, name: 'Food' }])
    expect(res.result.structuredContent).toEqual({ result: [{ id: 1, name: 'Food' }] })
  })

  it('validates arguments against the contract and reports failures in-band', async () => {
    const res = (await call('tools/call', { name: 'create_category', arguments: { name: '' } })) as { result: { isError: boolean; content: Array<{ text: string }> } }
    expect(res.result.isError).toBe(true)
    expect(res.result.content[0].text).toMatch(/^VALIDATION:/)
    expect(createCategory).not.toHaveBeenCalled()
  })

  it('maps tagged domain errors to app error codes', async () => {
    vi.mocked(deleteCategory).mockResolvedValue(undefined as never)
    const res = (await call('tools/call', { name: 'delete_category', arguments: { id: 9 } })) as { result: { isError: boolean; content: Array<{ text: string }> } }
    expect(res.result.isError).toBe(true)
    expect(res.result.content[0].text).toBe('NOT_FOUND: Category not found')
  })

  it('classifies raw DB errors (UNIQUE → DUPLICATE_NAME)', async () => {
    vi.mocked(createCategory).mockRejectedValue(new Error('UNIQUE constraint failed: categories.name'))
    const res = (await call('tools/call', { name: 'create_category', arguments: { name: 'Food' } })) as { result: { content: Array<{ text: string }> } }
    expect(res.result.content[0].text).toMatch(/^DUPLICATE_NAME:/)
  })

  it('rejects unknown tools and methods with JSON-RPC errors', async () => {
    expect(await call('tools/call', { name: 'nope' })).toMatchObject({ error: { code: -32602 } })
    expect(await call('resources/list')).toMatchObject({ error: { code: -32601 } })
    expect(await handleMcpMessage([1, 2])).toMatchObject({ error: { code: -32600 } })
  })
})
