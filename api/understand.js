/** The one server function: POST /api/understand. Vercel finds it by its folder. */
import { createHandler, geminiSender } from "../web/understand.js";

export const POST = createHandler({
  getSend: () => {
    const key = process.env.GEMINI_API_KEY?.trim();
    return key ? geminiSender(key) : null;
  },
});
