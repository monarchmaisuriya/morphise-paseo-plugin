// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): client/host.tsx
import { type PluginScreenProps, type PluginSidebarItemProps, useSettings } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, View } from "react-native";
import { islandSettings } from "../../shared/islands/settings";
import { NewWorkspaceComposer } from "./composer";
import type { DialogSwitch } from "./dialog";
import { closeNewWorkspace, registerHost, requestCloseNewWorkspace, useModalState } from "./store";
import { WorkspaceSwitcher } from "./switcher";
import { islandSeaFor, type ThemeSwitch } from "./themes";
import { setIslands } from "./web";

/**
 * An invisible sidebar item that hosts the dialog: it stays mounted on desktop, so the Modal it
 * draws floats over whichever workspace is on screen. Paseo's own + button opens it (see takeover).
 */
export function createIslandsHost(themes: ThemeSwitch, dialog: DialogSwitch) {
  return (props: PluginSidebarItemProps) => <IslandsHost {...props} themes={themes} dialog={dialog} />;
}

type HostProps = PluginSidebarItemProps & { themes: ThemeSwitch; dialog: DialogSwitch };

function IslandsHost(props: HostProps) {
  const [primary, setPrimary] = useState(false);
  useEffect(() => registerHost(setPrimary), []);
  const modal = useModalState();

  return (
    <>
      <IslandsSync {...props} />
      {primary ? (
        // An overlay of its own rather than Paseo's Modal: that one has a fixed title bar, and this
        // composer puts its project, branch and host controls in the header itself.
        <Modal transparent visible={modal.open} animationType="fade" onRequestClose={requestCloseNewWorkspace}>
          {/* Centered in the window, 640 wide, backdrop at 0.5 (the Command Center gets the same). */}
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: props.layout.compact ? 12 : 24 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close new workspace"
              onPress={requestCloseNewWorkspace}
              style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(0,0,0,0.5)" }}
            />
            <View
              style={{
                width: props.layout.compact ? "94%" : 640,
                maxWidth: "92%",
                borderRadius: 16,
                shadowColor: "#000",
                shadowOpacity: 0.28,
                shadowRadius: 40,
                shadowOffset: { width: 0, height: 16 },
                elevation: 24,
              }}
            >
              {modal.open ? (
                <NewWorkspaceComposer
                  key={modal.session}
                  theme={props.theme}
                  host={props.host}
                  compact={props.layout.compact}
                  projectId={modal.projectId}
                  projectName={modal.projectName}
                  onClose={closeNewWorkspace}
                  onCreated={closeNewWorkspace}
                />
              ) : null}
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

/** Fallback when nothing can host the dialog, such as a collapsed sidebar on a narrow window. */
export function NewWorkspaceScreen({ theme, host, layout, params }: PluginScreenProps) {
  const style = useMemo(
    () => ({ flex: 1, padding: layout.compact ? 16 : 32, backgroundColor: theme.colors.surface0, alignItems: "center" as const, paddingTop: "10%" as const }),
    [layout.compact, theme],
  );
  return (
    <View style={style}>
      <View style={{ width: "100%", maxWidth: 640, height: 560 }}>
        <NewWorkspaceComposer
          theme={theme}
          host={host}
          compact={layout.compact}
          projectId={params.projectId ?? null}
          // The composer focuses the new agent, which navigates away from this screen.
          onCreated={() => {}}
        />
      </View>
    </View>
  );
}

/** Keeps the layout, its themes and the dialog in step with the device settings and the active theme. */
function IslandsSync({ theme, themes, dialog }: HostProps) {
  const stored = useSettings(islandSettings);
  const values = stored.status === "ready" ? stored.values : null;
  const { surface0, surface1, surface2, border } = theme.colors;
  const layout = values?.layout, spacing = values?.spacing, header = values?.header;
  useEffect(() => {
    // Until the settings load, the layout restored from the last start stays (restoreIslandsFromCache).
    if (layout === undefined || !spacing || header === undefined) return;
    setIslands(layout, spacing, { sea: islandSeaFor(surface0, surface2) ?? surface2 ?? surface1, surface: surface0, border }, header);
  }, [layout, spacing, header, surface0, surface1, surface2, border]);
  useEffect(() => { if (layout !== undefined) themes.set(layout); }, [themes, layout]);
  const dialogOn = values?.dialog;
  useEffect(() => { if (dialogOn !== undefined) dialog.set(dialogOn); }, [dialog, dialogOn]);
  return <WorkspaceSwitcher enabled={Boolean(layout && header && values?.switcher)} />;
}
