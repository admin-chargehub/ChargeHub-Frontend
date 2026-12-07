import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Navigate } from "react-router-dom";

import { api, type WalletEntryOut, type WalletTxOut } from "@/api/client";
import { useAuth } from "@/auth/AuthContext";
import { ArrowInIcon, ArrowOutIcon, PlusIcon } from "@/components/icons";
import { formatNaira } from "@/lib/format";
import { relativeTime } from "@/ops/PowerBadge";
import {
  EmptyState,
  ErrorState,
  errorText,
  formatDateTime,
  MoneyInput,
  OpsPage,
  parseNairaToKobo,
  Section,
  Sheet,
  Skeletons,
  StatusPill,
  useWhoami,
} from "@/ops/ui";

/** Common Nigerian banks. Free text is still accepted for anything else. */
const BANKS = [
  "Access Bank", "Ecobank", "Fidelity Bank", "First Bank", "FCMB", "GTBank", "Keystone Bank",
  "Kuda", "Moniepoint", "OPay", "PalmPay", "Polaris Bank", "Stanbic IBTC", "Sterling Bank",
  "UBA", "Union Bank", "Wema Bank", "Zenith Bank",
];

const PREVIEW = 8;

type Kind = "" | "payment" | "refund" | "payout" | "cash_deposit" | "adjustment";

const KIND_LABEL: Record<Exclude<Kind, "">, string> = {
  payment: "Payments",
  refund: "Refunds",
  payout: "Withdrawals",
  cash_deposit: "Deposits",
  adjustment: "Adjustments",
};

/** Figma "08 — Wallet". */
export default function OpsWalletPage() {
  const { data: perms } = useWhoami();
  const [kind, setKind] = useState<Kind>("");
  const [sheet, setSheet] = useState<null | "fund" | "withdraw">(null);
  const [entryId, setEntryId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const summary = useQuery({
    queryKey: ["ops", "wallet"],
    queryFn: api.opsWallet,
    enabled: perms?.can_view_wallet ?? false,
    refetchInterval: 30_000,
  });
  const txs = useQuery({
    queryKey: ["ops", "wallet", "tx", kind],
    queryFn: () => api.opsWalletTransactions(kind || undefined, 60),
    enabled: perms?.can_view_wallet ?? false,
  });
  const pending = useQuery({
    queryKey: ["ops", "wallet", "tx", "payout"],
    queryFn: () => api.opsWalletTransactions("payout", 50),
    enabled: perms?.can_view_wallet ?? false,
  });
  const waiting = (pending.data ?? []).filter((t) => t.status === "pending" || t.status === "approved");

  if (perms && !perms.can_view_wallet) return <Navigate to="/ops" replace />;

  return (
    <OpsPage title="Wallet" subtitle="Review the company balance and recent transactions.">
      <div className="split split-wallet">
      <div className="split-main">
      {summary.isLoading || !perms ? (
        <div className="skeleton" style={{ height: 150 }} />
      ) : summary.error || !summary.data ? (
        <ErrorState error={summary.error} onRetry={() => summary.refetch()} />
      ) : (
        <>
          <div className="balance">
            <span className="balance-label">Available balance</span>
            <span className="balance-value">{formatNaira(summary.data.available_kobo)}</span>
            <span className="balance-sub">
              {summary.data.reserved_kobo > 0
                ? `${formatNaira(summary.data.reserved_kobo)} held for withdrawals`
                : `${formatNaira(summary.data.income_today_kobo)} taken today`}
              {" • "}Updated {relativeTime(summary.data.as_of)}
            </span>
          </div>

          <div className="row wallet-actions">
            <button type="button" className="btn btn-outline grow" onClick={() => setSheet("fund")}>
              <PlusIcon className="btn-icon" /> Add funds
            </button>
            <button type="button" className="btn btn-outline grow" onClick={() => setSheet("withdraw")}>
              <ArrowOutIcon className="btn-icon" /> Withdraw
            </button>
          </div>

          {summary.data.cash_on_hand_kobo > 0 && (
            <button type="button" className="card card-link ops-row cashcard" onClick={() => setSheet("fund")}>
              <span className="grow">
                <strong>{formatNaira(summary.data.cash_on_hand_kobo)} cash not yet banked</strong>
                <span className="muted small block">
                  Taken at counters. It counts as revenue but not as balance until it is deposited.
                </span>
              </span>
              <span className="ops-more">Record deposit</span>
            </button>
          )}

          <div className="stat-grid wallet-stats">
            <MiniStat label="Card, transfer & USSD" value={summary.data.digital_income_kobo} />
            <MiniStat label="Cash banked" value={summary.data.deposits_kobo} />
            <MiniStat label="Withdrawn" value={summary.data.payouts_paid_kobo} />
            <MiniStat label="Adjustments" value={summary.data.adjustments_kobo} />
          </div>
        </>
      )}

      {waiting.length > 0 && (
        <Section
          title={
            perms?.can_approve_payouts && waiting.some((t) => t.status === "pending")
              ? "Waiting for your approval"
              : "Withdrawals in progress"
          }
        >
          <div className="card card-flush">
            <ul className="ops-rows">
              {waiting.map((t) => (
                <li key={t.id}>
                  <TxRow tx={t} onOpen={() => t.entry_id && setEntryId(t.entry_id)} />
                </li>
              ))}
            </ul>
          </div>
        </Section>
      )}

      </div>
      <div className="split-side">
      <Section
        title="Recent transactions"
        action={
          (txs.data?.length ?? 0) > PREVIEW ? (
            <button type="button" className="ops-more" onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Show fewer" : "See all"}
            </button>
          ) : undefined
        }
      >
        <div className="chips ops-filters">
          <button type="button" className={kind === "" ? "chip chip-on" : "chip"} onClick={() => setKind("")}>
            All
          </button>
          {(Object.keys(KIND_LABEL) as Exclude<Kind, "">[]).map((k) => (
            <button key={k} type="button" className={kind === k ? "chip chip-on" : "chip"} onClick={() => setKind(k)}>
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
        {txs.isLoading || !perms ? (
          <Skeletons count={4} height={60} />
        ) : txs.error ? (
          <ErrorState error={txs.error} onRetry={() => txs.refetch()} />
        ) : !txs.data?.length ? (
          <EmptyState title="No transactions yet" />
        ) : (
          <div className="card card-flush">
            <ul className="ops-rows">
              {(showAll ? txs.data : txs.data.slice(0, PREVIEW)).map((t) => (
                <li key={t.id}>
                  <TxRow tx={t} onOpen={() => t.entry_id && setEntryId(t.entry_id)} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      </div>
      </div>

      {sheet === "fund" && summary.data && (
        <FundSheet
          cashOnHand={summary.data.cash_on_hand_kobo}
          canAdjust={perms?.can_approve_payouts ?? false}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "withdraw" && summary.data && (
        <WithdrawSheet
          available={summary.data.available_kobo}
          minimum={summary.data.min_payout_kobo}
          onClose={() => setSheet(null)}
        />
      )}
      {entryId && (
        <EntrySheet
          id={entryId}
          canDecide={perms?.can_approve_payouts ?? false}
          onClose={() => setEntryId(null)}
        />
      )}
    </OpsPage>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="card stat stat-mini">
      <span className="stat-label">{label}</span>
      <span className="stat-value-sm">{formatNaira(value)}</span>
    </div>
  );
}

function TxRow({ tx, onOpen }: { tx: WalletTxOut; onOpen: () => void }) {
  const incoming = tx.amount_kobo > 0;
  const muted = tx.status === "rejected";
  const body = (
    <>
      <span className={`txicon ${incoming ? "txicon-in" : "txicon-out"}`} aria-hidden="true">
        {incoming ? <ArrowInIcon /> : <ArrowOutIcon />}
      </span>
      <span className="grow">
        <span className="ops-row-title">{tx.title}</span>
        <span className="muted small block">{tx.subtitle}</span>
        <span className="faint small block">{formatDateTime(tx.at)}</span>
      </span>
      <span className="ops-row-right">
        <span className={`txamt ${muted ? "faint strike" : incoming ? "text-ok" : "text-bad"}`}>
          {incoming ? "+" : "−"}
          {formatNaira(Math.abs(tx.amount_kobo))}
        </span>
        {tx.kind === "payout" || tx.status === "cash" ? (
          <StatusPill status={tx.status} />
        ) : null}
      </span>
    </>
  );
  if (tx.entry_id) {
    return (
      <button type="button" className="ops-rowlink" onClick={onOpen}>
        {body}
      </button>
    );
  }
  return <div className="ops-rowlink ops-rowstatic">{body}</div>;
}

function FundSheet({
  cashOnHand,
  canAdjust,
  onClose,
}: {
  cashOnHand: number;
  canAdjust: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: perms } = useWhoami();
  const [mode, setMode] = useState<"deposit" | "adjust">("deposit");
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<1 | -1>(1);
  const [stationId, setStationId] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const kobo = parseNairaToKobo(amount);

  const save = useMutation({
    mutationFn: () =>
      mode === "deposit"
        ? api.opsRecordDeposit({
            amount_kobo: kobo,
            station_id: stationId || null,
            reference: reference.trim() || null,
            note: note.trim() || null,
          })
        : api.opsRecordAdjustment({
            amount_kobo: kobo * direction,
            note: note.trim(),
            reference: reference.trim() || null,
          }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ops", "wallet"] });
      onClose();
    },
  });

  const valid = kobo > 0 && (mode === "deposit" || note.trim().length >= 3);

  return (
    <Sheet
      title="Add funds"
      subtitle={
        mode === "deposit"
          ? "Record counter cash paid into the company account."
          : "Correct the balance — gateway fees, an opening balance, a reversed transfer."
      }
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary btn-block" disabled={!valid || save.isPending}
          onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : mode === "deposit" ? "Record deposit" : "Post adjustment"}
        </button>
      }
    >
      <div className="stack">
        {canAdjust && (
          <div className="segmented ops-seg" role="tablist">
            <button type="button" role="tab" aria-selected={mode === "deposit"}
              className={mode === "deposit" ? "segment segment-on" : "segment"} onClick={() => setMode("deposit")}>
              Cash deposit
            </button>
            <button type="button" role="tab" aria-selected={mode === "adjust"}
              className={mode === "adjust" ? "segment segment-on" : "segment"} onClick={() => setMode("adjust")}>
              Adjustment
            </button>
          </div>
        )}
        <label className="field">
          <span>Amount</span>
          <MoneyInput value={amount} onChange={setAmount} autoFocus />
          {mode === "deposit" && cashOnHand > 0 && (
            <button type="button" className="linkbtn small" onClick={() => setAmount(String(cashOnHand / 100))}>
              Use all {formatNaira(cashOnHand)} not yet banked
            </button>
          )}
        </label>
        {mode === "adjust" && (
          <div className="chips">
            <button type="button" className={direction === 1 ? "chip chip-on" : "chip"} onClick={() => setDirection(1)}>
              Credit (+)
            </button>
            <button type="button" className={direction === -1 ? "chip chip-on" : "chip"} onClick={() => setDirection(-1)}>
              Debit (−)
            </button>
          </div>
        )}
        {mode === "deposit" && perms && (
          <label className="field">
            <span>From hub (optional)</span>
            <select value={stationId} onChange={(e) => setStationId(e.target.value)}>
              <option value="">Not specific to a hub</option>
              {perms.stations.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </label>
        )}
        <label className="field">
          <span>{mode === "deposit" ? "Teller or transfer reference" : "Reference (optional)"}</span>
          <input value={reference} maxLength={80} onChange={(e) => setReference(e.target.value)} />
        </label>
        <label className="field">
          <span>{mode === "deposit" ? "Note (optional)" : "Reason"}</span>
          <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
        </label>
        {save.isError && <p className="error" role="alert">{errorText(save.error)}</p>}
      </div>
    </Sheet>
  );
}

function WithdrawSheet({
  available,
  minimum,
  onClose,
}: {
  available: number;
  minimum: number;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("");
  const [bank, setBank] = useState("");
  const [account, setAccount] = useState("");
  const [accountName, setAccountName] = useState("");
  const [note, setNote] = useState("");
  const kobo = parseNairaToKobo(amount);

  const request = useMutation({
    mutationFn: () =>
      api.opsRequestPayout({
        amount_kobo: kobo,
        bank_name: bank.trim(),
        account_number: account,
        account_name: accountName.trim(),
        note: note.trim() || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ops"] });
      onClose();
    },
  });

  const amountError =
    amount && !(kobo > 0)
      ? "Enter an amount in naira"
      : kobo > available
        ? `Only ${formatNaira(Math.max(0, available))} is available`
        : kobo > 0 && kobo < minimum
          ? `The smallest withdrawal is ${formatNaira(minimum)}`
          : null;
  const valid =
    kobo >= minimum && kobo <= available && bank.trim().length >= 2 &&
    /^\d{10}$/.test(account) && accountName.trim().length >= 2;

  return (
    <Sheet
      title="Withdraw"
      subtitle={`${formatNaira(Math.max(0, available))} available. A super admin approves every withdrawal before money moves.`}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary btn-block" disabled={!valid || request.isPending}
          onClick={() => request.mutate()}>
          {request.isPending ? "Sending…" : "Request withdrawal"}
        </button>
      }
    >
      <div className="stack">
        <label className="field">
          <span>Amount</span>
          <MoneyInput value={amount} onChange={setAmount} autoFocus />
          {amountError && <span className="error small">{amountError}</span>}
        </label>
        <label className="field">
          <span>Bank</span>
          <input list="ng-banks" value={bank} maxLength={80} placeholder="Choose or type a bank"
            onChange={(e) => setBank(e.target.value)} />
          <datalist id="ng-banks">
            {BANKS.map((b) => <option key={b} value={b} />)}
          </datalist>
        </label>
        <label className="field">
          <span>Account number</span>
          <input inputMode="numeric" value={account} maxLength={10} placeholder="10-digit NUBAN"
            onChange={(e) => setAccount(e.target.value.replace(/\D/g, "").slice(0, 10))} />
        </label>
        <label className="field">
          <span>Account name</span>
          <input value={accountName} maxLength={120} onChange={(e) => setAccountName(e.target.value)} />
        </label>
        <label className="field">
          <span>What is it for? (optional)</span>
          <input value={note} maxLength={200} placeholder="e.g. Generator diesel" onChange={(e) => setNote(e.target.value)} />
        </label>
        {request.isError && <p className="error" role="alert">{errorText(request.error)}</p>}
      </div>
    </Sheet>
  );
}

function EntrySheet({ id, canDecide, onClose }: { id: string; canDecide: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { data: e, isLoading, error } = useQuery({
    queryKey: ["ops", "wallet", "entry", id],
    queryFn: () => api.opsWalletEntry(id),
  });
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");

  const decide = useMutation({
    mutationFn: (action: "approve" | "reject" | "mark_paid") =>
      api.opsDecidePayout(id, {
        action,
        note: note.trim() || null,
        reference: reference.trim() || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ops"] });
      onClose();
    },
  });

  return (
    <Sheet title={e ? titleFor(e) : "Transaction"} onClose={onClose}>
      {isLoading ? (
        <p className="muted">Loading…</p>
      ) : error || !e ? (
        <ErrorState error={error} />
      ) : (
        <div className="stack">
          <div className="row-between">
            <span className={`txamt-lg ${e.amount_kobo > 0 ? "text-ok" : "text-bad"}`}>
              {e.amount_kobo > 0 ? "+" : "−"}
              {formatNaira(Math.abs(e.amount_kobo))}
            </span>
            <StatusPill status={e.status} />
          </div>
          <div className="deflist">
            {e.account_number && (
              <div className="defrow">
                <span className="muted">To</span>
                <span>{e.account_name}, {e.bank_name} {e.account_number}</span>
              </div>
            )}
            {e.note && <div className="defrow"><span className="muted">Note</span><span>{e.note}</span></div>}
            {e.reference && <div className="defrow"><span className="muted">Reference</span><span>{e.reference}</span></div>}
            <div className="defrow"><span className="muted">Requested by</span><span>{e.created_by_name}</span></div>
            <div className="defrow"><span className="muted">On</span><span>{formatDateTime(e.created_at)}</span></div>
            {e.decided_by_name && (
              <div className="defrow">
                <span className="muted">Decided by</span>
                <span>{e.decided_by_name}{e.decided_at && `, ${formatDateTime(e.decided_at)}`}</span>
              </div>
            )}
            {e.decision_note && <div className="defrow"><span className="muted">Decision note</span><span>{e.decision_note}</span></div>}
          </div>

          {canDecide && e.kind === "payout" && (e.status === "pending" || e.status === "approved") && (
            <div className="stack decide">
              {e.status === "approved" && (
                <label className="field">
                  <span>Bank transfer reference</span>
                  <input value={reference} maxLength={80} onChange={(ev) => setReference(ev.target.value)} />
                </label>
              )}
              <label className="field">
                <span>Note {e.status === "pending" ? "(required to reject)" : "(optional)"}</span>
                <input value={note} maxLength={200} onChange={(ev) => setNote(ev.target.value)} />
              </label>
              {user && e.created_by_name === user.full_name && e.status === "pending" && (
                <p className="faint small">You requested this, so someone else has to approve it.</p>
              )}
              {decide.isError && <p className="error" role="alert">{errorText(decide.error)}</p>}
              <div className="row">
                <button type="button" className="btn btn-danger grow" disabled={decide.isPending || !note.trim()}
                  onClick={() => decide.mutate("reject")}>
                  Reject
                </button>
                {e.status === "pending" ? (
                  <button type="button" className="btn btn-primary grow" disabled={decide.isPending}
                    onClick={() => decide.mutate("approve")}>
                    Approve
                  </button>
                ) : (
                  <button type="button" className="btn btn-primary grow" disabled={decide.isPending || !reference.trim()}
                    onClick={() => decide.mutate("mark_paid")}>
                    Mark as paid
                  </button>
                )}
              </div>
              {e.status === "pending" && (
                <p className="faint small">
                  Approving reserves the money. The balance drops only when you mark it paid,
                  after the transfer has gone through.
                </p>
              )}
            </div>
          )}
          <Link to="/ops/audit" className="faint small">See the audit trail</Link>
        </div>
      )}
    </Sheet>
  );
}

function titleFor(e: WalletEntryOut): string {
  return { payout: "Withdrawal", cash_deposit: "Cash deposit", adjustment: "Adjustment" }[e.kind];
}
