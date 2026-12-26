import { resourcePolicy } from "../../../../shared/polish/page-policy";

type Payload = Record<string, unknown>;
type Listener = (payload: Payload) => void;
type Target = { postMessage(message: unknown, target: string): void };
export interface PreviewChannel {
  post(payload: Payload): void;
  listen(fn: Listener): () => void;
}

/** Only the host knows the storage scope. A page can never choose which record to read. */
export function choiceScope({ hostId, workspaceId, agentId, sourceCallId, id, html }: {
  hostId?: string; workspaceId: string | null; agentId: string; sourceCallId?: string; id?: string; html: string;
}) {
  if (!hostId || !workspaceId || !agentId || !sourceCallId || !id || resourcePolicy(html) !== "self-contained") return undefined;
  return JSON.stringify(["page", hostId, workspaceId, agentId, sourceCallId, id]);
}

export function previewChannel(session: string, target: () => Target | null | undefined) {
  const listeners = new Set<Listener>();
  return {
    listen(fn: Listener) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    post(payload: Payload) {
      target()?.postMessage({ type: "morphise-preview", version: 1, session, payload }, "*");
    },
    receive(source: unknown, data: unknown) {
      if (!source || source !== target() || !data || typeof data !== "object") return;
      const env = data as Payload;
      if (env.type !== "morphise-preview" || env.version !== 1 || env.session !== session) return;
      const body = env.payload;
      if (!body || typeof body !== "object" || Array.isArray(body) || typeof (body as Payload).type !== "string") return;
      for (const fn of listeners) fn(body as Payload);
    },
  };
}

// Only bundled scripts enter this closure. No draft, choice key or caller-provided page text.
export function previewScript(session: string, scripts: string[]) {
  return `(function(){
    const session=${JSON.stringify(session)}, listeners=[];
    function send(payload){ parent.postMessage({type:"morphise-preview",version:1,session,payload},"*"); }
    function listen(fn){ listeners.push(fn); }
    addEventListener("message",function(e){
      const d=e.data;
      if(e.source!==parent||!d||d.type!=="morphise-preview"||d.version!==1||d.session!==session||!d.payload)return;
      for(const fn of listeners)fn(d.payload);
    });
    ${scripts.map(script => "(function(){\n" + script + "\n})();").join("\n")}
  })();`;
}
