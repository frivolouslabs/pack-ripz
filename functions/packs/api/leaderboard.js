// /packs/api/leaderboard: see lib/runs.js.
import { leaderboard } from "../../../lib/runs.js";

export const onRequestGet = (context) => leaderboard(context);
