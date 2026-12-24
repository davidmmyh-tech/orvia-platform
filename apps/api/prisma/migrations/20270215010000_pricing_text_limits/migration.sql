-- The pricing section's words gain a line for every option a package has
-- (docs/features/billing/packages-and-prices.md): people, workspaces, monthly AI credits, rollover
-- and free custom designs were never written on a card from the package itself.
UPDATE "pricing_texts" SET "text" = jsonb_set("text"::jsonb, '{includes,customDesigns}', '{"en":"Free custom designs: {count}","ar":"تصميمات خاصة مجانية: {count}"}'::jsonb)
WHERE "text"::jsonb ? 'includes' AND NOT ("text"::jsonb -> 'includes') ? 'customDesigns';

UPDATE "pricing_texts" SET "text" = jsonb_set("text"::jsonb, '{limits}', '{
  "users": {"limited": {"en":"Team members: {count}","ar":"أفراد الفريق: {count}"}, "unlimited": {"en":"Unlimited team members","ar":"أفراد فريق من غير حد"}},
  "workspaces": {"limited": {"en":"Workspaces: {count}","ar":"مساحات العمل: {count}"}, "unlimited": {"en":"Unlimited workspaces","ar":"مساحات عمل من غير حد"}},
  "credits": {"limited": {"en":"AI credits each month: {count}","ar":"رصيد الذكاء الاصطناعي كل شهر: {count}"}, "unlimited": {"en":"Unlimited AI credits","ar":"رصيد ذكاء اصطناعي من غير حد"}},
  "rollover": {"en":"Unused credits carry over, up to {count}","ar":"الرصيد اللي ما اتصرفش بيتنقل للشهر اللي بعده، لحد {count}"}
}'::jsonb)
WHERE NOT "text"::jsonb ? 'limits';
