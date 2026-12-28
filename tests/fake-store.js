/** Behaves like Upstash Redis over HTTPS, for the few commands we use. clock() is in milliseconds. */
export function fakeUpstash(clock = Date.now) {
  const data = new Map(), sent = [];
  const fake = { data, sent, down: false, commands: 0, slow: 0 };
  const alive = (key) => { const e = data.get(key); if (e?.until <= clock()) { data.delete(key); return; } return e; };
  const typed = (key, type) => { const e = alive(key); if (e && e.type !== type) throw Error("WRONGTYPE Operation against a key holding the wrong kind of value"); return e; };
  const hash = (key) => { let e = typed(key, "hash"); if (!e) data.set(key, (e = { type: "hash", value: new Map() })); return e.value; };
  const whole = (v) => { if (!/^-?\d+$/.test(v)) throw Error("ERR value is not an integer or out of range"); return Number(v); };
  const add = (key, by) => { let e = typed(key, "string"); if (!e) data.set(key, (e = { type: "string", value: "0" })); e.value = String(whole(e.value) + by); return Number(e.value); };
  const needs = (args, test) => { if (!test) throw Error("ERR wrong number of arguments"); };
  const commands = {
    GET: (k) => typed(k, "string")?.value ?? null,
    SET(k, v, ...options) {
      let nx = false, until;
      for (let i = 0; i < options.length; i++) { if (options[i] === "NX") nx = true; else if (options[i] === "EX") { const n = whole(options[++i]); if (n <= 0) throw Error("ERR invalid expire time"); until = clock() + n * 1000; } else throw Error("ERR syntax error"); }
      if (nx && alive(k)) return null;
      data.set(k, { type: "string", value: v, until }); return "OK";
    },
    INCR: (k) => add(k, 1), DECR: (k) => add(k, -1),
    DEL: (...keys) => { needs(keys, keys.length); return keys.filter((k) => alive(k) && data.delete(k)).length; },
    EXPIRE: (k, s) => { const e = alive(k); if (!e) return 0; e.until = clock() + whole(s) * 1000; return 1; },
    TTL: (k) => { const e = alive(k); return !e ? -2 : e.until === undefined ? -1 : Math.round((e.until - clock()) / 1000); },
    HGETALL: (k) => [...(typed(k, "hash")?.value ?? [])].flat(),
    HSET: (k, ...f) => { needs(f, f.length && f.length % 2 === 0); const h = hash(k), before = h.size; for (let i = 0; i < f.length; i += 2) h.set(f[i], f[i + 1]); return h.size - before; },
    HDEL: (k, ...f) => { needs(f, f.length); const h = typed(k, "hash")?.value; if (!h) return 0; const n = f.filter((x) => h.delete(x)).length; if (!h.size) data.delete(k); return n; },
    HEXISTS: (k, f) => (typed(k, "hash")?.value.has(f) ? 1 : 0),
  };
  const one = (command) => {
    fake.commands++;
    try {
      if (!command.every((part) => typeof part === "string")) throw Error("ERR use text only, so the test is strict");
      if (!commands[command[0]]) throw Error(`ERR unknown command ${command[0]}`);
      return { result: commands[command[0]](...command.slice(1)) };
    } catch (e) { return { error: e.message }; }
  };
  const wait = () => new Promise((r) => (fake.slow ? setTimeout(r, Math.random() * fake.slow) : setImmediate(r)));
  fake.fetch = async (url, { headers, body, method }) => {
    await wait();
    if (fake.down) throw new TypeError("fetch failed");
    if (method !== "POST" || headers.authorization !== "Bearer test") return Response.json({ error: "WRONGPASS" }, { status: 401 });
    const list = JSON.parse(body); sent.push(body);
    if (url.endsWith("/multi-exec")) { const answers = list.map(one); await wait(); return Response.json(answers); }
    if (!url.endsWith("/pipeline")) return new Response("", { status: 404 });
    // In a pipeline, other requests can come in between.
    const answers = []; for (const c of list) { answers.push(one(c)); await wait(); }
    return Response.json(answers);
  };
  return fake;
}
