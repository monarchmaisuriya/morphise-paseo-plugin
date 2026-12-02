import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsInput } from "@getpaseo/plugin/client/ui";
import { SettingsSection, SettingsExample } from "../settings-section";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { jiraSave, jiraStatus } from "../../shared/connections";
import type { SettingsLook } from "./fields";
import { tokens } from "../ui/kit";

export function ConnectionsSettings({ theme, compact }: SettingsLook) {
  const t = tokens(theme, compact);
  const status = useRpc(jiraStatus);
  const save = useRpc(jiraSave);
  const connection = useQuery({ queryKey: ["morphise", "jira", "connection"], queryFn: () => status({}), retry: false, refetchOnWindowFocus: false });
  const [site, setSite] = useState("");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [tokenReset, setTokenReset] = useState(0);
  useEffect(() => { if (connection.data) { setSite(connection.data.site ?? ""); setEmail(connection.data.email ?? ""); } }, [connection.data]);
  const update = useMutation({ mutationFn: (clear: boolean) => save({ site, email, token, clear }), onSuccess: async (result) => {
    if (result.ok) { setToken(""); setTokenReset((value) => value + 1); await connection.refetch(); }
  } });
  const error = connection.error ?? update.error;
  return <>
    <SettingsExample theme={theme} title="Connection setup preview">GitHub uses the daemon's CLI login. Jira uses the site and account you enter below. Only Save and test sends a Jira request; this example never connects or displays credentials.</SettingsExample>
    <SettingsSection title="GitHub" info="Uses GitHub CLI on the selected daemon's machine. No token is stored by Morphise.">
      <SettingsCard><SettingsAction label="Connect GitHub" actionLabel="GitHub CLI help" onPress={() => void openExternalUrl("https://cli.github.com/manual/gh_auth_login")} hint="Install gh on the daemon's machine, then run gh auth login there. The Tasks screen uses that account." /></SettingsCard>
    </SettingsSection>
    <SettingsSection title="Jira Cloud" info="Your site and credentials are kept on the selected daemon, not in your shared profile. The API token is write-only and is never read back into this form.">
      <SettingsCard>
        <SettingsInput key={`site:${connection.data?.site ?? ""}`} label="Jira site" initialValue={connection.data?.site ?? ""} onChangeText={setSite} placeholder="https://yourcompany.atlassian.net" />
        <SettingsInput key={`email:${connection.data?.email ?? ""}`} label="Atlassian email" initialValue={connection.data?.email ?? ""} onChangeText={setEmail} />
        <SettingsInput key={`token:${tokenReset}`} label="API token" initialValue="" secureTextEntry onChangeText={setToken} hint={connection.data?.tokenSet ? "Leave blank to keep the saved token for this site and account. Changing either requires a new token." : "Create an API token in your Atlassian account, Security, API tokens."} />
        <SettingsAction label="Jira connection" actionLabel={update.isPending ? "Checking…" : "Save and test"} disabled={update.isPending || connection.isLoading} onPress={() => update.mutate(false)} />
        {connection.data?.tokenSet ? <SettingsAction label="Forget saved Jira credentials" actionLabel="Disconnect Jira" disabled={update.isPending} onPress={() => update.mutate(true)} /> : null}
      </SettingsCard>
      <View style={{ padding: 12 }}>
        {error ? <Text accessibilityRole="alert" style={t.text.danger}>{error instanceof Error ? error.message : String(error)}</Text> : null}
        {update.data ? <Text accessibilityRole="alert" style={update.data.ok ? t.text.meta : t.text.danger}>{update.data.ok ? update.variables ? "Jira disconnected." : `Connected${update.data.account ? ` as ${update.data.account}` : ""}.` : update.data.error}</Text> : null}
      </View>
    </SettingsSection>
  </>;
}
