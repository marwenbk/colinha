<script lang="ts">
  import { t } from '../i18n/current';

  let { busy = false, form }: { busy?: boolean; form?: string } = $props();
</script>

<button
  type="submit"
  {form}
  class="wallet"
  aria-disabled={busy || undefined}
  aria-label={t('action.addToWallet')}>
  {#if busy}<span class="spinner" aria-hidden="true"></span>{/if}
  <span>{busy ? t('action.preparingWallet') : t('action.addToWallet')}</span>
</button>

<style>
  .wallet {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--s-2);
    width: min(100%, 360px);
    min-height: 52px;
    padding: var(--s-3) var(--s-4);
    border: 0;
    border-radius: var(--r-group);
    background: var(--wallet-bg);
    color: var(--wallet-fg);
    font: var(--t-headline);
    text-align: center;
    cursor: pointer;
  }

  .wallet[aria-disabled='true'] {
    cursor: default;
  }

  .spinner {
    flex: none;
    width: 1em;
    height: 1em;
    border: 2px solid currentColor;
    border-left-color: transparent;
    border-radius: 50%;
    animation: spin 800ms linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(1turn);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .spinner {
      animation: none;
    }
  }
</style>
