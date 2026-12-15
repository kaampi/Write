import { normalizeApiKey, withApiKey } from "./apiKey";
import type { ChatMessage, CompletionRequest, StreamChunk } from "./types";
import {
  completeOllamaChat,
  DEFAULT_OLLAMA_BASE_URL,
  listOllamaModels,
  normalizeBaseUrl,
  OllamaProvider,
  OllamaRequestError
} from "./ollama";
import { localServerFetch } from "./tauriFetch";
import { REASONING_HEADROOM_TOKENS } from "./tokenBudget";

export interface EmbeddingRequest {
  texts: string[];
  signal?: AbortSignal;
}

/** Which local backend the app talks to. Chosen in Settings, never a cloud provider (see assertLocalOnlyBaseUrl). */
export type LlmEngine = "ollama" | "openai-compatible";

/** LM Studio's own default port — a starting placeholder, not a fallback the app silently uses. */
export const DEFAULT_OPENAI_COMPATIBLE_BASE_URL = "http://localhost:1234";

/**
 * The provider-agnostic contract every local model backend implements.
 * "Local" is an explicit rule, not a convention (project_spec.md §9): an
 * adapter must never resolve to a cloud API host, see assertLocalOnlyBaseUrl.
 */
export interface LocalModelProvider {
  readonly name: string;
  chat(request: CompletionRequest): Promise<string>;
  streamChat(request: CompletionRequest): AsyncGenerator<StreamChunk>;
  embed(request: EmbeddingRequest): Promise<number[][]>;
  supportsEmbeddings(): boolean;
  listModels(signal?: AbortSignal): Promise<string[]>;
  healthCheck(signal?: AbortSignal): Promise<boolean>;
}

export class LocalProviderConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LocalProviderConfigError";
  }
}

export class LocalProviderRequestError extends Error {
  constructor(
    public readonly providerName: string,
    public readonly status: number,
    statusText: string
  ) {
    super(`${providerName} request failed: ${status} ${statusText}`);
    this.name = "LocalProviderRequestError";
  }
}

const CLOUD_HOSTNAME_PATTERNS = [
  /(^|\.)openai\.com$/i,
  /(^|\.)anthropic\.com$/i,
  /(^|\.)googleapis\.com$/i,
  /(^|\.)generativelanguage\.google\.com$/i,
  /(^|\.)azure\.com$/i,
  /(^|\.)cohere\.(ai|com)$/i,
  /(^|\.)together\.(ai|xyz)$/i,
  /(^|\.)groq\.com$/i,
  /(^|\.)openrouter\.ai$/i,
  /(^|\.)perplexity\.ai$/i,
  /(^|\.)mistral\.ai$/i,
  /(^|\.)fireworks\.ai$/i,
  /(^|\.)deepseek\.com$/i
];

export function assertLocalOnlyBaseUrl(baseUrl: string, providerName: string): void {
  let hostname: string;
  try {
    hostname = new URL(baseUrl).hostname;
  } catch {
    throw new LocalProviderConfigError(`${providerName}: "${baseUrl}" is not a valid URL.`);
  }
  if (CLOUD_HOSTNAME_PATTERNS.some((pattern) => pattern.test(hostname))) {
    throw new LocalProviderConfigError(
      `${providerName}: "${hostname}" is a cloud API host. kaampi Write only talks to local model servers.`
    );
  }
}

export class LocalModelTimeoutError extends Error {
  constructor(
    public readonly providerName: string,
    public readonly timeoutMs: number
  ) {
    super(`${providerName} didn't respond within ${Math.round(timeoutMs / 1000)}s.`);
    this.name = "LocalModelTimeoutError";
  }
}

/** chat/streamChat/embed — a cold model load can legitimately take a while. Reset on every streamed chunk, so this only ever catches genuine silence, never a slow-but-working reply. */
export const LOCAL_MODEL_TIMEOUT_MS = 120_000;
/** listModels/healthCheck — a metadata GET with no model load involved, so it should answer almost immediately. This is also the one call every app start makes unconditionally, so a hung server here used to freeze that check forever with no error (see BookStore.tsx's historical note on the bug this guard replaces). */
export const LOCAL_SERVER_PROBE_TIMEOUT_MS = 15_000;

function isAbortError(err: unknown): boolean {
  return Boolean(err) && typeof err === "object" && (err as { name?: unknown }).name === "AbortError";
}

/**
 * Bounds one request to `timeoutMs` against an internal AbortController that
 * layers on top of the caller's own signal rather than replacing it — either
 * one aborts the underlying call, but only the internal deadline produces a
 * `timedOut()` of true. `poke()` pushes the deadline back out, for a
 * streaming reply that should only time out on silence, not on total
 * duration. `onTick` (optional) reports the live countdown once a second,
 * for a UI that wants to show it; it's called with `null` once the request
 * settles, as a clear "stop showing a countdown" signal.
 */
function makeTimeoutController(
  callerSignal: AbortSignal | undefined,
  timeoutMs: number,
  onTick?: (secondsLeft: number | null) => void
): { signal: AbortSignal; timedOut: () => boolean; poke: () => void; cleanup: () => void } {
  const internal = new AbortController();
  let timedOut = false;
  let deadline = Date.now() + timeoutMs;

  const fire = () => {
    timedOut = true;
    internal.abort();
  };
  let deadlineId = setTimeout(fire, timeoutMs);
  const tick = () => onTick?.(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
  const tickId = onTick ? setInterval(tick, 1000) : undefined;
  if (onTick) tick();

  const onCallerAbort = () => internal.abort();
  if (callerSignal?.aborted) internal.abort();
  else callerSignal?.addEventListener("abort", onCallerAbort);

  return {
    signal: internal.signal,
    timedOut: () => timedOut,
    poke: () => {
      deadline = Date.now() + timeoutMs;
      clearTimeout(deadlineId);
      deadlineId = setTimeout(fire, timeoutMs);
    },
    cleanup: () => {
      clearTimeout(deadlineId);
      if (tickId !== undefined) clearInterval(tickId);
      callerSignal?.removeEventListener("abort", onCallerAbort);
      onTick?.(null);
    }
  };
}

/**
 * Wraps any LocalModelProvider so every call is bounded, regardless of
 * whether its caller remembers to add its own timeout — the root fix for
 * "No call into LocalModelProvider ever had a client-side timeout" (see
 * BookStore.tsx's historical note; this replaces the handful of call sites
 * that used to wrap themselves individually). A caller's own cancellation
 * (e.g. a Stop button) still works exactly as before and still surfaces as
 * a plain AbortError — only a guard-triggered abort becomes a distinct
 * LocalModelTimeoutError, so existing "was this the user cancelling?" catch
 * blocks elsewhere in the app don't need to change at all.
 */
export function withTimeoutGuard(provider: LocalModelProvider, onTick?: (secondsLeft: number | null) => void): LocalModelProvider {
  async function guardOnce<T>(run: (signal: AbortSignal) => Promise<T>, callerSignal: AbortSignal | undefined, timeoutMs: number): Promise<T> {
    const ctl = makeTimeoutController(callerSignal, timeoutMs, onTick);
    try {
      return await run(ctl.signal);
    } catch (err) {
      if (ctl.timedOut() && isAbortError(err)) throw new LocalModelTimeoutError(provider.name, timeoutMs);
      throw err;
    } finally {
      ctl.cleanup();
    }
  }

  async function* guardStream(request: CompletionRequest): AsyncGenerator<StreamChunk> {
    const ctl = makeTimeoutController(request.signal, LOCAL_MODEL_TIMEOUT_MS, onTick);
    try {
      for await (const chunk of provider.streamChat({ ...request, signal: ctl.signal, onActivity: () => { ctl.poke(); request.onActivity?.(); } })) {
        ctl.poke();
        yield chunk;
      }
    } catch (err) {
      if (ctl.timedOut() && isAbortError(err)) throw new LocalModelTimeoutError(provider.name, LOCAL_MODEL_TIMEOUT_MS);
      throw err;
    } finally {
      ctl.cleanup();
    }
  }

  return {
    name: provider.name,
    supportsEmbeddings: () => provider.supportsEmbeddings(),
    chat: async (request) => {
      // Idle timeout, like the stream's: a model that keeps sending (reasoning included) is working, not hung.
      const ctl = makeTimeoutController(request.signal, LOCAL_MODEL_TIMEOUT_MS, onTick);
      try {
        return await provider.chat({ ...request, signal: ctl.signal, onActivity: () => { ctl.poke(); request.onActivity?.(); } });
      } catch (err) {
        if (ctl.timedOut() && isAbortError(err)) throw new LocalModelTimeoutError(provider.name, LOCAL_MODEL_TIMEOUT_MS);
        throw err;
      } finally {
        ctl.cleanup();
      }
    },
    streamChat: (request) => guardStream(request),
    embed: (request) => guardOnce((signal) => provider.embed({ ...request, signal }), request.signal, LOCAL_MODEL_TIMEOUT_MS),
    listModels: (signal) => guardOnce((s) => provider.listModels(s), signal, LOCAL_SERVER_PROBE_TIMEOUT_MS),
    healthCheck: (signal) => guardOnce((s) => provider.healthCheck(s), signal, LOCAL_SERVER_PROBE_TIMEOUT_MS)
  };
}

/**
 * Wraps the existing Ollama transport (src/llm/ollama.ts) behind
 * LocalModelProvider, without changing its request/response shapes.
 */
export class OllamaModelProvider implements LocalModelProvider {
  readonly name: string;
  private readonly model: string;
  private readonly baseUrl: string | undefined;
  private readonly fetchImpl: typeof fetch | undefined;
  private readonly contextWindow: number | undefined;

  constructor(config: {
    model: string;
    baseUrl?: string;
    name?: string;
    fetchImpl?: typeof fetch;
    contextWindow?: number;
    /** Access token for a server that requires one (see apiKey.ts). */
    apiKey?: string;
  }) {
    if (config.baseUrl) assertLocalOnlyBaseUrl(config.baseUrl, config.name ?? "Ollama");
    this.model = config.model;
    this.baseUrl = config.baseUrl;
    this.fetchImpl = normalizeApiKey(config.apiKey) ? withApiKey(config.fetchImpl ?? localServerFetch(), config.apiKey) : config.fetchImpl;
    this.contextWindow = config.contextWindow;
    this.name = config.name ?? `ollama:${config.model}`;
  }

  chat(request: CompletionRequest): Promise<string> {
    return completeOllamaChat({
      model: this.model,
      messages: request.messages,
      ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
      ...(request.maxTokens !== undefined ? { maxTokens: request.maxTokens } : {}),
      ...(request.signal ? { signal: request.signal } : {}),
      ...(this.baseUrl ? { baseUrl: this.baseUrl } : {}),
      ...(this.fetchImpl ? { fetchImpl: this.fetchImpl } : {}),
      ...(this.contextWindow !== undefined ? { contextWindow: this.contextWindow } : {})
    });
  }

  streamChat(request: CompletionRequest): AsyncGenerator<StreamChunk> {
    const provider = new OllamaProvider({
      model: this.model,
      ...(this.baseUrl ? { baseUrl: this.baseUrl } : {}),
      ...(this.fetchImpl ? { fetchImpl: this.fetchImpl } : {}),
      ...(this.contextWindow !== undefined ? { contextWindow: this.contextWindow } : {})
    });
    return provider.streamCompletion(request);
  }

  listModels(signal?: AbortSignal): Promise<string[]> {
    return listOllamaModels({
      ...(this.baseUrl ? { baseUrl: this.baseUrl } : {}),
      ...(this.fetchImpl ? { fetchImpl: this.fetchImpl } : {}),
      ...(signal ? { signal } : {})
    });
  }

  async healthCheck(signal?: AbortSignal): Promise<boolean> {
    try {
      await this.listModels(signal);
      return true;
    } catch {
      return false;
    }
  }

  supportsEmbeddings(): boolean {
    return true;
  }

  async embed(request: EmbeddingRequest): Promise<number[][]> {
    const fetchImpl = this.fetchImpl ?? localServerFetch();
    const response = await fetchImpl(`${normalizeBaseUrl(this.baseUrl ?? DEFAULT_OLLAMA_BASE_URL)}/api/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: request.signal ?? null,
      body: JSON.stringify({ model: this.model, input: request.texts })
    });
    if (!response.ok) {
      throw new OllamaRequestError(response.status, response.statusText);
    }
    const payload: unknown = await response.json();
    const embeddings = (payload as { embeddings?: unknown })?.embeddings;
    if (!Array.isArray(embeddings)) {
      throw new Error("Ollama returned no embeddings.");
    }
    return embeddings as number[][];
  }
}

/** Models (by server address and name) that have shown they think before they answer; they get reasoning room up front. */
const knownThinkingModels = new Set<string>();

/**
 * One read from a response body. Anything that arrives counts as activity (a thinking model sends reasoning long before
 * its first word), and a read that fails because the connection was cut is named as that, not as a decoding problem.
 */
async function readChunk(reader: ReadableStreamDefaultReader<Uint8Array>, name: string, onActivity?: () => void): Promise<ReadableStreamReadResult<Uint8Array>> {
  try {
    const result = await reader.read();
    if (!result.done) onActivity?.();
    return result;
  } catch (error) {
    if (isAbortError(error)) throw error;
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`${name} cut the connection while it was still replying (${detail}). The reply is incomplete; nothing was changed. If this keeps happening, look at what the server itself logged for the request.`);
  }
}

/** For tests: forget which models were seen thinking. */
export function forgetThinkingModels(): void {
  knownThinkingModels.clear();
}

const CUT_OFF_WHILE_THINKING = "cut-off-while-thinking";

/** A reply stopped at the token limit; `thinking` says the model's own reasoning (or nothing at all) used the budget. */
class ReplyCutOffError extends Error {
  constructor(message: string, public readonly thinking: boolean) {
    super(message);
    this.name = "ReplyCutOffError";
  }
}

function hasText(value: unknown): boolean {
  return typeof value === "string" && value.length > 0;
}

/** True when an SSE line carries reasoning text in a field this app does not show (`reasoning_content` / `reasoning`). */
function peekReasoning(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:") || !trimmed.includes("reasoning")) return false;
  try {
    const delta = (JSON.parse(trimmed.slice(5).trim()) as { choices?: Array<{ delta?: { reasoning_content?: unknown; reasoning?: unknown } }> }).choices?.[0]?.delta;
    return hasText(delta?.reasoning_content) || hasText(delta?.reasoning);
  } catch { return false; }
}

interface OpenAiChatChunk {
  choices?: Array<{ delta?: { content?: unknown }; finish_reason?: unknown }>;
}

/**
 * Second adapter (LM Studio, llama.cpp-server, etc.): the OpenAI-compatible
 * REST contract they share, hit against a caller-supplied local baseUrl —
 * never a default, since these servers run on arbitrary local ports.
 */
export class OpenAICompatibleLocalProvider implements LocalModelProvider {
  readonly name: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(config: { model: string; baseUrl: string; name?: string; fetchImpl?: typeof fetch; apiKey?: string }) {
    assertLocalOnlyBaseUrl(config.baseUrl, config.name ?? "Local OpenAI-compatible server");
    this.model = config.model;
    this.baseUrl = config.baseUrl.replace(/\/$/, "");
    this.name = config.name ?? `local-openai:${config.model}`;
    this.fetchImpl = withApiKey(config.fetchImpl ?? localServerFetch(), config.apiKey);
  }

  private chatBody(messages: ChatMessage[], stream: boolean, temperature?: number, maxTokens?: number) {
    return JSON.stringify({
      model: this.model,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      stream,
      ...(temperature !== undefined ? { temperature } : {}),
      ...(maxTokens !== undefined ? { max_tokens: maxTokens } : {})
    });
  }

  private thinkingKey(): string {
    return `${this.baseUrl}|${this.model}`;
  }

  /** A model that has shown it thinks before it answers gets its reasoning room up front on every later request. */
  private budget(maxTokens: number | undefined): number | undefined {
    return maxTokens !== undefined && knownThinkingModels.has(this.thinkingKey()) ? maxTokens + REASONING_HEADROOM_TOKENS : maxTokens;
  }

  /**
   * Read as a stream and put together here, even though the caller waits for one whole reply: a server that is still
   * reading a long prompt sends nothing at all for a non-streamed request, and a tester's connection was dropped
   * ("error sending request") after ~16 s of that silence, while the streamed Draft on the same server ran for a
   * minute. A server that ignores `stream` and answers with one JSON document is still read the old way.
   *
   * A reply that ran out of tokens while the model was still thinking is retried ONCE with the reasoning room added
   * (and the model is remembered, so later requests get it up front). Nothing is shown to the author in between.
   */
  async chat(request: CompletionRequest): Promise<string> {
    try {
      return await this.chatOnce(request, this.budget(request.maxTokens));
    } catch (error) {
      if (!(error instanceof ReplyCutOffError) || !error.thinking || request.maxTokens === undefined) throw error;
      knownThinkingModels.add(this.thinkingKey());
      return this.chatOnce(request, request.maxTokens + REASONING_HEADROOM_TOKENS);
    }
  }

  private async chatOnce(request: CompletionRequest, maxTokens: number | undefined): Promise<string> {
    const response = await this.fetchImpl(`${this.baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: request.signal ?? null,
      body: this.chatBody(request.messages, true, request.temperature, maxTokens)
    });
    if (!response.ok) {
      throw new LocalProviderRequestError(this.name, response.status, response.statusText);
    }
    let content = "";
    let finishReason: unknown;
    let reasoningTokens: unknown;
    let sawReasoning = false;
    let reasoningChars = 0;
    let completionTokens: unknown;
    const readPayload = (payload: unknown) => {
      const choice = (payload as { choices?: Array<{ message?: { content?: unknown; reasoning_content?: unknown; reasoning?: unknown }; finish_reason?: unknown }> })?.choices?.[0];
      if (typeof choice?.message?.content === "string") content = choice.message.content;
      for (const text of [choice?.message?.reasoning_content, choice?.message?.reasoning]) {
        if (hasText(text)) { sawReasoning = true; reasoningChars += (text as string).length; }
      }
      if (choice?.finish_reason) finishReason = choice.finish_reason;
      const total = (payload as { usage?: { completion_tokens?: unknown } })?.usage?.completion_tokens;
      if (total !== undefined) completionTokens = total;
      const tokens = (payload as { usage?: { completion_tokens_details?: { reasoning_tokens?: unknown } } })?.usage?.completion_tokens_details?.reasoning_tokens;
      if (tokens !== undefined) reasoningTokens = tokens;
    };
    const readDelta = (line: string) => {
      const data = line.trim().startsWith("data:") ? line.trim().slice(5).trim() : "";
      if (!data || data === "[DONE]") return;
      let parsed: { choices?: Array<{ delta?: { content?: unknown; reasoning_content?: unknown; reasoning?: unknown }; finish_reason?: unknown }>; usage?: { completion_tokens_details?: { reasoning_tokens?: unknown } } };
      try { parsed = JSON.parse(data); } catch { return; }
      const choice = parsed.choices?.[0];
      if (typeof choice?.delta?.content === "string") content += choice.delta.content;
      for (const text of [choice?.delta?.reasoning_content, choice?.delta?.reasoning]) {
        if (hasText(text)) { sawReasoning = true; reasoningChars += (text as string).length; }
      }
      if (choice?.finish_reason) finishReason = choice.finish_reason;
      const total = (parsed.usage as { completion_tokens?: unknown } | undefined)?.completion_tokens;
      if (total !== undefined) completionTokens = total;
      if (parsed.usage?.completion_tokens_details?.reasoning_tokens !== undefined) reasoningTokens = parsed.usage.completion_tokens_details.reasoning_tokens;
    };
    if (!response.body) {
      readPayload(await response.json());
    } else {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let mode: "sse" | "json" | undefined;
      try {
        while (true) {
          const { done, value } = await readChunk(reader, this.name, request.onActivity);
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          if (!mode) {
            const first = buffer.trimStart()[0];
            if (first === undefined) continue;
            mode = first === "{" || first === "[" ? "json" : "sse";
          }
          if (mode === "sse") {
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
            for (const line of lines) readDelta(line);
          }
        }
        buffer += decoder.decode();
      } finally {
        reader.releaseLock();
      }
      if (mode === "json") readPayload(JSON.parse(buffer));
      else if (buffer.trim()) readDelta(buffer);
    }
    // Checked before the empty-reply case below: a reasoning model that burns
    // its budget on hidden "thinking" can finish with no visible content at
    // all, which used to surface as the far less useful "empty reply" — a
    // tester's LM Studio log showed this exact shape (1797 of a 1800-token
    // budget spent on reasoning, finish_reason not even "length").
    const reasoningAteTheBudget =
      typeof reasoningTokens === "number" && typeof maxTokens === "number" && reasoningTokens >= maxTokens * 0.9;
    if (finishReason === "length" || reasoningAteTheBudget) {
      const reasoningNote =
        typeof reasoningTokens === "number" && reasoningTokens > 0
          ? ` ${reasoningTokens} of those tokens went to the model's own hidden reasoning before it could start answering — if it has a "thinking"/reasoning toggle, try turning it off, or give it a larger reply budget.`
          : "";
      throw new ReplyCutOffError(
        `${this.name}'s reply was cut off at the ${maxTokens ?? "?"}-token limit (maxTokens) before it finished — the model needed more room than this request allowed, not a model failure.${reasoningNote}`,
        sawReasoning || (typeof reasoningTokens === "number" && reasoningTokens > 0) || !content.trim()
      );
    }
    if (!content.trim()) {
      const seen = [
        typeof finishReason === "string" ? `the server stopped with “${finishReason}”` : "the server did not say why it stopped",
        typeof completionTokens === "number" ? `${completionTokens} tokens were generated` : undefined,
        `${reasoningChars} characters of reasoning arrived, 0 characters of reply`
      ].filter(Boolean).join("; ");
      const hint = reasoningChars > 0
        ? " The model wrote only in its hidden reasoning. If the server has a setting for how it separates thinking from the answer, check it; otherwise try a larger reply budget or turn thinking down."
        : "";
      throw new Error(`${this.name} returned an empty reply (${seen}).${hint}`);
    }
    return content;
  }

  /**
   * A stream that ends at the token limit before a single word of the answer (the model spent it all thinking) is
   * started once more with the reasoning room added; nothing was shown, so nothing is lost. The model is remembered.
   */
  async *streamChat(request: CompletionRequest): AsyncGenerator<StreamChunk> {
    const first = this.streamOnce(request, this.budget(request.maxTokens));
    let cutOff = false;
    for await (const chunk of first) {
      if (chunk.type === "error" && chunk.message === CUT_OFF_WHILE_THINKING) {
        if (request.maxTokens === undefined) { yield { type: "error", message: this.cutOffWhileThinking(undefined) }; return; }
        cutOff = true;
        break;
      }
      yield chunk;
    }
    if (!cutOff) return;
    knownThinkingModels.add(this.thinkingKey());
    for await (const chunk of this.streamOnce(request, request.maxTokens! + REASONING_HEADROOM_TOKENS)) {
      yield chunk.type === "error" && chunk.message === CUT_OFF_WHILE_THINKING ? { type: "error", message: this.cutOffWhileThinking(request.maxTokens! + REASONING_HEADROOM_TOKENS) } : chunk;
    }
  }

  private cutOffWhileThinking(limit: number | undefined): string {
    return `${this.name}'s reply reached the ${limit ?? "?"}-token limit while the model was still thinking, so it never got to answer. Give it a larger reply budget, or turn its thinking down or off if it has such a setting.`;
  }

  private async *streamOnce(request: CompletionRequest, maxTokens: number | undefined): AsyncGenerator<StreamChunk> {
    const response = await this.fetchImpl(`${this.baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: request.signal ?? null,
      body: this.chatBody(request.messages, true, request.temperature, maxTokens)
    });
    if (!response.ok) {
      throw new LocalProviderRequestError(this.name, response.status, response.statusText);
    }
    if (!response.body) {
      throw new Error(`${this.name} response had no readable body.`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let receivedText = false;
    try {
      while (true) {
        const { done, value } = await readChunk(reader, this.name, request.onActivity);
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (peekReasoning(line)) knownThinkingModels.add(this.thinkingKey());
          const result = this.parseSseLine(line);
          if (!result) continue;
          if (result.type === "text_delta") receivedText = true;
          if (result.type === "done" && !receivedText) {
            yield result.finishReason === "length"
              ? { type: "error", message: CUT_OFF_WHILE_THINKING }
              : this.emptyStreamError();
            return;
          }
          yield result;
          if (result.type === "done" || result.type === "error") return;
        }
      }
      if (!receivedText) yield this.emptyStreamError();
    } finally {
      reader.releaseLock();
    }
  }

  /**
   * The server closed the connection having streamed `finish_reason` (or
   * nothing at all) without ever sending `delta.content` — the exact
   * symptom a reasoning/thinking model produces when it streams its answer
   * as `delta.reasoning_content` (or another field this app doesn't read)
   * instead of `delta.content`: the server's own token counter shows real
   * output, but every chunk here parses to nothing. Previously this ended
   * the generator silently, so Draft/Recast/etc. quietly kept whatever
   * prose was already there with no error at all — indistinguishable from
   * "nothing changed" until a tester noticed the model clearly ran (their
   * own server logged ~900 output tokens) but the editor stayed untouched.
   * Mirrors the same guard `chat()` already has for a non-streaming empty
   * reply, so both paths fail loudly instead of one of them failing silently.
   */
  private emptyStreamError(): StreamChunk {
    return {
      type: "error",
      message: `${this.name} finished without sending any reply text. If this is a reasoning/thinking model, check whether it streams its answer as reasoning content rather than the final reply — kaampi Write only reads the final reply.`
    };
  }

  private parseSseLine(line: string): StreamChunk | undefined {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return undefined;
    const data = trimmed.slice("data:".length).trim();
    if (!data) return undefined;
    if (data === "[DONE]") return { type: "done", finishReason: "stop" };
    let parsed: OpenAiChatChunk;
    try {
      parsed = JSON.parse(data) as OpenAiChatChunk;
    } catch {
      return { type: "error", message: `Unparseable SSE line from ${this.name}: ${data}` };
    }
    const choice = parsed.choices?.[0];
    const text = choice?.delta?.content;
    if (typeof text === "string" && text.length > 0) return { type: "text_delta", text };
    if (choice?.finish_reason === "length") return { type: "done", finishReason: "length" };
    if (choice?.finish_reason === "stop") return { type: "done", finishReason: "stop" };
    return undefined;
  }

  async listModels(signal?: AbortSignal): Promise<string[]> {
    const response = await this.fetchImpl(`${this.baseUrl}/v1/models`, { method: "GET", signal: signal ?? null });
    if (!response.ok) {
      throw new LocalProviderRequestError(this.name, response.status, response.statusText);
    }
    const payload: unknown = await response.json();
    const data = (payload as { data?: unknown })?.data;
    if (!Array.isArray(data)) return [];
    return data
      .map((entry) => (entry && typeof entry === "object" && "id" in entry ? (entry as { id: unknown }).id : undefined))
      .filter((id): id is string => typeof id === "string" && id.length > 0);
  }

  async healthCheck(signal?: AbortSignal): Promise<boolean> {
    try {
      await this.listModels(signal);
      return true;
    } catch {
      return false;
    }
  }

  supportsEmbeddings(): boolean {
    return true;
  }

  async embed(request: EmbeddingRequest): Promise<number[][]> {
    const response = await this.fetchImpl(`${this.baseUrl}/v1/embeddings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: request.signal ?? null,
      body: JSON.stringify({ model: this.model, input: request.texts })
    });
    if (!response.ok) {
      throw new LocalProviderRequestError(this.name, response.status, response.statusText);
    }
    const payload: unknown = await response.json();
    const data = (payload as { data?: unknown })?.data;
    if (!Array.isArray(data)) {
      throw new Error(`${this.name} returned no embeddings.`);
    }
    return data.map((entry) => {
      const embedding = (entry && typeof entry === "object" ? (entry as { embedding?: unknown }).embedding : undefined);
      if (!Array.isArray(embedding)) {
        throw new Error(`${this.name} returned a malformed embedding.`);
      }
      return embedding as number[];
    });
  }
}
