<script lang="ts">
  import type { FullAutoFill } from 'svelte/elements';
  import ChevronDown from './icons/ChevronDown.svelte';

  let {
    label,
    name,
    options,
    value,
    onchange,
    autocomplete,
    invalid = false,
    error,
    required = false,
    placeholder = '',
  }: {
    label: string;
    name?: string;
    options: readonly { value: string; label: string }[];
    value: string;
    onchange: (value: string) => void;
    autocomplete?: FullAutoFill;
    invalid?: boolean;
    error?: string;
    required?: boolean;
    placeholder?: string;
  } = $props();

  const id = $props.id();
</script>

<div class="row select-row">
  <label for={id}>{label}</label>
  <span class="control">
    <select
      {id}
      {name}
      {value}
      {autocomplete}
      {required}
      aria-describedby={error ? `${id}-error` : undefined}
      aria-invalid={invalid ? 'true' : undefined}
      onchange={(e) => onchange((e.currentTarget as HTMLSelectElement).value)}>
      <option value="" disabled>{placeholder}</option>
      {#each options as o (o.value)}
        <option value={o.value}>{o.label}</option>
      {/each}
    </select>
    <span class="chevron"><ChevronDown size={16} /></span>
  </span>
  {#if error}<p id={`${id}-error`} class="error">{error}</p>{/if}
</div>

<style>
  .select-row {
    display: grid;
    grid-template-columns: minmax(0, 7rem) minmax(0, 1fr);
    column-gap: var(--s-3);
    row-gap: 0;
  }

  label {
    font: var(--t-body);
  }

  .control {
    position: relative;
    flex: 1;
    display: flex;
    align-items: center;
  }

  select {
    flex: 1;
    min-height: var(--target);
    padding: 0 24px 0 0;
    border: 0;
    background: transparent;
    font: var(--t-body);
    color: var(--label);
    min-width: 0;
    appearance: none;
    -webkit-appearance: none;
  }

  select:focus-visible {
    outline: none;
  }

  .select-row:has(select:focus-visible) {
    box-shadow: inset 0 0 0 2px var(--label);
  }

  .error {
    grid-column: 2;
    margin: 0 0 var(--s-2);
    color: var(--danger);
    font: var(--t-footnote);
  }

  @media (max-width: 480px) {
    .select-row {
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

  .chevron {
    position: absolute;
    right: 0;
    display: grid;
    color: var(--label-2);
    pointer-events: none;
  }
</style>
