import { useState } from 'preact/hooks';
import { kindOf } from '@engine';
import { proxy } from './lib.js';

/** Shopper-side pictures of uploaded images (upload id → object URL), for the preview. Never sent anywhere. */
export const localFiles = {};
const isImage = (file) => /^image\/(png|jpe?g|webp|gif|svg\+xml)$/i.test(file.type || '');

/** Most picks a field allows (max_choices), or null. */
const maxOf = (field) => {
  const m = field.validation?.max_choices;
  return m == null || m === '' || !Number.isFinite(Number(m)) ? null : Number(m);
};
/**
 * Adds a pick within the field's maximum: with a maximum of one the new pick replaces the old one;
 * otherwise a pick beyond the maximum is refused (returns null).
 */
export function addPick(field, current, value) {
  const max = maxOf(field);
  if (max == null || current.length < max) return [...current, value];
  return max === 1 ? [value] : null;
}
function PickCount({ field, n, t }) {
  const max = maxOf(field);
  if (max == null || max < 2) return null;
  return <span class={'cmp-count' + (n >= max ? ' is-full' : '')}>{t('ui.picked', null, { n, max })}</span>;
}

const CHOICE = ['image_tiles', 'swatch', 'buttons', 'dropdown', 'radio'];

function layoutOf(field) {
  if (field.layout) return field.layout;
  return { image_tiles: 'tiles', swatch: 'swatches', buttons: 'buttons', dropdown: 'dropdown', radio: 'radio', checkbox: 'checkbox' }[field.type] || 'buttons';
}

/** One field, rendered for its type and layout. */
export function Field({ field, state, value, onChange, t, money, priceOf, error, settings }) {
  const id = 'cmp-' + field.key;
  const label = t('field.' + field.key + '.label', field.label);
  const help = field.help ? t('field.' + field.key + '.help', field.help) : null;
  const required = state?.required;

  let control = null;
  if (CHOICE.includes(field.type) || field.type === 'checkbox') {
    control = <Choice field={field} state={state} value={value} onChange={onChange} t={t} money={money} priceOf={priceOf} label={label} />;
  } else if (field.type === 'text') {
    const max = field.validation?.max_length;
    control = (
      <div class="cmp-text">
        <input id={id} type="text" value={value || ''} maxLength={max || undefined} placeholder={field.placeholder ? t('field.' + field.key + '.placeholder', field.placeholder) : ''} onInput={(e) => onChange(e.currentTarget.value || undefined)} aria-invalid={!!error} />
        <div class="cmp-meta"><span>{priceOf(field)}</span>{max ? <span>{Array.from(value || '').length} / {max}</span> : null}</div>
      </div>
    );
  } else if (field.type === 'number') {
    control = <input id={id} type="number" inputMode="decimal" value={value ?? ''} min={field.validation?.min} max={field.validation?.max} onInput={(e) => onChange(e.currentTarget.value === '' ? undefined : Number(e.currentTarget.value))} aria-invalid={!!error} />;
  } else if (field.type === 'dimensions') {
    const v = value || {};
    control = (
      <div class="cmp-dims">
        <label>W<input type="number" inputMode="decimal" value={v.w ?? ''} onInput={(e) => onChange({ ...v, w: e.currentTarget.value === '' ? undefined : Number(e.currentTarget.value) })} aria-label={label + ' width'} /></label>
        <span>×</span>
        <label>H<input type="number" inputMode="decimal" value={v.h ?? ''} onInput={(e) => onChange({ ...v, h: e.currentTarget.value === '' ? undefined : Number(e.currentTarget.value) })} aria-label={label + ' height'} /></label>
        {field.unit ? <span class="cmp-unit">{field.unit}</span> : null}
      </div>
    );
  } else if (field.type === 'file') {
    control = <FileField field={field} value={value} onChange={onChange} t={t} settings={settings} label={label} />;
  } else if (field.type === 'product_picker') {
    control = (field.layout || 'tiles') === 'tiles'
      ? <ProductTiles field={field} state={state} value={value} onChange={onChange} t={t} priceOf={priceOf} />
      : <Choice field={field} state={state} value={value} onChange={onChange} t={t} money={money} priceOf={priceOf} label={label} />;
  }

  return (
    <div class={'cmp-field' + (error ? ' has-error' : '')}>
      {CHOICE.includes(field.type) || field.type === 'checkbox' || field.type === 'product_picker' ? (
        <div class="cmp-label" id={id + '-label'}>{label}{required ? <span aria-hidden="true"> *</span> : null}</div>
      ) : (
        <label class="cmp-label" for={id}>{label}{required ? <span aria-hidden="true"> *</span> : null}</label>
      )}
      {help ? <p class="cmp-help">{help}</p> : null}
      {control}
      {error ? <p class="cmp-error" role="alert">{error}</p> : null}
    </div>
  );
}

function Choice({ field, state, value, onChange, t, money, priceOf, label }) {
  const multi = kindOf(field) === 'checkbox';
  const layout = layoutOf(field);
  const opts = (field.options || []).filter((o) => state?.options?.[String(o.value)]?.visible !== false);
  const selected = (o) => (multi ? Array.isArray(value) && value.map(String).includes(String(o.value)) : String(value) === String(o.value));
  const pick = (o) => {
    if (multi) {
      const cur = Array.isArray(value) ? value : [];
      if (selected(o)) return onChange(cur.filter((v) => String(v) !== String(o.value)));
      const next = addPick(field, cur, o.value);
      if (next) onChange(next);
    } else onChange(o.value);
  };

  if (layout === 'dropdown' && !multi) {
    return (
      <select aria-labelledby={'cmp-' + field.key + '-label'} value={value ?? ''} onChange={(e) => onChange(e.currentTarget.value || undefined)}>
        <option value="">—</option>
        {opts.map((o) => {
          const dis = state?.options?.[String(o.value)]?.disabled;
          return <option key={o.value} value={o.value} disabled={dis}>{t('option.' + field.key + '.' + o.value + '.label', o.label)}{dis ? ' — ' + t('ui.sold_out') : ''}{priceOf(field, o) ? ' (' + priceOf(field, o) + ')' : ''}</option>;
        })}
      </select>
    );
  }

  const chosenName = layout === 'swatches' && !multi ? opts.find((o) => selected(o)) : null;
  const max = maxOf(field);
  const full = multi && max != null && max > 1 && Array.isArray(value) && value.length >= max;
  return (
    <>
    {multi ? <PickCount field={field} n={Array.isArray(value) ? value.length : 0} t={t} /> : null}
    {chosenName ? <span class="cmp-swatch-name">{t('option.' + field.key + '.' + chosenName.value + '.label', chosenName.label ?? String(chosenName.value))}{priceOf(field, chosenName) ? ' · ' + priceOf(field, chosenName) : ''}</span> : null}
    <div class={'cmp-choices cmp-' + layout} role={multi ? 'group' : 'radiogroup'} aria-labelledby={'cmp-' + field.key + '-label'}>
      {opts.map((o) => {
        const on = selected(o);
        const dis = !!state?.options?.[String(o.value)]?.disabled;
        const capped = full && !on;
        const name = t('option.' + field.key + '.' + o.value + '.label', o.label ?? String(o.value));
        const desc = o.description ? t('option.' + field.key + '.' + o.value + '.description', o.description) : null;
        const price = priceOf(field, o);
        return (
          <button type="button" key={o.value} class={'cmp-choice' + (on ? ' is-on' : '') + (dis ? ' is-off' : '') + (capped ? ' is-capped' : '')} role={multi ? 'checkbox' : 'radio'} aria-checked={on} aria-disabled={dis} disabled={dis} onClick={() => pick(o)} title={dis ? t('ui.sold_out') : name}>
            {layout === 'swatches' ? <span class="cmp-swatch" style={{ background: o.image ? 'center/cover url(' + o.image + ')' : o.swatch || '#ddd' }} /> : null}
            {layout === 'tiles' ? <span class="cmp-tile-img" style={o.image ? { backgroundImage: 'url(' + o.image + ')' } : null} /> : null}
            {layout === 'radio' || layout === 'checkbox' ? <span class={'cmp-dot' + (multi ? ' is-box' : '')} /> : null}
            <span class="cmp-choice-text">
              <span class="cmp-choice-name">{name}</span>
              {desc ? <span class="cmp-choice-desc">{desc}</span> : null}
              {dis ? <span class="cmp-choice-desc">{t('ui.sold_out')}</span> : null}
            </span>
            {o.badge ? <span class="cmp-badge">{o.badge}</span> : null}
            {price && layout !== 'swatches' && layout !== 'size_grid' ? <span class="cmp-choice-price">{price}</span> : null}
          </button>
        );
      })}
    </div>
    </>
  );
}

function FileField({ field, value, onChange, t, settings, label }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const types = field.validation?.file_types || settings?.uploads?.types || [];
  const maxMb = Math.min(field.validation?.max_mb || 20, settings?.uploads?.max_mb || 20);

  const upload = async (file) => {
    if (!file) return;
    setErr(null);
    const ext = file.name.split('.').pop().toLowerCase();
    if (types.length && !types.includes(ext)) return setErr('Allowed: ' + types.join(', '));
    if (file.size > maxMb * 1048576) return setErr('Max ' + maxMb + ' MB');
    setBusy(true);
    try {
      // The merchant app's preview has no store to upload to: keep the file in the browser.
      if (settings?.preview) {
        const id = 'preview_' + Date.now();
        if (isImage(file)) localFiles[id] = URL.createObjectURL(file);
        onChange({ id, name: file.name });
        return;
      }
      const sign = await proxy(settings, 'uploads', { name: file.name, mime: file.type || 'application/octet-stream', size: file.size, field: field.key });
      const put = await fetch(sign.url, { method: 'PUT', headers: { ...(sign.headers || {}), 'Content-Type': file.type || 'application/octet-stream' }, body: file });
      if (!put.ok) throw new Error('Upload failed');
      const done = await proxy(settings, 'uploads/' + sign.id + '/complete', {});
      if (isImage(file)) localFiles[done.id] = URL.createObjectURL(file);
      onChange({ id: done.id, name: done.name });
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="cmp-file">
      {value?.name ? (
        <div class="cmp-file-done">{localFiles[value.id] ? <img src={localFiles[value.id]} alt="" /> : null}<span>✓ {value.name}</span><button type="button" class="cmp-link" onClick={() => onChange(undefined)}>{t('ui.remove')}</button></div>
      ) : (
        <label class="cmp-file-drop">
          <input type="file" accept={types.map((x) => '.' + x).join(',')} onChange={(e) => upload(e.currentTarget.files[0])} aria-label={label} />
          <span>{busy ? t('ui.uploading') : t('ui.upload')}</span>
          <small>{types.join(', ').toUpperCase()} · max {maxMb} MB</small>
        </label>
      )}
      {err ? <p class="cmp-error" role="alert">{err}</p> : null}
    </div>
  );
}

/**
 * Add-on product tiles. Variants of one product share a tile with a dropdown (unless the field turns
 * grouping off). Works for one choice, several choices, or a count per product ({value: count}).
 */
function ProductTiles({ field, state, value, onChange, t, priceOf }) {
  const kind = kindOf(field);
  const usable = (o) => state?.options?.[String(o.value)]?.visible !== false;
  const opts = (field.options || []).filter(usable);
  const groups = [];
  const byProduct = {};
  for (const o of opts) {
    const key = field.group_variants !== false && o.linked_product_id ? o.linked_product_id : 'option:' + o.value;
    if (!byProduct[key]) groups.push((byProduct[key] = { key, options: [] }));
    byProduct[key].options.push(o);
  }
  const counts = kind === 'quantities' && value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const chosen = kind === 'checkbox' ? (Array.isArray(value) ? value.map(String) : []) : kind === 'radio' ? (value == null ? [] : [String(value)]) : Object.keys(counts);
  const [current, setCurrent] = useState({});
  const max = maxOf(field);
  const total = kind === 'quantities' ? Object.values(counts).reduce((a, n) => a + Number(n || 0), 0) : chosen.length;
  const full = max != null && total >= max;
  const soldOut = (o) => !!state?.options?.[String(o.value)]?.disabled;

  return (
    <>
    {kind !== 'radio' ? <PickCount field={field} n={total} t={t} /> : null}
    <div class="cmp-choices cmp-tiles cmp-product-tiles" role="group" aria-labelledby={'cmp-' + field.key + '-label'}>
      {groups.map((g) => {
        const inGroup = g.options.map((o) => String(o.value));
        const selectedHere = chosen.filter((v) => inGroup.includes(v));
        const pickValue = current[g.key] ?? selectedHere[0] ?? (g.options.find((o) => !soldOut(o)) || g.options[0]).value;
        const o = g.options.find((x) => String(x.value) === String(pickValue)) || g.options[0];
        const v = String(o.value);
        const name = g.options.length > 1 ? (o.linked_product_title || o.label) : t('option.' + field.key + '.' + o.value + '.label', o.label ?? v);
        const on = selectedHere.length > 0;
        const off = soldOut(o);
        const n = counts[v] || 0;

        const choose = (next) => {
          setCurrent({ ...current, [g.key]: next });
          if (kind === 'radio' && on) onChange(next);
          if (kind === 'checkbox' && on) onChange([...chosen.filter((x) => !inGroup.includes(x)), next]);
        };
        const toggle = () => {
          if (off || kind === 'quantities') return;
          if (kind === 'radio') onChange(on ? undefined : v);
          else if (on) onChange(chosen.filter((x) => !inGroup.includes(x)));
          else {
            const next = addPick(field, chosen, v);
            if (next) onChange(next);
          }
        };
        const setCount = (m) => {
          if (m > n && full) {
            if (max === 1) onChange({ [v]: 1 });
            return;
          }
          const next = { ...counts };
          if (m > 0) next[v] = m; else delete next[v];
          onChange(Object.keys(next).length ? next : undefined);
        };

        return (
          <div key={g.key} class={'cmp-choice cmp-product-tile' + (on ? ' is-on' : '') + (off ? ' is-off' : '') + (full && !on && kind === 'checkbox' && max > 1 ? ' is-capped' : '')}>
            {kind === 'quantities' ? (
              <span class="cmp-tile-img" style={o.image ? { backgroundImage: 'url(' + o.image + ')' } : null} />
            ) : (
              <button type="button" class="cmp-tile-hit" role={kind === 'radio' ? 'radio' : 'checkbox'} aria-checked={on} aria-disabled={off} onClick={toggle} aria-label={name}>
                <span class="cmp-tile-img" style={o.image ? { backgroundImage: 'url(' + o.image + ')' } : null} />
              </button>
            )}
            <span class="cmp-choice-text">
              <span class="cmp-choice-name">{name}</span>
              <span class="cmp-choice-desc">{off ? t('ui.sold_out') : priceOf(field, o)}</span>
            </span>
            {g.options.length > 1 ? (
              <select aria-label={name} value={v} onChange={(e) => choose(e.currentTarget.value)}>
                {g.options.map((x) => <option key={x.value} value={x.value} disabled={soldOut(x)}>{x.variant_title || x.label}{soldOut(x) ? ' — ' + t('ui.sold_out') : ''}</option>)}
              </select>
            ) : null}
            {kind === 'quantities' ? (
              <span class="cmp-stepper">
                <button type="button" onClick={() => setCount(n - 1)} disabled={!n} aria-label={t('ui.remove') + ' ' + name}>−</button>
                <output aria-live="polite" aria-label={name}>{n}</output>
                <button type="button" onClick={() => setCount(n + 1)} disabled={off || (field.quantity?.max != null && n >= field.quantity.max) || (full && max !== 1)} aria-label={t('ui.add') + ' ' + name}>+</button>
              </span>
            ) : (
              <button type="button" class={'cmp-btn' + (on ? '' : ' is-ghost')} onClick={toggle} disabled={off || (full && !on && kind === 'checkbox' && max > 1)}>{on ? '✓ ' + t('ui.added_short') : t('ui.add')}</button>
            )}
          </div>
        );
      })}
    </div>
    </>
  );
}
