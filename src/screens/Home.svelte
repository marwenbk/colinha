<script lang="ts">
  import { untrack } from 'svelte';
  import type { Card, CardType, PassLayout } from '../cards/types';
  import { ORG_NAME, PIX_TOOL_PATH, SITE_ORIGIN } from '../config';
  import { locale, t } from '../i18n/current';
  import Lock from '../ui/icons/Lock.svelte';
  import PassCard from '../ui/PassCard.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import Toast from '../ui/Toast.svelte';
  import { previewLayout, sampleLayout } from './preview';

  let {
    list,
    initialType = 'docs',
    oncreate,
    onedit,
    oninfo,
  }: {
    list: Card[];
    initialType?: CardType;
    oncreate: (type: CardType) => void;
    onedit: (card: Card) => void;
    oninfo: () => void;
  } = $props();

  // Pix is on the left, CPF in the middle, and Address on the right.
  // A type with nothing saved shows its example.
  const samples = {
    pix: sampleLayout('pix', t),
    docs: sampleLayout('docs', t),
    address: sampleLayout('address', t),
  };
  const types = (['docs', 'pix', 'address'] as const).map((type) => ({
    id: type,
    label: t(`card.${type}`),
  }));
  const newest = (type: CardType) =>
    list.filter((c) => c.type === type).sort((a, b) => b.updatedAt - a.updatedAt)[0];

  type Slide = { key: string; type: CardType; card: Card | null; layout: PassLayout };
  const slide = (type: CardType, card: Card | undefined): Slide =>
    card
      ? { key: card.id, type, card, layout: previewLayout(card, t) }
      : { key: `sample-${type}`, type, card: null, layout: samples[type] };

  const docs = $derived(
    list.filter((c) => c.type === 'docs').sort((a, b) => a.updatedAt - b.updatedAt),
  );
  const slides = $derived([
    slide('pix', newest('pix')),
    ...(docs.length > 0 ? docs.map((c) => slide('docs', c)) : [slide('docs', undefined)]),
    slide('address', newest('address')),
  ]);
  const hasDocs = $derived(docs.length > 0);

  let scroller: HTMLDivElement | undefined = $state();
  let active = $state(1);
  const selected = $derived(slides[active] ?? slides[1]);
  let sharing = $state(false);
  let shareFeedback = $state('');

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function centerOf(i: number): number {
    const el = scroller?.children[i] as HTMLElement | undefined;
    if (!scroller || !el) return 0;
    return el.offsetLeft + el.offsetWidth / 2 - scroller.clientWidth / 2;
  }

  function goTo(i: number, smooth = true) {
    scroller?.scrollTo({ left: centerOf(i), behavior: smooth && !reduced() ? 'smooth' : 'auto' });
    active = i;
  }

  function track() {
    if (!scroller) return;
    const mid = scroller.scrollLeft;
    let best = 0;
    for (let i = 1; i < slides.length; i++)
      if (Math.abs(centerOf(i) - mid) < Math.abs(centerOf(best) - mid)) best = i;
    active = best;
  }

  $effect(() => {
    if (!scroller) return;
    untrack(() => {
      const index = slides.findIndex((s) => s.type === initialType);
      goTo(index, false);
    });
  });

  function open(s: Slide) {
    if (s.card) onedit(s.card);
    else oncreate(s.type);
  }

  function selectType(type: string) {
    if (selected.type === type) return;
    const index = slides.findIndex((s) => s.type === type);
    if (index >= 0) goTo(index, false);
  }

  /** The middle card opens; a card peeking at the side slides to the middle first. */
  function tapCard(i: number) {
    if (i === active) open(slides[i]);
    else goTo(i);
  }

  async function share() {
    const type = selected.type;
    // Build an invitation to a blank template from public values only.
    const url = `${SITE_ORIGIN}/${locale()}/?card=${type}&via=share`;
    shareFeedback = '';
    sharing = true;
    try {
      if (navigator.share) {
        try {
          await navigator.share({ title: ORG_NAME, text: t('share.text'), url });
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
        }
      }
      await navigator.clipboard.writeText(url);
      shareFeedback = t('guard.copied');
    } catch {
      shareFeedback = t('share.copyError');
    } finally {
      sharing = false;
    }
  }
</script>

<main class="home">
  <header>
    <div class="title-row">
      <h1>{ORG_NAME}</h1>
      {#if list.length > 0}
        <button type="button" class="share" disabled={sharing} onclick={share}>
          {t('action.share')}
        </button>
      {/if}
    </div>
    {#if !hasDocs}
      <p class="tagline">{t('app.tagline')}</p>
    {/if}
  </header>

  <div class="chooser">
    <Segmented
      options={types}
      value={selected.type}
      onchange={selectType}
      label={t('home.cardTypes')}
    />
    <div class="task">
      <p id="current-card-status">
        <span class="visually-hidden">{t(`card.${selected.type}`)}. </span>
        {t(selected.card ? 'home.saved' : 'home.example')}
      </p>
      <button
        type="button"
        class="primary"
        aria-describedby="current-card-status"
        onclick={() => open(selected)}
      >
        {t(selected.card ? 'home.editCard' : 'home.createCard')}
      </button>
    </div>
  </div>

  <section class="deck">
    <div class="scroller" bind:this={scroller} onscroll={track}>
      {#each slides as s, i (s.key)}
        <div class="slide">
          <button type="button" class="card-button" onclick={() => tapCard(i)}>
            <span class="visually-hidden"
              >{t(`card.${s.type}`)}. {t(
                s.card ? 'home.saved' : 'home.example',
              )}.</span
            >
            <PassCard layout={s.layout} sample={!s.card} />
          </button>
        </div>
      {/each}
    </div>
    <div class="dots" aria-hidden="true">
      {#each slides as s, i (s.key)}
        <span class="dot" class:on={i === active}></span>
      {/each}
    </div>
  </section>

  <footer class="links">
    <button type="button" class="privacy" onclick={oninfo}>
      <Lock size={15} />
      <span>{t('privacy.line')}</span>
    </button>
    {#if locale() === 'pt'}
      <a class="tool" href={PIX_TOOL_PATH}>Gerador de QR Code Pix</a>
    {/if}
  </footer>
</main>

{#if shareFeedback}
  <Toast message={shareFeedback} onhide={() => (shareFeedback = '')} />
{/if}

<style>
  .home {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    max-width: 640px;
    margin: 0 auto;
    padding: calc(env(safe-area-inset-top) + var(--s-6)) var(--margin)
      calc(env(safe-area-inset-bottom) + var(--s-4));
  }

  header {
    min-height: var(--target);
  }

  .title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: var(--s-2);
  }

  h1 {
    margin: 0;
    font: var(--t-large);
  }

  .tagline {
    margin: var(--s-1) 0 0;
    font: var(--t-body);
    color: var(--label-2);
  }

  .share {
    min-height: var(--target);
    padding: 0 var(--s-3);
    border: 0;
    border-radius: var(--r-capsule);
    background: var(--surface);
    color: var(--label);
    font: var(--t-footnote);
    font-weight: 600;
  }

  .chooser {
    width: min(100%, 440px);
    margin: var(--s-4) auto var(--s-2);
  }

  .chooser :global(.segmented) {
    flex-wrap: wrap;
    border-radius: var(--r-group);
  }

  .chooser :global(.segmented button) {
    flex: 1 0 auto;
    max-width: 100%;
    padding: var(--s-1) var(--s-3);
    font: var(--t-body);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .chooser :global(.segmented button.on) {
    color: var(--wallet-bg);
    box-shadow: 0 1px 2px color-mix(in srgb, var(--label) 16%, transparent);
  }

  @media (forced-colors: active) {
    .chooser :global(.segmented button.on) {
      border: 1px solid Highlight;
    }
  }

  .task {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-2);
    margin-top: var(--s-3);
  }

  .task p {
    flex: 1 0 auto;
    max-width: 100%;
    margin: 0;
    color: var(--label);
    font: var(--t-footnote);
    overflow-wrap: anywhere;
  }

  .primary {
    min-height: var(--target);
    max-width: 100%;
    padding: var(--s-2) var(--s-4);
    border: 0;
    border-radius: var(--r-capsule);
    background: var(--wallet-bg);
    color: var(--wallet-fg);
    font: var(--t-headline);
    overflow-wrap: anywhere;
  }

  /*
   * The carousel takes the free height and sits in its middle. It runs edge
   * to edge of the window, past the page column, so cards slide off the
   * screen's edges instead of being cut inside it.
   */
  .deck {
    --card-w: min(86vw, 380px, max(208px, calc((100dvh - 345px) * 0.769)));
    display: flex;
    flex: 1;
    flex-direction: column;
    justify-content: center;
    gap: var(--s-3);
    margin: var(--s-2) calc(50% - 50vw);
  }

  .scroller {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--s-3);
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x mandatory;
    /*
     * Room for the card shadow (0 10px 30px), which the scroll box would
     * otherwise cut into a hard line; the negative margin keeps the layout.
     */
    padding: 40px 0;
    margin: -24px 0;
    scrollbar-width: none;
  }

  .scroller::-webkit-scrollbar {
    display: none;
  }

  /* Spacers, so the first and last cards can sit in the middle. */
  .scroller::before,
  .scroller::after {
    content: '';
    flex: 0 0 max(0px, calc((100% - var(--card-w)) / 2 - var(--s-3)));
  }

  /*
   * The previews keep the 320:416 Wallet proportions. On short screens they
   * can shrink to 208px wide, then the page scrolls so details stay legible.
   */
  .slide {
    flex: 0 0 var(--card-w);
    scroll-snap-align: center;
  }

  .card-button {
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    border-radius: var(--r-card);
    background: transparent;
    text-align: start;
    transition: transform var(--dur-micro) ease-out;
  }

  .card-button:active {
    transform: scale(0.985);
  }

  .dots {
    display: flex;
    justify-content: center;
    gap: var(--s-2);
  }

  .dot {
    width: 7px;
    height: 7px;
    border-radius: var(--r-capsule);
    background: var(--label-2);
    opacity: 0.4;
    transition: opacity var(--dur-micro) ease-out;
  }

  .dot.on {
    opacity: 1;
    background: var(--label);
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0 var(--s-3);
    margin-top: var(--s-4);
  }

  .privacy,
  .tool {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--s-2);
    min-height: var(--target);
    padding: 0 var(--s-1);
    border: 0;
    border-radius: var(--r-capsule);
    background: transparent;
    font: var(--t-footnote);
    color: var(--label-2);
  }

  .tool {
    text-underline-offset: 3px;
  }

  @media (prefers-reduced-motion: reduce) {
    .card-button:active {
      transform: none;
      opacity: 0.8;
    }
  }
</style>
