<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '../i18n/current';
  import Copy from '../ui/icons/Copy.svelte';

  let { link }: { link: string } = $props();
  let copied = $state(false);
  let selectLink = $state(false);
  let input = $state<HTMLInputElement>();
  const id = $props.id();

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
      selectLink = false;
    } catch {
      copied = false;
      selectLink = true;
      await tick();
      input?.focus();
      input?.select();
    }
  }
</script>

<div class="handoff-link">
  <button type="button" onclick={copy}>
    <Copy size={17} /> {t('guard.copyLink')}
  </button>
  <span role="status" class:visually-hidden={!copied}>
    {copied ? t('guard.copied') : ''}
  </span>
  {#if selectLink}
    <label for={id}>{t('guard.transferLink')}</label>
    <input {id} value={link} readonly bind:this={input} aria-describedby={`${id}-hint`} />
    <p id={`${id}-hint`}>{t('guard.copyFailed')}</p>
  {/if}
</div>

<style>
  .handoff-link {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s-1);
    width: min(100%, 360px);
    text-align: center;
  }

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--s-2);
    min-height: var(--target);
    padding: var(--s-2) var(--s-4);
    border: 1px solid var(--separator);
    border-radius: var(--r-group);
    background: var(--surface);
    color: var(--label);
    font: var(--t-headline);
  }

  input {
    width: 100%;
    min-height: var(--target);
    padding: var(--s-2);
    border: 1px solid var(--separator);
    border-radius: var(--s-2);
    background: var(--surface);
  }

  span,
  label,
  p {
    font: var(--t-footnote);
  }

  p {
    margin: 0;
  }
</style>
