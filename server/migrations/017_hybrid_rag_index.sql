-- Additive private hybrid RAG index table for per-user full-text search across app records.
-- Keeps existing migrations 001-016 untouched. Private per-user records only.

CREATE TABLE IF NOT EXISTS rag_documents (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (source_type IN ('diary','task','workspace_event','workspace_note','morning_brief','wardrobe_item','expense')),
  source_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  search_tsv TSVECTOR GENERATED ALWAYS AS (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(content, ''))) STORED,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, source_type, source_id)
);

CREATE INDEX IF NOT EXISTS rag_documents_search_tsv_idx
  ON rag_documents USING GIN (search_tsv);

CREATE INDEX IF NOT EXISTS rag_documents_user_type_idx
  ON rag_documents (user_id, source_type);
