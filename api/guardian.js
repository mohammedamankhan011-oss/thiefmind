/** POST /api/guardian: the agents that change the plan after a step fails. */
import { createGuardianHandler } from "../web/guardian.js";
import { sendFromKey } from "../web/understand.js";

export const POST = createGuardianHandler({ getSend: sendFromKey });
