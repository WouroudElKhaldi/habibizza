-- Every ingredient with pork says so in its name, and three Arabic names meant something else.
-- Only a name that is still ours changes: what the chef has written stays. Names on old orders stay as they were.
SET lock_timeout = '5s';

WITH ours (key, old, new) AS (VALUES
    ('spicy-salami', 'Spicy salami', 'Spicy salami (pork)'),
    ('prosciutto-crudo', 'Prosciutto crudo', 'Prosciutto crudo (pork)'),
    ('cooked-ham', 'Cooked ham', 'Cooked ham (pork)'),
    ('guanciale', 'Guanciale', 'Guanciale (pork)'),
    ('nduja', 'Nduja', 'Nduja (pork)'),
    ('mortadella-with-pistachio', 'Mortadella with pistachio', 'Mortadella with pistachio (pork)'),
    ('italian-sausage', 'Italian sausage', 'Italian sausage (pork)'),
    ('speck', 'Speck', 'Speck (pork)'),
    ('porchetta', 'Porchetta', 'Porchetta (pork)')
), options AS (
  UPDATE customization_options o SET name = ours.new, updated_at = now() FROM ours JOIN ingredients i ON i.key = ours.key WHERE o.ingredient_id = i.id AND o.name = ours.old
)
UPDATE ingredients i SET name = ours.new, updated_at = now() FROM ours WHERE i.key = ours.key AND i.name = ours.old;

WITH ours (key, old, new) AS (VALUES
    ('spicy-salami', 'سلامي حار', 'سلامي خنزير حار'),
    ('prosciutto-crudo', 'بروشوتو', 'بروشوتو (خنزير)'),
    ('guanciale', 'غوانتشالي', 'غوانتشالي (خنزير)'),
    ('nduja', 'ندويا', 'ندويا (خنزير)'),
    ('mortadella-with-pistachio', 'مرتديلا بالفستق', 'مرتديلا خنزير بالفستق'),
    ('italian-sausage', 'سجق إيطالي', 'نقانق خنزير إيطالية'),
    ('speck', 'سبيك', 'سبيك (خنزير)'),
    ('porchetta', 'بوركيتا', 'بوركيتا (خنزير)'),
    ('al-pastor-pork', 'ال باستور', 'ال باستور (خنزير)'),
    ('crickets', 'صراصير', 'صراصير الليل')
), options AS (
  UPDATE customization_options o SET name_ar = ours.new, updated_at = now() FROM ours JOIN ingredients i ON i.key = ours.key WHERE o.ingredient_id = i.id AND o.name_ar = ours.old
)
UPDATE ingredients i SET name_ar = ours.new, updated_at = now() FROM ours WHERE i.key = ours.key AND i.name_ar = ours.old;

UPDATE products p SET name_ar = ours.new, updated_at = now() FROM (VALUES
    ('salsiccia-e-friarielli', 'سجق وبروكولي', 'نقانق خنزير وبروكولي'),
    ('algerian-carre', 'كاري جزائرية', 'كاريه جزائرية'),
    ('crickets', 'صراصير', 'صراصير الليل')
  ) AS ours (slug, old, new) WHERE p.slug = ours.slug AND p.name_ar = ours.old;
