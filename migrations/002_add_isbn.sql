-- Expand: нова колонка nullable — стара версія коду, що її не знає, продовжує працювати
ALTER TABLE books ADD COLUMN isbn text;
CREATE UNIQUE INDEX books_isbn_key ON books (isbn) WHERE isbn IS NOT NULL;
