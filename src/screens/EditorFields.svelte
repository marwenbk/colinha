<!-- The Editor's inset grouped lists for one card type. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { FIELDS } from '../cards/templates';
  import type { Card, FieldSpec } from '../cards/types';
  import type { MessageKey } from '../i18n';
  import { t } from '../i18n/current';
  import { UFS } from '../lib/br/uf';
  import { detectPixKey, type PixKeyType } from '../lib/pix/key';
  import FieldRow from '../ui/FieldRow.svelte';
  import Group from '../ui/Group.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import SelectRow from '../ui/SelectRow.svelte';
  import SwitchRow from '../ui/SwitchRow.svelte';

  let {
    card,
    invalid,
    error,
    onpatch,
  }: { card: Card; invalid: string | null; error: MessageKey | null; onpatch: (patch: Record<string, unknown>) => void } =
    $props();

  const GROUPS: Record<Card['type'], string[][]> = {
    docs: [['cpf', 'name'], ['rg', 'rnm', 'passport']],
    address: [['cep', 'line1', 'line2', 'district', 'city', 'uf'], ['reference']],
    pix: [['key', 'name', 'city']],
  };
  const groups = $derived(
    GROUPS[card.type].map((ids) => ids.map((id) => FIELDS[card.type].find((f) => f.id === id)!)),
  );
  const values = $derived(card as unknown as Record<string, string>);
  const ufOptions = UFS.map((u) => ({ value: u, label: u }));

  // Pix key: the row shows what was typed; the card stores the payload form.
  let keyInput = $state(untrack(() => (card.type === 'pix' ? card.key : '')));
  let moreDocs = $state(untrack(() => card.type === 'docs' && Boolean(card.rg || card.rnm || card.passport)));
  const candidates = $derived(card.type === 'pix' ? detectPixKey(keyInput) : []);
  const keyType = $derived(card.type === 'pix' ? card.keyType : null);
  const typeErrorId = $props.id();
  const typeError = $derived(error === 'error.pixType');

  function setKey(raw: string, picked = raw.trim() === keyInput.trim() ? keyType : null) {
    keyInput = raw;
    const found = detectPixKey(raw);
    const hit = found.length === 1 ? found[0] : found.find((c) => c.type === picked);
    onpatch(hit ? { key: hit.value, keyType: hit.type } : { key: raw.trim(), keyType: null });
  }

  function pick(type: string) {
    setKey(keyInput, type as PixKeyType);
  }

  const shown = (spec: FieldSpec) => (spec.id === 'key' ? keyInput : values[spec.id]);
</script>

{#snippet fieldGroup(group: FieldSpec[])}
  <Group>
    {#each group as spec (spec.id)}
      {#if spec.id === 'uf'}
        <SelectRow
          label={t(spec.label)}
          name="uf"
          options={ufOptions}
          value={values.uf}
          autocomplete="address-level1"
          invalid={invalid === 'uf'}
          error={invalid === 'uf' && error ? t(error) : undefined}
          placeholder={t('placeholder.state')}
          required={spec.required}
          onchange={(v) => onpatch({ uf: v })} />
      {:else}
        <FieldRow
          {spec}
          value={shown(spec)}
          invalid={invalid === spec.id}
          error={invalid === spec.id && error && !typeError ? t(error) : undefined}
          placeholder={spec.id === 'key' ? t('placeholder.pixKey') : undefined}
          hint={spec.id === 'key' && keyType ? t(`pixType.${keyType}`) : undefined}
          onchange={(v) => (spec.id === 'key' ? setKey(v) : onpatch({ [spec.id]: v }))} />
        {#if spec.id === 'key' && candidates.length > 1}
          <div class="row choice">
            <Segmented
              label={t('field.pixKey')}
              describedby={typeError ? typeErrorId : undefined}
              options={candidates.map((c) => ({ id: c.type, label: t(`pixType.${c.type}`) }))}
              value={keyType ?? ''}
              onchange={pick} />
            {#if typeError}<p id={typeErrorId}>{t('error.pixType')}</p>{/if}
          </div>
        {/if}
      {/if}
    {/each}
  </Group>
{/snippet}

{#each groups as group, i (i)}
  {#if card.type === 'docs' && i === 1}
    <details class="optional" bind:open={moreDocs}>
      <summary>{t('editor.otherDocuments')}</summary>
      {@render fieldGroup(group)}
    </details>
  {:else}
    {@render fieldGroup(group)}
  {/if}
{/each}

{#if card.type === 'docs'}
  <Group>
    <SwitchRow
      label={t('toggle.barcode')}
      checked={card.barcode}
      onchange={(on) => onpatch({ barcode: on })} />
  </Group>
{/if}

<style>
  .optional {
    margin: var(--s-4) var(--margin);
  }

  summary {
    min-height: var(--target);
    padding: var(--s-3) var(--s-4);
    border-radius: var(--r-group);
    background: var(--surface);
    font: var(--t-body);
    cursor: pointer;
  }

  .optional :global(.group) {
    margin: var(--s-2) 0 0;
  }

  .choice {
    display: grid;
    padding-block: var(--s-2);
  }

  .choice p {
    margin: 0;
    color: var(--danger);
    font: var(--t-footnote);
  }
</style>
