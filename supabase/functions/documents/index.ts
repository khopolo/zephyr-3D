// Downloadable PDFs for the signed-in customer (reads go through RLS, so only their own records):
//   GET ?type=invoice&id=<transaction id>         → invoice (payment) or credit note (refund)
//   GET ?type=statement&from=YYYY-MM-DD&to=YYYY-MM-DD → statement of payments and refunds for the period
import { asUser, company, cors, day, displayName, fail, rand } from '../_shared/common.ts';
import { Doc, type Party, vatSplit } from '../_shared/pdf.ts';

const pdf = (bytes: Uint8Array, filename: string) => new Response(bytes as BodyInit, {
  headers: { ...cors, 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'private, no-store' },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const me = await asUser(req);
  if (!me) return fail('Please sign in first.', 401);
  const url = new URL(req.url);
  const type = url.searchParams.get('type');
  const meta = me.user.user_metadata ?? {};
  const customer: Party = { name: displayName(me.user), company: meta.company || null, email: me.user.email, phone: meta.phone || null };
  const vat = !!company.vatNo;

  if (type === 'invoice') {
    const { data: tx } = await me.db.from('transactions')
      .select('id, document_no, kind, amount, currency, status, method, description, created_at, order_id, subscription_id')
      .eq('id', url.searchParams.get('id') ?? '').maybeSingle();
    if (!tx) return fail('Document not found.', 404);
    if (tx.status !== 'succeeded') return fail('There’s no invoice for a payment that didn’t go through.');
    const { data: order } = tx.order_id ? await me.db.from('orders').select('ref, item_name, price_label').eq('id', tx.order_id).maybeSingle() : { data: null };
    const { data: sub } = tx.subscription_id ? await me.db.from('subscriptions').select('ref, plan, item_name').eq('id', tx.subscription_id).maybeSingle() : { data: null };

    const refund = tx.kind === 'refund';
    const title = refund ? 'Credit note' : vat ? 'Tax invoice' : 'Invoice';
    const no = tx.document_no ?? tx.id.slice(0, 8).toUpperCase();
    const d = await Doc.create(`${title} ${no}`);
    d.newPage(title);
    d.header([
      [refund ? 'Credit note no.' : 'Invoice no.', no],
      ['Date', day(tx.created_at)],
      ...(order ? [['Order', order.ref] as [string, string]] : []),
      ...(sub ? [['Subscription', sub.ref] as [string, string]] : []),
      ['Payment method', tx.method ?? '-'],
    ]);
    d.party(refund ? 'Credited to' : 'Billed to', customer);
    const amount = Number(tx.amount);
    const desc = tx.description || order?.price_label || order?.item_name || (sub ? `${sub.item_name} - ${sub.plan}` : 'Zephyr Consulting');
    const shown = vat ? vatSplit(amount).net : amount;
    d.table([
      { label: 'DESCRIPTION', x: 50, width: 330 },
      { label: 'QTY', x: 420, right: true },
      { label: vat ? 'AMOUNT (EXCL. VAT)' : 'AMOUNT', x: 545, right: true },
    ], [{ cells: [desc, '1', rand(refund ? -shown : shown)] }], title);
    const sign = refund ? -1 : 1;
    d.totals(vat
      ? [['Subtotal', rand(sign * vatSplit(amount).net)], ['VAT (15%)', rand(sign * vatSplit(amount).vat)], ['Total', rand(sign * amount), true]]
      : [['Total', rand(sign * amount), true]]);
    d.y -= 6;
    d.stamp(refund ? 'REFUNDED' : 'PAID');
    d.note(refund
      ? `This credit note confirms a refund of ${rand(amount)} to you on ${day(tx.created_at)}.`
      : `Paid in full on ${day(tx.created_at)}${tx.method ? ` by ${tx.method}` : ''}. Thank you for choosing Zephyr Consulting.`);
    if (!vat) d.note('Zephyr Consulting is not registered for VAT; no VAT has been charged.');
    return pdf(await d.bytes(), `Zephyr-${no}.pdf`);
  }

  if (type === 'statement') {
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    const to = iso.test(url.searchParams.get('to') ?? '') ? url.searchParams.get('to')! : new Date().toISOString().slice(0, 10);
    const fromDefault = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
    const from = iso.test(url.searchParams.get('from') ?? '') ? url.searchParams.get('from')! : fromDefault;
    if (from > to) return fail('The start date must be before the end date.');
    const { data: rows, error } = await me.db.from('transactions')
      .select('document_no, kind, amount, status, method, description, created_at')
      .eq('status', 'succeeded')
      .gte('created_at', `${from}T00:00:00+02:00`).lte('created_at', `${to}T23:59:59.999+02:00`)
      .order('created_at');
    if (error) return fail(error.message, 500);
    const { data: subs } = await me.db.from('subscriptions').select('item_name, plan, price_label, status, current_period_end, cancel_at_period_end').in('status', ['trialing', 'active', 'past_due']);

    const d = await Doc.create(`Statement ${from} to ${to}`);
    d.newPage('Statement');
    d.header([['Period', `${day(from)} - ${day(to)}`], ['Issued', day(new Date())], ['Transactions', String(rows.length)]]);
    d.party('Statement for', customer);
    let paid = 0, refunded = 0;
    d.table([
      { label: 'DATE', x: 50 },
      { label: 'DOCUMENT', x: 130 },
      { label: 'DESCRIPTION', x: 210, width: 200 },
      { label: 'PAYMENTS', x: 475, right: true },
      { label: 'REFUNDS', x: 545, right: true },
    ], rows.map((r) => {
      const a = Number(r.amount);
      if (r.kind === 'refund') refunded += a; else paid += a;
      return { cells: [day(r.created_at), r.document_no ?? '-', r.description ?? (r.kind === 'refund' ? 'Refund' : 'Payment'), r.kind === 'refund' ? '' : rand(a), r.kind === 'refund' ? rand(a) : ''] };
    }), 'Statement');
    if (!rows.length) d.note('No payments or refunds in this period.');
    d.totals([['Total paid', rand(paid)], ['Total refunded', rand(refunded)], ['Net paid', rand(paid - refunded), true]]);
    if (subs?.length) {
      d.y -= 10;
      d.note('Active subscriptions', { color: undefined, bold: true });
      for (const s of subs) d.note(`${s.item_name} - ${s.plan}${s.price_label ? ` (${s.price_label})` : ''}: ${s.cancel_at_period_end ? 'ends' : 'renews'} ${s.current_period_end ? day(s.current_period_end) : '-'}`);
    }
    d.y -= 8;
    d.note('Invoices and credit notes for each transaction can be downloaded from your account.');
    return pdf(await d.bytes(), `Zephyr-statement-${from}-to-${to}.pdf`);
  }

  return fail('Unknown document type.');
});
