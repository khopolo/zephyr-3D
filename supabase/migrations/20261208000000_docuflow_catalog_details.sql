-- DocuFlow AI: accurate catalogue wording (the old text described a different product).
-- The website shows the wording from src/data/docuflow.ts either way; this keeps the database in step.
update public.catalog_items
set
  tagline = 'From piles of paperwork to checked data and finished documents.',
  description = 'DocuFlow reads your business documents (PDFs, Word files, spreadsheets, scans and photos), pulls out the details that matter, checks them, and turns your data into hundreds of finished PDF or Word documents in one go. It flags risky contract clauses, tracks when compliance certificates expire, and keeps a tamper-evident record of every action. Built in South Africa for teams that can''t afford mistakes: when DocuFlow isn''t sure, it tells you instead of guessing.',
  features = array[
    'Reads PDFs, scans, Word and Excel',
    'Bulk PDF and Word documents from your templates',
    'Contract Guard flags risky clauses'
  ]::text[],
  price_label = 'Launching soon · plans from R399/month'
where kind = 'product' and slug = 'docuflow';
