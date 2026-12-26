-- A card's storage line reads as a size ("5 GB of storage"), not as megabytes
-- (docs/features/billing/packages-and-prices.md): the text's slot holds the unit too.
UPDATE "pricing_texts" SET "text" = replace(replace(replace("text"::text, '{mb} MB', '{size}'), '{mb} ميجابايت', '{size}'), '{mb}', '{size}')::jsonb
WHERE "text"::text LIKE '%{mb}%';
