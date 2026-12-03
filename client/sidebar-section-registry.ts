import { createValueStore } from "./profile-store";

export const externalSidebarSections = createValueStore<readonly string[]>([]);
