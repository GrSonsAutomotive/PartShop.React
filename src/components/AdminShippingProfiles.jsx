import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import shipping from "../service/shippingPolicyService";
import login from "../service/loginService";
import axios from "axios";
import { API_HOST_PREFIX } from "../service/serviceHelpers";
import "./AdminShippingProfiles.css";

const errorText = (e) => e?.response?.data?.errors?.[0] || "Unable to complete the request. Refresh and try again.";
const blockReason = (p) => p.isProtected ? "Protected policy" : p.partCount ? "Assigned inventory" : p.jobCount ? "Shipping job history" : "";
const isMapped = (p) => !!(p.shopifyProfileId || p.shopifyShippingCollectionGid);

export default function AdminShippingProfiles() {
  const [authorized, setAuthorized] = useState(null);
  const [items, setItems] = useState([]);
  const [name, setName] = useState("");
  const [online, setOnline] = useState(true);
  const [freeStandard, setFreeStandard] = useState(true);
  const [paidStandard, setPaidStandard] = useState("");
  const [economy, setEconomy] = useState("");
  const [international, setInternational] = useState("");
  const [expressEnabled, setExpressEnabled] = useState(true);
  const [express, setExpress] = useState("50");
  const [provisioning, setProvisioning] = useState(null);
  const generatedName = economy && international ? Number(economy) + "/" + Number(international) + (freeStandard ? "" : " no free") : "";
  const loadProvisioning = useCallback(async () => {
    try {
      const r = await axios.get(API_HOST_PREFIX + "/api/shippingpolicies/markets-provisioning", { withCredentials: true });
      setProvisioning(r.data.item || []);
    } catch { setProvisioning(null); }
  }, []);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState(null);
  const [preflight, setPreflight] = useState(null);
  const [ratePage, setRatePage] = useState(null);
  const [marketId, setMarketId] = useState("");
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState("");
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
  const inspectMarkets = useCallback(async (after = null) => {
    setPreflight(null);
    setChecking(true); setCheckError(""); setRatePage(null); setMarketId("");
    try {
      const r = await axios.get(API_HOST_PREFIX + "/api/shippingpolicies/markets-preflight", { params: { after }, withCredentials: true });
      setPreflight(r.data);
      await loadProvisioning();
    } catch (e) { setPreflight(null); setCheckError(errorText(e)); }
    finally { setChecking(false); }
  }, [loadProvisioning]);
  useEffect(() => {
    if (authorized) inspectMarkets();
  }, [authorized, inspectMarkets]);
  const marketsReady = !checking && !!preflight?.readMarkets && !!preflight?.writeMarkets && !!preflight?.marketDrivenShipping && (preflight?.writesEnabled === true || (preflight?.writesEnabled === undefined && preflight?.shop === "gr-sons-shipping-dev.myshopify.com")) && provisioning !== null;
  const inspectRates = async (after = null) => {
    setChecking(true); setCheckError("");
    try {
      const r = await axios.get(API_HOST_PREFIX + "/api/shippingpolicies/markets-preflight/rates", { params: { marketId, after }, withCredentials: true });
      setRatePage(r.data.market);
    } catch (e) { setRatePage(null); setCheckError(errorText(e)); }
    finally { setChecking(false); }
  };
  if (authorized === null) return <main className="shipping-manager">Checking permissions…</main>;
  if (!authorized) return <main className="shipping-manager"><p>AdminHigh permission required.</p><Link to="/admin">Back to Admin Actions</Link></main>;
  return (
    <main className="shipping-manager">
      <Link to="/admin">Back to Admin Actions</Link>
      <h1>Shipping Profiles</h1>
      <p>Create and manage shipping profiles and their Shopify rates.</p>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <button className="shipping-secondary" type="button" disabled={busy} onClick={() => run(load, "Shipping policies refreshed.")}>Refresh</button>
      <section className="shipping-confirm">
        <div className="shipping-connection">
          <p role="status" className={marketsReady ? "shipping-ready" : "shipping-muted"}>{checking || (!preflight && !checkError) ? "Checking Shopify connection…" : marketsReady ? "Shopify connected — shipping profiles ready" : "Shopify setup needs attention"}</p>
          <button className="shipping-secondary" type="button" disabled={checking || busy} onClick={() => inspectMarkets()}>Recheck connection</button>
        </div>
        {checkError && <p role="alert">{checkError}</p>}
        <details className="shipping-diagnostics"><summary>Advanced diagnostics</summary>
        {preflight && <>
          <p>Store: {preflight.shop} · read_markets: {preflight.readMarkets ? "Granted" : "Missing"} · write_markets: {preflight.writeMarkets ? "Granted" : "Missing"} · Market-driven shipping: {preflight.marketDrivenShipping ? "Enabled" : "Disabled"}</p>
          {preflight.markets && <>
            <label htmlFor="diagnostic-market">Market to inspect</label>
            <select id="diagnostic-market" disabled={checking} value={marketId} onChange={e => { setMarketId(e.target.value); setRatePage(null); }}>
              <option value="">Select market</option>
              {preflight.markets.nodes.map(m => <option key={m.id} value={m.id}>{m.name} ({m.status})</option>)}
            </select>
            <button className="shipping-secondary" type="button" disabled={checking || !marketId} onClick={() => inspectRates()}>Inspect shipping rates</button>
            {preflight.markets.pageInfo.hasNextPage && <button className="shipping-secondary" type="button" disabled={checking} onClick={() => inspectMarkets(preflight.markets.pageInfo.endCursor)}>Next markets page</button>}
            <details><summary>Market configuration JSON</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify(preflight.markets, null, 2)}</pre></details>
          </>}
        </>}
        {ratePage && <>
          <p>Sample of existing options and rate groups (nested results may be paginated; not a complete audit).</p>
          <textarea aria-label="Market shipping diagnostic JSON" readOnly rows={14} value={JSON.stringify(ratePage, null, 2)} />
          {ratePage.delivery?.shipping?.optionDefinitions?.pageInfo?.hasNextPage && <button className="shipping-secondary" type="button" disabled={checking} onClick={() => inspectRates(ratePage.delivery.shipping.optionDefinitions.pageInfo.endCursor)}>Next shipping options page</button>}
        </>}
        </details>
      </section>
      <form onSubmit={e => {
        e.preventDefault();
        if (!online) {
          if (!name.trim()) return;
          run(async () => { await shipping.createManaged({ name: name.trim(), allowsOnlineCheckout: false }); setName(""); }, "Contact-only policy created.");
          return;
        }
        if (!generatedName || !marketsReady) return;
        run(async () => {
          try {
            await axios.post(API_HOST_PREFIX + "/api/shippingpolicies/markets-provisioning", {
              freeStandard, paidStandard: freeStandard ? null : Number(paidStandard),
              economy: Number(economy), international: Number(international),
              express: expressEnabled ? Number(express) : null
            }, { withCredentials: true });
            setEconomy(""); setInternational(""); setPaidStandard(""); setOnline(true);
          } finally { await loadProvisioning(); }
        }, "Shopify rates verified and shipping profile activated.");
      }}>
        <h2>Add Shipping Profile</h2>
        <label><input type="checkbox" checked={online} onChange={e => setOnline(e.target.checked)} disabled={busy} /> Allow online checkout (automatically provision Shopify rates)</label>
        {!online ? <>
          <label htmlFor="shipping-name">Profile name</label>
          <input id="shipping-name" value={name} onChange={e => setName(e.target.value)} maxLength={128} required disabled={busy} />
        </> : <>
          <p>Profile name: <strong>{generatedName || "Enter rates"}</strong></p>
          <p>New checkout policies remain inactive until all rates verify. Existing shipping options are not edited.</p>
          <label><input type="checkbox" checked={freeStandard} onChange={e => setFreeStandard(e.target.checked)} disabled={busy} /> Free domestic Standard shipping</label>
          {!freeStandard && <><label htmlFor="paid-standard">Domestic paid Standard (USD)</label><input id="paid-standard" type="number" min="0.01" max="999999.99" step="0.01" value={paidStandard} onChange={e => setPaidStandard(e.target.value)} required disabled={busy} /></>}
          <label htmlFor="economy-rate">Domestic Economy (USD)</label><input id="economy-rate" type="number" min="0.01" max="999999.99" step="0.01" value={economy} onChange={e => setEconomy(e.target.value)} required disabled={busy} />
          <label><input type="checkbox" checked={expressEnabled} onChange={e => setExpressEnabled(e.target.checked)} disabled={busy} /> Offer domestic Express</label>
          {expressEnabled && <><label htmlFor="express-rate">Domestic Express (USD)</label><input id="express-rate" type="number" min="0.01" max="999999.99" step="0.01" value={express} onChange={e => setExpress(e.target.value)} required disabled={busy} /></>}
          <label htmlFor="international-rate">International Standard (USD)</label><input id="international-rate" type="number" min="0.01" max="999999.99" step="0.01" value={international} onChange={e => setInternational(e.target.value)} required disabled={busy} />
          <p>No international Express. Shipping labels follow the connected store; paid delivery estimates are omitted until confirmed.</p>
          {(!marketsReady) && <p>{checking ? "Checking Shopify automatically…" : "Online profiles require a verified Shopify connection and enabled provisioning. Recheck the connection if needed."}</p>}
        </>}
        <button className="shipping-primary" type="submit" disabled={busy || !loaded || (online && (!marketsReady))}>{busy ? "Working…" : online ? "Create and verify Shopify shipping profile" : "Create contact-only profile"}</button>
      </form>
      {provisioning !== null && <section className="shipping-confirm"><h2>Markets provisioning history</h2>
        <button className="shipping-secondary" type="button" disabled={busy} onClick={loadProvisioning}>Refresh provisioning status</button>
        {provisioning.length === 0 && <p>No provisioned policies yet.</p>}
        {provisioning.map(p => <p key={p.id}>#{p.id} · {p.name} · {p.stage} · {p.isActive ? "Active" : p.stage === "Retired" ? "Retired — remote deletion verified" : "Inactive — do not recreate"} {p.collectionGid || ""} {["ReviewRequired:Collection","ReviewRequired:Finalize"].includes(p.stage) && <button className="shipping-danger" type="button" disabled={busy || !marketsReady} onClick={() => setConfirm({type:"reconcile",policy:p})}>Complete retirement</button>}</p>)}
      </section>}
      <h2>Active Shipping Profiles</h2>
      {!loaded && <p>Shipping policies not loaded.</p>}
      {loaded && items.length === 0 && <p>No active shipping policies.</p>}
      <div className="shipping-table-wrap"><table><thead><tr><th>Profile</th><th>Checkout / Shopify</th><th>Parts</th><th>Jobs</th><th>Actions</th></tr></thead>
      <tbody>{items.map(p => { const managed = provisioning?.find(x => x.id === p.id); const canRetire = managed?.stage === "Verified" && managed?.isActive; const reason = blockReason(p) || (managed && !canRetire ? "Coordinated Shopify retirement requires review" : canRetire && !marketsReady ? "Shopify connection not ready" : ""); return <tr key={p.id}>
        <td>{p.name}</td><td>{p.allowsOnlineCheckout ? (p.shopifyShippingCollectionGid ? "Collection mapped — verify rates" : p.shopifyProfileId ? "Legacy profile mapped" : "Shopify setup required") : "Contact only"}</td>
        <td>{p.partCount}</td><td>{p.jobCount}</td><td>
          {p.allowsOnlineCheckout && !p.shopifyShippingCollectionGid && <button className="shipping-secondary" type="button" disabled={busy || !loaded} onClick={() => setConfirm({ type: "collection", policy: p })}>Create Shopify collection</button>}
          <button className="shipping-danger" type="button" aria-label={(isMapped(p) ? "Retire " : "Delete ") + p.name} disabled={busy || !loaded || !!reason} onClick={() => setConfirm({ type: canRetire ? "remoteRetire" : "delete", policy: p })}>{canRetire ? "Delete from site and Shopify" : isMapped(p) ? "Retire from site" : "Delete"}</button>
          {reason && <small>{reason}</small>}
        </td></tr>; })}</tbody></table></div>
      {confirm && <section role="dialog" aria-label="Confirm shipping action" className="shipping-confirm">
        <h2>{confirm.type === "reconcile" ? "Complete interrupted retirement?" : confirm.type === "remoteRetire" ? "Delete unused profile and Shopify rates?" : confirm.type === "delete" ? (isMapped(confirm.policy) ? "Retire mapped policy from site?" : "Delete local policy?") : "Create Shopify collection?"}</h2>
        <p>{confirm.policy.name}. {confirm.type === "reconcile" ? "Rechecks every saved rate and verifies the collection is unused. If the original empty collection still exists, removes it, then finalizes the SQL retirement. No other shipping rates are changed." : confirm.type === "remoteRetire" ? "Permanently removes the dedicated Shopify shipping rates and empty collection, then retires the SQL policy. Shared rates and other collections are not targeted. Do not edit Shopify shipping while this runs." : confirm.type === "delete" ? (isMapped(confirm.policy) ? "This removes the unused policy from the website and archives its Shopify mapping. Shopify rates and collections are NOT deleted." : "Only the local unused policy is removed. No Shopify settings are changed.") : "Creates a collection in the configured store if environment safeguards permit. Rates must still be verified."}</p>
        <button className="shipping-secondary" type="button" disabled={busy} onClick={() => setConfirm(null)}>Cancel</button>
        <button className={confirm.type === "collection" ? "shipping-primary" : "shipping-danger"} type="button" disabled={busy} onClick={() => { const c = confirm; setConfirm(null); run(async () => { if (c.type === "reconcile") { try { await axios.post(API_HOST_PREFIX + "/api/shippingpolicies/markets-provisioning/" + c.policy.id + "/reconcile-retirement", { confirmation: "RECONCILE_UNUSED_SHOPIFY_SHIPPING_PROFILE" }, { withCredentials: true }); } finally { await loadProvisioning(); await load(); } } else if (c.type === "remoteRetire") { try { await axios.post(API_HOST_PREFIX + "/api/shippingpolicies/markets-provisioning/" + c.policy.id + "/retire", { confirmation: "DELETE_UNUSED_SHOPIFY_SHIPPING_PROFILE" }, { withCredentials: true }); } finally { await loadProvisioning(); await load(); } } else if (c.type === "delete") { await shipping.deleteManaged(c.policy.id, isMapped(c.policy)); } else { await shipping.createCollection(c.policy.id); } }, c.type === "reconcile" ? "Retirement completed and verified. The profile name can be reused." : c.type === "remoteRetire" ? "Shopify rates and collection deleted; local policy retired." : c.type === "delete" ? "Local policy deleted." : "Shopify collection created; verify shipping rates before publishing."); }}>Confirm</button>
      </section>}
    </main>
  );
}
