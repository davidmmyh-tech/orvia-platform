-- The pricing section's two "what is included" lines (plans/12-package-kinds.md), added to the row that exists.
UPDATE "pricing_texts"
SET "text" = "text" || '{"includes":{"marketing":{"en":"Your marketing team and social posting","ar":"فريق التسويق والنشر على وسائل التواصل"},"website":{"en":"Store websites included: {count}","ar":"مواقع المتاجر المشمولة: {count}"}}}'::jsonb
WHERE NOT ("text" ? 'includes');
