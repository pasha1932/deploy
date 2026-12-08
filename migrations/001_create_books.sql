CREATE TABLE books (
  id         serial PRIMARY KEY,
  title      text NOT NULL,
  author     text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO books (title, author) VALUES ('Кобзар', 'Тарас Шевченко'), ('Лісова пісня', 'Леся Українка');
