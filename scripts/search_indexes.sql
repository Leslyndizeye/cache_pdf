create extension if not exists pg_trgm;
alter table pages add column if not exists search tsvector
  generated always as (to_tsvector('simple', coalesce(content, ''))) stored;
create index if not exists pages_search on pages using gin (search);
create index if not exists pages_trgm on pages using gin (content gin_trgm_ops);
create index if not exists entities_value on entities (value);
