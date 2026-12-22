// Edge function: categorize
// Receives:  { "description": "Shawarma lunch" }
// Returns:   { "category": "Food" }
// One of: Food, Transport, Bills, Entertainment, Health, Shopping, Other
//
// The OpenRouter key is read from the Supabase secret OPENROUTER_API_KEY.
// It is never written in this file and never sent to the browser.

const CATEGORIES = ["Food", "Transport", "Bills", "Entertainment", "Health", "Shopping", "Other"];

// Free models. If the first one is busy, OpenRouter tries the next.
const MODELS = ["google/gemma-4-31b-it:free", "z-ai/glm-5.3:free", "nvidia/nemotron-3.5-lightning:free"];

const INSTRUCTION =
  "You sort personal expenses into categories. " +
  "Reply with exactly one word from this list and nothing else: " +
  CATEGORIES.join(", ") + ". " +
  "The description may be in English or Arabic. If you are not sure, reply Other.";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST" }, 405);

  const key = Deno.env.get("OPENROUTER_API_KEY");
  if (!key) return reply({ error: "The OPENROUTER_API_KEY secret is not set in Supabase" }, 500);

  let description = "";
  try {
    description = String((await req.json()).description ?? "").trim().slice(0, 200);
  } catch {
    return reply({ error: "Send JSON like {\"description\": \"...\"}" }, 400);
  }
  if (!description) return reply({ error: "description is empty" }, 400);

  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        models: MODELS,
        messages: [
          { role: "system", content: INSTRUCTION },
          { role: "user", content: description },
        ],
        temperature: 0,
        max_tokens: 10,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return reply({ error: `OpenRouter answered ${res.status}` }, 502);

    const data = await res.json();
    const text: string = data?.choices?.[0]?.message?.content ?? "";
    // Find the first category word in the answer; anything else becomes "Other".
    const category = CATEGORIES.find((c) => new RegExp(`\\b${c}\\b`, "i").test(text)) ?? "Other";
    return reply({ category, model: data?.model });
  } catch (err) {
    return reply({ error: `Could not reach OpenRouter: ${(err as Error).message}` }, 502);
  }
});
