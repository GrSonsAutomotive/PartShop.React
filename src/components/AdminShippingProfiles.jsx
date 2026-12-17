import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import shipping from "../service/shippingPolicyService";
import login from "../service/loginService";
import "./AdminShippingProfiles.css";

const errorText = (e) => e?.response?.data?.errors?.[0] || "Unable to complete the request. Refresh and try again.";
const blockReason = (p) => p.isProtected ? "Protected policy" : p.partCount ? "Assigned inventory" : p.jobCount ? "Shipping job history" : "";
const isMapped = (p) => !!(p.shopifyProfileId || p.shopifyShippingCollectionGid);

export default function AdminShippingProfiles() {
  const [authorized, setAuthorized] = useState(null);
  const [items, setItems] = useState([]);
  const [name, setName] = useState("");
  const [online, setOnline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState(null);
  const running = useRef(false);
  const load = useCallback(async () => {
    const r = await shipping.listManaged();
    setItems(r?.item || []);
    setLoaded(true);
  }, []);
  useEffect(() => {
    let active = true;
    login.getCurrentUser().then(r => {
      if (!active) return;
      const u = r?.item;
      setAuthorized(String(u?.roleName || u?.role?.name || "").replace(/\s/g, "").toLowerCase() === "adminhigh");
    }).catch(() => { if (active) setAuthorized(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (authorized) load().catch(e => setError(errorText(e)));
  }, [authorized, load]);
  const run = async (action, message) => {
    if (running.current) return;
    running.current = true; setBusy(true); setError(""); setNotice("");
    try {
      await action();
      setNotice(message);
      try { await load(); } catch (e) { setLoaded(false); setError("Change submitted, but refresh failed. Reload before making another change."); }
    } catch (e) { setError(errorText(e)); }
    finally { running.current = false; setBusy(false); }
  };
  if (authorized === null) return <main className="shipping-manager">Checking permissions…</main>;
  if (!authorized) return <main className="shipping-manager"><p>AdminHigh permission required.</p><Link to="/admin">Back to Admin Actions</Link></main>;
  return (
    <main className="shipping-manager">
      <Link to="/admin">Back to Admin Actions</Link>
      <h1>Shipping Profiles</h1>
      <p>Manage local policies. Shopify rate configuration remains separate; a mapped collection alone does not establish shipping rates.</p>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <button type="button" disabled={busy} onClick={() => run(load, "Shipping policies refreshed.")}>Refresh</button>
      <form onSubmit={e => { e.preventDefault(); if (!name.trim()) return; run(async () => { await shipping.createManaged({ name: name.trim(), allowsOnlineCheckout: online }); setName(""); setOnline(false); }, "Local shipping policy created."); }}>
        <h2>Add Shipping Profile</h2>
        <label htmlFor="shipping-name">Profile name</label>
        <input id="shipping-name" value={name} onChange={e => setName(e.target.value)} maxLength={128} required disabled={busy} />
        <label><input type="checkbox" checked={online} onChange={e => setOnline(e.target.checked)} disabled={busy} /> Allow online checkout (requires Shopify collection and verified rates)</label>
        <button type="submit" disabled={busy || !loaded}>Create local profile</button>
      </form>
      <h2>Active Shipping Profiles</h2>
      {!loaded && <p>Shipping policies not loaded.</p>}
      {loaded && items.length === 0 && <p>No active shipping policies.</p>}
      <div className="shipping-table-wrap"><table><thead><tr><th>Profile</th><th>Checkout / Shopify</th><th>Parts</th><th>Jobs</th><th>Actions</th></tr></thead>
      <tbody>{items.map(p => { const reason = blockReason(p); return <tr key={p.id}>
        <td>{p.name}</td><td>{p.allowsOnlineCheckout ? (p.shopifyShippingCollectionGid ? "Collection mapped — verify rates" : p.shopifyProfileId ? "Legacy profile mapped" : "Shopify setup required") : "Contact only"}</td>
        <td>{p.partCount}</td><td>{p.jobCount}</td><td>
          {p.allowsOnlineCheckout && !p.shopifyShippingCollectionGid && <button type="button" disabled={busy || !loaded} onClick={() => setConfirm({ type: "collection", policy: p })}>Create Shopify collection</button>}
          <button type="button" aria-label={(isMapped(p) ? "Retire " : "Delete ") + p.name} disabled={busy || !loaded || !!reason} onClick={() => setConfirm({ type: "delete", policy: p })}>{isMapped(p) ? "Retire from site" : "Delete"}</button>
          {reason && <small>{reason}</small>}
        </td></tr>; })}</tbody></table></div>
      {confirm && <section role="dialog" aria-label="Confirm shipping action" className="shipping-confirm">
        <h2>{confirm.type === "delete" ? (isMapped(confirm.policy) ? "Retire mapped policy from site?" : "Delete local policy?") : "Create Shopify collection?"}</h2>
        <p>{confirm.policy.name}. {confirm.type === "delete" ? (isMapped(confirm.policy) ? "This removes the unused policy from the website and archives its Shopify mapping. Shopify rates and collections are NOT deleted." : "Only the local unused policy is removed. No Shopify settings are changed.") : "Creates a collection in the configured store if environment safeguards permit. Rates must still be verified."}</p>
        <button type="button" disabled={busy} onClick={() => setConfirm(null)}>Cancel</button>
        <button type="button" disabled={busy} onClick={() => { const c = confirm; setConfirm(null); run(() => c.type === "delete" ? shipping.deleteManaged(c.policy.id, isMapped(c.policy)) : shipping.createCollection(c.policy.id), c.type === "delete" ? "Local policy deleted." : "Shopify collection created; verify shipping rates before publishing."); }}>Confirm</button>
      </section>}
    </main>
  );
}
