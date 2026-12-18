set client_encoding = 'UTF8';
create extension if not exists pg_trgm;

create or replace function norm_text(t text) returns text language sql immutable as $$
  select btrim(regexp_replace(translate(lower(t),
    'àâäéèêëîïôöùûüç’', 'aaaeeeeiioouuuc'''), '\s+', ' ', 'g'))
$$;
create or replace function squash_text(t text) returns text language sql immutable as $$
  select replace(norm_text(t), ' ', '')
$$;

alter table pages
  add column if not exists norm text generated always as (norm_text(content)) stored,
  add column if not exists squashed text generated always as (squash_text(content)) stored;

create index if not exists pages_norm on pages using gin (norm gin_trgm_ops);
create index if not exists pages_squashed on pages using gin (squashed gin_trgm_ops);
