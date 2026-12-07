import { useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/auth/AuthContext";
import { LockIcon } from "@/components/icons";
import { ChangePasswordForm } from "@/ops/AdminAuthPages";

/**
 * Shown in place of the whole console while the account still has a password
 * somebody else chose. The server refuses every console request in this state
 * too; this screen just explains why and fixes it.
 */
export default function ForcePasswordChange() {
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();

  return (
    <div className="ops-gate">
      <div className="card ops-gate-card">
        <span className="ops-gate-icon" aria-hidden="true">
          <LockIcon />
        </span>
        <h1>Set your own password</h1>
        <p className="muted">
          Welcome{user ? `, ${user.full_name.split(" ")[0]}` : ""}. Your account was set up with
          a temporary password. Choose one only you know before you continue.
        </p>
        <ChangePasswordForm onDone={() => queryClient.invalidateQueries({ queryKey: ["ops"] })} />
        <button type="button" className="btn btn-quiet btn-block" onClick={logout}>
          Sign out
        </button>
      </div>
    </div>
  );
}
