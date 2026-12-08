// /packs/api/rip: see lib/runs.js.
import { ripPack } from "../../../lib/runs.js";

export const onRequestPost = (context) => ripPack(context);
