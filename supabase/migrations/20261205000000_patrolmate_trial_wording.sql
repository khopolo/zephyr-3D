-- PatrolMate SA: the 30-day free trial covers the whole firm, not just the first site
-- (owner's decision, 1 December 2026). Matches the Terms, Licence and Refund policy wording.
update public.catalog_items
set
  price_label = 'R249 per site per month · 30-day free trial',
  description = replace(
    description,
    'One plan: R249 per site per month with unlimited guards, and your first site is free for 30 days. Billing is handled inside the app.',
    'One plan: R249 per active site per month with unlimited guards, after a 30-day free trial for your firm. Billing is handled inside the app.'
  )
where kind = 'product' and slug = 'patrolmate';
