CREATE TABLE IF NOT EXISTS groups (
  id SERIAL PRIMARY KEY,
  name VARCHAR(20) UNIQUE NOT NULL,
  course INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO groups (name, course)
SELECT DISTINCT group_name, 1
FROM students
ON CONFLICT (name) DO NOTHING;

INSERT INTO groups (name, course)
VALUES
  ('ББМО-01-23', 1),
  ('ББМО-02-23', 2),
  ('ББМО-03-23', 3)
ON CONFLICT (name) DO UPDATE SET course = EXCLUDED.course;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'students_group_fk'
  ) THEN
    ALTER TABLE students
      ADD CONSTRAINT students_group_fk
      FOREIGN KEY (group_name) REFERENCES groups(name)
      ON UPDATE CASCADE;
  END IF;
END
$$;
