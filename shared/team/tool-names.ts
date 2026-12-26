export const SWARM_MANAGE_TOOL = "paseo_swarm";
export const SWARM_STATUS_TOOL = "paseo_swarm_status";
export const SWARM_POST_TOOL = "paseo_swarm_post_message";
export const SWARM_READ_TOOL = "paseo_swarm_read_board";

export function swarmToolNames(worker: boolean) {
  return [worker ? SWARM_STATUS_TOOL : SWARM_MANAGE_TOOL, SWARM_POST_TOOL, SWARM_READ_TOOL];
}
