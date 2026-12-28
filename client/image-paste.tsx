import { useComposer } from "@getpaseo/plugin/client";
import { useLayoutEffect, useRef } from "react";
import { Platform, View } from "react-native";
import { bindImageNames } from "./polish/web/image-paste";

export function ImagePasteNames() {
  const composer = useComposer();
  const latest = useRef(composer);
  const marker = useRef<View>(null);
  useLayoutEffect(() => { latest.current = composer; }, [composer]);
  useLayoutEffect(() => {
    if (Platform.OS === "web") return bindImageNames(marker.current, (text) => latest.current.insertText(text));
  }, []);
  return Platform.OS === "web" ? <View ref={marker} collapsable={false} style={{ display: "none" }} /> : null;
}
