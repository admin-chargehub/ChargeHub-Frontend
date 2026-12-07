import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { api } from "@/api/client";
import { SearchIcon } from "@/components/icons";
import { formatEnergy, formatNaira, formatWhen } from "@/lib/format";
import { METHOD_LABEL } from "@/ops/OpsSessionDetailPage";
import {
  EmptyState,
  ErrorState,
  errorText,
  formatDateLong,
  initials,
  OpsPage,
  Section,
  Sheet,
  Skeletons,
  StatCard,
  StatusPill,
  useWhoami,
} from "@/ops/ui";

/** Customer records — "who is this person and what have they bought?" */
export default function OpsCustomersPage() {
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query.trim());
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["ops", "customers", q],
    queryFn: () => api.opsCustomers(q || undefined),
  });

  return (
    <OpsPage title="Customers" subtitle="Find a customer and see what they have booked.">
      <label className="searchbox">
        <SearchIcon className="searchbox-icon" />
        <span className="sr-only">Search customers</span>
        <input type="search" placeholder="Name, email or phone" value={query}
          onChange={(e) => setQuery(e.target.value)} />
      </label>

      {isLoading ? (
        <Skeletons count={5} height={64} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : !data?.length ? (
        <EmptyState title={q ? "No customers match" : "No customers yet"} />
      ) : (
        <div className="card card-flush">
          <ul className="ops-rows">
            {data.map((c) => (
              <li key={c.id}>
                <Link to={`/ops/customers/${c.id}`} className="ops-rowlink">
                  <span className={`avatar avatar-sm${c.is_active ? "" : " avatar-off"}`} aria-hidden="true">
                    {initials(c.full_name)}
                  </span>
                  <span className="grow">
                    <span className="ops-row-title">{c.full_name}</span>
                    <span className="muted small block">
                      {c.phone ?? c.email ?? (c.is_walk_in ? "Walk-in, no contact" : "—")}
                    </span>
                    <span className="faint small block">
                      {c.bookings_count} bookings
                      {c.last_booking_at && ` · last ${formatWhen(c.last_booking_at)}`}
                    </span>
                  </span>
                  <span className="ops-row-right">
                    <strong>{formatNaira(c.total_spent_kobo)}</strong>
                    {!c.is_active && <StatusPill status="blocked" />}
                    {c.is_walk_in && c.is_active && <span className="faint small block">Walk-in</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </OpsPage>
  );
}

export function OpsCustomerDetailPage() {
  const { customerId = "" } = useParams();
  const { data: perms } = useWhoami();
  const [blocking, setBlocking] = useState(false);
  const { data: c, isLoading, error, refetch } = useQuery({
    queryKey: ["ops", "customer", customerId],
    queryFn: () => api.opsCustomer(customerId),
  });

  if (isLoading) {
    return (
      <OpsPage title="Customer" back="/ops/customers">
        <Skeletons count={3} height={80} />
      </OpsPage>
    );
  }
  if (error || !c) {
    return (
      <OpsPage title="Customer" back="/ops/customers">
        <ErrorState error={error} onRetry={() => refetch()} />
      </OpsPage>
    );
  }

  const energy = c.bookings.reduce((sum, b) => sum + (b.energy_wh ?? 0), 0);

  return (
    <OpsPage title={c.full_name} subtitle={`Customer since ${formatDateLong(c.created_at)}`} back="/ops/customers">
      <div className="card row custcard">
        <span className="avatar" aria-hidden="true">{initials(c.full_name)}</span>
        <span className="grow">
          <span className="ops-row-title">{c.full_name}</span>
          <span className="muted small block">{c.email ?? "No email"}</span>
          <span className="muted small block">{c.phone ?? "No phone"}</span>
        </span>
        {c.phone && <a className="btn btn-ghost btn-sm" href={`tel:${c.phone}`}>Call</a>}
      </div>

      <div className="stat-grid stat-grid-3">
        <StatCard label="Bookings" value={c.bookings_count} sub={c.is_walk_in ? "Walk-in customer" : "App customer"} tone="muted" />
        <StatCard label="Spent" value={formatNaira(c.total_spent_kobo)} sub="Net of refunds" tone="muted" />
        <StatCard label="Energy" value={formatEnergy(energy)} sub="All sessions" tone="muted" />
      </div>

      <Section title="Booking history">
        {c.bookings.length === 0 ? (
          <p className="muted small">No bookings.</p>
        ) : (
          <div className="card card-flush">
            <ul className="ops-rows">
              {c.bookings.map((b) => {
                const inner = (
                  <>
                    <span className="grow">
                      <span className="ops-row-title">{b.station_name} · {b.outlet_label}</span>
                      <span className="muted small block">
                        {b.plan_name} · {formatWhen(b.starts_at)} · {METHOD_LABEL[b.payment_method]}
                      </span>
                    </span>
                    <span className="ops-row-right">
                      <strong>{formatNaira(b.amount_kobo - b.refund_kobo)}</strong>
                      <StatusPill status={b.status} />
                    </span>
                  </>
                );
                return (
                  <li key={b.id}>
                    {b.session_id ? (
                      <Link to={`/ops/sessions/${b.session_id}`} className="ops-rowlink">{inner}</Link>
                    ) : (
                      <div className="ops-rowlink ops-rowstatic">{inner}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Section>

      {perms?.can_manage_stations && !c.is_walk_in && (
        <Section title="Account">
          <div className="card row-between ops-access">
            <span>
              <strong>{c.is_active ? "Active" : "Blocked"}</strong>
              <span className="muted small block">
                {c.is_active ? "Can sign in and book." : "Cannot sign in or make new bookings."}
              </span>
            </span>
            <button type="button" className={c.is_active ? "btn btn-danger btn-sm" : "btn btn-primary btn-sm"}
              onClick={() => setBlocking(true)}>
              {c.is_active ? "Block" : "Unblock"}
            </button>
          </div>
        </Section>
      )}

      {blocking && <BlockSheet id={c.id} name={c.full_name} active={c.is_active} onClose={() => setBlocking(false)} />}
    </OpsPage>
  );
}

function BlockSheet({ id, name, active, onClose }: { id: string; name: string; active: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const save = useMutation({
    mutationFn: () => api.opsUpdateCustomer(id, !active, reason.trim()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ops"] });
      onClose();
    },
  });
  return (
    <Sheet
      title={active ? `Block ${name}?` : `Unblock ${name}?`}
      subtitle={active ? "Paid bookings are not cancelled — refund them separately if needed." : undefined}
      onClose={onClose}
      footer={
        <button type="button" className={active ? "btn btn-danger btn-block" : "btn btn-primary btn-block"}
          disabled={save.isPending || (active && !reason.trim())} onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : active ? "Block account" : "Unblock account"}
        </button>
      }
    >
      {active && (
        <label className="field">
          <span>Reason</span>
          <input value={reason} maxLength={200} autoFocus onChange={(e) => setReason(e.target.value)} />
        </label>
      )}
      {save.isError && <p className="error">{errorText(save.error)}</p>}
    </Sheet>
  );
}
