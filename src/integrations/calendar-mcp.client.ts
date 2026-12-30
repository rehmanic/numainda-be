import { Injectable, Logger } from '@nestjs/common';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const CALENDAR_MCP_URL = 'https://calendarmcp.googleapis.com/mcp/v1self';

export type McpToolSummary = {
  name: string;
  description?: string;
  inputSchema?: unknown;
};

@Injectable()
export class CalendarMcpClient {
  private readonly logger = new Logger(CalendarMcpClient.name);

  async listTools(accessToken: string): Promise<McpToolSummary[]> {
    return this.withClient(accessToken, async (client) => {
      const { tools } = await client.listTools();
      return tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
      }));
    });
  }

  async callTool(
    accessToken: string,
    name: string,
    args: Record<string, unknown> = {},
  ): Promise<unknown> {
    return this.withClient(accessToken, async (client) => {
      const result = await client.callTool({ name, arguments: args });
      if (result.isError) {
        const message = Array.isArray(result.content)
          ? result.content
              .map((block) => ('text' in block ? block.text : JSON.stringify(block)))
              .join('\n')
          : 'MCP tool call failed';
        throw new Error(message);
      }
      return result;
    });
  }

  private async withClient<T>(
    accessToken: string,
    fn: (client: Client) => Promise<T>,
  ): Promise<T> {
    const transport = new StreamableHTTPClientTransport(new URL(CALENDAR_MCP_URL), {
      requestInit: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    });
    const client = new Client({ name: 'numainda', version: '1.0.0' });

    try {
      await client.connect(transport);
      return await fn(client);
    } catch (error: any) {
      this.logger.warn(`Calendar MCP request failed: ${error?.message || error}`);
      throw error;
    } finally {
      await client.close().catch(() => undefined);
    }
  }
}
