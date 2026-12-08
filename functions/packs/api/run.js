// /packs/api/run: see lib/runs.js.
import { startRun } from "../../../lib/runs.js";

export const onRequestPost = (context) => startRun(context);
