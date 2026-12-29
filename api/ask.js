/** POST /api/ask: the helper chooses which checked answer fits a question. */
import { createAskHandler } from "../web/ask.js";
import { sendFromKey } from "../web/understand.js";

export const POST = createAskHandler({ getSend: sendFromKey });
