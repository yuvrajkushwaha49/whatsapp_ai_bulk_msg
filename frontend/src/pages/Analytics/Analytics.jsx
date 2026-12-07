import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import api from '../../services/api';
import OverviewTab from './tabs/OverviewTab';
import CampaignsTab from './tabs/CampaignsTab';
import MessagesTab from './tabs/MessagesTab';
import TemplatesTab from './tabs/TemplatesTab';
import '../../styles/analytics.css';

export default function Analytics() {
  const [activeTab, setActiveTab] = useState('overview');
  const [timeRange, setTimeRange] = useState('Last 7 Days');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);

  const [dashboardStats, setDashboardStats] = useState(null);
  const [campaignsData, setCampaignsData] = useState(null);
  const [messagesData, setMessagesData] = useState(null);
  const [templatesData, setTemplatesData] = useState(null);
  const [campaignsList, setCampaignsList] = useState([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState('');
  const [interactiveButtons, setInteractiveButtons] = useState([]);

  const showToast = (type, text) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const loadAllData = async (isManual = false) => {
    try {
      if (isManual) setRefreshing(true);
      setLoading(true);

      const [dashRes, campRes, msgRes, tplRes, listRes, ibRes] = await Promise.allSettled([
        api.get('/analytics/dashboard', { params: { timeRange } }),
        api.get('/analytics/campaigns', { params: { timeRange } }),
        api.get('/analytics/messages', { params: { timeRange } }),
        api.get('/analytics/templates'),
        api.get('/campaigns'),
        api.get('/interactive-buttons')
      ]);

      if (dashRes.status === 'fulfilled' && dashRes.value.data?.success) {
        setDashboardStats(dashRes.value.data.data);
      }
      if (campRes.status === 'fulfilled' && campRes.value.data?.success) {
        setCampaignsData(campRes.value.data.data);
      }
      if (msgRes.status === 'fulfilled' && msgRes.value.data?.success) {
        setMessagesData(msgRes.value.data.data);
      }
      if (tplRes.status === 'fulfilled' && tplRes.value.data?.success) {
        setTemplatesData(tplRes.value.data.data);
      }
      if (listRes.status === 'fulfilled' && listRes.value.data?.success) {
        setCampaignsList(listRes.value.data.data || []);
      }
      if (ibRes.status === 'fulfilled' && ibRes.value.data?.success) {
        const ibPayload = ibRes.value.data.data;
        setInteractiveButtons(Array.isArray(ibPayload?.buttons) ? ibPayload.buttons : (Array.isArray(ibPayload) ? ibPayload : []));
      }

      if (isManual) {
        showToast('success', 'Analytics data refreshed from database.');
      }
    } catch (err) {
      console.error('[Analytics] Error fetching analytics data:', err);
      showToast('danger', 'Failed to fetch analytics from database.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, [timeRange]);

  const handleExportCsv = async () => {
    try {
      setExporting(true);
      const res = await api.get('/analytics/export', {
        params: { timeRange },
        responseType: 'blob'
      });

      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      const dateStr = new Date().toISOString().slice(0, 10);
      link.setAttribute('download', `analytics_report_${dateStr}.csv`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);

      showToast('success', 'Analytics report exported successfully.');
    } catch (err) {
      console.error('[Analytics] Export failed:', err);
      showToast('danger', 'Failed to export analytics report.');
    } finally {
      setExporting(false);
    }
  };

  const selectedCampaign = useMemo(
    () => campaignsList.find((c) => String(c.id) === String(selectedCampaignId)) || null,
    [campaignsList, selectedCampaignId]
  );

  const summaryMetrics = useMemo(() => {
    const sourceList = selectedCampaign ? [selectedCampaign] : campaignsList;
    if (sourceList.length > 0) {
      const totalCamps = selectedCampaign ? 1 : sourceList.length;
      const recipients = sourceList.reduce((s, c) => s + Number(c.total_recipients || 0), 0);
      const sent = sourceList.reduce((s, c) => s + Number(c.sent_count || 0), 0);
      const delivered = sourceList.reduce((s, c) => s + Number(c.delivered_count || 0), 0);
      const read = sourceList.reduce((s, c) => s + Number(c.read_count || 0), 0);
      const failed = sourceList.reduce((s, c) => s + Number(c.failed_count || 0), 0);
      const delRateVal = sent > 0 ? ((delivered / sent) * 100).toFixed(1) : '0.0';
      const readRateVal = delivered > 0 ? ((read / delivered) * 100).toFixed(1) : '0.0';
      return {
        campaigns: totalCamps,
        recipients,
        sent,
        delivered,
        read,
        failed,
        deliveryRate: delRateVal,
        readRate: readRateVal
      };
    }

    const k = dashboardStats?.kpis || {};
    return {
      campaigns: Number(k.totalCampaigns || 0),
      recipients: Number(k.totalRecipients || k.messagesSent || 0),
      sent: Number(k.messagesSent || 0),
      delivered: Number(k.messagesDelivered || 0),
      read: Number(k.messagesRead || 0),
      failed: Number(k.messagesFailed || 0),
      deliveryRate: Number(k.deliveryRate || 0).toFixed(1),
      readRate: Number(k.readRate || 0).toFixed(1)
    };
  }, [campaignsList, selectedCampaign, dashboardStats]);

  const interactiveMetrics = useMemo(() => {
    const totalTaps = interactiveButtons.reduce((s, b) => s + Number(b.click_count ?? b.taps_count ?? b.taps ?? 0), 0);
    const msgsWithButtons = summaryMetrics.sent > 0 ? summaryMetrics.sent : interactiveButtons.length;
    const tapRate = msgsWithButtons > 0 ? Math.round((totalTaps / msgsWithButtons) * 100) : 0;

    const chartRows = [];
    interactiveButtons.forEach((b) => {
      const setTaps = Number(b.click_count ?? b.taps_count ?? b.taps ?? 0);
      const opts = Array.isArray(b.buttons_data) && b.buttons_data.length > 0
        ? b.buttons_data
        : [{ label: b.button_text || b.title || 'Button' }];
      opts.forEach((opt, idx) => {
        const label = opt.label || b.title || `Option ${idx + 1}`;
        const optTaps = opt.taps !== undefined ? Number(opt.taps) : (idx === 0 ? setTaps : 0);
        chartRows.push({ name: label, taps: optTaps });
      });
    });

    const sorted = [...chartRows].sort((a, b) => b.taps - a.taps);
    const topItem = sorted[0] || null;

    return {
      msgsWithButtons,
      totalTaps,
      tapRate,
      peopleResponded: totalTaps,
      chartRows: chartRows.slice(0, 8),
      topItem
    };
  }, [interactiveButtons, summaryMetrics.sent]);

  const renderTintedKpi = (label, value, icon, borderColor, bgColor, iconBg, iconColor) => (
    <div
      className="rounded-3 p-3 d-flex align-items-center gap-3 h-100"
      style={{
        backgroundColor: bgColor,
        border: `1px solid ${borderColor}30`,
        borderLeft: `3px solid ${borderColor}`
      }}
    >
      <div
        className="d-flex align-items-center justify-content-center flex-shrink-0"
        style={{
          width: '36px',
          height: '36px',
          borderRadius: '50%',
          backgroundColor: iconBg,
          color: iconColor,
          fontSize: '15px'
        }}
      >
        <i className={`bi ${icon}`}></i>
      </div>
      <div>
        <div className="fw-bold text-dark" style={{ fontSize: '20px', lineHeight: 1.15 }}>
          {value}
        </div>
        <div className="text-muted" style={{ fontSize: '12px' }}>
          {label}
        </div>
      </div>
    </div>
  );

  return (
    <div className="container-fluid py-2 pb-5">
      {/* Toast Alert */}
      {toastMsg && (
        <div
          className={`alert alert-${toastMsg.type} alert-dismissible fade show shadow-sm position-fixed top-0 end-0 m-3 z-3`}
          role="alert"
          style={{ maxWidth: '420px', zIndex: 1080 }}
        >
          <div className="d-flex align-items-center gap-2">
            <i className={`bi ${toastMsg.type === 'success' ? 'bi-check-circle-fill' : 'bi-info-circle-fill'}`}></i>
            <span>{toastMsg.text}</span>
          </div>
          <button type="button" className="btn-close" onClick={() => setToastMsg(null)}></button>
        </div>
      )}

      {/* Card 1: Analytics Overview */}
      <div className="bg-white rounded-4 border p-4 shadow-sm mb-4">
        <div className="d-flex align-items-center justify-content-between gap-3 flex-wrap mb-4">
          <h2 className="fw-bold text-dark mb-0" style={{ fontSize: '18.5px' }}>
            Analytics
          </h2>

          <div className="d-flex align-items-center gap-2 flex-wrap">
            <select
              className="form-select form-select-sm"
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value)}
              style={{ borderRadius: '8px', minWidth: '140px', height: '36px', fontSize: '13px' }}
            >
              <option value="Today">Today</option>
              <option value="Last 7 Days">Last 7 Days</option>
              <option value="Last 30 Days">Last 30 Days</option>
              <option value="This Month">This Month</option>
            </select>

            <button
              type="button"
              onClick={() => loadAllData(true)}
              disabled={refreshing}
              className="btn btn-sm fw-semibold d-inline-flex align-items-center gap-1 px-3"
              style={{
                borderRadius: '8px',
                border: '1px solid #86efac',
                backgroundColor: '#ffffff',
                color: '#16a34a',
                height: '36px',
                fontSize: '13px'
              }}
            >
              <i className={`bi bi-arrow-clockwise ${refreshing ? 'spin' : ''}`}></i>
              <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exporting}
              className="btn btn-sm fw-semibold d-inline-flex align-items-center gap-1 px-3"
              style={{
                borderRadius: '8px',
                backgroundColor: '#22c55e',
                color: '#ffffff',
                border: 'none',
                height: '36px',
                fontSize: '13px'
              }}
            >
              {exporting ? (
                <span className="spinner-border spinner-border-sm" role="status"></span>
              ) : (
                <i className="bi bi-download"></i>
              )}
              <span>Export Report</span>
            </button>
          </div>
        </div>

        {/* 8 KPI Cards Grid (2x4) */}
        <div className="row g-3 mb-4">
          <div className="col-12 col-sm-6 col-lg-3">
            {renderTintedKpi('Campaigns', summaryMetrics.campaigns.toLocaleString(), 'bi-megaphone', '#a855f7', '#faf5ff', '#f3e8ff', '#9333ea')}
          </div>
          <div className="col-12 col-sm-6 col-lg-3">
            {renderTintedKpi('Recipients', summaryMetrics.recipients.toLocaleString(), 'bi-people', '#06b6d4', '#ecfeff', '#cffafe', '#0891b2')}
          </div>
          <div className="col-12 col-sm-6 col-lg-3">
            {renderTintedKpi('Sent', summaryMetrics.sent.toLocaleString(), 'bi-send', '#818cf8', '#eef2ff', '#e0e7ff', '#4f46e5')}
          </div>
          <div className="col-12 col-sm-6 col-lg-3">
            {renderTintedKpi('Delivered', summaryMetrics.delivered.toLocaleString(), 'bi-check-circle', '#22c55e', '#f0fdf4', '#dcfce7', '#16a34a')}
          </div>
          <div className="col-12 col-sm-6 col-lg-3">
            {renderTintedKpi('Read', summaryMetrics.read.toLocaleString(), 'bi-eye', '#3b82f6', '#eff6ff', '#dbeafe', '#2563eb')}
          </div>
          <div className="col-12 col-sm-6 col-lg-3">
            {renderTintedKpi('Failed', summaryMetrics.failed.toLocaleString(), 'bi-x-circle', '#ef4444', '#fef2f2', '#fee2e2', '#dc2626')}
          </div>
          <div className="col-12 col-sm-6 col-lg-3">
            {renderTintedKpi('Delivery Rate', `${summaryMetrics.deliveryRate}%`, 'bi-graph-up', '#14b8a6', '#f0fdfa', '#ccfbf1', '#0d9488')}
          </div>
          <div className="col-12 col-sm-6 col-lg-3">
            {renderTintedKpi('Read Rate', `${summaryMetrics.readRate}%`, 'bi-percent', '#f97316', '#fff7ed', '#ffedd5', '#ea580c')}
          </div>
        </div>

        {/* Campaign Selector */}
        <div style={{ maxWidth: '380px' }}>
          <label className="form-label text-dark fw-semibold mb-1" style={{ fontSize: '13.5px' }}>
            View a campaign&apos;s send activity
          </label>
          <select
            className="form-select"
            style={{ borderRadius: '8px', fontSize: '13.5px', height: '40px' }}
            value={selectedCampaignId}
            onChange={(e) => setSelectedCampaignId(e.target.value)}
          >
            <option value="">Select a campaign</option>
            {campaignsList.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({String(c.status || '').toLowerCase()})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Card 2: Interactive Responses */}
      <div className="bg-white rounded-4 border p-4 shadow-sm mb-4">
        <div className="d-flex align-items-center justify-content-between gap-3 mb-4">
          <h2 className="fw-bold text-dark mb-0" style={{ fontSize: '18.5px' }}>
            Interactive Responses
          </h2>
          <Link
            to="/interactive-buttons"
            className="text-decoration-none fw-semibold small"
            style={{ color: '#22c55e' }}
          >
            Full breakdown &rarr;
          </Link>
        </div>

        <div className="row g-3 mb-4">
          <div className="col-12 col-sm-6 col-lg-3">
            {renderTintedKpi('Messages With Buttons', interactiveMetrics.msgsWithButtons.toLocaleString(), 'bi-send', '#818cf8', '#eef2ff', '#e0e7ff', '#4f46e5')}
          </div>
          <div className="col-12 col-sm-6 col-lg-3">
            {renderTintedKpi('Taps', interactiveMetrics.totalTaps.toLocaleString(), 'bi-grid', '#22c55e', '#f0fdf4', '#dcfce7', '#16a34a')}
          </div>
          <div className="col-12 col-sm-6 col-lg-3">
            {renderTintedKpi('Tap Rate', `${interactiveMetrics.tapRate}%`, 'bi-percent', '#14b8a6', '#f0fdfa', '#ccfbf1', '#0d9488')}
          </div>
          <div className="col-12 col-sm-6 col-lg-3">
            {renderTintedKpi('People Responded', interactiveMetrics.peopleResponded.toLocaleString(), 'bi-people', '#06b6d4', '#ecfeff', '#cffafe', '#0891b2')}
          </div>
        </div>

        <div className="text-muted small mb-3">
          {interactiveMetrics.topItem ? (
            <>
              Most tapped: <strong className="text-dark">{interactiveMetrics.topItem.name}</strong> ({interactiveMetrics.topItem.taps} taps)
            </>
          ) : (
            'No button tap activity recorded yet.'
          )}
        </div>

        {interactiveMetrics.chartRows.length > 0 && (
          <div style={{ width: '100%', height: '240px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={interactiveMetrics.chartRows} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#6b7280' }} axisLine={{ stroke: '#e5e7eb' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="taps" fill="#22c55e" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Card 3: Existing Detailed Analytics Tabs preserved */}
      <div className="bg-white rounded-4 border p-4 shadow-sm">
        <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 pb-3 border-bottom mb-4">
          <h3 className="fw-bold text-dark mb-0" style={{ fontSize: '16px' }}>
            {activeTab === 'overview' && 'Performance Overview'}
            {activeTab === 'campaigns' && `Campaign Analytics (${campaignsData?.campaigns?.length || 0})`}
            {activeTab === 'messages' && '24-Hour Message Volume & Peak Hours'}
            {activeTab === 'templates' && `Template Performance (${templatesData?.templates?.length || 0})`}
          </h3>

          <div className="analytics-nav-tabs m-0 border-0 p-0">
            <button
              type="button"
              className={`analytics-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
              onClick={() => setActiveTab('overview')}
            >
              <i className="bi bi-speedometer2"></i>
              <span>Overview</span>
            </button>

            <button
              type="button"
              className={`analytics-tab-btn ${activeTab === 'campaigns' ? 'active' : ''}`}
              onClick={() => setActiveTab('campaigns')}
            >
              <i className="bi bi-send"></i>
              <span>Campaigns</span>
            </button>

            <button
              type="button"
              className={`analytics-tab-btn ${activeTab === 'messages' ? 'active' : ''}`}
              onClick={() => setActiveTab('messages')}
            >
              <i className="bi bi-clock-history"></i>
              <span>Activity</span>
            </button>

            <button
              type="button"
              className={`analytics-tab-btn ${activeTab === 'templates' ? 'active' : ''}`}
              onClick={() => setActiveTab('templates')}
            >
              <i className="bi bi-file-earmark-text"></i>
              <span>Templates</span>
            </button>
          </div>
        </div>

        <div>
          {activeTab === 'overview' && (
            <OverviewTab stats={dashboardStats} loading={loading} />
          )}

          {activeTab === 'campaigns' && (
            <CampaignsTab campaignsData={campaignsData} loading={loading} />
          )}

          {activeTab === 'messages' && (
            <MessagesTab messagesData={messagesData} loading={loading} />
          )}

          {activeTab === 'templates' && (
            <TemplatesTab templatesData={templatesData} loading={loading} />
          )}
        </div>
      </div>
    </div>
  );
}
