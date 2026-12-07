-- 010_enterprise_ai_8layer.sql
-- Enterprise 8-Layer AI Agent Builder Schema

CREATE TABLE IF NOT EXISTS ai_agents (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT NOT NULL,
  name VARCHAR(120) NOT NULL,
  channel VARCHAR(40) DEFAULT 'whatsapp',
  agent_version INT NOT NULL DEFAULT 1,
  active_prompt_version INT NOT NULL DEFAULT 1,
  knowledge_version INT NOT NULL DEFAULT 1,
  status VARCHAR(30) DEFAULT 'draft',
  allowed_tools JSON NULL,
  guardrail_policy JSON NULL,
  created_by BIGINT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ai_agents_tenant (business_id)
);

CREATE TABLE IF NOT EXISTS ai_prompt_versions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT NOT NULL,
  agent_id BIGINT NOT NULL,
  version INT NOT NULL,
  status VARCHAR(30) DEFAULT 'published',
  agent_identity TEXT,
  business_identity TEXT,
  personality TEXT,
  tone VARCHAR(150),
  language VARCHAR(150),
  business_rules JSON NULL,
  allowed_actions JSON NULL,
  restricted_actions JSON NULL,
  fallback_behavior TEXT,
  handoff_instructions TEXT,
  created_by BIGINT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_agent_prompt_version (business_id, agent_id, version)
);

CREATE TABLE IF NOT EXISTS ai_knowledge_sources (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT NOT NULL,
  agent_id BIGINT NOT NULL,
  title VARCHAR(200) NOT NULL,
  source_type VARCHAR(40) DEFAULT 'document',
  source_url VARCHAR(1024) NULL,
  is_private TINYINT(1) DEFAULT 0,
  knowledge_version INT NOT NULL DEFAULT 1,
  status VARCHAR(30) DEFAULT 'indexed',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ai_kb_tenant_agent (business_id, agent_id)
);

CREATE TABLE IF NOT EXISTS user_oauth_tokens (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  provider VARCHAR(60) NOT NULL,
  encrypted_access_token TEXT NOT NULL,
  encrypted_refresh_token TEXT NULL,
  scopes VARCHAR(500) DEFAULT '',
  expires_at DATETIME NULL,
  revoked_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_oauth_provider (business_id, user_id, provider)
);

CREATE TABLE IF NOT EXISTS ai_execution_traces (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  request_id VARCHAR(80) NOT NULL,
  business_id BIGINT NOT NULL,
  agent_id BIGINT NULL,
  conversation_id BIGINT NULL,
  agent_version INT DEFAULT 1,
  prompt_version INT DEFAULT 1,
  retrieved_source_ids JSON NULL,
  model VARCHAR(100),
  input_tokens INT DEFAULT 0,
  output_tokens INT DEFAULT 0,
  estimated_cost_usd DECIMAL(10,6) DEFAULT 0,
  latency_ms INT DEFAULT 0,
  tool_calls JSON NULL,
  tool_results JSON NULL,
  guardrail_decisions JSON NULL,
  cache_hit TINYINT(1) DEFAULT 0,
  errors TEXT NULL,
  status VARCHAR(30) DEFAULT 'completed',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ai_traces_tenant (business_id, created_at)
);

CREATE TABLE IF NOT EXISTS ai_evaluation_reports (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  business_id BIGINT NOT NULL,
  agent_id BIGINT NOT NULL,
  agent_version INT DEFAULT 1,
  prompt_version INT DEFAULT 1,
  trigger_reason VARCHAR(80) DEFAULT 'manual',
  passed TINYINT(1) NOT NULL DEFAULT 0,
  score VARCHAR(30),
  mandatory_failures JSON NULL,
  cases_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ai_evals_tenant_agent (business_id, agent_id)
);
