import { useEffect, useRef, useState } from 'react';
import { BlockStack, Box, InlineStack, Modal, Spinner, Text } from '@shopify/polaris';

export const LAYOUTS = [
    { value: 'split', label: 'Split', help: 'Big preview beside the steps. Best for visual products.' },
    { value: 'wizard', label: 'Wizard', help: 'Preview on top, one step at a time with a numbered stepper.' },
    { value: 'single', label: 'Single page', help: 'Every step on one scrolling page. Fast for few choices.' },
    { value: 'compact', label: 'Compact', help: 'No preview, tight column. Text personalisation and B2B.' },
];

let loading = null;
/** Loads the storefront configurator bundle (served by the app) once per page. */
function loadBundle() {
    if (window.ComposaUI) return Promise.resolve();
    if (!loading) {
        loading = new Promise((resolve, reject) => {
            const css = document.createElement('link');
            css.rel = 'stylesheet';
            css.href = '/storefront/composa.css';
            document.head.appendChild(css);
            const js = document.createElement('script');
            js.src = '/storefront/composa-ui.js';
            js.onload = () => resolve();
            js.onerror = () => { loading = null; reject(new Error('Preview could not load')); };
            document.head.appendChild(js);
        });
    }
    return loading;
}

/** The real storefront configurator, rendered inside the merchant app in preview mode (nothing is sent). */
export default function StorefrontPreview({ name, definition, display = {}, currency = 'USD' }) {
    const ref = useRef(null);
    const [state, setState] = useState(window.ComposaUI ? 'ready' : 'loading');
    useEffect(() => { loadBundle().then(() => setState('ready')).catch(() => setState('error')); }, []);
    useEffect(() => {
        const mount = ref.current;
        if (state !== 'ready' || !mount) return undefined;
        window.ComposaUI.open({
            config: { id: 0, name, definition, display, linked: {}, features: { save: true, quotes: true } },
            product: null,
            settings: {},
            mount,
            locale: 'en',
            currency: { active: currency, rate: 1 },
            preview: true,
        });
        return () => window.ComposaUI.close(mount);
    }, [state, name, definition, display, currency]);

    if (state === 'error') return <Text tone="critical">The preview could not load. Reload the page and try again.</Text>;
    return (
        <Box minHeight="420px">
            {state === 'loading' && <InlineStack align="center"><Spinner /></InlineStack>}
            <div className="composa" ref={ref} />
        </Box>
    );
}

/** Large modal with the storefront preview and a layout switcher. */
export function PreviewModal({ open, onClose, name, definition, display = {}, currency, onUseLayout, primaryAction }) {
    const [layout, setLayout] = useState(display.layout || definition?.presentation?.layout || 'split');
    useEffect(() => { if (open) setLayout(display.layout || definition?.presentation?.layout || 'split'); }, [open]);
    if (!open) return null;
    const shown = { ...display, layout };
    return (
        <Modal open size="large" onClose={onClose} title={'Storefront preview · ' + name} primaryAction={primaryAction} secondaryActions={onUseLayout ? [{ content: 'Use this layout', onAction: () => onUseLayout(layout) }] : []}>
            <Modal.Section>
                <BlockStack gap="300">
                    <InlineStack gap="200" wrap>
                        {LAYOUTS.map((l) => (
                            <button key={l.value} type="button" onClick={() => setLayout(l.value)} aria-pressed={layout === l.value} title={l.help}
                                style={{ padding: '6px 12px', borderRadius: 8, cursor: 'pointer', border: '1px solid ' + (layout === l.value ? 'var(--p-color-border-emphasis)' : 'var(--p-color-border)'), background: layout === l.value ? 'var(--p-color-bg-surface-selected)' : 'var(--p-color-bg-surface)', font: 'inherit' }}>
                                {l.label}
                            </button>
                        ))}
                    </InlineStack>
                    <Text variant="bodySm" tone="subdued">{LAYOUTS.find((l) => l.value === layout)?.help} This is the real storefront configurator; buttons don’t send anything in preview.</Text>
                    <StorefrontPreview name={name} definition={definition} display={shown} currency={currency} />
                </BlockStack>
            </Modal.Section>
        </Modal>
    );
}
