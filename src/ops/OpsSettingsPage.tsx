import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { api } from "@/api/client";
import { useAuth } from "@/auth/AuthContext";
import { roleLabel } from "@/auth/home";
import { ThemeToggleButton } from "@/components/ThemeToggle";
import { ChangePasswordForm } from "@/ops/AdminAuthPages";
import { errorText, initials, OpsPage, Section, useWhoami } from "@/ops/ui";

export default function OpsSettingsPage() {
  const { user, setUser, logout } = useAuth();
  const { data: perms } = useWhoami();
  const [name, setName] = useState(user?.full_name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");

  const save = useMutation({
    mutationFn: () => api.updateMe({ full_name: name.trim(), phone: phone.trim() || null }),
    onSuccess: setUser,
  });
  const dirty = name.trim() !== (user?.full_name ?? "") || phone.trim() !== (user?.phone ?? "");

  return (
    <OpsPage title="Settings" subtitle="Your profile, password and display." narrow>
      <div className="card row custcard">
        <span className="avatar" aria-hidden="true">{initials(user?.full_name ?? "")}</span>
        <span className="grow">
          <span className="ops-row-title">{user?.full_name}</span>
          <span className="muted small block">{user?.email}</span>
          <span className="small block custcard-where">
            {roleLabel(user?.role ?? "")} ·{" "}
            {perms?.all_stations ? "All stations" : perms?.stations.map((s) => s.name).join(", ")}
          </span>
        </span>
      </div>

      <Section title="Profile">
        <form className="card stack" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <label className="field">
            <span>Full name</span>
            <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>Phone</span>
            <input type="tel" value={phone} maxLength={32} onChange={(e) => setPhone(e.target.value)} />
          </label>
          {save.isError && <p className="error">{errorText(save.error)}</p>}
          {save.isSuccess && !dirty && <p className="result result-ok">Saved.</p>}
          <button type="submit" className="btn btn-primary" disabled={!dirty || !name.trim() || save.isPending}>
            {save.isPending ? "Saving…" : "Save profile"}
          </button>
        </form>
      </Section>

      <Section title="Password">
        <div className="card">
          <ChangePasswordForm />
        </div>
      </Section>

      <Section title="Display">
        <div className="card row-between">
          <span>
            <strong>Theme</strong>
            <span className="muted small block">Light, dark, or follow this device.</span>
          </span>
          <ThemeToggleButton />
        </div>
      </Section>

      <button type="button" className="btn btn-danger btn-block ops-signout" onClick={logout}>
        Sign out
      </button>
    </OpsPage>
  );
}
