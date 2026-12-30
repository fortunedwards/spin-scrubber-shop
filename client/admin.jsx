import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import config from '../shared/config.json';
import nigeriaLgas from '../shared/nigeria-lgas.json';
import './admin.css';
import './admin-responsive.css';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const statusOptions = [
  ['new', 'New'], ['confirmed', 'Confirmed'], ['sent_to_supplier', 'Sent to supplier'],
  ['dispatched', 'Dispatched'], ['delivered', 'Delivered'], ['closed', 'Closed'],
  ['no_response', 'No response'], ['cancelled', 'Cancelled'], ['out_of_stock', 'Out of stock'],
  ['delivery_failed', 'Delivery failed'], ['rejected_at_door', 'Rejected at door'],
  ['faulty_or_damaged', 'Faulty or damaged'], ['refunded', 'Refunded'],
];
const statusLabel = (value) => statusOptions.find(([key]) => key === value)?.[1] || value || 'New';
const issueStatuses = new Set(['no_response', 'cancelled', 'out_of_stock', 'delivery_failed', 'rejected_at_door', 'faulty_or_damaged', 'refunded']);
const failedStatuses = new Set(['no_response', 'cancelled', 'out_of_stock', 'delivery_failed', 'rejected_at_door', 'faulty_or_damaged']);
const money = (amount) => `₦${Number(amount || 0).toLocaleString('en-NG')}`;
const date = (value) => value ? new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const dateInput = (value) => { if (!value) return ''; const parsed = new Date(value); return Number.isNaN(parsed.valueOf()) ? '' : new Date(parsed.getTime() - parsed.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const timelineFor = (order) => [
  ...(order.activityLog || []).map((item) => ({ ...item, kind: 'activity' })),
  ...(order.statusHistory || []).map((item) => ({ ...item, kind: 'status' })),
].sort((a, b) => new Date(b.at) - new Date(a.at));

function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('easyhome-admin-token') || '');
  const [sidebarMinimized, setSidebarMinimized] = useState(() => localStorage.getItem('easyhome-admin-sidebar') === 'minimized');
  const [accountId, setAccountId] = useState(() => sessionStorage.getItem('easyhome-admin-user') || 'staff-1');
  const [user, setUser] = useState(null);
  const [users, setUsers] = useState([]);
  const [draftPassword, setDraftPassword] = useState('');
  const [draftUser, setDraftUser] = useState('staff-1');
  const [orders, setOrders] = useState([]);
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [error, setError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(null);

  function toggleSidebar() {
    const next = !sidebarMinimized;
    setSidebarMinimized(next);
    localStorage.setItem('easyhome-admin-sidebar', next ? 'minimized' : 'expanded');
  }

  async function request(path, options = {}, credential = token) {
    const response = await fetch(`${API_BASE}${path}`, { ...options, headers: { ...(credential ? { Authorization: `Bearer ${credential}` } : {}), ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
    return body;
  }
  async function refresh() {
    if (!token || !user) return;
    setError('');
    try { setOrders(await request('/api/admin/orders')); }
    catch (err) { setError(err.message); }
  }
  useEffect(() => {
    if (!token) return;
    let active = true;
    (async () => {
      try {
        const session = await request('/api/admin/session', {}, token);
        const list = await request('/api/admin/orders', {}, token);
        if (active) { setUser(session.user); setUsers(session.users); setOrders(list); setError(''); }
      } catch (err) {
        if (!active) return;
        sessionStorage.removeItem('easyhome-admin-token'); sessionStorage.removeItem('easyhome-admin-user');
        setToken(''); setUser(null); setError(err.message === 'Unauthorised' ? 'Your staff session expired. Sign in again.' : err.message);
      }
    })();
    return () => { active = false; };
  }, [token, accountId]);
  useEffect(() => {
    if (selected) setForm({ ...selected, assignedTo: selected.assignedTo || user?.id || '', followUpAt: dateInput(selected.followUpAt), deliveryDate: dateInput(selected.deliveryDate), refundDate: dateInput(selected.refundDate) });
    else setForm(null);
  }, [selected, user]);

  const visible = useMemo(() => orders.filter((order) => {
    const matchesStatus = filter === 'all' || (order.status || 'new') === filter;
    const matchesOwner = ownerFilter === 'all' || (ownerFilter === 'unassigned' ? !order.assignedTo : order.assignedTo === ownerFilter);
    const haystack = `${order.id} ${order.name} ${order.phone} ${order.address} ${order.city} ${order.state} ${order.issueReason || ''}`.toLowerCase();
    return matchesStatus && matchesOwner && haystack.includes(query.toLowerCase().trim());
  }), [orders, filter, ownerFilter, query]);
  const stats = useMemo(() => {
    const recent = new Date(Date.now() - 7 * 86400000);
    const events = orders.flatMap((order) => (order.statusHistory || []).map((event) => ({ ...event, order })));
    const thisWeek = events.filter((event) => new Date(event.at) >= recent);
    const latestFailureByOrder = new Map();
    for (const event of thisWeek.filter((item) => failedStatuses.has(item.status))) latestFailureByOrder.set(event.order.id, event);
    const failed = [...latestFailureByOrder.values()];
    const failureReasons = Object.entries(failed.reduce((counts, event) => {
      const reason = event.issueReason?.trim() || statusLabel(event.status);
      counts[reason] = (counts[reason] || 0) + 1;
      return counts;
    }, {})).sort((a, b) => b[1] - a[1]);
    return {
      all: orders.length,
      new: orders.filter((order) => (order.status || 'new') === 'new').length,
      active: orders.filter((order) => !['closed', 'cancelled', 'refunded'].includes(order.status)).length,
      confirmed: new Set(thisWeek.filter((event) => event.status === 'confirmed').map((event) => event.order.id)).size,
      delivered: new Set(thisWeek.filter((event) => event.status === 'delivered').map((event) => event.order.id)).size,
      failed: failed.length,
      late: orders.filter((order) => order.followUpAt && new Date(order.followUpAt) < new Date() && !['closed', 'cancelled', 'refunded'].includes(order.status)).length,
      revenue: orders.filter((order) => !['cancelled', 'refunded'].includes(order.status)).reduce((sum, order) => sum + Number(order.total || 0), 0),
      failureReasons,
    };
  }, [orders]);

  async function login(event) {
    event.preventDefault(); setLoginBusy(true); setError('');
    try {
      const auth = await request('/api/admin/login', { method: 'POST', body: JSON.stringify({ staffId: draftUser, password: draftPassword }) }, '');
      const session = await request('/api/admin/session', {}, auth.token);
      const list = await request('/api/admin/orders', {}, auth.token);
      sessionStorage.setItem('easyhome-admin-token', auth.token); sessionStorage.setItem('easyhome-admin-user', session.user.id);
      setToken(auth.token); setAccountId(session.user.id); setUser(session.user); setUsers(session.users); setOrders(list); setDraftPassword('');
    } catch (err) { setError(err.message === 'Failed to fetch' ? 'Could not reach the Railway API. Check its URL and CORS settings.' : err.message || 'Sign-in failed. Check the selected name and password.'); }
    finally { setLoginBusy(false); }
  }
  function logout() {
    request('/api/admin/logout', { method: 'POST' }).catch(() => {});
    sessionStorage.removeItem('easyhome-admin-token'); sessionStorage.removeItem('easyhome-admin-user');
    setToken(''); setUser(null); setOrders([]); setSelected(null);
  }
  async function saveOrder(event) {
    event.preventDefault(); if (!form) return;
    setSaving(true); setError('');
    try {
      const payload = {
        name: form.name, phone: form.phone, address: form.address, state: form.state, city: form.city,
        notes: form.notes || '', adminNotes: form.adminNotes || '', quantity: Number(form.quantity), status: form.status || 'new',
        assignedTo: form.assignedTo || '', followUpAt: form.followUpAt || '', issueReason: form.issueReason || '',
        riderName: form.riderName || '', riderPhone: form.riderPhone || '', deliveryDate: form.deliveryDate || '',
        refundAmount: Number(form.refundAmount || 0), refundDate: form.refundDate || '',
      };
      const updated = await request(`/api/admin/orders/${encodeURIComponent(form.id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
      setOrders((old) => old.map((order) => order.id === updated.id ? updated : order)); setSelected(updated);
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }
  function exportCsv() {
    const columns = ['id', 'createdAt', 'status', 'assignedTo', 'followUpAt', 'name', 'phone', 'address', 'state', 'city', 'quantity', 'total', 'savings', 'deliveryDate', 'riderName', 'riderPhone', 'issueReason', 'refundAmount', 'refundDate', 'notes', 'adminNotes'];
    const cell = (value) => { const raw = String(value ?? ''); const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw; return `"${safe.replaceAll('"', '""')}"`; };
    const csv = [columns.map(cell).join(','), ...visible.map((order) => columns.map((key) => cell(order[key])).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `easy-home-orders-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); URL.revokeObjectURL(url);
  }
  function copy(text) { navigator.clipboard?.writeText(text).catch(() => {}); }
  function patchForm(key, value) { setForm((current) => ({ ...current, [key]: value })); }
  function messageFor(order) {
    const total = money(config.bundlePrices[Number(form.quantity) - 1] || order.total);
    const arriving = form.deliveryDate ? date(form.deliveryDate) : 'within 3–5 working days';
    const rider = [form.riderName, form.riderPhone].filter(Boolean).join(' · ');
    const messages = {
      new: `Hi ${form.name}, we got your order ${form.id}. Can we confirm it?`,
      confirmed: `Confirmed: ${total}, free delivery, payment on delivery. Expected ${arriving}.`,
      sent_to_supplier: 'Your order is being prepared.',
      dispatched: `Your order is on the way. Rider: ${rider || '[name and number]'}.`,
      delivered: 'Has it arrived? Was payment collected? Does it work well?',
      closed: 'How is your scrubber working for you? We would appreciate a review.',
      no_response: `Hi ${form.name}, we have been trying to confirm order ${form.id}. Please reply if you still want it.`,
      cancelled: `Order ${form.id} has been cancelled. Reason: ${form.issueReason || '[reason]'}.`,
      out_of_stock: `The scrubber is temporarily out of stock. Would you prefer a new delivery date or a refund?`,
      delivery_failed: `We could not complete delivery for order ${form.id}. Reason: ${form.issueReason || '[reason]'}. Can we reschedule once?`,
      rejected_at_door: `We were told order ${form.id} was rejected at the door. Could you share the reason?`,
      faulty_or_damaged: `We are sorry there is a problem with your scrubber. Please send us a short video so we can arrange a replacement or refund.`,
      refunded: `Your refund of ${money(form.refundAmount)} for order ${form.id} was sent on ${form.refundDate || '[date]'}.`,
    };
    return messages[form.status] || messages.new;
  }

  if (!token || !user) return <main className="login-page"><form className="login-card" onSubmit={login}><div className="admin-brand"><i /> Easy Home <span>ADMIN</span></div><p className="eyebrow">ORDER OPERATIONS</p><h1>Sign in to your dashboard</h1><p className="subtle">Choose your name and enter your staff password.</p>{error && <div className="login-error" role="alert">{error}</div>}<div className="staff-tabs" role="tablist" aria-label="Staff name"><button type="button" role="tab" aria-selected={draftUser === 'staff-1'} className={`staff-tab ${draftUser === 'staff-1' ? 'selected' : ''}`} onClick={() => setDraftUser('staff-1')}>Fortune O.</button><button type="button" role="tab" aria-selected={draftUser === 'staff-2'} className={`staff-tab ${draftUser === 'staff-2' ? 'selected' : ''}`} onClick={() => setDraftUser('staff-2')}>Mosunmola O.</button></div><label htmlFor="admin-password">Password</label><input id="admin-password" type="password" autoComplete="current-password" value={draftPassword} onChange={(event) => setDraftPassword(event.target.value)} required minLength={12} /><button className="primary" type="submit" disabled={loginBusy}>{loginBusy ? 'Signing in…' : 'Open dashboard'} <span>→</span></button><a className="back-link" href="/">← Return to storefront</a></form></main>;

  return <div className={`admin-shell ${sidebarMinimized ? 'sidebar-minimized' : ''}`}>
    <aside className="sidebar"><a className="admin-brand" href="/" aria-label="Easy Home admin dashboard" title="Easy Home admin dashboard"><i /> Easy Home <span>ADMIN</span></a><button type="button" className="sidebar-toggle" onClick={toggleSidebar} aria-expanded={!sidebarMinimized} aria-label={sidebarMinimized ? 'Expand sidebar' : 'Collapse sidebar'} title={sidebarMinimized ? 'Expand sidebar' : 'Collapse sidebar'}><b>{sidebarMinimized ? '›' : '‹'}</b><span>{sidebarMinimized ? 'Expand sidebar' : 'Collapse sidebar'}</span></button><div className="side-label">WORKSPACE</div><a className="side-link active" href="#orders" aria-label="Orders" title="Orders">▤ <span>Orders</span><b>{stats.new}</b></a><a className="side-link" href="#weekly" aria-label="Weekly report" title="Weekly report">◷ <span>Weekly report</span></a><div className="side-foot"><div className="secure"><span>●</span> Signed in as <strong>{user.name}</strong></div><button className="quiet-button" onClick={logout}>Sign out</button></div></aside>
    <main className="admin-main"><header className="topbar"><div><a href="/" className="mobile-brand">← Storefront</a><p className="eyebrow">EASY HOME / OPERATIONS</p><h1>Order dashboard</h1></div><div className="top-actions"><span className="signed-in-chip"><i /> {user.name}</span><button className="quiet-button" onClick={refresh}>↻ <span className="desktop-only">Refresh</span></button><button className="primary export" onClick={exportCsv}>↓ <span>Export CSV</span></button></div></header>
      <button className="quiet-button mobile-signout" onClick={logout}>Sign out</button>
      {error && <div className="alert" role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss">×</button></div>}
      <section className="stat-grid" id="overview"><article className="stat-card"><span>All orders</span><strong>{stats.all}</strong><small>Orders received</small></article><article className="stat-card"><span>Needs attention</span><strong>{stats.new}</strong><small>New and uncontacted</small></article><article className="stat-card"><span>Active follow-ups</span><strong>{stats.active}</strong><small>{stats.late} follow-ups overdue</small></article><article className="stat-card"><span>Order value</span><strong>{money(stats.revenue)}</strong><small>Excludes cancelled and refunded</small></article></section>
      <section className="weekly-panel" id="weekly"><div className="weekly-heading"><div><p className="eyebrow">LAST 7 DAYS</p><h2>Weekly outcomes</h2></div><span>Updated from status history</span></div><div className="weekly-stats"><div><span>Confirmed</span><strong>{stats.confirmed}</strong></div><div><span>Delivered</span><strong>{stats.delivered}</strong></div><div><span>Failed or exception</span><strong>{stats.failed}</strong></div></div><div className="failure-breakdown"><strong>Failure reasons</strong>{stats.failureReasons.length ? stats.failureReasons.map(([reason, count]) => <span key={reason}>{reason} <b>{count}</b></span>) : <small>No failed orders recorded this week.</small>}</div></section>
      <section className="orders-panel" id="orders"><div className="panel-heading"><div><p className="eyebrow">FULFILMENT</p><h2>Customer orders</h2></div><span className="order-count">{visible.length} shown</span></div><div className="toolbar"><label className="search-box"><span>⌕</span><input type="search" placeholder="Search name, order ID, phone, location…" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label className="filter-label"><span>Status</span><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All statuses</option>{statusOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label className="filter-label"><span>Owner</span><select value={ownerFilter} onChange={(event) => setOwnerFilter(event.target.value)}><option value="all">All staff</option><option value="unassigned">Unassigned</option>{users.map((staff) => <option key={staff.id} value={staff.id}>{staff.name}</option>)}</select></label></div>
        <div className="table-wrap"><table><thead><tr><th>ORDER</th><th>CUSTOMER</th><th>OWNER / FOLLOW-UP</th><th>DELIVERY</th><th>TOTAL</th><th>STATUS</th><th>RECEIVED</th><th /></tr></thead><tbody>{visible.map((order) => <tr key={order.id} onClick={() => setSelected(order)} tabIndex="0" onKeyDown={(event) => event.key === 'Enter' && setSelected(order)}><td><strong>{order.id}</strong><small>{order.quantity} {order.quantity === 1 ? 'unit' : 'units'}</small></td><td><strong>{order.name}</strong><small>{order.phone}</small></td><td><strong>{users.find((staff) => staff.id === order.assignedTo)?.name || 'Unassigned'}</strong><small className={order.followUpAt && new Date(order.followUpAt) < new Date() ? 'overdue' : ''}>{order.followUpAt ? `Next: ${date(order.followUpAt)}` : 'No reminder set'}</small></td><td>{order.city}, {order.state}<small className="address-cut">{order.address}</small></td><td><strong>{money(order.total)}</strong><small>Save {money(order.savings)}</small></td><td><span className={`status status-${order.status || 'new'}`}>{statusLabel(order.status)}</span></td><td>{date(order.createdAt)}</td><td><button className="row-open" aria-label={`Open ${order.id}`}>→</button></td></tr>)}</tbody></table>{visible.length === 0 && <div className="empty-state"><span>▤</span><strong>{orders.length ? 'No matching orders' : 'No orders yet'}</strong><p>{orders.length ? 'Try another search, status or owner filter.' : 'New customer orders will appear here.'}</p></div>}</div><p className="privacy-note">Each order has one current status and one assigned owner. Changes are recorded with the staff member and time.</p>
      </section>
    </main>
    {selected && form && <div className="drawer-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setSelected(null)}><aside className="order-drawer" aria-label={`Order ${selected.id}`}><header className="drawer-head"><div><p className="eyebrow">ORDER DETAILS</p><h2>{selected.id}</h2></div><button className="close-button" onClick={() => setSelected(null)} aria-label="Close details">×</button></header><div className="drawer-scroll"><div className="drawer-summary"><span className={`status status-${form.status || 'new'}`}>{statusLabel(form.status)}</span><span>Received {date(selected.createdAt)}</span></div><div className="price-summary"><div><span>{form.quantity} {Number(form.quantity) === 1 ? 'unit' : 'units'} · free delivery · pay on delivery</span><strong>{money(config.bundlePrices[Number(form.quantity) - 1] || selected.total)}</strong></div><small><s>{money(config.originalPrice * Number(form.quantity))}</s> · Saves {money(config.originalPrice * Number(form.quantity) - (config.bundlePrices[Number(form.quantity) - 1] || selected.total))}</small></div>
      <form className="edit-form" onSubmit={saveOrder}><h3>Follow-up owner</h3><label>Assigned staff member<select value={form.assignedTo || ''} onChange={(event) => patchForm('assignedTo', event.target.value)}><option value="">Unassigned</option>{users.map((staff) => <option key={staff.id} value={staff.id}>{staff.name}{staff.id === user.id ? ' (you)' : ''}</option>)}</select></label><label>Next follow-up reminder<input type="datetime-local" value={form.followUpAt || ''} onChange={(event) => patchForm('followUpAt', event.target.value)} /><small>Set a reminder for the next call or delivery check.</small></label>
      <h3>One current status</h3><label>Order status<select value={form.status || 'new'} onChange={(event) => { const nextStatus = event.target.value; patchForm('status', nextStatus); if (!form.followUpAt && ['new', 'no_response', 'delivered'].includes(nextStatus)) { const hours = nextStatus === 'no_response' ? 48 : nextStatus === 'delivered' ? 72 : 1; patchForm('followUpAt', dateInput(new Date(Date.now() + hours * 3600000).toISOString())); } }}>{statusOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><p className="status-guidance">{form.status === 'new' && 'Contact quickly, ideally within an hour during working hours.'}{form.status === 'confirmed' && 'Check delivery address, bundle total and delivery date. Payment is on delivery; delivery is free.'}{form.status === 'sent_to_supplier' && 'Confirm stock and ask the supplier for a tested unit.'}{form.status === 'dispatched' && 'Record the rider’s name and phone before marking dispatched.'}{form.status === 'delivered' && 'Confirm receipt and that payment reached you.'}{form.status === 'closed' && 'Follow up after 2–3 days and ask for a review.'}{form.status === 'no_response' && 'Call and message 2–3 times over 48 hours. Do not dispatch until confirmed.'}{form.status === 'out_of_stock' && 'Tell the customer now and offer a new date or refund.'}{form.status === 'delivery_failed' && 'Find the reason, reschedule once and agree who pays any extra fee.'}{form.status === 'rejected_at_door' && 'Record why and confirm the unit is returning to the supplier.'}{form.status === 'faulty_or_damaged' && 'Ask for a video, then arrange a replacement or refund.'}{form.status === 'refunded' && 'Record refund amount and date, then send proof.'}{form.status === 'cancelled' && 'Record the reason. If sent to supplier, ask them to stop it immediately.'}</p>
      {issueStatuses.has(form.status) && <label>Reason / incident notes<textarea placeholder="Record what happened and the agreed next action" value={form.issueReason || ''} onChange={(event) => patchForm('issueReason', event.target.value)} required /></label>}
      {form.status === 'dispatched' && <div className="field-row"><label>Rider name<input value={form.riderName || ''} onChange={(event) => patchForm('riderName', event.target.value)} required /></label><label>Rider phone<input value={form.riderPhone || ''} onChange={(event) => patchForm('riderPhone', event.target.value)} required /></label></div>}
      {['confirmed', 'sent_to_supplier', 'dispatched'].includes(form.status) && <label>Expected delivery date<input type="date" value={(form.deliveryDate || '').slice(0, 10)} onChange={(event) => patchForm('deliveryDate', event.target.value)} /><small>Nationwide delivery usually takes 3–5 working days.</small></label>}
      {form.status === 'refunded' && <div className="field-row"><label>Refund amount (₦)<input type="number" min="1" value={form.refundAmount || ''} onChange={(event) => patchForm('refundAmount', event.target.value)} required /></label><label>Refund date<input type="date" value={(form.refundDate || '').slice(0, 10)} onChange={(event) => patchForm('refundDate', event.target.value)} required /></label></div>}
      <div className="message-box"><div><strong>Suggested customer message</strong><button type="button" onClick={() => copy(messageFor(selected))}>Copy message</button></div><p>{messageFor(selected)}</p></div>
      <h3>Customer & delivery details</h3><label>Full name<input value={form.name || ''} onChange={(event) => patchForm('name', event.target.value)} required /></label><label>Phone number<div className="input-action"><input value={form.phone || ''} onChange={(event) => patchForm('phone', event.target.value)} required /><button type="button" onClick={() => copy(form.phone || '')}>Copy</button></div></label><label>Delivery address<div className="input-action"><textarea value={form.address || ''} onChange={(event) => patchForm('address', event.target.value)} required /><button type="button" onClick={() => copy(`${form.address}, ${form.city}, ${form.state}`)}>Copy</button></div></label><div className="field-row"><label>State<select value={form.state || ''} onChange={(event) => { patchForm('state', event.target.value); patchForm('city', ''); }}>{config.states.map((state) => <option key={state}>{state}</option>)}</select></label><label>City / LGA<select value={form.city || ''} onChange={(event) => patchForm('city', event.target.value)} required><option value="">Select LGA</option>{(nigeriaLgas.lgasByState[form.state] || []).map((city) => <option key={city}>{city}</option>)}</select></label></div><label>Quantity<select value={form.quantity} onChange={(event) => patchForm('quantity', Number(event.target.value))}>{Array.from({ length: config.maxQuantity }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} · {money(config.bundlePrices[index])} · free delivery</option>)}</select></label><label>Customer delivery notes<textarea value={form.notes || ''} onChange={(event) => patchForm('notes', event.target.value)} /></label><label>Private staff notes<textarea placeholder="Call outcome, supplier reference, return or replacement tracking…" value={form.adminNotes || ''} onChange={(event) => patchForm('adminNotes', event.target.value)} /><small>Visible only to staff signed into the dashboard.</small></label><button className="primary save-button" disabled={saving}>{saving ? 'Saving…' : 'Save order and follow-up'}</button></form>
      <section className="timeline"><h3>Activity and status history</h3>{(timelineFor(selected).length ? timelineFor(selected) : [{ kind: 'status', status: selected.status || 'new', at: selected.createdAt }]).map((item, index) => <div className="timeline-item" key={`${item.kind}-${item.at}-${index}`}><i /><div><strong>{item.kind === 'status' ? `Status: ${statusLabel(item.status)}${item.issueReason ? ` — ${item.issueReason}` : ''}` : item.text}</strong><small>{item.by?.name || 'System'} · {date(item.at)}</small></div></div>)}</section><div className="drawer-contact"><a className="whatsapp-link" href={`https://wa.me/${String(form.phone || '').replace(/\D/g, '').replace(/^0/, '234')}`} target="_blank" rel="noreferrer">Contact customer on WhatsApp ↗</a></div></div></aside></div>}
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
