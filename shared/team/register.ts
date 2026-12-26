type Dispose = () => void;

export function registerTeamParts(setup: (track: (dispose: Dispose) => void) => void): Dispose {
  const parts: Dispose[] = [];
  const dispose = () => {
    for (const stop of parts.splice(0).reverse()) {
      try { stop(); } catch (error) { console.error("[morphise] Swarm team cleanup failed", error); }
    }
  };
  try {
    setup(stop => parts.push(stop));
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}

export function optionalTeam(register: () => Dispose): Dispose {
  try { return register(); } catch (error) {
    console.error("[morphise] Swarm team unavailable", error);
    return () => {};
  }
}
