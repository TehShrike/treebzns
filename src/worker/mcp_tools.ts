import type { McpTool } from '#lib/mcp/mcp_tool.ts'
import get_schema_tool from './mcp_tools/get_schema.tool.ts'
import query_tool from './mcp_tools/query.tool.ts'

const mcp_tools: readonly McpTool<any>[] = [get_schema_tool, query_tool]

export default mcp_tools
