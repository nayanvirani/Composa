import { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import { Badge, Banner, BlockStack, Box, Button, Card, DataTable, EmptyState, IndexTable, InlineStack, Modal, Page, Pagination, Select, Spinner, Tabs, Text, TextField } from '@shopify/polaris';
import { api, openTop, toast } from '@/lib/api';
import { date, money } from '@/lib/format';

const STATUS = { new: ['New', 'attention'], quoted: ['Quoted', 'info'], won: ['Won', 'success'], lost: ['Lost', undefined] };
const FILTERS = [['', 'All'], ['new', 'New'], ['quoted', 'Quoted'], ['won', 'Won'], ['lost', 'Lost']];

/** B2B quote requests sent from configurators. */
export default function Quotes({ enabled, quotes, filters, counts }) {
    const [q, setQ] = useState(filters.q || '');
    const [open, setOpen] = useState(null);
    const selected = Math.max(0, FILTERS.findIndex(([v]) => v === (filters.status || '')));
    const go = (patch) => router.get('/app/quotes', { ...filters, ...patch }, { preserveState: true, replace: true });

    return (
        <Page title="Quote requests" subtitle="Shoppers ask for a price instead of buying. Reply, or turn a quote into a Shopify draft order.">
            <BlockStack gap="400">
                {!enabled && (
                    <Banner tone="info" title="Quote requests are part of the Pro plan" action={{ content: 'Compare plans', onAction: () => router.visit('/app/billing') }}>
                        <p>Let B2B and high-ticket buyers request a quote from any configurator, then send them a draft order with your price in one click.</p>
                    </Banner>
                )}
                <Card padding="0">
                    <Tabs tabs={FILTERS.map(([v, label]) => ({ id: v || 'all', content: `${label} ${counts[v || 'all'] ?? ''}`.trim() }))} selected={selected} onSelect={(i) => go({ status: FILTERS[i][0] || undefined, page: undefined })} />
                    <Box padding="300">
                        <TextField label="Search" labelHidden placeholder="Search by number, name, email or company" value={q} onChange={setQ} onBlur={() => go({ q: q || undefined })} connectedRight={<Button onClick={() => go({ q: q || undefined })}>Search</Button>} autoComplete="off" />
                    </Box>
                    {quotes.data.length ? (
                        <IndexTable resourceName={{ singular: 'quote', plural: 'quotes' }} itemCount={quotes.data.length} selectable={false} headings={[{ title: 'Quote' }, { title: 'Product' }, { title: 'Configured total' }, { title: 'Status' }, { title: '' }]}>
                            {quotes.data.map((x, i) => (
                                <IndexTable.Row id={String(x.id)} key={x.id} position={i}>
                                    <IndexTable.Cell>
                                        <BlockStack gap="050">
                                            <Text fontWeight="semibold">{x.number} · {x.name}{x.company ? ' · ' + x.company : ''}</Text>
                                            <Text variant="bodySm" tone="subdued">{x.email} · {date(x.created_at)}</Text>
                                        </BlockStack>
                                    </IndexTable.Cell>
                                    <IndexTable.Cell>{x.product} × {x.quantity}</IndexTable.Cell>
                                    <IndexTable.Cell>{money(x.total_cents, x.currency)}</IndexTable.Cell>
                                    <IndexTable.Cell><InlineStack gap="100"><Badge tone={STATUS[x.status]?.[1]}>{STATUS[x.status]?.[0]}</Badge>{x.draft && <Badge>{x.draft}</Badge>}</InlineStack></IndexTable.Cell>
                                    <IndexTable.Cell><Button onClick={() => setOpen(x.id)}>Open</Button></IndexTable.Cell>
                                </IndexTable.Row>
                            ))}
                        </IndexTable>
                    ) : (
                        <EmptyState heading="No quote requests yet" image="">
                            <p>Set a configurator's checkout button to “Request a quote” or “Both” in its Display tab.</p>
                        </EmptyState>
                    )}
                    {quotes.last_page > 1 && (
                        <Box padding="300">
                            <InlineStack align="center">
                                <Pagination hasPrevious={!!quotes.prev_page_url} hasNext={!!quotes.next_page_url} onPrevious={() => router.visit(quotes.prev_page_url)} onNext={() => router.visit(quotes.next_page_url)} label={`Page ${quotes.current_page} of ${quotes.last_page}`} />
                            </InlineStack>
                        </Box>
                    )}
                </Card>
            </BlockStack>
            {open && <QuoteModal id={open} enabled={enabled} onClose={() => setOpen(null)} />}
        </Page>
    );
}

function QuoteModal({ id, enabled, onClose }) {
    const [x, setX] = useState(null);
    const [notes, setNotes] = useState('');
    const [price, setPrice] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        api(`quotes/${id}`).then((r) => { setX(r); setNotes(r.notes || ''); setPrice((r.unit_cents / 100).toFixed(2)); }).catch((e) => toast(e.message, true));
    }, [id]);
    const refresh = () => router.reload({ only: ['quotes', 'counts'] });

    const save = async (patch) => {
        const r = await api(`quotes/${id}`, { method: 'PUT', body: patch });
        setX({ ...x, ...r });
        toast('Saved');
        refresh();
    };
    const draft = async () => {
        setBusy(true);
        try {
            const r = await api(`quotes/${id}/draft-order`, { method: 'POST', body: { unit_cents: Math.round(Number(price) * 100) } });
            setX(r);
            toast('Draft order ' + r.draft + ' created');
            refresh();
        } catch (e) {
            toast(e.message, true);
        } finally {
            setBusy(false);
        }
    };

    const primary = x && (x.draft_admin_url
        ? { content: 'Open draft order in Shopify', onAction: () => openTop(x.draft_admin_url) }
        : { content: 'Create draft order', onAction: draft, loading: busy, disabled: !enabled });

    return (
        <Modal open size="large" onClose={onClose} title={x ? `${x.number} · ${x.name}` : 'Quote'} primaryAction={primary || undefined} secondaryActions={x ? [{ content: 'Reply by email', onAction: () => openTop(`mailto:${x.email}?subject=${encodeURIComponent('Your quote ' + x.number)}`) }] : []}>
            <Modal.Section>
                {!x ? <InlineStack align="center"><Spinner /></InlineStack> : (
                    <BlockStack gap="400">
                        <InlineStack gap="400" wrap>
                            <BlockStack gap="050"><Text variant="bodySm" tone="subdued">Contact</Text><Text>{x.name}{x.company ? ' · ' + x.company : ''}</Text><Text>{x.email}{x.phone ? ' · ' + x.phone : ''}</Text></BlockStack>
                            <BlockStack gap="050"><Text variant="bodySm" tone="subdued">Requested</Text><Text>{date(x.created_at)} · {x.configurator}</Text></BlockStack>
                            <BlockStack gap="050"><Text variant="bodySm" tone="subdued">Configured price</Text><Text>{money(x.unit_cents, x.currency)} × {x.quantity} = {money(x.total_cents, x.currency)}</Text></BlockStack>
                        </InlineStack>
                        {x.message && <Banner tone="info" title="Message"><p style={{ whiteSpace: 'pre-wrap' }}>{x.message}</p></Banner>}
                        <DataTable columnContentTypes={['text', 'text']} headings={['', '']} rows={x.rows.map((r) => [r.label, r.value])} />
                        <InlineStack gap="300" blockAlign="end" wrap>
                            <Box minWidth="180px"><Select label="Status" value={x.status} onChange={(v) => save({ status: v })} options={Object.entries(STATUS).map(([v, [l]]) => ({ value: v, label: l }))} /></Box>
                            {!x.draft && <Box minWidth="200px"><TextField label={'Quoted unit price (' + x.currency + ')'} type="number" step={0.01} value={price} onChange={setPrice} helpText="Used for the draft order. Add-on products keep their own prices." autoComplete="off" /></Box>}
                            {x.invoice_url && <Button onClick={() => navigator.clipboard?.writeText(x.invoice_url).then(() => toast('Invoice link copied'))}>Copy invoice link</Button>}
                        </InlineStack>
                        <TextField label="Internal notes" value={notes} onChange={setNotes} multiline={3} onBlur={() => notes !== (x.notes || '') && save({ notes })} autoComplete="off" />
                    </BlockStack>
                )}
            </Modal.Section>
        </Modal>
    );
}
