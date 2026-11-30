import './styles/tokens.css';
import './styles/base.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { newCard } from './cards/templates';
import type { Card, CardType } from './cards/types';
import { detectLocale, forcedLocale } from './i18n';
import { initI18n, locale } from './i18n/current';
import { acquisitionSource } from './lib/acquisition';
import { registerPassWorker } from './pass/deliver';
import { decodeEditLink } from './state/edit-link';

initI18n(detectLocale(navigator.languages, forcedLocale(document)));
document.documentElement.lang = locale() === 'pt' ? 'pt-BR' : 'en';
registerPassWorker().catch(() => {
  // No pass worker: deliverPass falls back to a download.
});

// An edit link (#c=...) opens its card; the card data then leaves the address bar.
let initialCard: Card | null = null;
let initialType: CardType | undefined;
const params = new URLSearchParams(location.search);
if (location.hash.startsWith('#c=')) {
  initialCard = decodeEditLink(location.hash);
  history.replaceState(null, '', location.pathname);
} else {
  // Public links open a blank editor and contain only a template and campaign label.
  const type = params.get('card');
  if (type === 'docs' || type === 'pix' || type === 'address') {
    initialType = type;
    initialCard = newCard(type);
  }
}

// The static hero (for crawlers) lives inside the mount node; mount() appends, so clear it first.
const target = document.getElementById('app')!;
target.replaceChildren();
mount(App, {
  target,
  props: {
    initialCard,
    initialType,
    initialSource: initialCard ? acquisitionSource(params.get('via')) : undefined,
  },
});
