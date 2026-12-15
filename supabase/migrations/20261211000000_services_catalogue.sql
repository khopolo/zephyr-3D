-- Services catalogue: adds Website Development and the missing items on existing services.
-- No prices: customers request a quotation.
insert into public.catalog_items (kind, slug, name, tagline, description, features, price_label, category, icon, accent, featured, sort_order, published)
values ('service', 'website-development', 'Website Development', 'A professional home for your business online.', 'We design and develop professional, responsive websites that help businesses establish and grow their online presence.', array[
    'Business and company websites',
    'Landing pages',
    'Mobile-responsive layouts',
    'Contact and customer enquiry forms',
    'Website redesign and modernisation',
    'Domain and hosting setup assistance',
    'Website maintenance and updates'
  ]::text[], null, 'IT Services', 'website', 'gold', true, 15, true)
on conflict (kind, slug) do nothing;

update public.catalog_items
set
  description = 'Web apps, mobile apps and integrations designed for your exact needs, from first sketch to launch and beyond.',
  features = array[
    'Web and mobile apps',
    'APIs and integrations',
    'Design, build and launch',
    'Business management systems',
    'Workforce management applications',
    'Booking and appointment systems',
    'Customer management portals',
    'Internal business applications',
    'Reporting and analytics dashboards',
    'Modernising existing software'
  ]::text[]
where kind = 'service' and slug = 'custom-development';

update public.catalog_items
set
  description = 'We find the manual, repetitive steps in your day and automate them — invoices, reports, reminders, approvals.',
  features = array[
    'Process mapping',
    'Automated documents and reports',
    'Notifications and approvals',
    'Digital customer registration',
    'Employee administration workflows',
    'Digital forms',
    'Automated quotation requests',
    'Business document management'
  ]::text[]
where kind = 'service' and slug = 'workflow-automation';

update public.catalog_items
set
  description = 'Dependable help when you need it — maintenance, updates and a team that already knows your setup.

Available to individuals and businesses, once-off or through a monthly agreement that sets out your support hours, response times and included services.',
  features = array[
    'Help desk',
    'Maintenance and updates',
    'Monitoring and backups',
    'Remote technical support',
    'Software installation and configuration',
    'Computer troubleshooting',
    'System optimisation'
  ]::text[]
where kind = 'service' and slug = 'ongoing-support';
