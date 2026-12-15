import React, { useState, useEffect, useRef } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import api from '../services/api';
import AiwavoHeader from '../components/AiwavoHeader';
import '../styles/aiAgentBuilder.css';

const VOICE_OPTIONS = [
  { key: 'Friendly', icon: 'bi-emoji-smile', desc: "Warm, upbeat, uses the customer's name." },
  { key: 'Professional', icon: 'bi-briefcase', desc: 'Polished and concise. Minimal slang.' },
  { key: 'Concise', icon: 'bi-lightning-charge', desc: 'Short, to the point, action-first.' },
  { key: 'Playful', icon: 'bi-stars', desc: 'Light, a little cheeky, the odd emoji.' }
];

const LENGTH_OPTIONS = [
  { key: 'Short', desc: 'A line or two.' },
  { key: 'Medium', desc: 'Balanced replies.' },
  { key: 'Long', desc: 'Thorough when it helps.' }
];

const SKILL_CARDS = [
  {
    key: 'faq_support',
    tool: 'send_information',
    title: 'FAQ / Support',
    desc: 'The contact asks a general question about the business — products, pricing, policies, hours, location, delivery areas, services, or "do you have/do you offer X". Use this whenever the answer should come from the business\'s own knowledge.'
  },
  {
    key: 'human_handoff',
    tool: 'handoff_to_human',
    title: 'Human Handoff',
    desc: 'The contact explicitly asks for a human/agent/manager, is clearly frustrated after you\'ve tried to help, raises something out of the bot\'s scope, or the matter is sensitive (billing dispute, fraud, complaint, legal).'
  },
  {
    key: 'lead_qualification',
    tool: 'qualify_lead',
    title: 'Lead Qualification',
    desc: 'Capture and qualify prospective buyers by collecting contact name, requirements, and budget before routing to your sales team.'
  }
];

export default function AiAgentBuilder() {
  const outletContext = useOutletContext();
  const onToggleSidebar = outletContext?.onToggleSidebar;
  const navigate = useNavigate();

  const [agents, setAgents] = useState([]);
  const [tools, setTools] = useState([]);
  const [aiConfig, setAiConfig] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedBundle, setSelectedBundle] = useState(null);
  const [viewMode, setViewMode] = useState('hub'); // 'hub' | 'studio'
  const [studioTab, setStudioTab] = useState('profile'); // 'profile' | 'skills' | 'knowledge' | 'embed'
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState(null);

  // 3-Step Setup Wizard Modal state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1); // 1=Train, 1.5=Live Celebration, 2=Enable agents, 3=Guide
  const [wizardUrl, setWizardUrl] = useState('');
  const [wizardPhone, setWizardPhone] = useState('');
  const [wizardChannel, setWizardChannel] = useState('whatsapp');
  const [wizardSkills, setWizardSkills] = useState(['faq_support', 'human_handoff']);
  const [wizardGroundRules, setWizardGroundRules] = useState('');
  const [wizardAgentId, setWizardAgentId] = useState(null);

  // Studio Left Panel Form States
  const [profileForm, setProfileForm] = useState({
    websiteUrl: '',
    agentIdentity: '',
    greetingMessage: '',
    businessIdentity: '',
    groundRulesText: '',
    voiceTone: 'Concise',
    voiceRefine: '',
    responseLength: 'Medium',
    fallbackBehavior: ''
  });
  const [enabledSkills, setEnabledSkills] = useState(['faq_support', 'human_handoff']);

  // Knowledge Section
  const [knowledgeMode, setKnowledgeMode] = useState('website'); // 'website' | 'upload' | 'text'
  const [knowledgeUrl, setKnowledgeUrl] = useState('');
  const [crawlDepth, setCrawlDepth] = useState(5);
  const [maxPages, setMaxPages] = useState(500);
  const [knowledgeTitle, setKnowledgeTitle] = useState('');
  const [knowledgeText, setKnowledgeText] = useState('');
  const [ragSearchQ, setRagSearchQ] = useState('');
  const [ragResults, setRagResults] = useState([]);

  // Actions / Tools / OAuth Section
  const [showCustomToolModal, setShowCustomToolModal] = useState(false);
  const [toolForm, setToolForm] = useState({
    toolName: 'capture_lead',
    inputJson: '{"name":"Test Lead","phone":"+919876543210"}',
    confirmed: false
  });
  const [toolResult, setToolResult] = useState(null);
  const [oauthTokens, setOauthTokens] = useState([]);
  const [oauthForm, setOauthForm] = useState({ provider: 'google_calendar', accessToken: '' });

  // Test Numbers & Evals & Embed
  const [testNumbers, setTestNumbers] = useState(['', '', '']);
  const [evalReports, setEvalReports] = useState([]);
  const [observability, setObservability] = useState(null);
  const [embedConfig, setEmbedConfig] = useState(null);
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const [widgetForm, setWidgetForm] = useState({
    title: '',
    welcomeMessage: 'Hi! How can I help you today?',
    launcherText: '💬 Chat',
    placeholderText: 'Type your message...',
    sendButtonText: 'Send',
    primaryColor: '#065f46',
    headerTextColor: '#ffffff',
    chatBgColor: '#efeae2',
    botBubbleColor: '#ffffff',
    botTextColor: '#111827',
    userTextColor: '#ffffff'
  });
  const [savingWidget, setSavingWidget] = useState(false);

  // Right Sticky "Train your agent" Chat State
  const [sandboxMode, setSandboxMode] = useState('train'); // 'train' | 'live'
  const [chatInput, setChatInput] = useState('');
  const [chatLog, setChatLog] = useState([]);
  const [chatTyping, setChatTyping] = useState(false);
  const [chatSessionsCount, setChatSessionsCount] = useState(1);
  const [chatSessionId, setChatSessionId] = useState(() => `studio_${Date.now()}`);
  const chatCanvasRef = useRef(null);
  const typingTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearInterval(typingTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (chatCanvasRef.current) {
      chatCanvasRef.current.scrollTop = chatCanvasRef.current.scrollHeight;
    }
  }, [chatLog, chatTyping]);

  const streamAssistantReply = (fullText, meta) => {
    if (typingTimerRef.current) {
      clearInterval(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    const text = String(fullText || '');
    const msgId = `${Date.now()}_${Math.random()}`;
    setChatLog((prev) => [
      ...prev,
      { id: msgId, role: 'assistant', text: '', meta, isStreaming: true }
    ]);

    if (!text) {
      setChatLog((prev) => prev.map((m) => (m.id === msgId ? { ...m, isStreaming: false } : m)));
      return;
    }

    let cursor = 0;
    const stepSize = text.length > 250 ? 4 : 2;
    typingTimerRef.current = setInterval(() => {
      cursor = Math.min(text.length, cursor + stepSize);
      const done = cursor >= text.length;
      setChatLog((prev) =>
        prev.map((m) =>
          m.id === msgId ? { ...m, text: text.slice(0, cursor), isStreaming: !done } : m
        )
      );
      if (done) {
        clearInterval(typingTimerRef.current);
        typingTimerRef.current = null;
      }
    }, 18);
  };

  const showAlert = (type, text) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 6000);
  };

  const loadInitial = async () => {
    setLoading(true);
    try {
      const [agentsRes, toolsRes, cfgRes] = await Promise.all([
        api.get('/ai-gateway/agents'),
        api.get('/ai-gateway/tools'),
        api.get('/ai-gateway/ai-config').catch(() => ({ data: { data: null } }))
      ]);
      const list = agentsRes.data?.data || [];
      setAgents(list);
      setTools(toolsRes.data?.data || []);
      setAiConfig(cfgRes.data?.data || null);
    } catch (err) {
      showAlert('danger', err.response?.data?.error?.message || 'Failed to load AI Studio.');
    } finally {
      setLoading(false);
    }
  };

  const loadAgentDetail = async (agentId) => {
    if (!agentId) return;
    try {
      const [detailRes, oauthRes, obsRes, evalRes, embedRes] = await Promise.allSettled([
        api.get(`/ai-gateway/agents/${agentId}`),
        api.get('/ai-gateway/oauth/tokens'),
        api.get('/ai-gateway/observability'),
        api.get(`/ai-gateway/agents/${agentId}/evaluations`),
        api.get(`/ai-gateway/agents/${agentId}/embed`)
      ]);

      if (detailRes.status === 'fulfilled') {
        const bundle = detailRes.value.data?.data;
        setSelectedBundle(bundle);
        const inst = bundle?.activePrompt?.instructions || {};
        const siteSrc = (bundle?.knowledgeSources || []).find((s) => s.source_type === 'website');
        setProfileForm({
          websiteUrl: siteSrc?.source_url || '',
          agentIdentity: inst.agentIdentity || bundle?.agent?.name || '',
          greetingMessage: '',
          businessIdentity: inst.businessIdentity || '',
          groundRulesText: (inst.businessRules || []).join('\n'),
          voiceTone: VOICE_OPTIONS.some((v) => v.key === inst.tone) ? inst.tone : 'Concise',
          voiceRefine: inst.personality || '',
          responseLength: 'Medium',
          fallbackBehavior: inst.fallbackBehavior || ''
        });
        const actions = inst.allowedActions || [];
        const matchedSkills = SKILL_CARDS.filter((s) => actions.includes(s.tool)).map((s) => s.key);
        setEnabledSkills(matchedSkills.length > 0 ? matchedSkills : ['faq_support', 'human_handoff']);
      }
      if (oauthRes.status === 'fulfilled') setOauthTokens(oauthRes.value.data?.data || []);
      if (obsRes.status === 'fulfilled') setObservability(obsRes.value.data?.data || null);
      if (evalRes.status === 'fulfilled') setEvalReports(evalRes.value.data?.data || []);
      if (embedRes.status === 'fulfilled') {
        const cfgData = embedRes.value.data?.data || null;
        setEmbedConfig(cfgData);
        if (cfgData?.widgetConfig) {
          setWidgetForm((prev) => ({ ...prev, ...cfgData.widgetConfig }));
        }
      }
    } catch (err) {
      showAlert('danger', 'Failed to load agent details.');
    }
  };

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    if (selectedId && viewMode === 'studio') {
      loadAgentDetail(selectedId);
      api
        .get(`/ai-gateway/agents/${selectedId}/chats?limit=100`)
        .then((res) => {
          const rows = res.data?.data || [];
          setChatLog(
            rows.map((r) => ({
              id: r.id,
              role: r.role,
              text: r.message,
              isStreaming: false
            }))
          );
        })
        .catch(() => {});
    }
  }, [selectedId, viewMode]);

  const openSetupWizard = () => {
    setWizardStep(1);
    setWizardUrl('');
    setWizardPhone('');
    setWizardSkills(['faq_support', 'lead_qualification', 'human_handoff']);
    setWizardGroundRules('');
    setWizardAgentId(null);
    setWizardOpen(true);
  };

  const handleWizardTrain = async (e) => {
    e.preventDefault();
    const raw = wizardUrl.trim();
    if (!raw) return;
    const normalizedUrl = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    setBusy(true);
    try {
      const res = await api.post('/ai-gateway/agents/from-website', {
        websiteUrl: normalizedUrl,
        channel: wizardChannel
      });
      const data = res.data?.data;
      if (wizardPhone.trim()) {
        setTestNumbers([wizardPhone.trim(), '', '']);
      }
      setWizardAgentId(data?.agent?.id || null);
      await loadInitial();
      setWizardStep(1.5);
    } catch (err) {
      showAlert('danger', err.response?.data?.error?.message || 'Could not crawl website URL.');
    } finally {
      setBusy(false);
    }
  };

  const handleWizardFinish = async () => {
    if (wizardAgentId) {
      const selectedTools = SKILL_CARDS.filter((s) => wizardSkills.includes(s.key)).map((s) => s.tool);
      if (wizardGroundRules.trim() || selectedTools.length > 0) {
        try {
          await api.post(`/ai-gateway/agents/${wizardAgentId}/prompts`, {
            instructions: {
              allowedActions: selectedTools,
              businessRules: wizardGroundRules
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean)
            }
          });
        } catch (_) { }
      }
      setSelectedId(wizardAgentId);
      setViewMode('studio');
    }
    setWizardOpen(false);
  };

  const saveStudioPrompt = async (overrides = {}) => {
    if (!selectedId) return;
    setBusy(true);
    try {
      const merged = { ...profileForm, ...overrides };
      const skillTools = SKILL_CARDS.filter((s) => enabledSkills.includes(s.key)).map((s) => s.tool);
      const lengthRule =
        merged.responseLength === 'Short'
          ? 'Keep replies short (1-2 sentences).'
          : merged.responseLength === 'Long'
            ? 'Provide thorough, detailed replies when helpful.'
            : 'Provide balanced, medium-length replies.';

      const rules = [
        ...merged.groundRulesText.split('\n').map((s) => s.trim()).filter(Boolean),
        lengthRule
      ];

      await api.post(`/ai-gateway/agents/${selectedId}/prompts`, {
        instructions: {
          agentIdentity: merged.agentIdentity,
          businessIdentity: merged.businessIdentity,
          personality: merged.voiceRefine || merged.voiceTone,
          tone: merged.voiceTone,
          language: 'English / Hinglish',
          businessRules: Array.from(new Set(rules)),
          allowedActions: skillTools,
          fallbackBehavior: merged.fallbackBehavior
        }
      });
      showAlert('success', 'Agent configuration saved!');
      await loadAgentDetail(selectedId);
    } catch (err) {
      showAlert('danger', err.response?.data?.error?.message || 'Failed to save agent configuration.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateFromSite = async () => {
    if (!selectedId || !profileForm.websiteUrl.trim()) return;
    setBusy(true);
    try {
      const res = await api.post('/ai-gateway/agents/from-website', {
        websiteUrl: /^https?:\/\//i.test(profileForm.websiteUrl) ? profileForm.websiteUrl : `https://${profileForm.websiteUrl}`,
        channel: selectedBundle?.agent?.channel || 'whatsapp'
      });
      const data = res.data?.data;
      showAlert('success', `Re-crawled site & indexed ${data?.chunksIndexed || 0} chunks!`);
      await loadInitial();
      if (data?.agent?.id) setSelectedId(data.agent.id);
    } catch (err) {
      showAlert('danger', err.response?.data?.error?.message || 'Failed to regenerate from website.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveKnowledge = async (e) => {
    e.preventDefault();
    if (!selectedId) return;
    setBusy(true);
    try {
      if (knowledgeMode === 'website') {
        if (!knowledgeUrl.trim()) return;
        const cleanUrl = /^https?:\/\//i.test(knowledgeUrl.trim()) ? knowledgeUrl.trim() : `https://${knowledgeUrl.trim()}`;
        await api.post(`/ai-gateway/agents/${selectedId}/knowledge`, {
          title: `Website (${new URL(cleanUrl).hostname})`,
          sourceType: 'website',
          sourceUrl: cleanUrl
        });
        setKnowledgeUrl('');
      } else {
        if (!knowledgeText.trim()) return;
        await api.post(`/ai-gateway/agents/${selectedId}/knowledge`, {
          title: knowledgeTitle.trim() || 'Custom Knowledge Text',
          sourceType: 'document',
          content: knowledgeText.trim()
        });
        setKnowledgeTitle('');
        setKnowledgeText('');
      }
      showAlert('success', 'Knowledge source indexed & cache refreshed!');
      await loadAgentDetail(selectedId);
    } catch (err) {
      showAlert('danger', err.response?.data?.error?.message || 'Failed to save knowledge source.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteKnowledge = async (sourceId) => {
    if (!selectedId) return;
    setBusy(true);
    try {
      await api.delete(`/ai-gateway/agents/${selectedId}/knowledge/${sourceId}`);
      showAlert('success', 'Knowledge source deleted.');
      await loadAgentDetail(selectedId);
    } catch (err) {
      showAlert('danger', err.response?.data?.error?.message || 'Failed to delete source.');
    } finally {
      setBusy(false);
    }
  };

  const handleSearchRag = async (e) => {
    e.preventDefault();
    if (!selectedId || !ragSearchQ.trim()) return;
    try {
      const res = await api.get(`/ai-gateway/agents/${selectedId}/knowledge/search?q=${encodeURIComponent(ragSearchQ)}`);
      setRagResults(res.data?.data?.chunks || []);
    } catch (err) {
      showAlert('danger', 'RAG search failed.');
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!selectedId || !chatInput.trim() || chatTyping) return;
    const msg = chatInput.trim();
    setChatInput('');
    setChatLog((prev) => [...prev, { role: 'user', text: msg }]);
    setChatTyping(true);
    try {
      const res = await api.post('/ai-gateway/chat', {
        agentId: Number(selectedId),
        channel: sandboxMode === 'live' ? 'whatsapp_customer' : 'dashboard',
        sessionId: chatSessionId,
        message: msg
      });
      const replyText = res.data?.reply || res.data?.data?.reply || '';
      const meta = {
        model: res.data?.modelUsed,
        cacheHit: res.data?.cacheHit,
        latencyMs: res.data?.latencyMs
      };
      setChatTyping(false);
      streamAssistantReply(replyText, meta);
      await loadAgentDetail(selectedId);
    } catch (err) {
      setChatLog((prev) => [
        ...prev,
        { role: 'error', text: err.response?.data?.error?.message || 'Request blocked or failed.' }
      ]);
    } finally {
      setChatTyping(false);
    }
  };

  const handlePublishAgent = async () => {
    if (!selectedId) return;
    setBusy(true);
    try {
      const res = await api.post(`/ai-gateway/agents/${selectedId}/publish`);
      showAlert('success', `Agent published! Security Eval Score: ${res.data?.data?.evaluation?.score ?? '100'}%`);
      await loadInitial();
      await loadAgentDetail(selectedId);
    } catch (err) {
      showAlert('danger', err.response?.data?.error?.message || 'Publish blocked by security evaluation gate.');
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteTool = async (e) => {
    e.preventDefault();
    if (!selectedId) return;
    setBusy(true);
    try {
      const parsedInput = toolForm.inputJson.trim() ? JSON.parse(toolForm.inputJson) : {};
      const res = await api.post(`/ai-gateway/agents/${selectedId}/tools/execute`, {
        toolName: toolForm.toolName,
        input: parsedInput,
        confirmed: toolForm.confirmed
      });
      setToolResult({ ok: true, data: res.data?.data });
    } catch (err) {
      setToolResult({ ok: false, status: err.response?.status, error: err.response?.data?.error });
    } finally {
      setBusy(false);
    }
  };

  const handleStoreOAuth = async (e) => {
    e.preventDefault();
    if (!oauthForm.provider || !oauthForm.accessToken) return;
    setBusy(true);
    try {
      await api.post('/ai-gateway/oauth/tokens', { provider: oauthForm.provider, accessToken: oauthForm.accessToken });
      setOauthForm({ ...oauthForm, accessToken: '' });
      showAlert('success', 'OAuth token encrypted & stored.');
      await loadAgentDetail(selectedId);
    } catch (err) {
      showAlert('danger', err.response?.data?.error?.message || 'Failed to store OAuth token.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeOAuth = async (provider) => {
    setBusy(true);
    try {
      await api.delete(`/ai-gateway/oauth/tokens/${encodeURIComponent(provider)}`);
      showAlert('success', `Revoked ${provider}.`);
      await loadAgentDetail(selectedId);
    } finally {
      setBusy(false);
    }
  };

  const toggleSkill = (skillKey) => {
    setEnabledSkills((prev) =>
      prev.includes(skillKey) ? prev.filter((k) => k !== skillKey) : [...prev, skillKey]
    );
  };

  return (
    <div style={{ background: '#f8faf9', minHeight: '100vh' }}>
      <AiwavoHeader
        title="Agent studio"
        subtitle="Your agent answers customers on WhatsApp from one shared knowledge base."
        onToggleSidebar={onToggleSidebar}
      />

      <div className="p-4 aisensy-studio-page">
        {banner && (
          <div className={`alert alert-${banner.type} d-flex justify-content-between align-items-center`} role="alert">
            <span>{banner.text}</span>
            <button type="button" className="btn-close" onClick={() => setBanner(null)}></button>
          </div>
        )}

        {/* VIEW 1: AGENT STUDIO HUB */}
        {viewMode === 'hub' && (
          <div>
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-4">
              <div>
                <h4 className="fw-bold mb-1">Agent studio</h4>
                <p className="text-muted small mb-0">
                  Your agent answers customers on WhatsApp from one shared knowledge base. It's already live out of the box — open it to refine how it behaves.
                </p>
              </div>
              {aiConfig && (
                <span className="aisensy-mint-badge">
                  <i className="bi bi-cpu"></i>
                  {aiConfig.aiEnabled === false
                    ? 'AI Disabled by Admin'
                    : `${aiConfig.activeProvider} (${aiConfig.toolModel}) · ${aiConfig.mode === 'live' ? 'LIVE' : 'OFFLINE'}`}
                </span>
              )}
            </div>

            <div className="aisensy-hub-card mb-3">
              <div className="d-flex align-items-center gap-3 mb-3">
                <div className="aisensy-icon-box dark">
                  <i className="bi bi-chat-left-text"></i>
                </div>
                <div>
                  <div className="fw-bold">Chat agent</div>
                  <div className="text-muted small">Answers sales, support & product questions</div>
                </div>
              </div>
              <p className="small text-muted mb-4">
                One agent across every conversation — greets, recommends, answers and qualifies using your business brief and connected tools.
              </p>
              <div className="d-flex flex-wrap gap-2">
                <button type="button" className="aisensy-teal-btn" onClick={openSetupWizard}>
                  <i className="bi bi-stars me-1"></i> Set up
                </button>
              </div>
            </div>

            {agents.length > 0 && (
              <div className="aisensy-card mt-4">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h6 className="fw-bold mb-0">Your Active AI Agents ({agents.length})</h6>
                  <button type="button" className="aisensy-outline-btn btn-sm" onClick={openSetupWizard}>
                    + New Agent
                  </button>
                </div>
                <div className="row g-3">
                  {agents.map((ag) => (
                    <div key={ag.id} className="col-md-4">
                      <div
                        className="border rounded-3 p-3 bg-white h-100 d-flex flex-column justify-content-between aisensy-agent-item-card"
                        style={{ cursor: 'pointer', borderColor: '#e2e8e6' }}
                        onClick={() => {
                          setSelectedId(ag.id);
                          setViewMode('studio');
                        }}
                      >
                        <div>
                          <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                            <span className="fw-bold text-dark" style={{ fontSize: '0.92rem', lineHeight: 1.35 }}>{ag.name}</span>
                            <span
                              className={`badge rounded-pill flex-shrink-0 ${ag.status === 'published' ? '' : 'bg-warning text-dark'}`}
                              style={ag.status === 'published' ? { backgroundColor: '#15803d', color: '#ffffff', fontSize: '0.7rem', padding: '4px 9px' } : { fontSize: '0.7rem', padding: '4px 9px' }}
                            >
                              {ag.status}
                            </span>
                          </div>
                          <div className="small text-muted">
                            Channel: {ag.channel} · Prompt v{ag.active_prompt_version || 1}
                          </div>
                        </div>
                        <div className="mt-3 text-end">
                          <span className="small fw-semibold" style={{ color: '#065f46' }}>
                            Open in Studio →
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="aisensy-coming-soon mt-3">More agent types arriving soon</div>
          </div>
        )}

        {/* VIEW 3: SPLIT-PANEL AGENT STUDIO WORKSPACE */}
        {viewMode === 'studio' && selectedBundle && (
          <div>
            <div className="aisensy-studio-toolbar">
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <button type="button" className="aisensy-outline-btn btn-sm" onClick={() => setViewMode('hub')}>
                  ← Agent studio
                </button>
                <h5 className="mb-0 fw-bold ms-1 text-truncate" style={{ maxWidth: 360 }} title={selectedBundle.agent.name}>
                  {selectedBundle.agent.name}
                </h5>
                <span className={`badge rounded-pill ${selectedBundle.agent.status === 'published' ? 'bg-success' : 'bg-warning text-dark'}`}>
                  {selectedBundle.agent.status}
                </span>
              </div>
              <div className="d-flex gap-2">
                <button type="button" className="aisensy-outline-btn btn-sm" onClick={() => saveStudioPrompt()} disabled={busy}>
                  Save Changes
                </button>
                <button type="button" className="aisensy-teal-btn btn-sm" onClick={handlePublishAgent} disabled={busy}>
                  <i className="bi bi-shield-check me-1"></i> Publish (Eval Gate)
                </button>
              </div>
            </div>

            <div className="row g-4">
              {/* LEFT TABBED CONFIGURATION SECTIONS */}
              <div className="col-12 col-lg-7">
                <div className="aisensy-studio-tabs">
                  {[
                    { id: 'profile', label: 'Profile & Voice', icon: 'bi-shop' },
                    { id: 'skills', label: 'Skills & Actions', icon: 'bi-lightning-charge' },
                    { id: 'knowledge', label: 'Knowledge (RAG)', icon: 'bi-book' },
                    { id: 'embed', label: 'Embed Code & Settings', icon: 'bi-code-slash' }
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`aisensy-studio-tab ${studioTab === t.id ? 'active' : ''}`}
                      onClick={() => setStudioTab(t.id)}
                    >
                      <i className={`bi ${t.icon}`}></i>
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* TAB 1: BUSINESS PROFILE & VOICE */}
                {studioTab === 'profile' && (
                  <>
                    {/* 1. Business Profile */}
                    <div className="aisensy-card">
                      <div className="d-flex align-items-center gap-2 mb-3">
                        <div className="aisensy-icon-box"><i className="bi bi-shop"></i></div>
                        <div>
                          <div className="fw-bold">Business Profile</div>
                          <div className="small text-muted">Who your agent represents — generated from your site, fully editable.</div>
                        </div>
                      </div>

                      <div className="mb-3">
                        <label className="form-label small fw-semibold">Website</label>
                        <div className="d-flex gap-2">
                          <input
                            className="form-control form-control-sm"
                            placeholder="https://yourwebsite.com"
                            value={profileForm.websiteUrl}
                            onChange={(e) => setProfileForm({ ...profileForm, websiteUrl: e.target.value })}
                          />
                          <button type="button" className="aisensy-outline-btn btn-sm text-nowrap" onClick={handleRegenerateFromSite} disabled={busy}>
                            <i className="bi bi-arrow-clockwise me-1"></i> Regenerate from site
                          </button>
                        </div>
                      </div>

                      <div className="row g-2 mb-3">
                        <div className="col-md-6">
                          <label className="form-label small fw-semibold">Agent / business name</label>
                          <input
                            className="form-control form-control-sm"
                            placeholder="How the agent introduces itself"
                            value={profileForm.agentIdentity}
                            onChange={(e) => setProfileForm({ ...profileForm, agentIdentity: e.target.value })}
                          />
                        </div>
                        <div className="col-md-6">
                          <label className="form-label small fw-semibold">Greeting message</label>
                          <input
                            className="form-control form-control-sm"
                            placeholder="Sent word-for-word as the first message (optional)"
                            value={profileForm.greetingMessage}
                            onChange={(e) => setProfileForm({ ...profileForm, greetingMessage: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="mb-3">
                        <div className="d-flex justify-content-between align-items-center mb-1">
                          <label className="form-label small fw-semibold mb-0">What the business does</label>
                          <span className="aisensy-mint-badge"><i className="bi bi-stars"></i> Generated from website</span>
                        </div>
                        <textarea
                          rows="3"
                          className="form-control form-control-sm"
                          value={profileForm.businessIdentity}
                          onChange={(e) => setProfileForm({ ...profileForm, businessIdentity: e.target.value })}
                        />
                      </div>

                      <div>
                        <label className="form-label small fw-semibold">Ground rules</label>
                        <textarea
                          rows="2"
                          className="form-control form-control-sm"
                          placeholder="Rules your agent must always follow — e.g. Never promise same-day delivery."
                          value={profileForm.groundRulesText}
                          onChange={(e) => setProfileForm({ ...profileForm, groundRulesText: e.target.value })}
                        />
                      </div>
                    </div>

                    {/* 2. Voice */}
                    <div className="aisensy-card">
                      <div className="d-flex align-items-center gap-2 mb-3">
                        <div className="aisensy-icon-box"><i className="bi bi-soundwave"></i></div>
                        <div>
                          <div className="fw-bold">Voice</div>
                          <div className="small text-muted">How your agent sounds.</div>
                        </div>
                      </div>

                      <div className="aisensy-choice-grid mb-3">
                        {VOICE_OPTIONS.map((v) => {
                          const active = profileForm.voiceTone === v.key;
                          return (
                            <button
                              key={v.key}
                              type="button"
                              onClick={() => setProfileForm({ ...profileForm, voiceTone: v.key })}
                              className={`aisensy-choice-card ${active ? 'selected' : ''}`}
                            >
                              {active && <i className="bi bi-check-circle-fill aisensy-choice-check"></i>}
                              <i className={`bi ${v.icon} d-block mb-1`} style={{ color: '#065f46' }}></i>
                              <div className="fw-bold small">{v.key}</div>
                              <div className="text-muted" style={{ fontSize: 11 }}>{v.desc}</div>
                            </button>
                          );
                        })}
                      </div>

                      <div className="mb-3">
                        <label className="form-label small fw-semibold">Refine the voice (optional)</label>
                        <textarea
                          rows="2"
                          className="form-control form-control-sm"
                          placeholder="e.g. Always greet by first name, keep replies under two sentences."
                          value={profileForm.voiceRefine}
                          onChange={(e) => setProfileForm({ ...profileForm, voiceRefine: e.target.value })}
                        />
                      </div>

                      <label className="form-label small fw-semibold">Response length</label>
                      <div className="aisensy-choice-grid cols-3">
                        {LENGTH_OPTIONS.map((l) => {
                          const active = profileForm.responseLength === l.key;
                          return (
                            <button
                              key={l.key}
                              type="button"
                              onClick={() => setProfileForm({ ...profileForm, responseLength: l.key })}
                              className={`aisensy-choice-card ${active ? 'selected' : ''}`}
                            >
                              {active && <i className="bi bi-check-circle-fill aisensy-choice-check"></i>}
                              <div className="fw-bold small">{l.key}</div>
                              <div className="text-muted" style={{ fontSize: 11 }}>{l.desc}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* TAB 2: SKILLS & ACTIONS */}
                  </>
                )}
                {studioTab === 'skills' && (
                  <>
                    {/* 3. Skills */}
                    <div className="aisensy-card">
                      <div className="d-flex justify-content-between align-items-center mb-3">
                        <div className="d-flex align-items-center gap-2">
                          <div className="aisensy-icon-box"><i className="bi bi-lightning-charge"></i></div>
                          <div>
                            <div className="fw-bold">Skills</div>
                            <div className="small text-muted">What your agent can do. Toggle one on to enable it.</div>
                          </div>
                        </div>
                        <span className="aisensy-mint-badge">{enabledSkills.length} enabled</span>
                      </div>

                      <div className="border rounded-3 overflow-hidden">
                        {SKILL_CARDS.map((sk, idx) => {
                          const checked = enabledSkills.includes(sk.key);
                          return (
                            <div
                              key={sk.key}
                              className={`p-3 d-flex align-items-start gap-3 ${idx > 0 ? 'border-top' : ''}`}
                              style={{ cursor: 'pointer', background: checked ? '#fcfefd' : '#ffffff' }}
                              onClick={() => toggleSkill(sk.key)}
                            >
                              <div className="aisensy-icon-box"><i className="bi bi-lightning-charge"></i></div>
                              <div className="flex-grow-1">
                                <div className="fw-bold small">{sk.title}</div>
                                <div className="text-muted" style={{ fontSize: 12 }}>{sk.desc}</div>
                              </div>
                              <input type="checkbox" className="form-check-input mt-1" checked={checked} readOnly />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* TAB 3: KNOWLEDGE */}
                  </>
                )}
                {studioTab === 'knowledge' && (
                  <>
                    {/* 4. Knowledge */}
                    <div className="aisensy-card">
                      <div className="d-flex align-items-center gap-2 mb-3">
                        <div className="aisensy-icon-box"><i className="bi bi-book"></i></div>
                        <div>
                          <div className="fw-bold">Knowledge</div>
                          <div className="small text-muted">The shared corpus your agent answers from.</div>
                        </div>
                      </div>

                      <div className="aisensy-mode-grid">
                        <button
                          type="button"
                          className={`aisensy-mode-btn ${knowledgeMode === 'website' ? 'active' : ''}`}
                          onClick={() => setKnowledgeMode('website')}
                        >
                          <i className="bi bi-globe"></i> Crawl a page
                        </button>
                        <button
                          type="button"
                          className={`aisensy-mode-btn ${knowledgeMode === 'upload' ? 'active' : ''}`}
                          onClick={() => setKnowledgeMode('upload')}
                        >
                          <i className="bi bi-upload"></i> Upload text/doc
                        </button>
                        <button
                          type="button"
                          className={`aisensy-mode-btn ${knowledgeMode === 'text' ? 'active' : ''}`}
                          onClick={() => setKnowledgeMode('text')}
                        >
                          <i className="bi bi-clipboard"></i> Paste text
                        </button>
                      </div>

                      <form onSubmit={handleSaveKnowledge} className="border rounded-3 p-3 bg-light mb-3">
                        {knowledgeMode === 'website' ? (
                          <>
                            <label className="form-label small fw-semibold">URL</label>
                            <input
                              className="form-control form-control-sm mb-2"
                              placeholder="https://example.com"
                              value={knowledgeUrl}
                              onChange={(e) => setKnowledgeUrl(e.target.value)}
                              required
                            />
                            <div className="row g-2 mb-2">
                              <div className="col-6">
                                <label className="form-label small mb-1">Crawl depth (1–5)</label>
                                <input
                                  type="number"
                                  min="1"
                                  max="5"
                                  className="form-control form-control-sm"
                                  value={crawlDepth}
                                  onChange={(e) => setCrawlDepth(e.target.value)}
                                />
                              </div>
                              <div className="col-6">
                                <label className="form-label small mb-1">Max pages (1–500)</label>
                                <input
                                  type="number"
                                  min="1"
                                  max="500"
                                  className="form-control form-control-sm"
                                  value={maxPages}
                                  onChange={(e) => setMaxPages(e.target.value)}
                                />
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            <input
                              className="form-control form-control-sm mb-2"
                              placeholder="Source title (e.g. Pricing & Refund Policy)"
                              value={knowledgeTitle}
                              onChange={(e) => setKnowledgeTitle(e.target.value)}
                            />
                            <textarea
                              rows="3"
                              className="form-control form-control-sm mb-2"
                              placeholder="Paste verified knowledge text..."
                              value={knowledgeText}
                              onChange={(e) => setKnowledgeText(e.target.value)}
                              required
                            />
                          </>
                        )}
                        <div className="text-end">
                          <button type="submit" className="aisensy-teal-btn btn-sm" disabled={busy}>
                            Save
                          </button>
                        </div>
                      </form>

                      <form onSubmit={handleSearchRag} className="input-group input-group-sm mb-2">
                        <input
                          className="form-control"
                          placeholder="Test RAG knowledge search..."
                          value={ragSearchQ}
                          onChange={(e) => setRagSearchQ(e.target.value)}
                        />
                        <button type="submit" className="aisensy-outline-btn btn-sm">Search</button>
                      </form>

                      {ragResults.map((c, idx) => (
                        <div key={idx} className="border rounded p-2 mb-1 small bg-white">
                          <span className="badge bg-success me-2">{Number(c.confidence ?? 0).toFixed(2)}</span>
                          {c.content.slice(0, 180)}...
                        </div>
                      ))}

                      {(selectedBundle.knowledgeSources || []).map((src) => (
                        <div key={src.id} className="d-flex justify-content-between align-items-center border rounded p-2 mt-2 small">
                          <span><strong>{src.title}</strong> ({src.source_type})</span>
                          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => handleDeleteKnowledge(src.id)}>
                            Delete
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {studioTab === 'skills' && (
                  <>
                    {/* 5. Actions */}
                    <div className="aisensy-card">
                      <div className="d-flex align-items-center gap-2 mb-3">
                        <div className="aisensy-icon-box"><i className="bi bi-puzzle"></i></div>
                        <div>
                          <div className="fw-bold">Actions</div>
                          <div className="small text-muted">Tools and custom API calls the agent can use.</div>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="aisensy-dashed-action mb-3"
                        onClick={() => setShowCustomToolModal((v) => !v)}
                      >
                        + Add custom API action / Test Tool Runner
                      </button>

                      {showCustomToolModal && (
                        <div className="border rounded-3 p-3 bg-light mb-3">
                          <form onSubmit={handleExecuteTool} className="mb-3">
                            <div className="row g-2 mb-2">
                              <div className="col-md-5">
                                <select
                                  className="form-select form-select-sm"
                                  value={toolForm.toolName}
                                  onChange={(e) => setToolForm({ ...toolForm, toolName: e.target.value })}
                                >
                                  {tools.map((t) => (
                                    <option key={t.name} value={t.name}>{t.name}</option>
                                  ))}
                                </select>
                              </div>
                              <div className="col-md-7">
                                <input
                                  className="form-control form-control-sm font-monospace"
                                  value={toolForm.inputJson}
                                  onChange={(e) => setToolForm({ ...toolForm, inputJson: e.target.value })}
                                />
                              </div>
                            </div>
                            <div className="d-flex justify-content-between align-items-center">
                              <label className="form-check small mb-0">
                                <input
                                  type="checkbox"
                                  className="form-check-input"
                                  checked={toolForm.confirmed}
                                  onChange={(e) => setToolForm({ ...toolForm, confirmed: e.target.checked })}
                                />
                                <span className="form-check-label">Explicit confirmation</span>
                              </label>
                              <button type="submit" className="aisensy-teal-btn btn-sm" disabled={busy}>Run Tool</button>
                            </div>
                          </form>
                          {toolResult && (
                            <pre className="p-2 bg-white border rounded small mb-2">{JSON.stringify(toolResult, null, 2)}</pre>
                          )}

                          <form onSubmit={handleStoreOAuth} className="row g-2 align-items-center border-top pt-2">
                            <div className="col-4">
                              <input
                                className="form-control form-control-sm"
                                placeholder="OAuth Provider"
                                value={oauthForm.provider}
                                onChange={(e) => setOauthForm({ ...oauthForm, provider: e.target.value })}
                              />
                            </div>
                            <div className="col-5">
                              <input
                                type="password"
                                className="form-control form-control-sm"
                                placeholder="OAuth Access Token"
                                value={oauthForm.accessToken}
                                onChange={(e) => setOauthForm({ ...oauthForm, accessToken: e.target.value })}
                              />
                            </div>
                            <div className="col-3">
                              <button type="submit" className="aisensy-outline-btn btn-sm w-100">Save OAuth</button>
                            </div>
                          </form>
                          {oauthTokens.map((t) => (
                            <div key={t.provider} className="d-flex justify-content-between small mt-2">
                              <span>{t.provider} ({t.status})</span>
                              <button type="button" className="btn btn-sm btn-link text-danger p-0" onClick={() => handleRevokeOAuth(t.provider)}>Revoke</button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="small text-muted fw-semibold mb-2">SYSTEM ACTIONS</div>
                      <div className="d-flex flex-wrap gap-2">
                        {tools.map((t) => (
                          <span key={t.name} className="aisensy-mint-badge">{t.name}</span>
                        ))}
                      </div>
                    </div>

                    {/* 6. Settings & Test Numbers */}
                  </>
                )}
                {studioTab === 'embed' && (
                  <>
                    <div className="aisensy-card">
                      <div className="d-flex align-items-center gap-2 mb-3">
                        <div className="aisensy-icon-box"><i className="bi bi-gear"></i></div>
                        <div>
                          <div className="fw-bold">Settings</div>
                          <div className="small text-muted">Escalation, fallback, and trial test numbers.</div>
                        </div>
                      </div>

                      <div className="mb-3">
                        <label className="form-label small fw-semibold">Fallback message</label>
                        <textarea
                          rows="2"
                          className="form-control form-control-sm"
                          placeholder="Message sent when the agent can't answer..."
                          value={profileForm.fallbackBehavior}
                          onChange={(e) => setProfileForm({ ...profileForm, fallbackBehavior: e.target.value })}
                        />
                      </div>

                      <div className="p-3 rounded-3 mb-3 small" style={{ background: '#eef6f4', color: '#065f46' }}>
                        Your agent is ready and can answer on up to <strong>3 test numbers</strong> before going live for everyone.
                      </div>

                      <div className="row g-2 mb-2">
                        {testNumbers.map((num, idx) => (
                          <div key={idx} className="col-md-4">
                            <input
                              className="form-control form-control-sm"
                              placeholder="+ Add a test number"
                              value={num}
                              onChange={(e) => {
                                const next = [...testNumbers];
                                next[idx] = e.target.value;
                                setTestNumbers(next);
                              }}
                            />
                          </div>
                        ))}
                      </div>
                      <div className="d-flex justify-content-between align-items-center mt-2">
                        <small className="text-muted">
                          Traces: {observability?.totalExecutions ?? 0} · Evals: {evalReports.length}
                        </small>
                        <button type="button" className="aisensy-teal-btn btn-sm" onClick={() => saveStudioPrompt()}>
                          Save settings
                        </button>
                      </div>
                    </div>

                    {/* 7. Website Embed Code & Domain Limit */}
                    {embedConfig && (
                      <div className="aisensy-card">
                        <div className="d-flex justify-content-between align-items-center mb-3">
                          <div className="d-flex align-items-center gap-2">
                            <div className="aisensy-icon-box"><i className="bi bi-code-slash"></i></div>
                            <div>
                              <div className="fw-bold">Website Embed Code</div>
                              <div className="small text-muted">Paste this script before &lt;/body&gt; on your website.</div>
                            </div>
                          </div>
                          <span className="aisensy-mint-badge">
                            Sites Used: {embedConfig.usedCount} / {embedConfig.maxEmbedSites}
                          </span>
                        </div>

                        <div className="d-flex gap-2 mb-3">
                          <input
                            readOnly
                            className="form-control form-control-sm font-monospace bg-light"
                            value={embedConfig.scriptSnippet}
                          />
                          <button
                            type="button"
                            className="aisensy-teal-btn btn-sm text-nowrap"
                            onClick={() => {
                              navigator.clipboard.writeText(embedConfig.scriptSnippet);
                              setCopiedEmbed(true);
                              setTimeout(() => setCopiedEmbed(false), 2000);
                            }}
                          >
                            <i className={`bi ${copiedEmbed ? 'bi-check2' : 'bi-clipboard'} me-1`}></i>
                            {copiedEmbed ? 'Copied!' : 'Copy Code'}
                          </button>
                        </div>

                        <div className="small fw-semibold text-muted mb-2">
                          ACTIVE WEBSITES ({embedConfig.usedDomains?.length || 0})
                        </div>
                        {(!embedConfig.usedDomains || embedConfig.usedDomains.length === 0) ? (
                          <div className="small text-muted">No websites connected yet. Paste the code on your website to auto-register (up to {embedConfig.maxEmbedSites} sites).</div>
                        ) : (
                          embedConfig.usedDomains.map((dom) => (
                            <div key={dom} className="d-flex justify-content-between align-items-center border rounded p-2 mb-1 small">
                              <span><i className="bi bi-globe2 me-1 text-success"></i>{dom}</span>
                              <button
                                type="button"
                                className="btn btn-sm btn-link text-danger p-0"
                                onClick={async () => {
                                  const res = await api.delete(`/ai-gateway/agents/${selectedId}/embed/domains?domain=${encodeURIComponent(dom)}`);
                                  setEmbedConfig(res.data?.data || null);
                                }}
                              >
                                Remove
                              </button>
                            </div>
                          ))
                        )}

                        {/* Customize Chat Widget Colors & Text */}
                        <div className="mt-4 pt-3 border-top">
                          <div className="d-flex justify-content-between align-items-center mb-3">
                            <div>
                              <div className="fw-bold small">Customize Chat Widget (Colors &amp; Text)</div>
                              <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                                Customize the header title, greeting, button labels, and colors shown on your website.
                              </div>
                            </div>
                            <button
                              type="button"
                              className="aisensy-teal-btn btn-sm"
                              disabled={savingWidget}
                              onClick={async () => {
                                setSavingWidget(true);
                                try {
                                  const res = await api.put(`/ai-gateway/agents/${selectedId}/embed/config`, widgetForm);
                                  if (res.data?.data) {
                                    setEmbedConfig(res.data.data);
                                    if (res.data.data.widgetConfig) setWidgetForm(res.data.data.widgetConfig);
                                  }
                                  showAlert('success', 'Widget appearance & text saved!');
                                } catch (err) {
                                  showAlert('danger', err.response?.data?.error?.message || 'Failed to save widget settings.');
                                } finally {
                                  setSavingWidget(false);
                                }
                              }}
                            >
                              {savingWidget ? 'Saving...' : 'Save Widget Design'}
                            </button>
                          </div>

                          <div className="row g-3">
                            <div className="col-md-7">
                              <div className="row g-2">
                                <div className="col-12">
                                  <label className="form-label small fw-semibold mb-1">Header Title</label>
                                  <input
                                    type="text"
                                    className="form-control form-control-sm"
                                    placeholder={selectedBundle?.agent?.name || 'AI Assistant'}
                                    value={widgetForm.title}
                                    onChange={(e) => setWidgetForm({ ...widgetForm, title: e.target.value })}
                                  />
                                </div>
                                <div className="col-12">
                                  <label className="form-label small fw-semibold mb-1">Welcome Message</label>
                                  <input
                                    type="text"
                                    className="form-control form-control-sm"
                                    value={widgetForm.welcomeMessage}
                                    onChange={(e) => setWidgetForm({ ...widgetForm, welcomeMessage: e.target.value })}
                                  />
                                </div>
                                <div className="col-4">
                                  <label className="form-label small fw-semibold mb-1">Launcher Button</label>
                                  <input
                                    type="text"
                                    className="form-control form-control-sm"
                                    value={widgetForm.launcherText}
                                    onChange={(e) => setWidgetForm({ ...widgetForm, launcherText: e.target.value })}
                                  />
                                </div>
                                <div className="col-5">
                                  <label className="form-label small fw-semibold mb-1">Input Placeholder</label>
                                  <input
                                    type="text"
                                    className="form-control form-control-sm"
                                    value={widgetForm.placeholderText}
                                    onChange={(e) => setWidgetForm({ ...widgetForm, placeholderText: e.target.value })}
                                  />
                                </div>
                                <div className="col-3">
                                  <label className="form-label small fw-semibold mb-1">Send Text</label>
                                  <input
                                    type="text"
                                    className="form-control form-control-sm"
                                    value={widgetForm.sendButtonText}
                                    onChange={(e) => setWidgetForm({ ...widgetForm, sendButtonText: e.target.value })}
                                  />
                                </div>

                                {[
                                  { key: 'primaryColor', label: 'Primary / Header' },
                                  { key: 'headerTextColor', label: 'Header Text' },
                                  { key: 'chatBgColor', label: 'Chat Background' },
                                  { key: 'botBubbleColor', label: 'Bot Bubble' },
                                  { key: 'botTextColor', label: 'Bot Text' },
                                  { key: 'userTextColor', label: 'User Text' }
                                ].map((c) => (
                                  <div key={c.key} className="col-6 col-sm-4">
                                    <label className="form-label mb-1" style={{ fontSize: '0.73rem', fontWeight: 600 }}>{c.label}</label>
                                    <div className="d-flex align-items-center gap-1">
                                      <input
                                        type="color"
                                        className="form-control form-control-color form-control-sm p-0 border"
                                        style={{ width: 28, height: 28 }}
                                        value={widgetForm[c.key]}
                                        onChange={(e) => setWidgetForm({ ...widgetForm, [c.key]: e.target.value })}
                                      />
                                      <input
                                        type="text"
                                        className="form-control form-control-sm font-monospace"
                                        style={{ fontSize: '0.72rem' }}
                                        value={widgetForm[c.key]}
                                        onChange={(e) => setWidgetForm({ ...widgetForm, [c.key]: e.target.value })}
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Live Mini Widget Preview */}
                            <div className="col-md-5">
                              <div className="border rounded-3 overflow-hidden shadow-sm d-flex flex-column" style={{ height: 260 }}>
                                <div
                                  className="px-3 py-2 d-flex justify-content-between align-items-center fw-semibold"
                                  style={{ background: widgetForm.primaryColor, color: widgetForm.headerTextColor, fontSize: '0.8rem' }}
                                >
                                  <span className="text-truncate">{widgetForm.title || selectedBundle?.agent?.name || 'AI Assistant'}</span>
                                  <span>&times;</span>
                                </div>
                                <div
                                  className="flex-grow-1 p-2 d-flex flex-column gap-2 overflow-hidden"
                                  style={{ background: widgetForm.chatBgColor, fontSize: '0.76rem' }}
                                >
                                  <div
                                    className="px-2 py-1 rounded-3 align-self-start shadow-sm"
                                    style={{ background: widgetForm.botBubbleColor, color: widgetForm.botTextColor, maxWidth: '88%' }}
                                  >
                                    {widgetForm.welcomeMessage || 'Hi! How can I help you today?'}
                                  </div>
                                  <div
                                    className="px-2 py-1 rounded-3 align-self-end"
                                    style={{ background: widgetForm.primaryColor, color: widgetForm.userTextColor, maxWidth: '80%' }}
                                  >
                                    Tell me your pricing
                                  </div>
                                </div>
                                <div className="p-1.5 bg-white border-top d-flex gap-1 align-items-center">
                                  <input
                                    readOnly
                                    className="form-control form-control-sm"
                                    style={{ fontSize: '0.72rem' }}
                                    value=""
                                    placeholder={widgetForm.placeholderText}
                                  />
                                  <button
                                    type="button"
                                    className="btn btn-sm fw-semibold"
                                    style={{ background: widgetForm.primaryColor, color: widgetForm.headerTextColor, fontSize: '0.72rem', whiteSpace: 'nowrap' }}
                                  >
                                    {widgetForm.sendButtonText || 'Send'}
                                  </button>
                                </div>
                              </div>
                              <div className="text-end mt-2">
                                <span
                                  className="d-inline-block rounded-pill px-3 py-1 fw-semibold shadow-sm"
                                  style={{ background: widgetForm.primaryColor, color: widgetForm.headerTextColor, fontSize: '0.75rem' }}
                                >
                                  {widgetForm.launcherText || '💬 Chat'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* RIGHT STICKY: TRAIN YOUR AGENT CHAT PANEL */}
              <div className="col-12 col-lg-5">
                <div className="aisensy-train-panel">
                  <div className="p-3 border-bottom">
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <div className="fw-bold d-flex align-items-center gap-2">
                        <i className="bi bi-robot" style={{ color: '#065f46' }}></i>
                        Train your agent
                      </div>
                      <div className="aisensy-train-segment">
                        <button
                          type="button"
                          className={sandboxMode === 'train' ? 'active' : ''}
                          onClick={() => setSandboxMode('train')}
                        >
                          Train
                        </button>
                        <button
                          type="button"
                          className={sandboxMode === 'live' ? 'active' : ''}
                          onClick={() => setSandboxMode('live')}
                        >
                          Live
                        </button>
                      </div>
                    </div>
                    <div className="d-flex justify-content-end gap-3 small text-muted">
                      <span><i className="bi bi-clock-history me-1"></i>History ({chatSessionsCount})</span>
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                        style={{ color: '#065f46' }}
                        onClick={() => {
                          if (typingTimerRef.current) {
                            clearInterval(typingTimerRef.current);
                            typingTimerRef.current = null;
                          }
                          setChatLog([]);
                          setChatSessionId(`studio_${Date.now()}`);
                          setChatSessionsCount((c) => c + 1);
                        }}
                      >
                        <i className="bi bi-arrow-counterclockwise me-1"></i>New chat
                      </button>
                    </div>
                  </div>

                  <div className="aisensy-chat-canvas" ref={chatCanvasRef}>
                    {chatLog.length === 0 && !chatTyping ? (
                      <div className="aisensy-bubble-bot my-auto mx-auto text-center text-muted small">
                        Ask a question below to test your agent's live AI reply, RAG knowledge grounding, and security guardrails.
                      </div>
                    ) : (
                      <>
                        {chatLog.map((m, i) => (
                          <div
                            key={i}
                            className={
                              m.role === 'user'
                                ? 'aisensy-bubble-user'
                                : m.role === 'error'
                                  ? 'aisensy-bubble-err'
                                  : 'aisensy-bubble-bot'
                            }
                          >
                            <div style={{ whiteSpace: 'pre-wrap' }}>
                              {m.text}
                              {m.isStreaming && <span className="aisensy-type-cursor" />}
                            </div>
                          </div>
                        ))}
                        {chatTyping && (
                          <div className="aisensy-bubble-bot aisensy-typing-bubble">
                            <span className="aisensy-typing-dots" aria-label="Agent is typing">
                              <span></span>
                              <span></span>
                              <span></span>
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <form onSubmit={handleSendChat} className="p-2 bg-white border-top d-flex gap-2">
                    <input
                      className="form-control form-control-sm"
                      placeholder="Ask your agent anything..."
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      disabled={chatTyping}
                    />
                    <button type="submit" className="aisensy-teal-btn btn-sm" disabled={chatTyping || !chatInput.trim()}>
                      <i className="bi bi-send-fill"></i>
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3-STEP SETUP WIZARD MODAL */}
      {wizardOpen && (
        <div className="aisensy-modal-backdrop">
          <div className="aisensy-wizard-modal">
            <div className="aisensy-wizard-header">
              <div className="fw-bold d-flex align-items-center gap-2">
                <i className="bi bi-robot" style={{ color: '#065f46' }}></i>
                Set up your AI Agent
              </div>
              <button type="button" className="btn-close" onClick={() => setWizardOpen(false)}></button>
            </div>

            <div className="aisensy-stepper">
              <div className={`aisensy-step-item ${wizardStep >= 2 ? 'done' : 'active'}`}>
                <span className="aisensy-step-circle">
                  {wizardStep >= 2 ? <i className="bi bi-check"></i> : <i className="bi bi-globe"></i>}
                </span>
                Train
              </div>
              <div className={`aisensy-step-line ${wizardStep >= 2 ? 'done' : ''}`}></div>
              <div className={`aisensy-step-item ${wizardStep >= 3 ? 'done' : wizardStep === 2 ? 'active' : ''}`}>
                <span className="aisensy-step-circle">
                  {wizardStep >= 3 ? <i className="bi bi-check"></i> : <i className="bi bi-lightning-charge"></i>}
                </span>
                Enable agents
              </div>
              <div className={`aisensy-step-line ${wizardStep >= 3 ? 'done' : ''}`}></div>
              <div className={`aisensy-step-item ${wizardStep === 3 ? 'active' : ''}`}>
                <span className="aisensy-step-circle"><i className="bi bi-journal-text"></i></span>
                Guide
              </div>
            </div>

            <div className="p-4">
              {wizardStep === 1 && (
                <form onSubmit={handleWizardTrain} className="text-center py-2">
                  <div className="aisensy-icon-box mb-3" style={{ width: 48, height: 48, fontSize: '1.35rem' }}>
                    <i className="bi bi-globe"></i>
                  </div>
                  <h4 className="fw-bold mb-1">Let's build your agent from your website</h4>
                  <p className="text-muted small mx-auto mb-4" style={{ maxWidth: 480 }}>
                    Paste your URL and your WhatsApp number — we'll read your pages in the background and have your agent ready to test. That's the only required step.
                  </p>

                  <div className="mx-auto" style={{ maxWidth: 520 }}>
                    <div className="d-flex gap-2 mb-2">
                      <input
                        className="form-control"
                        placeholder="https://yourstore.com"
                        value={wizardUrl}
                        onChange={(e) => setWizardUrl(e.target.value)}
                        disabled={busy}
                        required
                      />
                      <button type="submit" className="aisensy-teal-btn text-nowrap" disabled={busy}>
                        {busy ? 'Training...' : 'Train agent'}
                      </button>
                    </div>
                    <input
                      className="form-control mb-1"
                      placeholder="Your WhatsApp number (e.g. 919876543210)"
                      value={wizardPhone}
                      onChange={(e) => setWizardPhone(e.target.value)}
                    />
                    <div className="text-start text-muted mb-3" style={{ fontSize: 11 }}>
                      Your number to test the agent on WhatsApp — digits only, with country code.
                    </div>
                  </div>

                  <div className="text-end text-muted small mt-3">Step 1 of 3 · the only required step</div>
                </form>
              )}

              {wizardStep === 1.5 && (
                <div className="text-center py-3">
                  <div className="mb-3">
                    <span className="d-inline-flex align-items-center justify-content-center rounded-circle bg-success-subtle text-success" style={{ width: 52, height: 52, fontSize: '1.6rem' }}>
                      <i className="bi bi-check-circle-fill"></i>
                    </span>
                  </div>
                  <h4 className="fw-bold mb-2">Your agent is live 🎉</h4>
                  <p className="text-muted small mx-auto mb-3" style={{ maxWidth: 460 }}>
                    Your agent is answering on your test number now. We're reading your site in the background — it'll keep getting sharper as the crawl finishes.
                  </p>
                  <div className="aisensy-mint-badge mb-4">
                    <i className="bi bi-arrow-repeat"></i> Reading your site in the background
                  </div>
                  <div className="d-flex justify-content-end gap-3 border-top pt-3 mt-2">
                    <button type="button" className="btn btn-link text-muted text-decoration-none small" onClick={handleWizardFinish}>
                      Finish — I'll refine later
                    </button>
                    <button type="button" className="aisensy-teal-btn" onClick={() => setWizardStep(2)}>
                      → Continue setup
                    </button>
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div>
                  <h5 className="fw-bold mb-1">What should your agent do?</h5>
                  <p className="text-muted small mb-3">Core capabilities are pre-selected. Add or change anything — you can edit all of this later.</p>

                  <div className="d-flex flex-column gap-2 mb-4">
                    {SKILL_CARDS.map((sk) => {
                      const active = wizardSkills.includes(sk.key);
                      return (
                        <div
                          key={sk.key}
                          onClick={() =>
                            setWizardSkills((prev) =>
                              prev.includes(sk.key) ? prev.filter((k) => k !== sk.key) : [...prev, sk.key]
                            )
                          }
                          className="border rounded-3 p-3 d-flex align-items-start gap-3"
                          style={{
                            cursor: 'pointer',
                            borderColor: active ? '#065f46' : '#e2e8e6',
                            background: active ? '#eef6f4' : '#ffffff'
                          }}
                        >
                          <div className="aisensy-icon-box"><i className="bi bi-lightning-charge"></i></div>
                          <div className="flex-grow-1">
                            <div className="fw-bold small">{sk.title}</div>
                            <div className="text-muted" style={{ fontSize: 12 }}>{sk.desc}</div>
                          </div>
                          <input type="checkbox" className="form-check-input mt-1" checked={active} readOnly />
                        </div>
                      );
                    })}
                  </div>

                  <div className="d-flex justify-content-between border-top pt-3">
                    <button type="button" className="btn btn-link text-muted text-decoration-none small" onClick={() => setWizardStep(1.5)}>
                      ← Back
                    </button>
                    <div className="d-flex gap-2">
                      <button type="button" className="btn btn-link text-muted text-decoration-none small" onClick={() => setWizardStep(3)}>
                        Skip
                      </button>
                      <button type="button" className="aisensy-teal-btn" onClick={() => setWizardStep(3)}>
                        → Continue
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {wizardStep === 3 && (
                <div>
                  <h5 className="fw-bold mb-1">Anything special it should know?</h5>
                  <p className="text-muted small mb-3">Optional. Add a ground rule or two. Skip it and your agent still works.</p>

                  <label className="form-label small fw-semibold">Ground rules (optional)</label>
                  <textarea
                    rows="4"
                    className="form-control mb-4"
                    placeholder="e.g. Never promise same-day delivery. Always mention the festive 15% off above ₹1,000."
                    value={wizardGroundRules}
                    onChange={(e) => setWizardGroundRules(e.target.value)}
                  />

                  <div className="d-flex justify-content-between border-top pt-3">
                    <button type="button" className="btn btn-link text-muted text-decoration-none small" onClick={() => setWizardStep(2)}>
                      ← Back
                    </button>
                    <button type="button" className="aisensy-teal-btn" onClick={handleWizardFinish}>
                      Go to agent
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
