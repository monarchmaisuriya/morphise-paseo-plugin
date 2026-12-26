import { lstatSync, appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

/** Files follow agy's native swarm layout, so the board engine can read them unchanged. */
export const DATA_ROOT = path.join(
  process.env.PASEO_HOME ?? path.join(homedir(), ".paseo"),
  "plugin-data",
  "morphise",
  "teams",
);

export function validSessionId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}

export const COORDINATOR = "coordinator";

export interface Member {
  conversation_id: string;
  role: "coordinator" | "worker";
  model: string;
  applied_model: string;
  desired_state: "RUNNING" | "KILLED";
  phase: "RUNNING" | "KILLED";
  wake_mode: "working" | "mentions";
  workspace_mode: "inherit" | "share";
  killed: boolean;
  last_read_seq: number;
  /** Highest post this member was woken for, so one post never wakes it twice. */
  last_nudged_seq: number;
  added_by?: string;
  /** The provider takes no system prompt: each wake-up repeats how to use the board. */
  protocol_in_message?: boolean;
}

export interface Post {
  seq: number;
  agent: string;
  text: string;
  time: string;
  kind?: "brief" | "failed" | "stall";
  mentions: string[];
}

export type SwarmPhase = "working" | "waiting_user" | "done";

export interface Plan {
  goal?: { title: string; line?: string };
  tasks?: Record<string, string>;
  threads?: { id: string; title: string; goal?: string; tasks: string[] }[];
}

interface SwarmFile {
  version: 1;
  backend: "paseo";
  swarm_id: string;
  created_at: string;
  status: "running" | "stopped";
  phase: SwarmPhase;
  /** Board head at which the user was told about a stall. */
  stall_notified?: number;
}

const pad = (n: number) => String(n).padStart(2, "0");
function localTime(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function writeJson(file: string, value: unknown) {
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 1)}\n`);
  renameSync(temporary, file);
}

/** One swarm's state: held in memory, written through to disk. This process is the only writer. */
export class Swarm {
  title = "";
  members: Record<string, Member> = {};
  posts: Post[] = [];

  private constructor(
    readonly root: string,
    readonly dir: string,
    readonly info: SwarmFile,
  ) {}

  static dir(id: string, root = DATA_ROOT) {
    if (!validSessionId(id)) throw new Error("Invalid team session id.");
    let dir = root;
    for (const segment of ["brain", id, ".system_generated", "swarm"]) {
      dir = path.join(dir, segment);
      if (lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error("Invalid team directory.");
    }
    return dir;
  }

  static load(id: string, root = DATA_ROOT): Swarm | null {
    const dir = Swarm.dir(id, root);
    if (!existsSync(path.join(dir, "swarm.json"))) return null;
    const read = (name: string) => JSON.parse(readFileSync(path.join(dir, name), "utf8"));
    const swarm = new Swarm(root, dir, read("swarm.json"));
    const roster = read("members.json");
    if (swarm.id !== id || roster.members?.coordinator?.conversation_id !== id ||
        !Object.values<Member>(roster.members).every((member) => validSessionId(member.conversation_id))) {
      throw new Error("Invalid team roster.");
    }
    swarm.title = roster.title;
    swarm.members = roster.members;
    const board = path.join(dir, "board.jsonl");
    if (existsSync(board)) {
      swarm.posts = readFileSync(board, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
    }
    return swarm;
  }

  static create(id: string, coordinator: Member, root = DATA_ROOT): Swarm {
    const dir = Swarm.dir(id, root);
    mkdirSync(dir, { recursive: true });
    const swarm = new Swarm(root, dir, {
      version: 1,
      backend: "paseo",
      swarm_id: id,
      created_at: new Date().toISOString(),
      status: "running",
      phase: "working",
    });
    swarm.members[COORDINATOR] = coordinator;
    swarm.saveMembers();
    swarm.saveInfo();
    return swarm;
  }

  get id() {
    return this.info.swarm_id;
  }
  get running() {
    return this.info.status === "running";
  }
  get head() {
    return this.posts.at(-1)?.seq ?? 0;
  }

  live(): [string, Member][] {
    return Object.entries(this.members).filter(([, member]) => !member.killed);
  }

  nameOf(agentId: string): string | undefined {
    return Object.keys(this.members).find((name) => this.members[name].conversation_id === agentId);
  }

  append(post: Omit<Post, "seq" | "time">): Post {
    const full = { seq: this.head + 1, ...post, time: localTime() };
    appendFileSync(path.join(this.dir, "board.jsonl"), `${JSON.stringify(full)}\n`);
    this.posts.push(full);
    // Your own post is not unread to you.
    const author = this.members[post.agent];
    if (author && author.last_read_seq === full.seq - 1) {
      author.last_read_seq = full.seq;
      this.saveMembers();
    }
    return full;
  }

  unread(name: string): Post[] {
    const after = this.members[name].last_read_seq;
    return this.posts.filter((post) => post.seq > after && post.agent !== name);
  }

  saveMembers() {
    writeJson(path.join(this.dir, "members.json"), { title: this.title, members: this.members });
  }
  saveInfo() {
    writeJson(path.join(this.dir, "swarm.json"), this.info);
  }
  savePlan(plan: Plan) {
    writeJson(path.join(this.dir, "plan.json"), plan);
  }
  loadPlan(): Plan {
    const file = path.join(this.dir, "plan.json");
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  }
}

export function newMember(input: Pick<Member, "conversation_id" | "role" | "model"> & Partial<Member>): Member {
  return {
    applied_model: input.model,
    desired_state: "RUNNING",
    phase: "RUNNING",
    wake_mode: "mentions",
    workspace_mode: "inherit",
    killed: false,
    last_read_seq: 0,
    last_nudged_seq: 0,
    ...input,
  };
}
