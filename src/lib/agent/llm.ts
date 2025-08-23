type CallArgs = {
  model?: string;
  system: string;
  user: string;
  expectJson?: boolean;
};

export async function callLLM({ model, system, user, expectJson }: CallArgs): Promise<string> {
  const provider = (process.env.LLM_PROVIDER || "openai").toLowerCase();
  const mdl = model || process.env.LLM_MODEL || "gpt-4o-mini";

  if (provider.startsWith("gemini")) {
    const apiKey = process.env.GOOGLE_API_KEY;
    if (!apiKey) throw new Error("Missing GOOGLE_API_KEY");
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mdl)}:generateContent?key=${apiKey}`;
    const body: any = {
      contents: [
        { role: "user", parts: [{ text: user }] },
      ],
      systemInstruction: { parts: [{ text: system }] },
      generationConfig: expectJson ? { responseMimeType: "application/json" } : undefined,
    };
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(await r.text());
    const json = await r.json();
    const text: string = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    return text;
  }

  // Default: OpenAI-compatible
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("Missing OPENAI_API_KEY");
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: mdl,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature: 0.2,
      response_format: expectJson ? { type: "json_object" } : undefined,
    }),
  });
  if (!r.ok) throw new Error(await r.text());
  const json = await r.json();
  return json?.choices?.[0]?.message?.content || "";
}


