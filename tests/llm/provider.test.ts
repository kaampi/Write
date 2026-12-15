import { afterEach, describe, expect, it } from "vitest";
import {
  assertLocalOnlyBaseUrl,
  LocalProviderConfigError,
  OllamaModelProvider,
  OpenAICompatibleLocalProvider,
  forgetThinkingModels
} from "@llm/provider";

afterEach(() => forgetThinkingModels());

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

function streamResponse(lines: string[]): Response {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder();
      for (const line of lines) controller.enqueue(encoder.encode(line));
      controller.close();
    }
  });
  return new Response(stream, { status: 200 });
}

async function collect<T>(gen: AsyncGenerator<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const item of gen) out.push(item);
  return out;
}

describe("assertLocalOnlyBaseUrl", () => {
  it("allows localhost and LAN-style hosts", () => {
    expect(() => assertLocalOnlyBaseUrl("http://localhost:11434", "Ollama")).not.toThrow();
    expect(() => assertLocalOnlyBaseUrl("http://192.168.1.20:1234", "LM Studio")).not.toThrow();
  });

  it("rejects known cloud API hosts", () => {
    expect(() => assertLocalOnlyBaseUrl("https://api.openai.com/v1", "x")).toThrow(LocalProviderConfigError);
    expect(() => assertLocalOnlyBaseUrl("https://api.anthropic.com", "x")).toThrow(LocalProviderConfigError);
    expect(() => assertLocalOnlyBaseUrl("https://generativelanguage.googleapis.com", "x")).toThrow(
      LocalProviderConfigError
    );
  });

  it("rejects an unparseable URL", () => {
    expect(() => assertLocalOnlyBaseUrl("not-a-url", "x")).toThrow(LocalProviderConfigError);
  });
});

describe("OllamaModelProvider", () => {
  it("refuses to construct against a cloud host", () => {
    expect(
      () => new OllamaModelProvider({ model: "m", baseUrl: "https://api.openai.com/v1" })
    ).toThrow(LocalProviderConfigError);
  });

  it("chat() delegates to Ollama's non-streaming endpoint", async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const provider = new OllamaModelProvider({
      model: "stheno-custom:latest",
      fetchImpl: async (_url, init) => {
        capturedBody = JSON.parse(String(init?.body));
        return jsonResponse({ message: { content: "hello there" } });
      }
    });
    const reply = await provider.chat({ messages: [{ role: "user", content: "hi" }], temperature: 0.5 });
    expect(reply).toBe("hello there");
    expect(capturedBody?.model).toBe("stheno-custom:latest");
    expect(capturedBody?.stream).toBe(false);
  });

  it("chat() throws instead of silently returning a reply cut off at the token limit", async () => {
    const provider = new OllamaModelProvider({
      model: "m",
      fetchImpl: async () => jsonResponse({ message: { content: "the rewritten chapter opens" }, done_reason: "length" })
    });
    await expect(provider.chat({ messages: [{ role: "user", content: "hi" }], maxTokens: 1800 })).rejects.toThrow(/cut off/i);
  });

  it("chat() also catches a truncated reply via eval_count when the server omits done_reason", async () => {
    const provider = new OllamaModelProvider({
      model: "m",
      fetchImpl: async () => jsonResponse({ message: { content: "the rewritten chapter opens" }, eval_count: 1800 })
    });
    await expect(provider.chat({ messages: [{ role: "user", content: "hi" }], maxTokens: 1800 })).rejects.toThrow(/cut off/i);
  });

  it("chat() reports the cut-off, not a generic empty reply, when a reasoning model leaves content empty", async () => {
    // A tester's report: a reasoning model spent its whole budget on hidden
    // "thinking" and finished with no visible content at all — the cutoff
    // message is far more useful here than "Ollama returned an empty reply."
    const provider = new OllamaModelProvider({
      model: "m",
      fetchImpl: async () => jsonResponse({ message: { content: "" }, done_reason: "length", eval_count: 1800 })
    });
    await expect(provider.chat({ messages: [{ role: "user", content: "hi" }], maxTokens: 1800 })).rejects.toThrow(/cut off/i);
  });

  it("chat() sends contextWindow through as num_ctx", async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const provider = new OllamaModelProvider({
      model: "m",
      contextWindow: 16384,
      fetchImpl: async (_url, init) => {
        capturedBody = JSON.parse(String(init?.body));
        return jsonResponse({ message: { content: "hi" } });
      }
    });
    await provider.chat({ messages: [{ role: "user", content: "hi" }] });
    expect((capturedBody?.options as Record<string, unknown>)?.num_ctx).toBe(16384);
  });

  it("omits num_ctx entirely when no contextWindow is configured", async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const provider = new OllamaModelProvider({
      model: "m",
      fetchImpl: async (_url, init) => {
        capturedBody = JSON.parse(String(init?.body));
        return jsonResponse({ message: { content: "hi" } });
      }
    });
    await provider.chat({ messages: [{ role: "user", content: "hi" }] });
    expect((capturedBody?.options as Record<string, unknown>)?.num_ctx).toBeUndefined();
  });

  it("streamChat() also sends contextWindow through as num_ctx", async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const provider = new OllamaModelProvider({
      model: "m",
      contextWindow: 32768,
      fetchImpl: async (_url, init) => {
        capturedBody = JSON.parse(String(init?.body));
        return streamResponse([`${JSON.stringify({ done: true, done_reason: "stop" })}\n`]);
      }
    });
    await collect(provider.streamChat({ messages: [{ role: "user", content: "hi" }] }));
    expect((capturedBody?.options as Record<string, unknown>)?.num_ctx).toBe(32768);
  });

  it("streamChat() yields text deltas from Ollama's NDJSON stream", async () => {
    const provider = new OllamaModelProvider({
      model: "m",
      fetchImpl: async () =>
        streamResponse([
          `${JSON.stringify({ message: { role: "assistant", content: "a" } })}\n`,
          `${JSON.stringify({ message: { role: "assistant", content: "b" } })}\n`,
          `${JSON.stringify({ done: true, done_reason: "stop" })}\n`
        ])
    });
    const chunks = await collect(provider.streamChat({ messages: [{ role: "user", content: "hi" }] }));
    expect(chunks).toEqual([
      { type: "text_delta", text: "a" },
      { type: "text_delta", text: "b" },
      { type: "done", finishReason: "stop" }
    ]);
  });

  it("streamChat() errors instead of finishing silently when the stream never carries any reply text", async () => {
    // Regression: a reasoning/thinking model can stream its whole answer under a
    // field this app doesn't read (its own server may show real output tokens)
    // while every parsed line here is content-less — previously the generator
    // just ended, so Draft/Recast quietly kept the chapter unchanged with no
    // error at all. Covers both ways the stream can end emptyhanded: an
    // explicit `done` line, and the body just closing with no `done` at all.
    const doneOnly = new OllamaModelProvider({
      model: "m",
      fetchImpl: async () => streamResponse([`${JSON.stringify({ done: true, done_reason: "stop" })}\n`])
    });
    expect(await collect(doneOnly.streamChat({ messages: [{ role: "user", content: "hi" }] }))).toEqual([
      { type: "error", message: expect.stringContaining("Ollama finished without sending any reply text") }
    ]);

    const closesWithoutDone = new OllamaModelProvider({
      model: "m",
      fetchImpl: async () => streamResponse([])
    });
    expect(await collect(closesWithoutDone.streamChat({ messages: [{ role: "user", content: "hi" }] }))).toEqual([
      { type: "error", message: expect.stringContaining("Ollama finished without sending any reply text") }
    ]);
  });

  it("listModels() and healthCheck() reflect the Ollama /api/tags response", async () => {
    const provider = new OllamaModelProvider({
      model: "m",
      fetchImpl: async () => jsonResponse({ models: [{ name: "stheno-custom:latest" }, { name: "qwen2.5-coder:7b" }] })
    });
    expect(await provider.listModels()).toEqual(["qwen2.5-coder:7b", "stheno-custom:latest"]);
    expect(await provider.healthCheck()).toBe(true);
  });

  it("healthCheck() is false when the endpoint is unreachable", async () => {
    const provider = new OllamaModelProvider({
      model: "m",
      fetchImpl: async () => jsonResponse({}, 500)
    });
    expect(await provider.healthCheck()).toBe(false);
  });

  it("embed() posts to /api/embed and returns the embedding vectors", async () => {
    let capturedUrl = "";
    const provider = new OllamaModelProvider({
      model: "nomic-embed-text",
      fetchImpl: async (url) => {
        capturedUrl = String(url);
        return jsonResponse({ embeddings: [[0.1, 0.2], [0.3, 0.4]] });
      }
    });
    const vectors = await provider.embed({ texts: ["a", "b"] });
    expect(vectors).toEqual([[0.1, 0.2], [0.3, 0.4]]);
    expect(capturedUrl).toContain("/api/embed");
  });

  it("supportsEmbeddings() is true", () => {
    expect(new OllamaModelProvider({ model: "m" }).supportsEmbeddings()).toBe(true);
  });
});

describe("OpenAICompatibleLocalProvider", () => {
  it("refuses to construct against a cloud host", () => {
    expect(
      () => new OpenAICompatibleLocalProvider({ model: "m", baseUrl: "https://api.mistral.ai" })
    ).toThrow(LocalProviderConfigError);
  });

  it("chat() posts to /v1/chat/completions and reads choices[0].message.content", async () => {
    let capturedUrl = "";
    let capturedBody: Record<string, unknown> | undefined;
    const provider = new OpenAICompatibleLocalProvider({
      model: "local-model",
      baseUrl: "http://localhost:1234",
      fetchImpl: async (url, init) => {
        capturedUrl = String(url);
        capturedBody = JSON.parse(String(init?.body));
        return jsonResponse({ choices: [{ message: { content: "hi from LM Studio" } }] });
      }
    });
    const reply = await provider.chat({ messages: [{ role: "user", content: "hi" }], maxTokens: 100 });
    expect(reply).toBe("hi from LM Studio");
    expect(capturedUrl).toBe("http://localhost:1234/v1/chat/completions");
    expect(capturedBody?.stream).toBe(true);
    expect(capturedBody?.max_tokens).toBe(100);
  });

  it("chat() throws instead of silently returning a reply cut off at the token limit", async () => {
    const provider = new OpenAICompatibleLocalProvider({
      model: "local-model",
      baseUrl: "http://localhost:1234",
      fetchImpl: async () =>
        jsonResponse({ choices: [{ message: { content: "the rewritten chapter opens" }, finish_reason: "length" }] })
    });
    await expect(provider.chat({ messages: [{ role: "user", content: "hi" }], maxTokens: 1800 })).rejects.toThrow(/cut off/i);
  });

  it("chat() reports the cut-off, not a generic empty reply, when a reasoning model leaves content empty", async () => {
    // The tester's own LM Studio report, verbatim: completion_tokens: 1800,
    // reasoning_tokens: 1797, finish_reason not even "length" — the model
    // spent nearly its whole budget on hidden reasoning and the API never
    // flagged it as truncated, so the fix has to notice this shape too.
    const provider = new OpenAICompatibleLocalProvider({
      model: "local-model",
      baseUrl: "http://localhost:1234",
      // The retry with reasoning room added is spent the same way (reasoning always takes ~all of the budget it is given).
      fetchImpl: async (_url, init) => {
        const max = (JSON.parse(String(init?.body)) as { max_tokens: number }).max_tokens;
        return jsonResponse({
          choices: [{ message: { content: "" } }],
          usage: { completion_tokens: max, completion_tokens_details: { reasoning_tokens: max - 3 } }
        });
      }
    });
    const error = await provider
      .chat({ messages: [{ role: "user", content: "hi" }], maxTokens: 1800 })
      .catch((e: unknown) => e as Error);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/cut off/i);
    expect((error as Error).message).toContain("3797");
  });

  const sse = (...chunks: unknown[]) => [...chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`), "data: [DONE]\n\n"];
  const ask = { messages: [{ role: "user" as const, content: "hi" }], maxTokens: 900 };
  const thinkingOnly = () => sse({ choices: [{ delta: { reasoning_content: "hmm" } }] }, { choices: [{ delta: {}, finish_reason: "length" }] });

  it("chat() asks for a stream and puts the reply together from the deltas", async () => {
    const provider = new OpenAICompatibleLocalProvider({
      model: "m", baseUrl: "http://localhost:8080",
      fetchImpl: async () => streamResponse(sse({ choices: [{ delta: { reasoning_content: "thinking…" } }] }, { choices: [{ delta: { content: "foo" } }] }, { choices: [{ delta: { content: "bar" }, finish_reason: "stop" }] }))
    });
    expect(await provider.chat(ask)).toBe("foobar");
  });

  it("chat() still reads a server that ignores stream and answers with one JSON document", async () => {
    const provider = new OpenAICompatibleLocalProvider({
      model: "m", baseUrl: "http://localhost:8080",
      fetchImpl: async () => new Response(JSON.stringify({ choices: [{ message: { content: "one piece" }, finish_reason: "stop" }] }), { status: 200 })
    });
    expect(await provider.chat(ask)).toBe("one piece");
  });

  it("chat() retries once with reasoning room when the model spent the whole budget thinking, and remembers it", async () => {
    const budgets: unknown[] = [];
    const provider = new OpenAICompatibleLocalProvider({
      model: "m", baseUrl: "http://localhost:8080",
      fetchImpl: async (_url, init) => {
        const max = (JSON.parse(String(init?.body)) as { max_tokens: number }).max_tokens;
        budgets.push(max);
        return streamResponse(max <= 900 ? thinkingOnly() : sse({ choices: [{ delta: { content: "the answer" }, finish_reason: "stop" }] }));
      }
    });
    expect(await provider.chat(ask)).toBe("the answer");
    expect(budgets).toEqual([900, 2900]);
    expect(await provider.chat(ask)).toBe("the answer");
    expect(budgets).toEqual([900, 2900, 2900]); // later requests get the room up front
  });

  it("chat() gives up with the cut-off message when even the larger budget is spent thinking", async () => {
    const provider = new OpenAICompatibleLocalProvider({ model: "m", baseUrl: "http://localhost:8080", fetchImpl: async () => streamResponse(thinkingOnly()) });
    await expect(provider.chat(ask)).rejects.toThrow(/cut off at the 2900-token limit/);
  });

  it("streamChat() retries once, silently, when the first stream ends at the limit with no answer", async () => {
    const budgets: number[] = [];
    const provider = new OpenAICompatibleLocalProvider({
      model: "m", baseUrl: "http://localhost:8080",
      fetchImpl: async (_url, init) => {
        const max = (JSON.parse(String(init?.body)) as { max_tokens: number }).max_tokens;
        budgets.push(max);
        return streamResponse(max <= 900 ? thinkingOnly() : sse({ choices: [{ delta: { content: "Hello" } }] }, { choices: [{ delta: {}, finish_reason: "stop" }] }));
      }
    });
    const chunks = await collect(provider.streamChat(ask));
    expect(chunks.filter((c) => c.type === "text_delta")).toEqual([{ type: "text_delta", text: "Hello" }]);
    expect(chunks.some((c) => c.type === "error")).toBe(false);
    expect(budgets).toEqual([900, 2900]);
  });

  it("streamChat() says the model ran out of tokens while thinking, not that the reply had no text, when it still fails", async () => {
    const provider = new OpenAICompatibleLocalProvider({ model: "m", baseUrl: "http://localhost:8080", fetchImpl: async () => streamResponse(thinkingOnly()) });
    const chunks = await collect(provider.streamChat(ask));
    expect(chunks).toEqual([{ type: "error", message: expect.stringMatching(/2900-token limit while the model was still thinking/) }]);
  });

  it("chat() reports what the server did when the reply is empty: why it stopped, tokens, reasoning received", async () => {
    const provider = new OpenAICompatibleLocalProvider({
      model: "m", baseUrl: "http://localhost:8080",
      fetchImpl: async () => streamResponse(sse({ choices: [{ delta: { reasoning_content: "thinking it over" } }] }, { choices: [{ delta: {}, finish_reason: "stop" }], usage: { completion_tokens: 1007 } }))
    });
    const error = await provider.chat(ask).catch((e: unknown) => e as Error);
    expect((error as Error).message).toMatch(/returned an empty reply/);
    expect((error as Error).message).toContain("“stop”");
    expect((error as Error).message).toContain("1007 tokens");
    expect((error as Error).message).toContain("16 characters of reasoning arrived, 0 characters of reply");
    expect((error as Error).message).toMatch(/only in its hidden reasoning/);
  });

  it("chat() calls onActivity for everything the server sends, reasoning included", async () => {
    let seen = 0;
    const provider = new OpenAICompatibleLocalProvider({
      model: "m", baseUrl: "http://localhost:8080",
      fetchImpl: async () => streamResponse(sse({ choices: [{ delta: { reasoning_content: "a" } }] }, { choices: [{ delta: { content: "ok" }, finish_reason: "stop" }] }))
    });
    await provider.chat({ ...ask, onActivity: () => { seen += 1; } });
    expect(seen).toBeGreaterThan(0);
  });

  it("a connection cut while the reply streams is named as that, with the server's own wording kept", async () => {
    const cutStream = () => new Response(new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: "par" } }] })}\n\n`)); },
      pull(controller) { controller.error(new Error("error decoding response body")); }
    }), { status: 200 });
    const provider = new OpenAICompatibleLocalProvider({ model: "m", baseUrl: "http://localhost:8080", fetchImpl: async () => cutStream() });
    const error = await collect(provider.streamChat(ask)).catch((e: unknown) => e as Error);
    expect((error as Error).message).toMatch(/cut the connection while it was still replying \(error decoding response body\)/);
    const chatError = await provider.chat(ask).catch((e: unknown) => e as Error);
    expect((chatError as Error).message).toMatch(/cut the connection/);
  });

  it("streamChat() parses OpenAI-style SSE deltas and stops at [DONE]", async () => {
    const provider = new OpenAICompatibleLocalProvider({
      model: "m",
      baseUrl: "http://localhost:8080",
      fetchImpl: async () =>
        streamResponse([
          `data: ${JSON.stringify({ choices: [{ delta: { content: "foo" } }] })}\n\n`,
          `data: ${JSON.stringify({ choices: [{ delta: { content: "bar" } }] })}\n\n`,
          `data: [DONE]\n\n`
        ])
    });
    const chunks = await collect(provider.streamChat({ messages: [{ role: "user", content: "hi" }] }));
    expect(chunks).toEqual([
      { type: "text_delta", text: "foo" },
      { type: "text_delta", text: "bar" },
      { type: "done", finishReason: "stop" }
    ]);
  });

  it("streamChat() errors instead of finishing silently when the stream never carries any reply text", async () => {
    // Same regression as OllamaModelProvider above — the concrete report that
    // prompted both guards: a reasoning model's server showed ~900 real output
    // tokens, but the only field this app reads (`delta.content`) never
    // appeared, so Draft used to just sit there with no error at all.
    const reasoningOnly = new OpenAICompatibleLocalProvider({
      model: "m",
      baseUrl: "http://localhost:8080",
      fetchImpl: async () =>
        streamResponse([
          `data: ${JSON.stringify({ choices: [{ delta: { reasoning_content: "thinking it over..." } }] })}\n\n`,
          `data: [DONE]\n\n`
        ])
    });
    expect(await collect(reasoningOnly.streamChat({ messages: [{ role: "user", content: "hi" }] }))).toEqual([
      { type: "error", message: expect.stringContaining("finished without sending any reply text") }
    ]);

    const closesWithoutDone = new OpenAICompatibleLocalProvider({
      model: "m",
      baseUrl: "http://localhost:8080",
      fetchImpl: async () => streamResponse([])
    });
    expect(await collect(closesWithoutDone.streamChat({ messages: [{ role: "user", content: "hi" }] }))).toEqual([
      { type: "error", message: expect.stringContaining("finished without sending any reply text") }
    ]);
  });

  it("listModels() reads data[].id from /v1/models", async () => {
    const provider = new OpenAICompatibleLocalProvider({
      model: "m",
      baseUrl: "http://localhost:8080",
      fetchImpl: async () => jsonResponse({ data: [{ id: "llama-3-8b" }, { id: "phi-4" }] })
    });
    expect(await provider.listModels()).toEqual(["llama-3-8b", "phi-4"]);
  });

  it("embed() posts to /v1/embeddings and returns data[].embedding", async () => {
    const provider = new OpenAICompatibleLocalProvider({
      model: "m",
      baseUrl: "http://localhost:8080",
      fetchImpl: async () => jsonResponse({ data: [{ embedding: [1, 2, 3] }] })
    });
    expect(await provider.embed({ texts: ["a"] })).toEqual([[1, 2, 3]]);
  });

  it("healthCheck() is false when the server refuses the connection", async () => {
    const provider = new OpenAICompatibleLocalProvider({
      model: "m",
      baseUrl: "http://localhost:8080",
      fetchImpl: async () => {
        throw new Error("ECONNREFUSED");
      }
    });
    expect(await provider.healthCheck()).toBe(false);
  });
});
