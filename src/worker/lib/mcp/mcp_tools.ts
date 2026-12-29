import type { McpTool } from './mcp_tool.ts'
import query_tool from './query_tool.ts'
import schema_tool from './schema_tool.ts'

const mcp_tools: readonly McpTool[] = [schema_tool, query_tool]

export default mcp_tools
