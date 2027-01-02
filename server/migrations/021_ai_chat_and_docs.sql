-- 021_ai_chat_and_docs.sql
-- Multi-turn Gemini Chatbot conversations/messages and Doc & File Analyzer metadata/Q&A.
-- Strictly user-scoped (user_id FK ON DELETE CASCADE). Raw binary document bytes are NOT stored in Postgres.

CREATE TABLE IF NOT EXISTS ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 160),
  model TEXT NOT NULL DEFAULT 'gemini-helium'
    CHECK (model IN ('gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-neon', 'gemini-4-carbon')),
  role_preset TEXT NOT NULL DEFAULT 'assistant'
    CHECK (char_length(trim(role_preset)) BETWEEN 1 AND 60),
  system_instruction TEXT NOT NULL DEFAULT ''
    CHECK (char_length(system_instruction) <= 4000),
  last_interaction_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_conversations_user_updated_idx
  ON ai_conversations (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'model')),
  content TEXT NOT NULL CHECK (char_length(content) <= 64000),
  model TEXT,
  interaction_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_messages_conv_created_idx
  ON ai_messages (conversation_id, created_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS ai_messages_user_idx
  ON ai_messages (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  filename TEXT NOT NULL CHECK (char_length(trim(filename)) BETWEEN 1 AND 255),
  mime_type TEXT NOT NULL CHECK (char_length(trim(mime_type)) BETWEEN 1 AND 160),
  size_bytes BIGINT NOT NULL CHECK (size_bytes >= 0),
  model TEXT NOT NULL DEFAULT 'gemini-helium',
  prompt_used TEXT NOT NULL DEFAULT '',
  summary_text TEXT NOT NULL DEFAULT '',
  structured_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  extracted_text_preview TEXT NOT NULL DEFAULT '',
  gemini_file_uri TEXT,
  gemini_file_name TEXT,
  gemini_file_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_documents_user_created_idx
  ON ai_documents (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_document_qa (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES ai_documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question TEXT NOT NULL CHECK (char_length(trim(question)) BETWEEN 1 AND 2000),
  answer TEXT NOT NULL CHECK (char_length(answer) <= 32000),
  model TEXT NOT NULL DEFAULT 'gemini-helium',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_document_qa_doc_created_idx
  ON ai_document_qa (document_id, created_at ASC, id ASC);
