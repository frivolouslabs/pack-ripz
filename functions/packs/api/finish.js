// /packs/api/finish: see lib/runs.js.
import { finishRun } from "../../../lib/runs.js";

export const onRequestPost = (context) => finishRun(context);
