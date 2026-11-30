<script lang="ts">
  import type { FieldSpec } from '../cards/types';
  import { t } from '../i18n/current';
  import { applyMask, caretAfterDigits } from './mask';

  let {
    spec,
    value,
    invalid = false,
    error,
    onchange,
    placeholder,
    hint,
  }: {
    spec: FieldSpec;
    /** The stored (normalized) value: digits only for masked fields. */
    value: string;
    invalid?: boolean;
    error?: string;
    onchange: (value: string) => void;
    placeholder?: string;
    /** A short trailing word, such as the detected Pix key type. */
    hint?: string;
  } = $props();

  const id = $props.id();

  const display = $derived(spec.mask ? applyMask(spec.mask, value) : value);
  const ok = $derived(!invalid && value !== '' && spec.valid !== undefined && spec.valid(value));
  const shownPlaceholder = $derived(
    placeholder ?? spec.mask ?? (spec.required ? '' : t('placeholder.optional')),
  );

  function oninput(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const raw = input.value;
    if (spec.mask) {
      const caret = input.selectionStart ?? raw.length;
      const digitsBefore = raw.slice(0, caret).replace(/\D/g, '').length;
      const next = spec.normalize(raw);
      const masked = applyMask(spec.mask, next);
      input.value = masked;
      if (document.activeElement === input) {
        const pos = caretAfterDigits(masked, Math.min(digitsBefore, next.length));
        input.setSelectionRange(pos, pos);
      }
      onchange(next);
      return;
    }
    let next = spec.uppercase ? raw.toUpperCase() : raw;
    next = next.slice(0, spec.maxLength);
    if (next !== raw) input.value = next;
    onchange(next);
  }

  /** Free text is normalized (trimmed, filtered) once the person leaves the field. */
  function onblur(e: Event) {
    if (spec.mask) return;
    const input = e.currentTarget as HTMLInputElement;
    const next = spec.normalize(input.value);
    if (next !== input.value) {
      input.value = next;
      onchange(next);
    }
  }
</script>

<div class="row field-row">
  <label for={id}>{t(spec.label)}</label>
  <div class="control">
    <input
      {id}
      name={spec.id}
      type="text"
      value={display}
      placeholder={shownPlaceholder}
      inputmode={spec.inputmode as 'numeric' | 'text' | undefined}
      autocomplete={spec.autocomplete as import('svelte/elements').FullAutoFill | undefined}
      autocapitalize={spec.uppercase ? 'characters' : spec.verbatim ? 'off' : undefined}
      autocorrect={spec.verbatim ? 'off' : undefined}
      spellcheck={spec.verbatim ? false : undefined}
      maxlength={spec.mask ? spec.mask.length : spec.maxLength}
      required={spec.required}
      aria-invalid={invalid ? 'true' : undefined}
      aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
      class:tnum={spec.mask !== undefined}
      {oninput}
      {onblur} />
    {#if hint}<span id={`${id}-hint`} class="hint">{hint}</span>{/if}
    {#if ok}<span class="ok" aria-hidden="true">✓</span>{/if}
  </div>
  {#if error}<p id={`${id}-error`} class="error">{error}</p>{/if}
</div>

<style>
  .field-row {
    display: grid;
    grid-template-columns: minmax(0, 7rem) minmax(0, 1fr);
    column-gap: var(--s-3);
    row-gap: 0;
  }

  label {
    font: var(--t-body);
    color: var(--label);
  }

  .control {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-width: 0;
  }

  input {
    flex: 1;
    min-width: 0;
    min-height: var(--target);
    padding: 0;
    border: 0;
    background: transparent;
    font: var(--t-body);
    color: var(--label);
  }

  input::placeholder {
    color: var(--label-2);
  }

  input:focus-visible {
    outline: none;
  }

  .field-row:has(input:focus-visible) {
    box-shadow: inset 0 0 0 2px var(--label);
  }

  .error {
    grid-column: 2;
    margin: 0 0 var(--s-2);
    color: var(--danger);
    font: var(--t-footnote);
  }

  @media (max-width: 480px) {
    .field-row {
      grid-template-columns: minmax(0, 1fr);
      padding-top: var(--s-2);
    }

    label {
      font: var(--t-footnote);
      font-weight: 650;
    }

    .error {
      grid-column: 1;
    }
  }

  .hint {
    flex: none;
    font: var(--t-footnote);
    color: var(--label-2);
  }

  .ok {
    flex: none;
    font: var(--t-headline);
    color: var(--ok);
  }
</style>
