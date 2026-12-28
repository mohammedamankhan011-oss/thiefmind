/** The database: Upstash Redis over HTTPS. Without the two variables, only "Find my phone" is off. Nothing is logged. */
export function createStore({ url, token, fetch: send = fetch, timeoutMs = 4000 }) {
  async function call(path, commands) {
    const response = await send(url.replace(/\/$/, "") + path, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const answers = await response.json();
    if (!response.ok || !Array.isArray(answers) || answers.length !== commands.length || answers.some((a) => a.error)) throw new Error("store");
    return answers.map((a) => a.result);
  }
  return {
    /** All commands run together, and nothing from another request comes in between. */
    together: (...commands) => call("/multi-exec", commands),
    /** Cheaper. For reading, or when the order does not matter. */
    run: (...commands) => call("/pipeline", commands),
  };
}
export const storeFromEnv = () => {
  const url = process.env.KV_REST_API_URL?.trim(), token = process.env.KV_REST_API_TOKEN?.trim();
  return url && token ? createStore({ url, token }) : null;
};
