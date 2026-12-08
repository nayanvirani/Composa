import { useEffect, useRef, useState } from 'react';
import { BlockStack, Box, InlineStack, Modal, Spinner, Text } from '@shopify/polaris';

export const LAYOUTS = [
    { value: 'split', label: 'Split', help: 'Big preview beside the steps, with a live “Your design” summary. Best all-rounder.' },
    { value: 'studio', label: 'Studio', help: 'Immersive stage preview with the shopper’s choices as chips; steps as tabs. Jewellery, furniture, premium goods.' },
    { value: 'guided', label: 'Guided', help: 'Step rail on the left, options in the middle, preview and summary on the right. Long builds with many steps.' },
    { value: 'accordion', label: 'Accordion', help: 'Each step is a card that opens in turn and shows what was chosen. Calm, easy to scan.' },
    { value: 'wizard', label: 'Wizard', help: 'Preview on top, one step at a time with a numbered stepper.' },
    { value: 'single', label: 'Single page', help: 'Every step on one scrolling page. Fast for few choices.' },
    { value: 'compact', label: 'Compact', help: 'No preview, tight column. Text personalisation and B2B.' },
];

export const STYLES = [
    { value: 'theme', label: 'Theme', help: 'Your theme’s colours and fonts', colors: ['#ffffff', '#111111', '#e5e5e5'] },
    { value: 'soft', label: 'Soft', help: 'Rounded cards, pill buttons, airy', colors: ['#f6f4fb', '#5b4bdb', '#ffffff'] },
    { value: 'minimal', label: 'Minimal', help: 'Square edges, hairlines, small caps', colors: ['#ffffff', '#111111', '#d4d4d4'] },
    { value: 'bold', label: 'Bold', help: 'Heavy outlines, filled choices', colors: ['#ffffff', '#111111', '#ffd23f'] },
    { value: 'luxe', label: 'Luxe', help: 'Warm paper, serif headings, gold', colors: ['#fbf8f3', '#8b6b3d', '#2b2620'] },
    { value: 'midnight', label: 'Midnight', help: 'Dark showroom with a gold accent', colors: ['#131419', '#e6c068', '#2c2f3a'] },
];

/** Small schematic of a layout, for pickers. */
export function LayoutThumb({ layout, active }) {
    const a = active ? 'var(--p-color-bg-fill-emphasis, #303030)' : '#8a8a8a';
    const soft = active ? 'var(--p-color-bg-surface-selected, #ebebeb)' : '#ececec';
    const line = (x, y, w, o = 1) => <rect key={x + '-' + y} x={x} y={y} width={w} height="2.5" rx="1.25" fill={a} opacity={o * 0.55} />;
    const lines = (x, y, n, w) => Array.from({ length: n }, (_, i) => line(x, y + i * 6, i % 2 ? w * 0.7 : w));
    const shapes = {
        split: [<rect key="p" x="3" y="3" width="28" height="38" rx="3" fill={soft} />, ...lines(35, 8, 5, 25)],
        studio: [<rect key="p" x="3" y="3" width="38" height="38" rx="3" fill={soft} />, <circle key="c" cx="22" cy="20" r="9" fill={a} opacity=".25" />, <rect key="t" x="44" y="6" width="17" height="2.5" rx="1" fill={a} />, ...lines(44, 13, 4, 17)],
        guided: [<rect key="r" x="3" y="3" width="11" height="38" rx="2" fill={soft} />, ...[8, 15, 22, 29].map((y) => <circle key={'d' + y} cx="8.5" cy={y} r="2" fill={a} opacity=".6" />), ...lines(18, 8, 5, 22), <rect key="p" x="44" y="3" width="17" height="20" rx="2" fill={soft} />],
        accordion: [<rect key="p" x="3" y="3" width="24" height="38" rx="3" fill={soft} />, ...[4, 13, 28, 36].map((y, i) => <rect key={'b' + y} x="31" y={y} width="30" height={i === 1 ? 13 : 6} rx="2" fill="none" stroke={a} strokeOpacity=".55" />)],
        wizard: [<rect key="p" x="3" y="3" width="58" height="16" rx="3" fill={soft} />, ...[0, 1, 2, 3].map((i) => <rect key={'s' + i} x={3 + i * 14.75} y="22" width="13.5" height="4" rx="1" fill={a} opacity={i === 0 ? 0.9 : 0.25} />), ...lines(3, 30, 2, 50)],
        single: [<rect key="p" x="3" y="3" width="24" height="38" rx="3" fill={soft} />, ...[6, 18, 30].flatMap((y) => [<circle key={'n' + y} cx="33" cy={y + 1} r="2" fill={a} />, line(37, y, 22), line(31, y + 5, 28, 0.6)])],
        compact: [...lines(16, 6, 6, 32)],
    };
    return (
        <svg viewBox="0 0 64 44" width="64" height="44" aria-hidden="true" style={{ display: 'block' }}>
            <rect x=".5" y=".5" width="63" height="43" rx="4" fill="#fff" stroke={active ? a : '#d4d4d4'} />
            {shapes[layout] || shapes.split}
        </svg>
    );
}

const cardStyle = (on) => ({
    display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6, padding: 10, borderRadius: 10, cursor: 'pointer', font: 'inherit', textAlign: 'left',
    border: '1px solid ' + (on ? 'var(--p-color-border-emphasis, #303030)' : 'var(--p-color-border, #e3e3e3)'),
    background: on ? 'var(--p-color-bg-surface-selected, #f1f1f1)' : 'var(--p-color-bg-surface, #fff)',
    boxShadow: on ? '0 0 0 1px var(--p-color-border-emphasis, #303030)' : 'none',
});

/** Visual layout picker: schematic cards. */
export function LayoutPicker({ value, onChange, compact }) {
    return (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${compact ? 96 : 132}px, 1fr))`, gap: 8 }} role="radiogroup" aria-label="Layout">
            {LAYOUTS.map((l) => (
                <button key={l.value} type="button" role="radio" aria-checked={value === l.value} title={l.help} onClick={() => onChange(l.value)} style={cardStyle(value === l.value)}>
                    <LayoutThumb layout={l.value} active={value === l.value} />
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{l.label}</span>
                </button>
            ))}
        </div>
    );
}

/** Visual style picker: colour chips. */
export function StylePicker({ value, onChange, compact }) {
    return (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${compact ? 96 : 132}px, 1fr))`, gap: 8 }} role="radiogroup" aria-label="Style">
            {STYLES.map((st) => (
                <button key={st.value} type="button" role="radio" aria-checked={value === st.value} title={st.help} onClick={() => onChange(st.value)} style={cardStyle(value === st.value)}>
                    <span style={{ display: 'flex' }}>
                        {st.colors.map((c, i) => <span key={i} style={{ width: 18, height: 18, borderRadius: '50%', background: c, border: '1px solid rgba(0,0,0,.15)', marginLeft: i ? -5 : 0 }} />)}
                    </span>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{st.label}</span>
                    {!compact && <span style={{ fontSize: 12, color: 'var(--p-color-text-secondary, #616161)' }}>{st.help}</span>}
                </button>
            ))}
        </div>
    );
}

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

/** Large modal with the storefront preview and layout and style switchers. */
export function PreviewModal({ open, onClose, name, definition, display = {}, currency, onUseLayout, primaryAction }) {
    const initialLayout = display.layout || definition?.presentation?.layout || 'split';
    const initialStyle = display.appearance?.style || definition?.presentation?.style || 'theme';
    const [layout, setLayout] = useState(initialLayout);
    const [style, setStyle] = useState(initialStyle);
    useEffect(() => { if (open) { setLayout(initialLayout); setStyle(initialStyle); } }, [open]);
    if (!open) return null;
    const shown = { ...display, layout, appearance: { ...(display.appearance || {}), style } };
    return (
        <Modal open size="large" onClose={onClose} title={'Storefront preview · ' + name} primaryAction={primaryAction} secondaryActions={onUseLayout ? [{ content: 'Use this layout & style', onAction: () => onUseLayout(layout, style) }] : []}>
            <Modal.Section>
                <BlockStack gap="300">
                    <Text variant="headingSm" as="h3">Layout</Text>
                    <LayoutPicker value={layout} onChange={setLayout} compact />
                    <Text variant="headingSm" as="h3">Style</Text>
                    <StylePicker value={style} onChange={setStyle} compact />
                    <Text variant="bodySm" tone="subdued">{LAYOUTS.find((l) => l.value === layout)?.help} This is the real storefront configurator; buttons don’t send anything in preview.</Text>
                    <StorefrontPreview name={name} definition={definition} display={shown} currency={currency} />
                </BlockStack>
            </Modal.Section>
        </Modal>
    );
}
