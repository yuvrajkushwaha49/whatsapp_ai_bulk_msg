export const NAV_FEATURE_SECTIONS = [
  {
    heading: 'HOME',
    items: [
      { key: 'dashboard', to: '/dashboard', label: 'Dashboard', icon: 'bi-house-door' }
    ]
  },
  {
    heading: 'WHATSAPP',
    items: [
      { key: 'whatsapp_numbers', to: '/whatsapp', label: 'Connected Numbers', icon: 'bi-telephone' },
      { key: 'business_profile', to: '/settings?tab=profile', label: 'Business Profile', icon: 'bi-person-vcard' },
      { key: 'templates', to: '/templates', label: 'Templates', icon: 'bi-file-earmark-text' },
      { key: 'interactive_buttons', to: '/interactive-buttons', label: 'Interactive Buttons', icon: 'bi-grid', adminOnly: true },
      { key: 'whatsapp_health', to: '/whatsapp?tab=health', label: 'Health', icon: 'bi-heart' },
      { key: 'whatsapp_webhooks', to: '/whatsapp?tab=webhooks', label: 'Webhook Status', icon: 'bi-lightning-charge' }
    ]
  },
  {
    heading: 'INBOX',
    items: [
      { key: 'inbox', to: '/inbox', label: 'Inbox', icon: 'bi-chat-dots' }
    ]
  },
  {
    heading: 'LEADS',
    items: [
      { key: 'lead_manager', to: '/contacts?view=leads', label: 'Lead Manager', icon: 'bi-briefcase' }
    ]
  },
  {
    heading: 'AUTOMATION',
    items: [
      { key: 'ai_agent_builder', to: '/ai-agents', label: 'AI Agent Builder', icon: 'bi-robot' },
      { key: 'automations', to: '/automations', label: 'Automations', icon: 'bi-diagram-3' },
      { key: 'products', to: '/products', label: 'Product library', icon: 'bi-bag' }
    ]
  },
  {
    heading: 'AI CALLING',
    items: [
      { key: 'calling_dashboard', to: '/calling', label: 'Calling Studio', icon: 'bi-telephone-outbound' },
      { key: 'calling_agents', to: '/calling/agents', label: 'Call Agents', icon: 'bi-headset' },
      { key: 'calling_campaigns', to: '/calling/campaigns', label: 'Call Campaigns', icon: 'bi-megaphone' },
      { key: 'calling_calls', to: '/calling/calls', label: 'Call History', icon: 'bi-clock-history' },
      { key: 'calling_settings', to: '/calling/settings', label: 'Calling Settings', icon: 'bi-sliders', adminOnly: true }
    ]
  },
  {
    heading: 'CONTACTS',
    items: [
      { key: 'contacts', to: '/contacts', label: 'All Contacts', icon: 'bi-person' },
      { key: 'imports', to: '/imports', label: 'Import CSV', icon: 'bi-upload' },
      { key: 'export', to: '/export', label: 'Export', icon: 'bi-download' },
      { key: 'contact_groups', to: '/contacts/groups', label: 'Contact Groups', icon: 'bi-people' },
      { key: 'tags', to: '/tags', label: 'Tags', icon: 'bi-tag' }
    ]
  },
  {
    heading: 'ENGAGEMENT',
    items: [
      { key: 'campaigns', to: '/campaigns', label: 'Campaigns', icon: 'bi-send' },
      { key: 'broadcast', to: '/broadcast', label: 'Broadcast', icon: 'bi-megaphone' },
      { key: 'analytics', to: '/analytics', label: 'Analytics', icon: 'bi-graph-up' },
      { key: 'activity_logs', to: '/activity-logs', label: 'Audit Logs', icon: 'bi-clock-history' }
    ]
  },
  {
    heading: 'REPORTS',
    items: [
      { key: 'campaign_reports', to: '/campaign-reports', label: 'Campaign Report', icon: 'bi-send' },
      { key: 'message_reports', to: '/message-reports', label: 'Message Report', icon: 'bi-chat-left-text' },
      { key: 'contact_reports', to: '/contact-reports', label: 'Contact Report', icon: 'bi-person-lines-fill' }
    ]
  },
  {
    heading: 'TEAM',
    items: [
      { key: 'team_leads', to: '/team?role=lead', label: 'Team Leads', icon: 'bi-person' },
      { key: 'team_members', to: '/team?role=agent', label: 'Members', icon: 'bi-people' }
    ]
  },
  {
    heading: 'BILLING',
    items: [
      { key: 'billing', to: '/billing', label: 'Payments', icon: 'bi-wallet2' }
    ]
  }
];

export const ALL_NAV_FEATURE_KEYS = NAV_FEATURE_SECTIONS.flatMap((s) => s.items.map((i) => i.key));
