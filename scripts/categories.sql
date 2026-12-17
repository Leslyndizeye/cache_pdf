alter table documents add column if not exists category text not null default 'Unclassified (needs review)';

create or replace function classify(doc int) returns text language sql stable as $$
  with t as (select coalesce(string_agg(norm, ' ' order by page), '') as body from pages where document_id = doc),
  rules(category, word, weight) as (values
    ('Mortgage registration', 'registration of mortgage', 5),
    ('Mortgage registration', 'inscription d''hypotheque', 5),
    ('Mortgage registration', 'kwandikisha ipoteka', 5),
    ('Mortgage deregistration', 'mortgage deregistration', 5),
    ('Mortgage deregistration', 'discharge of mortgage', 5),
    ('Mortgage deregistration', 'mainlevee', 4),
    ('Mortgage deregistration', 'gukuraho ipoteka', 5),
    ('Auction notice', 'cyamunara', 5),
    ('Auction notice', 'public auction notice', 5),
    ('Auction notice', 'vente aux encheres', 4),
    ('Valuation report', 'valuation report', 5),
    ('Valuation report', 'evaluation report', 5),
    ('Valuation report', 'rapport d''evaluation', 5),
    ('Ownership certificate', 'ownership of immovable property', 6),
    ('Credit agreement', 'ouverture de credit', 5),
    ('Credit agreement', 'credit agreement', 4)
  )
  select coalesce((
    select r.category from rules r, t where strpos(t.body, r.word) > 0
    group by r.category order by sum(r.weight) desc, r.category limit 1
  ), 'Unclassified (needs review)')
$$;

create or replace function set_category() returns trigger language plpgsql as $$
begin
  new.category := classify(new.id);
  return new;
end $$;

drop trigger if exists documents_category on documents;
create trigger documents_category before update of status on documents
  for each row when (new.status = 'done') execute function set_category();

update documents set category = classify(id) where status = 'done';
select category, count(*) from documents group by category;