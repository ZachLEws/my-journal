
  UPDATE items SET comments = trim(comments || char(10) || date, char(10))
  WHERE date != '' AND CASE WHEN type = 'book'
    THEN date NOT GLOB '[0-9][0-9][0-9][0-9]'
    ELSE date(date) IS NOT date END;
  UPDATE items SET date = CASE
    WHEN type = 'book' AND date GLOB '[0-9][0-9][0-9][0-9]*' THEN substr(date, 1, 4)
    WHEN type != 'book' AND date(date) IS date THEN date
    ELSE '' END;
