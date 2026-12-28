/** POST /api/understand: reads "What happened?". Vercel finds it by its folder. */
import { createHandler, sendFromKey } from "../web/understand.js";

export const POST = createHandler({ getSend: sendFromKey });
