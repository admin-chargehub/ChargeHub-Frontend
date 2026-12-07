import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";

import { api } from "@/api/client";
import { CrosshairIcon } from "@/components/icons";
import { errorText, OpsPage, Skeletons, useWhoami } from "@/ops/ui";

/**
 * Add a hub, or edit one. Not in the design beyond the "+ Add new station"
 * button, so it asks only what the platform needs: where it is, and how many
 * sockets it has.
 */
export default function OpsStationFormPage() {
  const { stationId } = useParams();
  const editing = Boolean(stationId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: perms } = useWhoami();

  const existing = useQuery({
    queryKey: ["ops", "station", stationId],
    queryFn: () => api.opsStation(stationId!),
    enabled: editing,
  });

  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [outlets, setOutlets] = useState(8);
  const [maxPower, setMaxPower] = useState(500);
  const [prefix, setPrefix] = useState("A");
  const [openNow, setOpenNow] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  useEffect(() => {
    const s = existing.data;
    if (!s) return;
    setName(s.name);
    setAddress(s.address ?? "");
    setLat(s.latitude != null ? String(s.latitude) : "");
    setLng(s.longitude != null ? String(s.longitude) : "");
  }, [existing.data]);

  const latNum = lat.trim() === "" ? null : Number(lat);
  const lngNum = lng.trim() === "" ? null : Number(lng);
  const coordsValid =
    (latNum === null && lngNum === null) ||
    (latNum !== null &&
      lngNum !== null &&
      Number.isFinite(latNum) &&
      Number.isFinite(lngNum) &&
      Math.abs(latNum) <= 90 &&
      Math.abs(lngNum) <= 180);

  const save = useMutation({
    mutationFn: () =>
      editing
        ? api.opsUpdateStation(stationId!, {
            name: name.trim(),
            address: address.trim() || null,
            latitude: latNum,
            longitude: lngNum,
          })
        : api.opsCreateStation({
            name: name.trim(),
            address: address.trim() || null,
            latitude: latNum,
            longitude: lngNum,
            outlets,
            max_power_w: maxPower,
            label_prefix: prefix.trim() || "A",
            is_active: openNow,
          }),
    onSuccess: (station) => {
      queryClient.invalidateQueries({ queryKey: ["ops"] });
      navigate(`/ops/stations/${station.id}`, { replace: true });
    },
  });

  function locate() {
    if (!navigator.geolocation) {
      setLocError("This device cannot share a location.");
      return;
    }
    setLocating(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        setLocError("Location permission was refused. Enter the coordinates by hand.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  if (perms && !perms.can_manage_stations) return <Navigate to="/ops/stations" replace />;
  if (editing && existing.isLoading) {
    return (
      <OpsPage title="Edit station" back={`/ops/stations/${stationId}`}>
        <Skeletons count={4} height={56} />
      </OpsPage>
    );
  }

  const valid = name.trim().length >= 2 && coordsValid;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid) save.mutate();
  }

  return (
    <OpsPage
      title={editing ? "Edit station" : "Add new station"}
      subtitle={editing ? existing.data?.name : "Set up a hub and its outlets."}
      back={editing ? `/ops/stations/${stationId}` : "/ops/stations"}
      narrow
    >
      <form className="card stack ops-form" onSubmit={submit}>
        <label className="field">
          <span>Station name</span>
          <input
            value={name}
            maxLength={120}
            placeholder="e.g. Kuti Hub"
            required
            autoFocus={!editing}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Address</span>
          <input
            value={address}
            maxLength={255}
            placeholder="Kuti Hall, University of Ibadan"
            onChange={(e) => setAddress(e.target.value)}
          />
        </label>

        <fieldset className="ops-fieldset">
          <legend>Location</legend>
          <p className="faint small">
            Used to sort hubs by distance in the customer app. Optional, but a hub without one
            sorts last.
          </p>
          <div className="row ops-coords">
            <label className="field grow">
              <span>Latitude</span>
              <input inputMode="decimal" value={lat} placeholder="7.4433"
                onChange={(e) => setLat(e.target.value)} />
            </label>
            <label className="field grow">
              <span>Longitude</span>
              <input inputMode="decimal" value={lng} placeholder="3.8964"
                onChange={(e) => setLng(e.target.value)} />
            </label>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={locate} disabled={locating}>
            <CrosshairIcon className="btn-icon" />
            {locating ? "Finding you…" : "Use my current location"}
          </button>
          {locError && <p className="error small">{locError}</p>}
          {!coordsValid && <p className="error small">Enter both coordinates, or neither.</p>}
        </fieldset>

        {!editing && (
          <fieldset className="ops-fieldset">
            <legend>Outlets</legend>
            <div className="row ops-coords">
              <label className="field grow">
                <span>Number of outlets</span>
                <span className="stepper">
                  <button type="button" onClick={() => setOutlets((n) => Math.max(1, n - 1))}
                    aria-label="Fewer outlets">−</button>
                  <input inputMode="numeric" value={outlets}
                    onChange={(e) => setOutlets(Math.min(50, Math.max(1, Number(e.target.value) || 1)))} />
                  <button type="button" onClick={() => setOutlets((n) => Math.min(50, n + 1))}
                    aria-label="More outlets">+</button>
                </span>
              </label>
              <label className="field grow">
                <span>Label prefix</span>
                <input value={prefix} maxLength={3}
                  onChange={(e) => setPrefix(e.target.value.replace(/[^A-Za-z]/g, "").toUpperCase())} />
              </label>
            </div>
            <label className="field">
              <span>Maximum power per outlet</span>
              <select value={maxPower} onChange={(e) => setMaxPower(Number(e.target.value))}>
                <option value={200}>200 W — phones and lamps</option>
                <option value={500}>500 W — laptops (standard)</option>
                <option value={1000}>1,000 W — small appliances</option>
                <option value={2300}>2,300 W — 10 A socket</option>
              </select>
            </label>
            <p className="faint small">
              Outlets will be labelled {prefix || "A"}1 to {prefix || "A"}
              {outlets}. You can add more later — a hub gateway addresses up to 50.
            </p>
            <label className="check">
              <input type="checkbox" checked={openNow} onChange={(e) => setOpenNow(e.target.checked)} />
              <span>Open to customers straight away</span>
            </label>
            {!openNow && (
              <p className="faint small">
                The hub stays hidden from the customer app until you open it — useful while the
                kiosk is still being wired.
              </p>
            )}
          </fieldset>
        )}

        {save.isError && (
          <p className="error" role="alert">
            {errorText(save.error)}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block" disabled={!valid || save.isPending}>
          {save.isPending ? "Saving…" : editing ? "Save changes" : "Create station"}
        </button>
      </form>
    </OpsPage>
  );
}
