/** POST /api/place: a new place from the OwnTracks app on the owner's phone. */
import { createPlaceHandler } from "../web/find.js";

export const POST = createPlaceHandler();
