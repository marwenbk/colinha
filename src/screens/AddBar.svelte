<script lang="ts">
  import type { Env } from '../env/detect';
  import type { MessageKey } from '../i18n';
  import { t } from '../i18n/current';
  import Smartphone from '../ui/icons/Smartphone.svelte';
  import WalletButton from '../ui/WalletButton.svelte';
  import GuardSheet from './GuardSheet.svelte';
  import HandoffLink from './HandoffLink.svelte';

  let {
    env,
    busy,
    link,
    error,
    form,
  }: {
    env: Env;
    busy: boolean;
    link: string;
    error: MessageKey | null;
    form: string;
  } = $props();

  let qrOpen = $state(false);
</script>

<div class="bar">
  {#if env.inApp && env.platform === 'ios'}
    <p>{t('guard.inApp')}</p>
    <HandoffLink {link} />
  {:else if env.platform === 'ios'}
    <WalletButton {busy} {form} />
    <p role="status" class:error>
      {t(error ?? (busy ? 'action.preparingWallet' : 'editor.walletNext'))}
    </p>
  {:else}
    <button type="button" class="continue" onclick={() => (qrOpen = true)}>
      <Smartphone size={18} /><span>{t('guard.desktop')}</span>
    </button>
    {#if env.platform === 'android'}<p>{t('guard.android')}</p>{/if}
  {/if}
</div>

{#if env.platform !== 'ios'}
  <GuardSheet open={qrOpen} {link} onclose={() => (qrOpen = false)} />
{/if}

<style>
  .bar {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-3) var(--margin) calc(var(--s-3) + env(safe-area-inset-bottom));
    border-top: 1px solid var(--separator);
    background: var(--surface);
    text-align: center;
  }

  p {
    margin: 0;
    color: var(--label-2);
    font: var(--t-footnote);
  }

  .error {
    color: var(--danger);
    font-weight: 650;
  }

  .continue {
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
  }
</style>
