-- DocuFlow AI is no longer marked as launching soon.
-- The website shows the wording from src/data/docuflow.ts either way; this keeps the database in step.
update public.catalog_items
set price_label = 'Plans from R399/month · 14-day free trial'
where kind = 'product' and slug = 'docuflow';
