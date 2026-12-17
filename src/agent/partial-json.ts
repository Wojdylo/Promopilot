/**
 * Odczytuje niedokończony JSON, żeby pokazywać treść posta już w trakcie pisania.
 * Domyka otwarte cudzysłowy i nawiasy; gdy to nie wystarcza, cofa się do ostatniego przecinka.
 */
export function parsePartialJson(text: string): unknown {
  const start = text.indexOf("{");
  if (start < 0) return null;
  let candidate = text.slice(start);

  for (let tries = 0; tries < 5 && candidate; tries++) {
    try {
      return JSON.parse(close(candidate));
    } catch {
      const cut = candidate.lastIndexOf(",");
      candidate = cut > 0 ? candidate.slice(0, cut) : "";
    }
  }
  return null;
}

function close(text: string): string {
  const closers: string[] = [];
  let inString = false;
  let escaped = false;
  for (const char of text) {
    if (escaped) escaped = false;
    else if (char === "\\" && inString) escaped = true;
    else if (char === '"') inString = !inString;
    else if (!inString && char === "{") closers.push("}");
    else if (!inString && char === "[") closers.push("]");
    else if (!inString && (char === "}" || char === "]")) closers.pop();
  }
  const body = inString ? (escaped ? text.slice(0, -1) : text).replace(/\\u[\da-f]{0,3}$/i, "") + '"' : text;
  return body.replace(/,\s*$/, "") + closers.reverse().join("");
}
