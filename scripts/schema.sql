create table documents (
  id serial primary key,
  filename text not null,
  sha256 text unique not null
);
create table pages (
  document_id int references documents(id) on delete cascade,
  page int,
  content text,
  primary key (document_id, page)
);
create table entities (
  id serial primary key,
  document_id int references documents(id) on delete cascade,
  type text not null,
  value text not null,
  page int,
  unique (document_id, type, value, page)
);
