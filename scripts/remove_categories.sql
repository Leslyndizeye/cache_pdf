BEGIN;

ALTER TABLE documents ADD COLUMN IF NOT EXISTS title text;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS display_name text;

CREATE OR REPLACE FUNCTION doc_title(doc int) RETURNS text
LANGUAGE sql STABLE AS $$
  WITH page_one AS (
    SELECT coalesce(content, '') AS content
    FROM pages
    WHERE document_id = doc AND page = 1
  ), lines AS (
    SELECT btrim(line) AS value, ordinal
    FROM page_one
    CROSS JOIN LATERAL regexp_split_to_table(content, E'[\r\n]+') WITH ORDINALITY AS split(line, ordinal)
  )
  SELECT coalesce(
    (SELECT value FROM lines
     WHERE value ~* '(certificate|certificat|icyemezo|itangazo|cyamunara|valuation|évaluation|agreement|contrat|notice)'
     ORDER BY ordinal LIMIT 1),
    (SELECT value FROM lines
     WHERE length(regexp_replace(value, '[^[:alpha:]]', '', 'g')) >= 4
       AND length(regexp_replace(value, '[^[:alpha:]]', '', 'g')) * 2 >=
           length(regexp_replace(value, '[[:space:]]', '', 'g'))
     ORDER BY ordinal LIMIT 1)
  )
$$;

CREATE OR REPLACE FUNCTION short_name(title text, original_filename text) RETURNS text
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  cleaned text;
  letters int;
  nonspace int;
  candidate text;
BEGIN
  cleaned := regexp_replace(coalesce(title, ''), '[[:cntrl:]]', ' ', 'g');
  cleaned := regexp_replace(cleaned, '[[:space:]]+', ' ', 'g');
  cleaned := btrim(translate(cleaned, chr(92) || '/:*?"<>|', ''));
  letters := length(regexp_replace(cleaned, '[^[:alpha:]]', '', 'g'));
  nonspace := length(regexp_replace(cleaned, '[[:space:]]', '', 'g'));

  IF letters < 4 OR nonspace = 0 OR letters * 2 < nonspace THEN
    RETURN original_filename;
  END IF;

  candidate := cleaned;
  IF length(candidate) > 50 THEN
    candidate := left(candidate, 50);
    IF position(' ' IN candidate) > 0 THEN
      candidate := regexp_replace(candidate, '[[:space:]]+[^[:space:]]*$', '');
    END IF;
  END IF;
  candidate := regexp_replace(btrim(candidate), '[[:space:][:punct:]]+$', '', 'g');
  IF candidate = '' THEN
    RETURN original_filename;
  END IF;
  RETURN candidate;
END
$$;

-- Keep this legacy function name so existing installations can replace its trigger
-- in place; it now refreshes only the OCR title and safe display name.
CREATE OR REPLACE FUNCTION set_category() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  extracted_title text;
  candidate text;
  first_upi text;
BEGIN
  extracted_title := doc_title(NEW.id);
  IF extracted_title IS NOT NULL THEN
    NEW.title := extracted_title;
  END IF;

  candidate := short_name(NEW.title, NEW.filename);
  IF EXISTS (
    SELECT 1 FROM documents d
    WHERE d.id <> NEW.id
      AND lower(coalesce(d.display_name, d.filename)) = lower(candidate)
  ) THEN
    SELECT e.value INTO first_upi
    FROM entities e
    WHERE e.document_id = NEW.id AND e.type = 'UPI'
    ORDER BY e.page, e.id
    LIMIT 1;
    IF first_upi IS NULL THEN
      candidate := candidate || ' (' || NEW.id::text || ')';
    ELSE
      candidate := candidate || ' - ' || replace(first_upi, '/', '-');
    END IF;
    IF EXISTS (
      SELECT 1 FROM documents d
      WHERE d.id <> NEW.id
        AND lower(coalesce(d.display_name, d.filename)) = lower(candidate)
    ) THEN
      candidate := candidate || ' (' || NEW.id::text || ')';
    END IF;
  END IF;
  NEW.display_name := candidate;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS documents_category ON documents;
CREATE TRIGGER documents_display_name
  BEFORE UPDATE OF status ON documents
  FOR EACH ROW WHEN (NEW.status = 'done')
  EXECUTE FUNCTION set_category();

-- Backfill all current rows in one UPDATE. Rank duplicate base names in ID order,
-- then add the first UPI or document ID to make the display names distinct.
WITH base_names AS (
  SELECT d.id, d.filename,
         coalesce(doc_title(d.id), nullif(btrim(d.title), '')) AS title,
         short_name(coalesce(doc_title(d.id), nullif(btrim(d.title), '')), d.filename) AS base_name,
         upi.value AS first_upi
  FROM documents d
  LEFT JOIN LATERAL (
    SELECT e.value FROM entities e
    WHERE e.document_id = d.id AND e.type = 'UPI'
    ORDER BY e.page, e.id LIMIT 1
  ) upi ON true
), ranked_base AS (
  SELECT *, row_number() OVER (PARTITION BY lower(base_name) ORDER BY id) AS base_rank
  FROM base_names
), proposed_names AS (
  SELECT id, title,
         CASE WHEN base_rank = 1 THEN base_name
              WHEN first_upi IS NULL THEN base_name || ' (' || id::text || ')'
              ELSE base_name || ' - ' || replace(first_upi, '/', '-') END AS proposed
  FROM ranked_base
), ranked_proposed AS (
  SELECT *, row_number() OVER (PARTITION BY lower(proposed) ORDER BY id) AS proposed_rank
  FROM proposed_names
), final_names AS (
  SELECT id, title,
         CASE WHEN proposed_rank = 1 THEN proposed
              ELSE proposed || ' (' || id::text || ')' END AS display_name
  FROM ranked_proposed
)
UPDATE documents d
SET title = coalesce(n.title, d.title), display_name = n.display_name
FROM final_names n
WHERE d.id = n.id;

DROP FUNCTION IF EXISTS classify(integer);
ALTER TABLE documents DROP COLUMN IF EXISTS category;

COMMIT;

SELECT id, filename, title, display_name
FROM documents
ORDER BY id;
