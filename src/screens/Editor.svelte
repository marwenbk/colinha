<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { firstInvalid } from '../cards/templates';
  import type { Card } from '../cards/types';
  import type { Env } from '../env/detect';
  import { locale, t } from '../i18n/current';
  import type { MessageKey } from '../i18n';
  import type { AcquisitionSource } from '../lib/acquisition';
  import { detectPixKey } from '../lib/pix/key';
  import { deliverPass } from '../pass/deliver';
  import { buildPkpass } from '../pass/pkpass';
  import { SignError } from '../pass/sign-client';
  import { cards } from '../state/cards.svelte';
  import { encodeEditLink } from '../state/edit-link';
  import PassCard from '../ui/PassCard.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import AddBar from './AddBar.svelte';
  import ConfirmSheet from './ConfirmSheet.svelte';
  import EditorFields from './EditorFields.svelte';
  import { previewLayout } from './preview';

  let {
    card, env, open, onclose, source,
  }: { card: Card; env: Env; open: boolean; onclose: () => void; source?: AcquisitionSource } = $props();

  /** If the page never hides after delivery (no Wallet sheet), close anyway after this long. */
  const STAY_MS = 3000;

  let draft = $state<Card>(untrack(() => $state.snapshot(card) as Card));
  let invalid = $state<string | null>(null);
  let busy = $state(false);
  let confirming = $state(false);
  let signError = $state<MessageKey | null>(null);
  let body = $state<HTMLFormElement>();
  const formId = $props.id();

  const layout = $derived(previewLayout(draft, t));
  const saved = $derived(cards.list.some((c) => c.id === draft.id));
  const link = $derived.by(() => {
    const editLink = encodeEditLink($state.snapshot(draft) as Card, location.origin);
    if (!source) return editLink;
    // Carry the channel through same-person Safari/desktop handoffs. Card data stays in the fragment.
    const url = new URL(editLink);
    url.pathname = `/${locale()}/`;
    url.searchParams.set('via', source);
    return url.href;
  });

  let stopWaiting: (() => void) | null = null;
  // Set when the Editor is torn down; an Add still in flight must then do nothing.
  let destroyed = false;
  $effect(() => () => {
    destroyed = true;
    stopWaiting?.();
  });
  /** The person closed the sheet (or it was unmounted) while the pass was being built. */
  const abandoned = () => destroyed || !open;

  function patch(p: Record<string, unknown>) {
    Object.assign(draft, p);
    if (invalid !== null && invalid in p) invalid = null;
  }

  function errorFor(field: string): MessageKey | null {
    const rec = draft as unknown as Record<string, string>;
    if (rec[field]?.trim() === '') return 'error.required';
    if (field === 'cpf') return 'error.cpf';
    if (field === 'cep') return 'error.cep';
    if (draft.type === 'pix') {
      if (field === 'key') return detectPixKey(draft.key).length > 1 ? 'error.pixType' : 'error.pixKey';
      return 'error.latin';
    }
    return null;
  }

  async function markInvalid(field: string) {
    invalid = field;
    await tick();
    const ambiguous = field === 'key' && draft.type === 'pix' && detectPixKey(draft.key).length > 1;
    const target = ambiguous
      ? body?.querySelector<HTMLElement>('.choice [role="radio"]')
      : body?.querySelector<HTMLElement>(`[name="${field}"]`);
    target?.focus();
  }

  function errorKey(e: unknown): MessageKey {
    if (e instanceof SignError) return e.kind === 'offline' ? 'error.offline' : e.kind === 'rate' ? 'error.rate' : 'error.server';
    return 'error.server';
  }

  async function add(event: SubmitEvent) {
    event.preventDefault();
    if (busy || env.platform !== 'ios' || env.inApp) return;
    const bad = firstInvalid(draft);
    if (bad !== null) return markInvalid(bad);
    signError = null;
    busy = true;
    const next = { ...($state.snapshot(draft) as Card), updatedAt: Date.now() };
    try {
      const blob = await buildPkpass(next, t, location.origin, { source });
      if (abandoned()) return;
      cards.save(next);
      await deliverPass(blob);
    } catch (e) {
      if (destroyed) return;
      busy = false;
      signError = errorKey(e);
      return;
    }
    if (!abandoned()) closeAfterDelivery();
  }

  /** Wallet's sheet hides the page; close once it's visible again. */
  function closeAfterDelivery() {
    if (import.meta.env.VITE_E2E === '1') return onclose();
    let hidden = document.visibilityState === 'hidden';
    const onvis = () => {
      if (document.visibilityState === 'hidden') hidden = true;
      else if (hidden) done();
    };
    const timer = setTimeout(() => {
      if (!hidden) done();
    }, STAY_MS);
    function done() {
      stopWaiting?.();
      onclose();
    }
    stopWaiting = () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onvis);
      stopWaiting = null;
    };
    document.addEventListener('visibilitychange', onvis);
  }

  function remove() {
    cards.remove(draft.id);
    confirming = false;
    onclose();
  }
</script>

<Sheet {open} kind="page" title={t(`card.${draft.type}`)} {onclose}>
  {#snippet footer()}
    <AddBar {env} {busy} {link} error={signError} form={formId} />
  {/snippet}
  <form id={formId} class="editor" bind:this={body} onsubmit={add} novalidate>
    <h3>{t('editor.details')}</h3>
    <EditorFields card={draft} {invalid} error={invalid ? errorFor(invalid) : null} onpatch={patch} />

    <section class="preview">
      <h3>{t('editor.preview')}</h3>
      <div class="live" aria-hidden="true">
        <PassCard {layout} />
      </div>
    </section>

    {#if saved && !busy}
      <button type="button" class="delete" onclick={() => (confirming = true)}>
        {t('action.delete')}
      </button>
    {/if}
  </form>
</Sheet>

<ConfirmSheet
  open={confirming}
  title={t('confirm.delete')}
  note={t('confirm.deleteNote')}
  onconfirm={remove}
  onclose={() => (confirming = false)} />


<style>
  .editor {
    display: flex;
    flex-direction: column;
    min-height: 100%;
  }

  .editor > h3,
  .preview h3 {
    margin: var(--s-2) var(--margin) var(--s-2);
    font: var(--t-headline);
  }

  .preview {
    margin-top: var(--s-6);
  }

  .live {
    width: min(84%, 300px);
    margin: var(--s-3) auto 0;
  }

  .delete {
    align-self: center;
    min-height: var(--target);
    margin-top: var(--s-6);
    padding: 0 var(--s-4);
    border: 0;
    border-radius: var(--r-capsule);
    background: transparent;
    font: var(--t-body);
    color: var(--danger);
  }

</style>
