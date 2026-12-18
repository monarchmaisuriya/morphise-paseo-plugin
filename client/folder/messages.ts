// Ported from Folder (jjayjackie/Folder d5ef6fd, MIT, see NOTICE.md): client/messages.ts
import { defineTranslations } from "@getpaseo/plugin/client";
import en from "./locales/en.json";
import zhCN from "./locales/zh-CN.json";

export const messages = defineTranslations({
  resources: {
    en,
    "zh-CN": zhCN,
  },
});
