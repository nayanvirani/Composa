import { useState } from 'react';
import { router } from '@inertiajs/react';
import { Badge, Banner, BlockStack, Box, Button, Card, InlineGrid, InlineStack, List, Page, Text } from '@shopify/polaris';
import SetupSteps from '@/components/SetupSteps';
import StorefrontPreview, { LAYOUTS, PreviewModal, STYLES } from '@/components/StorefrontPreview';
import { api, toast } from '@/lib/api';

/** Step 2: pick a template; it shows whether it fits the plan before installing. */
export default function PickTemplate({ templates, currency = 'USD' }) {
    const [selected, setSelected] = useState(templates[0]?.key);
    const [previewing, setPreviewing] = useState(false);
    const [busy, setBusy] = useState(false);
    const current = templates.find((t) => t.key === selected);

    const install = async () => {
        setBusy(true);
        try {
            await api('configurators', { method: 'POST', body: { name: current.name, template: current.key } });
            await api('onboarding', { method: 'POST', body: { key: 'template', value: current.key } });
            toast(`${current.name} added as a draft`);
            router.visit('/app/onboarding/embed');
        } catch (e) {
            toast(e.message, true);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Page title="What do you want shoppers to customize?" subtitle="Templates are a head start — every step, option and price can be changed later." backAction={{ url: '/app/onboarding/welcome' }}>
            <BlockStack gap="500">
                <SetupSteps current={1} />
                <InlineGrid columns={{ xs: 1, md: ['twoThirds', 'oneThird'] }} gap="400">
                    <InlineGrid columns={{ xs: 1, sm: 2, lg: 3 }} gap="300">
                        {templates.map((t) => (
                            <div key={t.key} onClick={() => setSelected(t.key)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSelected(t.key)} style={{ cursor: 'pointer' }}>
                                <Card background={selected === t.key ? 'bg-surface-selected' : undefined}>
                                    <BlockStack gap="200">
                                        <InlineStack align="space-between">
                                            <Text fontWeight="semibold">{t.name}</Text>
                                            {!t.fits && t.needs_plan && <Badge tone="attention">Needs {t.needs_plan}</Badge>}
                                        </InlineStack>
                                        <Text variant="bodySm" tone="subdued">{t.category} · {t.steps.length} steps</Text>
                                        <InlineStack align="space-between" blockAlign="center">
                                            <Badge>{LAYOUTS.find((l) => l.value === t.layout)?.label || 'Split'} layout</Badge>
                                            {t.style && t.style !== 'theme' && <Badge tone="info">{STYLES.find((x) => x.value === t.style)?.label + ' style'}</Badge>}
                                            <Button size="slim" variant="plain" onClick={(e) => { e.stopPropagation(); setSelected(t.key); setPreviewing(true); }}>Preview</Button>
                                        </InlineStack>
                                    </BlockStack>
                                </Card>
                            </div>
                        ))}
                    </InlineGrid>
                    {current && (
                        <Card>
                            <BlockStack gap="300">
                                <Text as="h2" variant="headingMd">{current.name}</Text>
                                <Text tone="subdued">{current.description}</Text>
                                <Text fontWeight="semibold">Steps included</Text>
                                <List type="number">{current.steps.map((s) => <List.Item key={s}>{s}</List.Item>)}</List>
                                {current.fits ? (
                                    <Banner tone="success">Fits your plan — {current.stats.steps} steps, {current.stats.rules} rules.</Banner>
                                ) : (
                                    <Banner tone="warning">
                                        {current.violations.map((v) => v.message).join(' ')} You can install it now and upgrade before publishing.
                                    </Banner>
                                )}
                                <InlineStack gap="200">
                                    <Button url="/app">Skip for now</Button>
                                    <Button onClick={() => setPreviewing(true)}>Preview full size</Button>
                                    <Button variant="primary" onClick={install} loading={busy}>Use template</Button>
                                </InlineStack>
                            </BlockStack>
                        </Card>
                    )}
                </InlineGrid>
                {current && current.key !== 'blank' && (
                    <Card>
                        <BlockStack gap="300">
                            <InlineStack align="space-between" blockAlign="center">
                                <BlockStack gap="050">
                                    <Text as="h2" variant="headingMd">How “{current.name}” looks on your store</Text>
                                    <Text variant="bodySm" tone="subdued">The real storefront configurator in the {LAYOUTS.find((l) => l.value === current.layout)?.label.toLowerCase() || 'split'} layout{current.style && current.style !== 'theme' ? ' with the ' + STYLES.find((x) => x.value === current.style)?.label.toLowerCase() + ' style' : ''}. Click through the steps; prices update live. Your theme’s fonts and colours apply on the store.</Text>
                                </BlockStack>
                                <Button onClick={() => setPreviewing(true)}>Try other layouts</Button>
                            </InlineStack>
                            <StorefrontPreview key={current.key} name={current.name} definition={current.definition} display={{ layout: current.layout, appearance: { style: current.style } }} currency={currency} />
                        </BlockStack>
                    </Card>
                )}
                <Box paddingBlockEnd="800" />
            </BlockStack>
            {current && (
                <PreviewModal open={previewing} onClose={() => setPreviewing(false)} name={current.name} definition={current.definition} display={{ layout: current.layout, appearance: { style: current.style } }} currency={currency}
                    primaryAction={{ content: 'Use template', onAction: install, loading: busy }} />
            )}
        </Page>
    );
}
