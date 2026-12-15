-- File names uploaded before uploads were read as UTF-8 were stored with each byte as a Latin-1
-- character ("Ø­Ù‚ÙŠØ¨Ø©.png" for an Arabic name). Turn those back into the name the person gave.
-- Only a name that is whole Latin-1 and whose bytes are valid UTF-8 is changed; any other is left as it is.
DO $$
DECLARE
  item RECORD;
  repaired TEXT;
BEGIN
  FOR item IN SELECT "id", "original_name" FROM "workspace_files" WHERE "original_name" ~ '[\u00C2-\u00F4][\u0080-\u00BF]' LOOP
    BEGIN
      repaired := convert_from(convert_to(item."original_name", 'LATIN1'), 'UTF8');
      UPDATE "workspace_files" SET "original_name" = normalize(repaired, NFC) WHERE "id" = item."id";
    EXCEPTION WHEN OTHERS THEN
      -- Not a name the old reader broke: it stays.
      NULL;
    END;
  END LOOP;
END $$;
