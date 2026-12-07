import type { UserOut } from "@/api/client";

const STAFF = new Set(["operator", "admin", "super_admin"]);

/**
 * Where a signed-in user belongs.
 *
 * One definition, used by login, by the catch-all route and by the role
 * gate, because three places each deciding this independently is how an
 * operator ends up signed in and looking at the customer app.
 *
 * Staff are not sent to `/ops` by force once they are inside — staff are also
 * people who may want to book an outlet, and bouncing them out of the customer
 * app would be worse than the bug this fixes. This only decides where they
 * *land*.
 */
export function homeFor(user: Pick<UserOut, "role" | "can_open_portal"> | null | undefined): string {
  if (!user) return "/";
  if (isOperator(user)) return "/ops";
  // The technical team has no console, only the Super Admin portal.
  return user.can_open_portal ? "/super" : "/";
}

/** Any staff role — everyone who can open the admin console. */
export function isOperator(user: Pick<UserOut, "role"> | null | undefined): boolean {
  return Boolean(user && STAFF.has(user.role));
}

export function roleLabel(role: string): string {
  return { super_admin: "Super admin", admin: "Admin", operator: "Operator", technician: "Technical team" }[role] ?? role;
}
