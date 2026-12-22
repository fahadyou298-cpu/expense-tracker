// Vercel runs this before publishing the site.
// It copies index.html into dist/ and writes dist/config.js from the
// Vercel Environment Variables SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.
// (These two are safe in the browser. The OpenRouter key is NOT here:
// it lives only in Supabase Secrets.)
import { mkdirSync, copyFileSync, writeFileSync } from "node:fs";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) {
  console.error("Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY in Vercel → Settings → Environment Variables");
  process.exit(1);
}

mkdirSync("dist", { recursive: true });
copyFileSync("index.html", "dist/index.html");
writeFileSync("dist/config.js", `window.APP_CONFIG = ${JSON.stringify({ supabaseUrl: url, supabaseKey: key })};\n`);
console.log("Built dist/ with config.js");
