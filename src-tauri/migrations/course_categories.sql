INSERT INTO categories (name, color, course_id)
SELECT name, CASE (SELECT count(*) FROM courses other WHERE other.id < courses.id) % 8
  WHEN 0 THEN '#2e8b57' WHEN 1 THEN '#d9822b' WHEN 2 THEN '#7b4fa3' WHEN 3 THEN '#138d90'
  WHEN 4 THEN '#b8892f' WHEN 5 THEN '#c2577a' WHEN 6 THEN '#5d6d1e' ELSE '#8a5a44' END, id
FROM courses WHERE id NOT IN (SELECT course_id FROM categories WHERE course_id IS NOT NULL);
