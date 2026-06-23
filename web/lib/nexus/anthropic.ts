import 'server-only';
import { getNexusEnv } from '../env';

// Cliente mínimo da Messages API da Anthropic via fetch (mesma filosofia REST-sem-SDK do projeto).
// Ref: claude-api skill. Modelo via NEXUS_MODEL (default claude-sonnet-4-6, SPEC §10). Loop em chat.ts.

const API_URL = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2023-06-01';

export interface TextBlock {
  type: 'text';
  text: string;
}
export interface ToolUseBlock {
  type: 'tool_use';
  id: string;
  name: string;
  input: Record<string, unknown>;
}
export type ContentBlock = TextBlock | ToolUseBlock;

export interface ToolResultBlock {
  type: 'tool_result';
  tool_use_id: string;
  content: string;
  is_error?: boolean;
}

export type MessageContent = string | Array<ContentBlock | ToolResultBlock>;

export interface ApiMessage {
  role: 'user' | 'assistant';
  content: MessageContent;
}

export interface ToolDef {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export interface MessagesResponse {
  content: ContentBlock[];
  stop_reason: string | null;
}

export interface MessagesRequest {
  system: string;
  messages: ApiMessage[];
  tools: ToolDef[];
  maxTokens?: number;
}

/** Uma chamada à Messages API. Lança em erro HTTP (o caller decide como reportar). */
export async function callMessages(req: MessagesRequest): Promise<MessagesResponse> {
  const env = getNexusEnv();
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'x-api-key': env.CLAUDE_API_KEY,
      'anthropic-version': API_VERSION,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: env.NEXUS_MODEL,
      max_tokens: req.maxTokens ?? 1024,
      system: req.system,
      tools: req.tools,
      messages: req.messages,
    }),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Anthropic ${res.status}: ${detail.slice(0, 300)}`);
  }
  const data = (await res.json()) as MessagesResponse;
  return data;
}
