import { useMemo, useState } from 'react';
import { BlockStack, Box, Button, ButtonGroup, Card, InlineStack, Text } from '@shopify/polaris';
import { evaluate, kindOf } from '@engine';
import { money } from '@/lib/format';

/**
 * Live preview: the same engine the storefront runs, on the current draft. Clicking an option sets
 * a test answer so rules, availability and price can be checked while editing.
 */
const maxChoices = (field) => {
    const m = field.validation?.max_choices;
    return m == null || m === '' || !Number.isFinite(Number(m)) ? null : Number(m);
};

export default function PreviewPanel({ definition, basePriceCents, variants, currency }) {
    const [answers, setAnswers] = useState({});
    const [stepIndex, setStepIndex] = useState(0);
    const [device, setDevice] = useState('desktop');
    const result = useMemo(() => evaluate(definition, answers, { base_price_cents: basePriceCents, quantity: 1, variants }), [definition, answers, basePriceCents, variants]);
    const steps = (definition.steps || []).filter((s) => result.visible_steps.includes(s.key));
    const step = steps[Math.min(stepIndex, steps.length - 1)];

    const pick = (field, value, delta = 1) => {
        if (kindOf(field) === 'quantities') {
            const cur = { ...(answers[field.key] && typeof answers[field.key] === 'object' && !Array.isArray(answers[field.key]) ? answers[field.key] : {}) };
            const n = Math.max(0, (cur[value] || 0) + delta);
            const max = maxChoices(field);
            const total = Object.values(cur).reduce((a, x) => a + Number(x || 0), 0);
            if (delta > 0 && max != null && total >= max) {
                if (max === 1) setAnswers({ ...answers, [field.key]: { [value]: 1 } });
                return;
            }
            if (n) cur[value] = n; else delete cur[value];
            setAnswers({ ...answers, [field.key]: cur });
        } else if (kindOf(field) === 'checkbox') {
            const cur = Array.isArray(answers[field.key]) ? answers[field.key] : [];
            if (cur.includes(value)) return setAnswers({ ...answers, [field.key]: cur.filter((v) => v !== value) });
            const max = maxChoices(field);
            if (max != null && cur.length >= max) {
                // A maximum of one swaps the pick; otherwise extra picks are refused, as on the storefront.
                if (max === 1) setAnswers({ ...answers, [field.key]: [value] });
                return;
            }
            setAnswers({ ...answers, [field.key]: [...cur, value] });
        } else setAnswers({ ...answers, [field.key]: value });
    };

    return (
        <Card>
            <BlockStack gap="300">
                <InlineStack align="space-between">
                    <Text variant="bodySm" tone="subdued" fontWeight="semibold">LIVE PREVIEW</Text>
                    <ButtonGroup variant="segmented">
                        <Button size="micro" pressed={device === 'desktop'} onClick={() => setDevice('desktop')}>Desktop</Button>
                        <Button size="micro" pressed={device === 'mobile'} onClick={() => setDevice('mobile')}>Mobile</Button>
                    </ButtonGroup>
                </InlineStack>
                <div style={{ maxWidth: device === 'mobile' ? 300 : '100%', margin: '0 auto', border: '1px solid var(--p-color-border)', borderRadius: 12, overflow: 'hidden', width: '100%' }}>
                    <div style={{ position: 'relative', aspectRatio: device === 'mobile' ? '4 / 3' : '16 / 9', background: '#F7F3ED' }}>
                        {result.layers.map((l) =>
                            l.type === 'text' ? (
                                <div key={l.id} style={{ position: 'absolute', left: 0, right: 0, top: (l.style?.top ?? 70) + '%', textAlign: 'center', color: l.style?.color, fontSize: (l.style?.size || 20) * 0.8, fontStyle: 'italic' }}>{l.text}</div>
                            ) : (
                                <img key={l.id} src={l.image} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
                            ),
                        )}
                        {!result.layers.length && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#8A8073', fontSize: 12 }}>Add preview layers to show the product</div>}
                    </div>
                    <Box padding="300">
                        <BlockStack gap="200">
                            <InlineStack gap="100">
                                {steps.map((s, i) => (
                                    <Button key={s.key} size="micro" pressed={step?.key === s.key} onClick={() => setStepIndex(i)}>{s.title}</Button>
                                ))}
                            </InlineStack>
                            {step && <Text variant="bodySm" tone="subdued">Step {steps.indexOf(step) + 1} of {steps.length} · {step.title}</Text>}
                            {step?.fields?.filter((f) => result.fields[f.key]?.visible).map((f) => (
                                <BlockStack key={f.key} gap="100">
                                    <Text variant="bodySm" fontWeight="semibold">{f.label}{result.fields[f.key]?.required ? ' *' : ''}</Text>
                                    {kindOf(f) === 'quantities' && f.options?.length ? (
                                        <BlockStack gap="100">
                                            {f.options.filter((o) => result.fields[f.key]?.options[String(o.value)]?.visible !== false).map((o) => {
                                                const state = result.fields[f.key]?.options[String(o.value)] || {};
                                                const count = result.answers[f.key]?.[String(o.value)] || 0;
                                                return (
                                                    <InlineStack key={o.value} align="space-between" blockAlign="center" gap="100">
                                                        <Text variant="bodySm" tone={state.disabled ? 'subdued' : undefined}>{o.label}{state.disabled ? ' (sold out)' : ''}</Text>
                                                        <ButtonGroup variant="segmented">
                                                            <Button size="micro" disabled={!count} onClick={() => pick(f, String(o.value), -1)}>−</Button>
                                                            <Button size="micro" disabled>{String(count)}</Button>
                                                            <Button size="micro" disabled={state.disabled} onClick={() => pick(f, String(o.value), 1)}>+</Button>
                                                        </ButtonGroup>
                                                    </InlineStack>
                                                );
                                            })}
                                        </BlockStack>
                                    ) : f.options?.length ? (
                                        <InlineStack gap="100">
                                            {f.options.filter((o) => result.fields[f.key]?.options[String(o.value)]?.visible !== false).map((o) => {
                                                const state = result.fields[f.key]?.options[String(o.value)] || {};
                                                const selected = Array.isArray(result.answers[f.key]) ? result.answers[f.key].includes(o.value) : String(result.answers[f.key]) === String(o.value);
                                                return (
                                                    <Button key={o.value} size="micro" pressed={selected} disabled={state.disabled} onClick={() => pick(f, o.value)}>
                                                        {o.label}
                                                    </Button>
                                                );
                                            })}
                                        </InlineStack>
                                    ) : f.type === 'product_picker' ? (
                                        <Text variant="bodySm" tone="subdued">No products added yet.</Text>
                                    ) : (
                                        <input aria-label={f.label} style={{ width: '100%', padding: 6, border: '1px solid var(--p-color-border)', borderRadius: 6 }} placeholder={f.placeholder || ''} value={typeof answers[f.key] === 'object' ? '' : answers[f.key] ?? ''} onChange={(e) => setAnswers({ ...answers, [f.key]: f.type === 'number' ? Number(e.target.value) : e.target.value })} />
                                    )}
                                </BlockStack>
                            ))}
                            {step?.repeatable && <Text variant="bodySm" tone="subdued">Repeatable step — shoppers add items one by one.</Text>}
                        </BlockStack>
                    </Box>
                    <div style={{ background: '#1C1917', color: '#fff', padding: '10px 12px', display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                        <strong>{money(result.price.unit_cents, currency)}</strong>
                        <span>{result.valid ? 'Add to cart' : 'Next →'}</span>
                    </div>
                </div>
                {result.errors.length > 0 && <Text variant="bodySm" tone="caution">{result.errors.map((e) => (e.field || 'configurator') + ': ' + e.code.replaceAll('_', ' ')).join(' · ')}</Text>}
                <Button size="slim" variant="plain" onClick={() => setAnswers({})}>Reset test answers</Button>
            </BlockStack>
        </Card>
    );
}
