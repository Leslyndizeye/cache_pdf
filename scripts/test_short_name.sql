BEGIN;

INSERT INTO documents (filename, sha256, status, title) VALUES
  ('zz-short-normal.pdf', 'f000000000000000000000000000000000000000000000000000000000000001', 'queued', NULL),
  ('zz-short-long.pdf', 'f000000000000000000000000000000000000000000000000000000000000002', 'queued', NULL),
  ('zz-short-accent.pdf', 'f000000000000000000000000000000000000000000000000000000000000003', 'queued', NULL),
  ('zz-short-empty.pdf', 'f000000000000000000000000000000000000000000000000000000000000004', 'queued', ''),
  ('zz-short-digits.pdf', 'f000000000000000000000000000000000000000000000000000000000000005', 'queued', '12345678901234567890'),
  ('zz-short-duplicate-a.pdf', 'f000000000000000000000000000000000000000000000000000000000000006', 'queued', NULL),
  ('zz-short-duplicate-b.pdf', 'f000000000000000000000000000000000000000000000000000000000000007', 'queued', NULL);

INSERT INTO pages (document_id, page, content)
SELECT d.id, 1, samples.content
FROM (VALUES
  ('zz-short-normal.pdf', 'CERTIFICATE FOR REGISTRATION OF MORTGAGE'),
  ('zz-short-long.pdf', 'CERTIFICATE FOR REGISTRATION OF MORTGAGE AND OWNERSHIP OF IMMOVABLE PROPERTY FOLLOWING A PUBLIC AUCTION'),
  ('zz-short-accent.pdf', 'Certificat d''hypothèque - Évaluation de propriété'),
  ('zz-short-digits.pdf', '12345678901234567890'),
  ('zz-short-duplicate-a.pdf', 'CERTIFICATE FOR REGISTRATION OF MORTGAGE'),
  ('zz-short-duplicate-b.pdf', 'CERTIFICATE FOR REGISTRATION OF MORTGAGE')
) AS samples(filename, content)
JOIN documents d ON d.filename = samples.filename;

INSERT INTO entities (document_id, type, value, page)
SELECT id, 'UPI', upi, 1
FROM (VALUES
  ('zz-short-duplicate-a.pdf', '2/08/12/05/6317'),
  ('zz-short-duplicate-b.pdf', '1/03/02/04/750')
) AS samples(filename, upi)
JOIN documents d ON d.filename = samples.filename;

DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT id FROM documents WHERE filename LIKE 'zz-short-%' ORDER BY id LOOP
    UPDATE documents SET status = 'done' WHERE id = item.id;
  END LOOP;
END
$$;

SELECT id, filename, title, display_name
FROM documents
WHERE filename LIKE 'zz-short-%'
ORDER BY id;

ROLLBACK;
