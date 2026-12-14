import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { encodeHashId } from '../utils/hashId';

const LEAD_STATUSES = [
  'New Lead',
  'Callback Requested',
  'Grey Lead',
  'Qualified',
  'Converted',
  'Lost'
];

const LEAD_SOURCES = ['Facebook', 'WhatsApp', 'Manual', 'Website', 'Instagram', 'Referral'];

function getStatusBadgeStyle(status) {
  const s = String(status || 'New Lead').toLowerCase();
  if (s === 'new lead') return { backgroundColor: '#2563eb', color: '#ffffff' };
  if (s === 'callback requested') return { backgroundColor: '#ea580c', color: '#ffffff' };
  if (s === 'grey lead') return { backgroundColor: '#9ca3af', color: '#ffffff' };
  if (s === 'qualified' || s === 'converted') return { backgroundColor: '#22c55e', color: '#ffffff' };
  if (s === 'lost') return { backgroundColor: '#ef4444', color: '#ffffff' };
  return { backgroundColor: '#2563eb', color: '#ffffff' };
}

function formatLeadDate(dateVal) {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

export default function LeadManagerView({ canDelete = true }) {
  const navigate = useNavigate();
  const [leads, setLeads] = useState([]);
  const [agents, setAgents] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [campaignFilter, setCampaignFilter] = useState('');
  const [agentFilter, setAgentFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');

  // Add Lead Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [newLead, setNewLead] = useState({
    name: '',
    phone: '',
    email: '',
    company: '',
    lead_status: 'New Lead',
    source: 'Manual',
    state: '',
    district: '',
    dl_number: '',
    gst_number: '',
    assigned_user_id: ''
  });

  const showToast = (text, type = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3200);
  };

  const fetchAll = async () => {
    try {
      setLoading(true);
      const [contactsRes, usersRes, campRes] = await Promise.all([
        api.get('/contacts', { params: { limit: 500 } }),
        api.get('/users').catch(() => ({ data: { data: [] } })),
        api.get('/campaigns').catch(() => ({ data: { campaigns: [], data: [] } }))
      ]);
      setLeads(contactsRes.data?.contacts || []);
      setAgents(usersRes.data?.data || usersRes.data?.users || []);
      setCampaigns(campRes.data?.campaigns || campRes.data?.data || []);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load leads.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const getCustom = (lead) => {
    if (!lead?.custom_fields) return {};
    if (typeof lead.custom_fields === 'string') {
      try { return JSON.parse(lead.custom_fields); } catch (_) { return {}; }
    }
    return lead.custom_fields;
  };

  const getLeadStatus = (lead) => getCustom(lead).lead_status || 'New Lead';
  const getLeadSource = (lead) => getCustom(lead).source || 'WhatsApp';
  const getLeadCompany = (lead) => getCustom(lead).company || '';
  const getLeadState = (lead) => getCustom(lead).state || '';
  const getLeadDistrict = (lead) => getCustom(lead).district || '';
  const getLeadCampaignText = (lead) => {
    if (Array.isArray(lead.campaign_names) && lead.campaign_names.length > 0) {
      return lead.campaign_names.join(', ');
    }
    const cfCamp = getCustom(lead).campaign;
    return cfCamp || '';
  };

  const availableCampaigns = useMemo(() => {
    const set = new Set(campaigns.map(c => c.name).filter(Boolean));
    leads.forEach(l => {
      if (Array.isArray(l.campaign_names)) {
        l.campaign_names.forEach(n => set.add(n));
      }
    });
    return Array.from(set).sort();
  }, [campaigns, leads]);

  const availableStates = useMemo(() => {
    const set = new Set();
    leads.forEach(l => {
      const st = getLeadState(l);
      if (st) set.add(st);
    });
    return Array.from(set).sort();
  }, [leads]);

  const availableDistricts = useMemo(() => {
    const set = new Set();
    leads.forEach(l => {
      const st = getLeadState(l);
      const dist = getLeadDistrict(l);
      if (dist && (!stateFilter || st === stateFilter)) {
        set.add(dist);
      }
    });
    return Array.from(set).sort();
  }, [leads, stateFilter]);

  const leadStats = useMemo(() => {
    const totalLeads = leads.length;
    let newAndCallback = 0;
    let qualifiedAndConverted = 0;
    let assignedLeads = 0;

    leads.forEach((lead) => {
      const st = String(getLeadStatus(lead) || '').toLowerCase();
      if (st === 'new lead' || st === 'callback requested') newAndCallback += 1;
      if (st === 'qualified' || st === 'converted') qualifiedAndConverted += 1;
      if (lead.assigned_user_id || lead.assigned_user_name) assignedLeads += 1;
    });

    return { totalLeads, newAndCallback, qualifiedAndConverted, assignedLeads };
  }, [leads]);

  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      const cf = getCustom(lead);
      const st = getLeadStatus(lead);
      const src = getLeadSource(lead);
      const comp = getLeadCompany(lead);
      const campTxt = getLeadCampaignText(lead);
      const stateVal = getLeadState(lead);
      const distVal = getLeadDistrict(lead);

      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hit =
          (lead.name || '').toLowerCase().includes(q) ||
          (lead.phone || '').toLowerCase().includes(q) ||
          (lead.email || '').toLowerCase().includes(q) ||
          comp.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (statusFilter && st !== statusFilter) return false;
      if (sourceFilter && src.toLowerCase() !== sourceFilter.toLowerCase()) return false;
      if (campaignFilter && !campTxt.toLowerCase().includes(campaignFilter.toLowerCase())) return false;
      if (agentFilter) {
        if (agentFilter === 'unassigned') {
          if (lead.assigned_user_id) return false;
        } else if (String(lead.assigned_user_id) !== String(agentFilter)) {
          return false;
        }
      }
      if (dateFrom) {
        const created = new Date(lead.created_at);
        if (created < new Date(dateFrom)) return false;
      }
      if (dateTo) {
        const created = new Date(lead.created_at);
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        if (created > end) return false;
      }
      if (stateFilter && stateVal !== stateFilter) return false;
      if (districtFilter && distVal !== districtFilter) return false;

      return true;
    });
  }, [leads, search, statusFilter, sourceFilter, campaignFilter, agentFilter, dateFrom, dateTo, stateFilter, districtFilter]);

  const handleQuickStatusUpdate = async (lead, nextStatus, e) => {
    if (e) e.stopPropagation();
    try {
      const targetId = lead.hash_id || encodeHashId(lead.id);
      const cf = getCustom(lead);
      const existingJourney = Array.isArray(cf.journey) ? cf.journey : [];
      await api.put(`/contacts/${targetId}`, {
        customFields: {
          lead_status: nextStatus,
          journey: [
            {
              id: Date.now(),
              title: `Lead status updated to ${nextStatus}`,
              subtitle: 'Updated from Lead Manager',
              timestamp: new Date().toISOString(),
              type: 'status'
            },
            ...existingJourney
          ]
        }
      });
      showToast(`Lead updated to "${nextStatus}"`);
      fetchAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update lead status.', 'error');
    }
  };

  const handleDeleteLead = async (lead, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Delete lead "${lead.name || lead.phone}"?`)) return;
    try {
      const targetId = lead.hash_id || encodeHashId(lead.id);
      await api.delete(`/contacts/${targetId}`);
      showToast('Lead deleted.');
      setLeads((prev) => prev.filter((item) => item.id !== lead.id));
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete lead.', 'error');
    }
  };

  const handleCreateLead = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!newLead.phone.trim()) {
      setFormError('Phone number is required.');
      return;
    }
    try {
      setSubmitting(true);
      const nowIso = new Date().toISOString();
      await api.post('/contacts', {
        name: newLead.name.trim() || undefined,
        phone: newLead.phone.trim(),
        email: newLead.email.trim() || undefined,
        assignedUserId: newLead.assigned_user_id ? Number(newLead.assigned_user_id) : null,
        customFields: {
          company: newLead.company.trim(),
          lead_status: newLead.lead_status,
          source: newLead.source,
          state: newLead.state.trim(),
          district: newLead.district.trim(),
          dl_number: newLead.dl_number.trim(),
          gst_number: newLead.gst_number.trim(),
          journey: [
            {
              id: Date.now(),
              title: `Lead created as ${newLead.lead_status} from ${newLead.source}`,
              subtitle: 'Added manually',
              timestamp: nowIso,
              type: 'created'
            }
          ]
        }
      });
      setShowAddModal(false);
      setNewLead({
        name: '',
        phone: '',
        email: '',
        company: '',
        lead_status: 'New Lead',
        source: 'Manual',
        state: '',
        district: '',
        dl_number: '',
        gst_number: '',
        assigned_user_id: ''
      });
      showToast('Lead added successfully!');
      fetchAll();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to add lead.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container-fluid py-2">
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            zIndex: 9999,
            background: toast.type === 'error' ? '#ef4444' : '#22c55e',
            color: '#fff',
            padding: '0.65rem 1.15rem',
            borderRadius: '8px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            fontSize: '0.88rem',
            fontWeight: 600
          }}
        >
          {toast.text}
        </div>
      )}

      {/* Top 4 KPI Stat Cards matching WhatsApp Templates & Reference */}
      <div
        className="mb-3"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '14px'
        }}
      >
        <div
          className="bg-white rounded-4 border p-3 d-flex align-items-center gap-3 shadow-sm"
          style={{ borderColor: '#e2e8f0' }}
        >
          <div
            className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
            style={{ width: '44px', height: '44px', backgroundColor: '#dcfce7', color: '#16a34a', fontSize: '1.2rem' }}
          >
            <i className="bi bi-people-fill"></i>
          </div>
          <div>
            <div className="text-secondary fw-medium" style={{ fontSize: '12.5px' }}>Total Leads</div>
            <div className="fw-bold text-dark" style={{ fontSize: '22px', lineHeight: 1.15 }}>{leadStats.totalLeads}</div>
          </div>
        </div>

        <div
          className="bg-white rounded-4 border p-3 d-flex align-items-center gap-3 shadow-sm"
          style={{ borderColor: '#e2e8f0' }}
        >
          <div
            className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
            style={{ width: '44px', height: '44px', backgroundColor: '#dcfce7', color: '#16a34a', fontSize: '1.2rem' }}
          >
            <i className="bi bi-telephone-inbound-fill"></i>
          </div>
          <div>
            <div className="text-secondary fw-medium" style={{ fontSize: '12.5px' }}>New &amp; Callback</div>
            <div className="fw-bold text-dark" style={{ fontSize: '22px', lineHeight: 1.15 }}>{leadStats.newAndCallback}</div>
          </div>
        </div>

        <div
          className="bg-white rounded-4 border p-3 d-flex align-items-center gap-3 shadow-sm"
          style={{ borderColor: '#e2e8f0' }}
        >
          <div
            className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
            style={{ width: '44px', height: '44px', backgroundColor: '#dcfce7', color: '#16a34a', fontSize: '1.2rem' }}
          >
            <i className="bi bi-check-circle-fill"></i>
          </div>
          <div>
            <div className="text-secondary fw-medium" style={{ fontSize: '12.5px' }}>Qualified &amp; Converted</div>
            <div className="fw-bold text-dark" style={{ fontSize: '22px', lineHeight: 1.15 }}>{leadStats.qualifiedAndConverted}</div>
          </div>
        </div>

        <div
          className="bg-white rounded-4 border p-3 d-flex align-items-center gap-3 shadow-sm"
          style={{ borderColor: '#e2e8f0' }}
        >
          <div
            className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
            style={{ width: '44px', height: '44px', backgroundColor: '#dcfce7', color: '#16a34a', fontSize: '1.2rem' }}
          >
            <i className="bi bi-person-check-fill"></i>
          </div>
          <div>
            <div className="text-secondary fw-medium" style={{ fontSize: '12.5px' }}>Assigned Leads</div>
            <div className="fw-bold text-dark" style={{ fontSize: '22px', lineHeight: 1.15 }}>{leadStats.assignedLeads}</div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-4 border p-4 shadow-sm" style={{ borderColor: '#e2e8f0' }}>
        {/* Header with All Leads (N) on Left + Search & Add Lead on Right */}
        <div className="d-flex align-items-center justify-content-between gap-3 flex-wrap pb-3 mb-3 border-bottom" style={{ borderColor: '#f1f5f9' }}>
          <h2 className="fw-bold text-dark mb-0" style={{ fontSize: '18.5px', letterSpacing: '-0.01em' }}>
            All Leads ({filteredLeads.length})
          </h2>

          <div className="d-flex align-items-center gap-2 flex-wrap">
            <div className="position-relative" style={{ width: '240px' }}>
              <i
                className="bi bi-search text-muted position-absolute"
                style={{ left: '11px', top: '50%', transform: 'translateY(-50%)', fontSize: '13px' }}
              ></i>
              <input
                type="text"
                className="form-control form-control-sm bg-white"
                style={{ paddingLeft: '32px', borderRadius: '8px', height: '38px', fontSize: '13px', borderColor: '#cbd5e1' }}
                placeholder="Search name, phone, email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <button
              type="button"
              className="btn fw-semibold d-inline-flex align-items-center gap-2 px-3"
              style={{
                backgroundColor: '#22c55e',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                height: '38px',
                fontSize: '13.5px',
                boxShadow: '0 1px 3px rgba(34, 197, 94, 0.25)'
              }}
              onClick={() => setShowAddModal(true)}
            >
              <i className="bi bi-plus-lg"></i>
              <span>Add Lead</span>
            </button>
          </div>
        </div>

        {/* Horizontal Scrollable Filter Bar */}
        <div
          className="mb-3"
          style={{
            display: 'flex',
            flexWrap: 'nowrap',
            overflowX: 'auto',
            gap: '10px',
            paddingBottom: '8px',
            alignItems: 'center',
            scrollbarWidth: 'thin'
          }}
        >
          <select
            className="form-select form-select-sm bg-white"
            style={{ flexShrink: 0, width: 'auto', minWidth: '140px', paddingRight: '32px', borderRadius: '8px', height: '36px', fontSize: '13px', borderColor: '#cbd5e1' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            {LEAD_STATUSES.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>

          <select
            className="form-select form-select-sm bg-white"
            style={{ flexShrink: 0, width: 'auto', minWidth: '140px', paddingRight: '32px', borderRadius: '8px', height: '36px', fontSize: '13px', borderColor: '#cbd5e1' }}
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
          >
            <option value="">All sources</option>
            {LEAD_SOURCES.map((src) => (
              <option key={src} value={src}>{src}</option>
            ))}
          </select>

          <select
            className="form-select form-select-sm bg-white"
            style={{ flexShrink: 0, width: 'auto', minWidth: '150px', paddingRight: '32px', borderRadius: '8px', height: '36px', fontSize: '13px', borderColor: '#cbd5e1' }}
            value={campaignFilter}
            onChange={(e) => setCampaignFilter(e.target.value)}
          >
            <option value="">All campaigns</option>
            {availableCampaigns.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            className="form-select form-select-sm bg-white"
            style={{ flexShrink: 0, width: 'auto', minWidth: '135px', paddingRight: '32px', borderRadius: '8px', height: '36px', fontSize: '13px', borderColor: '#cbd5e1' }}
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value)}
          >
            <option value="">All agents</option>
            <option value="unassigned">Unassigned</option>
            {agents.map((ag) => (
              <option key={ag.id} value={ag.id}>{ag.name}</option>
            ))}
          </select>

          <select
            className="form-select form-select-sm bg-white"
            style={{ flexShrink: 0, width: 'auto', minWidth: '130px', paddingRight: '32px', borderRadius: '8px', height: '36px', fontSize: '13px', borderColor: '#cbd5e1' }}
            value={stateFilter}
            onChange={(e) => {
              setStateFilter(e.target.value);
              setDistrictFilter('');
            }}
          >
            <option value="">All states</option>
            {availableStates.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>

          <select
            className="form-select form-select-sm bg-white"
            style={{ flexShrink: 0, width: 'auto', minWidth: '140px', paddingRight: '32px', borderRadius: '8px', height: '36px', fontSize: '13px', borderColor: '#cbd5e1' }}
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            disabled={availableDistricts.length === 0}
          >
            <option value="">All districts</option>
            {availableDistricts.map((dist) => (
              <option key={dist} value={dist}>{dist}</option>
            ))}
          </select>

          <input
            type="date"
            className="form-control form-control-sm bg-white"
            style={{ flexShrink: 0, width: '150px', borderRadius: '8px', height: '36px', fontSize: '12.5px', borderColor: '#cbd5e1' }}
            title="Created from"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />

          <input
            type="date"
            className="form-control form-control-sm bg-white"
            style={{ flexShrink: 0, width: '150px', borderRadius: '8px', height: '36px', fontSize: '12.5px', borderColor: '#cbd5e1' }}
            title="Created to"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
        </div>

        {/* Table */}
        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-success" role="status"></div>
            <div className="text-muted small mt-2">Loading leads...</div>
          </div>
        ) : filteredLeads.length === 0 ? (
          <div className="text-center py-5 text-muted">
            <i className="bi bi-briefcase fs-1 d-block mb-2 opacity-50"></i>
            <div className="fw-semibold text-dark">No leads found</div>
            <div className="small">Try adjusting your filters or add a new lead.</div>
          </div>
        ) : (
          <div className="table-responsive rounded-3 border" style={{ borderColor: '#e2e8f0' }}>
            <table className="table table-hover align-middle mb-0" style={{ fontSize: '13.5px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                  <th className="fw-semibold text-secondary py-3 ps-3 border-bottom text-nowrap">Name</th>
                  <th className="fw-semibold text-secondary py-3 border-bottom text-nowrap">Phone</th>
                  <th className="fw-semibold text-secondary py-3 border-bottom text-nowrap">Status</th>
                  <th className="fw-semibold text-secondary py-3 border-bottom text-nowrap">Source</th>
                  <th className="fw-semibold text-secondary py-3 border-bottom text-nowrap">Campaign</th>
                  <th className="fw-semibold text-secondary py-3 border-bottom text-nowrap">Assigned To</th>
                  <th className="fw-semibold text-secondary py-3 border-bottom text-nowrap">Location</th>
                  <th className="fw-semibold text-secondary py-3 border-bottom text-nowrap">Created</th>
                  <th
                    className="fw-semibold text-secondary py-3 pe-3 ps-3 border-bottom text-end text-nowrap"
                    style={{
                      position: 'sticky',
                      right: 0,
                      zIndex: 2,
                      backgroundColor: '#f8fafc',
                      boxShadow: '-4px 0 8px rgba(15, 23, 42, 0.05)'
                    }}
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredLeads.map((lead) => {
                  const statusVal = getLeadStatus(lead);
                  const sourceVal = getLeadSource(lead);
                  const companyVal = getLeadCompany(lead);
                  const campTxt = getLeadCampaignText(lead);
                  const stateVal = getLeadState(lead);
                  const distVal = getLeadDistrict(lead);
                  const locationTxt = [distVal, stateVal].filter(Boolean).join(', ');
                  const detailUrl = `/contacts/${lead.hash_id || encodeHashId(lead.id)}?view=lead`;
                  const isGrey = statusVal.toLowerCase() === 'grey lead';

                  return (
                    <tr
                      key={lead.id}
                      style={{ cursor: 'pointer' }}
                      onClick={() => navigate(detailUrl)}
                    >
                      <td className="py-3 ps-3 text-nowrap">
                        <span
                          className="fw-semibold"
                          style={{ color: '#16a34a' }}
                        >
                          {lead.name || 'Unnamed'}
                        </span>
                      </td>
                      <td className="py-3 text-dark text-nowrap">{lead.phone}</td>
                      <td className="py-3 text-nowrap">
                        <span
                          className="badge fw-semibold px-2 py-1"
                          style={{
                            ...getStatusBadgeStyle(statusVal),
                            borderRadius: '6px',
                            fontSize: '11.5px',
                            whiteSpace: 'nowrap',
                            lineHeight: 1.25
                          }}
                        >
                          {statusVal}
                        </span>
                      </td>
                      <td className="py-3 text-dark text-nowrap">{sourceVal}</td>
                      <td className="py-3 text-dark text-truncate" style={{ maxWidth: '150px' }}>{campTxt || '—'}</td>
                      <td className="py-3 text-secondary text-nowrap">{lead.assigned_user_name || 'Unassigned'}</td>
                      <td className="py-3 text-dark text-truncate" style={{ maxWidth: '150px' }}>{locationTxt || '—'}</td>
                      <td className="py-3 text-secondary text-nowrap" style={{ fontSize: '12.5px' }}>
                        {formatLeadDate(lead.created_at)}
                      </td>
                      <td
                        className="py-3 pe-3 ps-3 text-end text-nowrap"
                        style={{
                          position: 'sticky',
                          right: 0,
                          zIndex: 1,
                          backgroundColor: '#ffffff',
                          boxShadow: '-4px 0 8px rgba(15, 23, 42, 0.05)'
                        }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="d-inline-flex align-items-center gap-2">
                          {isGrey && (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm p-1 border-0 bg-transparent text-success"
                                title="Approve as New Lead"
                                onClick={(e) => handleQuickStatusUpdate(lead, 'New Lead', e)}
                              >
                                <i className="bi bi-check-lg"></i>
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm p-1 border-0 bg-transparent text-danger"
                                title="Mark Lost"
                                onClick={(e) => handleQuickStatusUpdate(lead, 'Lost', e)}
                              >
                                <i className="bi bi-x-lg"></i>
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm p-1 border-0 bg-transparent"
                            style={{ color: '#25D366' }}
                            title="Open WhatsApp Chat"
                            onClick={(e) => {
                              e.stopPropagation();
                              const digits = String(lead.phone || '').replace(/\D/g, '');
                              const waPhone = digits.length === 10 ? `91${digits}` : digits;
                              if (waPhone) {
                                window.open(`https://web.whatsapp.com/send?phone=${waPhone}`, '_blank', 'noopener,noreferrer');
                              }
                            }}
                          >
                            <i className="bi bi-whatsapp"></i>
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm p-1 border-0 bg-transparent text-success"
                            title="View Lead Details"
                            onClick={() => navigate(detailUrl)}
                          >
                            <i className="bi bi-eye"></i>
                          </button>
                          {!isGrey && canDelete && (
                            <button
                              type="button"
                              className="btn btn-sm p-1 border-0 bg-transparent text-danger"
                              title="Delete Lead"
                              onClick={(e) => handleDeleteLead(lead, e)}
                            >
                              <i className="bi bi-trash"></i>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Lead Modal */}
      {showAddModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            zIndex: 1050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem'
          }}
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="bg-white rounded-4 shadow-lg p-4 w-100"
            style={{ maxWidth: '600px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h5 className="fw-bold text-dark mb-0">Add New Lead</h5>
              <button type="button" className="btn-close" onClick={() => setShowAddModal(false)} />
            </div>

            {formError && <div className="alert alert-danger py-2 small">{formError}</div>}

            <form onSubmit={handleCreateLead}>
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Name</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={newLead.name}
                    onChange={(e) => setNewLead({ ...newLead, name: e.target.value })}
                    placeholder="e.g. Yuvi"
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Phone *</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    required
                    value={newLead.phone}
                    onChange={(e) => setNewLead({ ...newLead, phone: e.target.value })}
                    placeholder="e.g. 9565763089"
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Email</label>
                  <input
                    type="email"
                    className="form-control form-control-sm"
                    value={newLead.email}
                    onChange={(e) => setNewLead({ ...newLead, email: e.target.value })}
                    placeholder="email@example.com"
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Company</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={newLead.company}
                    onChange={(e) => setNewLead({ ...newLead, company: e.target.value })}
                    placeholder="Company name"
                  />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Status</label>
                  <select
                    className="form-select form-select-sm"
                    value={newLead.lead_status}
                    onChange={(e) => setNewLead({ ...newLead, lead_status: e.target.value })}
                  >
                    {LEAD_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Source</label>
                  <select
                    className="form-select form-select-sm"
                    value={newLead.source}
                    onChange={(e) => setNewLead({ ...newLead, source: e.target.value })}
                  >
                    {LEAD_SOURCES.map((src) => (
                      <option key={src} value={src}>{src}</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Assigned To</label>
                  <select
                    className="form-select form-select-sm"
                    value={newLead.assigned_user_id}
                    onChange={(e) => setNewLead({ ...newLead, assigned_user_id: e.target.value })}
                  >
                    <option value="">Unassigned</option>
                    {agents.map((ag) => (
                      <option key={ag.id} value={ag.id}>{ag.name}</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">State</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={newLead.state}
                    onChange={(e) => setNewLead({ ...newLead, state: e.target.value })}
                    placeholder="e.g. Uttar Pradesh"
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">District</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={newLead.district}
                    onChange={(e) => setNewLead({ ...newLead, district: e.target.value })}
                    placeholder="e.g. Noida"
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">DL Number</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={newLead.dl_number}
                    onChange={(e) => setNewLead({ ...newLead, dl_number: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">GST Number</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={newLead.gst_number}
                    onChange={(e) => setNewLead({ ...newLead, gst_number: e.target.value })}
                  />
                </div>
              </div>

              <div className="d-flex justify-content-end gap-2 mt-4">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary px-3"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-sm text-white fw-semibold px-4"
                  style={{ backgroundColor: '#22c55e' }}
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : 'Save Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
