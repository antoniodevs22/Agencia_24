// Loop de chat do Nexus — orquestração PURA por injeção de dependências (sem 'server-only', sem
// I/O direto). Permite testar o contrato com a Messages API por stubs: leituras viram tool_result,
// ESCRITA nunca executa aqui (só vira proposta de confirmação), tool desconhecida é recusada.
// `import type` de módulos server-only é apagado em runtime — seguro importar fora de RSC.

import type {
  ApiMessage,
  ContentBlock,
  MessagesResponse,
  ToolResultBlock,
  ToolUseBlock,
} from './anthropic';
import type { ChatTurn } from './memory';

export interface PendingConfirmation {
  token: string;
  label: string;
  intent: string;
  client_slug: string;
  product_slug: string | null;
}

export interface ChatResult {
  text: string;
  pending: PendingConfirmation | null;
}

export interface ProposeOutcome {
  result: string;
  isError: boolean;
  pending: PendingConfirmation | null;
}

export interface ChatDeps {
  /** Uma volta na Messages API com o array de mensagens atual. */
  callMessages(messages: ApiMessage[]): Promise<MessagesResponse>;
  /** Executa uma tool de leitura → JSON string. */
  executeReadTool(name: string, input: Record<string, unknown>): Promise<string>;
  /** Se o nome é uma tool de leitura permitida. */
  isReadTool(name: string): boolean;
  /** Transforma uma proposta de escrita em confirmação (allowlist + token assinado). */
  propose(input: Record<string, unknown>): Promise<ProposeOutcome>;
  maxIterations?: number;
}

function collectText(content: ContentBlock[]): string {
  return content
    .filter((b): b is Extract<ContentBlock, { type: 'text' }> => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim();
}

/** Roda o loop a partir do histórico saneado + nova mensagem. Retorna texto + proposta pendente. */
export async function runChatLoop(
  deps: ChatDeps,
  history: ChatTurn[],
  userMessage: string,
): Promise<ChatResult> {
  const maxIterations = deps.maxIterations ?? 5;
  const messages: ApiMessage[] = history.map((t) => ({ role: t.role, content: t.text }));
  messages.push({ role: 'user', content: userMessage });

  let pending: PendingConfirmation | null = null;

  for (let i = 0; i < maxIterations; i++) {
    const res = await deps.callMessages(messages);
    const toolUses = res.content.filter((b): b is ToolUseBlock => b.type === 'tool_use');

    if (toolUses.length === 0 || res.stop_reason !== 'tool_use') {
      return { text: collectText(res.content) || '(sem resposta)', pending };
    }

    messages.push({ role: 'assistant', content: res.content });

    const results: ToolResultBlock[] = [];
    for (const tu of toolUses) {
      if (tu.name === 'propose_action') {
        const handled = await deps.propose(tu.input);
        if (handled.pending && !pending) pending = handled.pending; // 1ª proposta vence
        results.push({
          type: 'tool_result',
          tool_use_id: tu.id,
          content: handled.result,
          is_error: handled.isError,
        });
      } else if (deps.isReadTool(tu.name)) {
        try {
          const out = await deps.executeReadTool(tu.name, tu.input);
          results.push({ type: 'tool_result', tool_use_id: tu.id, content: out });
        } catch (err) {
          results.push({
            type: 'tool_result',
            tool_use_id: tu.id,
            content: `erro ao ler: ${String(err).slice(0, 160)}`,
            is_error: true,
          });
        }
      } else {
        results.push({
          type: 'tool_result',
          tool_use_id: tu.id,
          content: `tool não permitida: ${tu.name}`,
          is_error: true,
        });
      }
    }
    messages.push({ role: 'user', content: results });
  }

  return { text: 'Não consegui concluir o raciocínio. Pode reformular o pedido?', pending };
}
