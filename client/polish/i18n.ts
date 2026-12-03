// English product copy, independent of the connected app locale.
import { translator, translate, type Language, type MessageKey, type MessageVars } from "../../shared/polish/i18n";

export const currentLanguage = (): Language => "en";
export const useLanguage = currentLanguage;
const english = translator("en");
export const useT = () => english;
export const t = (key: MessageKey, vars?: MessageVars) => translate("en", key, vars);
export type { Language, MessageKey, MessageVars };
