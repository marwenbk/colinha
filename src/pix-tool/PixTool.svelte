<script lang="ts">
  import { tick } from 'svelte';
  import { FIELDS, firstInvalid, newCard } from '../cards/templates';
  import { SITE_ORIGIN } from '../config';
  import { detectEnv } from '../env/detect';
  import { pt } from '../i18n/pt';
  import { buildPixPayload } from '../lib/pix/brcode';
  import { detectPixKey, type PixKeyType } from '../lib/pix/key';
  import { encodeEditLink } from '../state/edit-link';
  import Smartphone from '../ui/icons/Smartphone.svelte';
  import Qr from '../ui/Qr.svelte';

  const [keyField, nameField, cityField] = FIELDS.pix;
  const domain = new URL(SITE_ORIGIN).hostname;
  const env = detectEnv(navigator.userAgent, navigator.maxTouchPoints);
  const onIPhone = env.platform === 'ios';
  const walletHint = onIPhone
    ? env.inApp
      ? 'Seu cartão abre preenchido. Para adicioná-lo à Carteira, continue no Safari.'
      : 'Abra o cartão Pix já preenchido e toque em Adicionar à Carteira da Apple.'
    : env.platform === 'android'
      ? 'Para salvar o cartão, escaneie o QR com a câmera de um iPhone.'
      : 'Escaneie o QR com a câmera do iPhone para abrir o cartão já preenchido.';

  let key = $state('');
  let name = $state('');
  let city = $state('');
  let picked = $state<PixKeyType | null>(null);
  let invalid = $state<string | null>(null);
  let copyState = $state<'idle' | 'copied' | 'select'>('idle');
  let result = $state<{
    payload: string;
    walletUrl: string;
    name: string;
  } | null>(null);
  let form: HTMLFormElement;
  let resultHeading: HTMLHeadingElement | undefined = $state();
  let copyInput: HTMLTextAreaElement | undefined = $state();
  let handoffDialog: HTMLDialogElement | undefined = $state();
  let handoffOpen = $state(false);

  const candidates = $derived(detectPixKey(key));
  const invalidMessage = $derived(
    invalid === 'key'
      ? candidates.length > 1
        ? 'Escolha se a chave cadastrada é um CPF ou um celular.'
        : 'Digite uma chave Pix válida.'
      : invalid === 'name'
        ? 'Informe o nome do recebedor em letras latinas.'
        : invalid === 'city'
          ? 'Informe a cidade do recebedor em letras latinas.'
          : '',
  );

  function edit(field: string) {
    result = null;
    copyState = 'idle';
    if (invalid === field || (field === 'keyType' && invalid === 'key'))
      invalid = null;
  }

  async function generate(event: SubmitEvent) {
    event.preventDefault();
    const candidate =
      candidates.length === 1
        ? candidates[0]
        : candidates.find((item) => item.type === picked);
    const draft = newCard('pix');
    if (draft.type !== 'pix') return;
    const card = {
      ...draft,
      key: candidate?.value ?? '',
      keyType: candidate?.type ?? null,
      name: nameField.normalize(name),
      city: cityField.normalize(city),
    };
    invalid = firstInvalid(card);
    if (invalid !== null) {
      const field = invalid;
      await tick();
      const selector =
        field === 'key' && candidates.length > 1
          ? '[name="keyType"]'
          : `[name="${field}"]`;
      form.querySelector<HTMLInputElement>(selector)?.focus();
      return;
    }

    const walletUrl = new URL(encodeEditLink(card, location.origin));
    walletUrl.pathname = '/pt/';
    walletUrl.searchParams.set('via', 'pix-tool');
    copyState = 'idle';
    result = {
      payload: buildPixPayload(card),
      walletUrl: walletUrl.href,
      name: card.name,
    };
    await tick();
    resultHeading?.focus();
  }

  async function copyPayload(payload: string) {
    try {
      await navigator.clipboard.writeText(payload);
      if (result?.payload === payload) copyState = 'copied';
    } catch {
      if (result?.payload !== payload) return;
      copyState = 'select';
      await tick();
      copyInput?.focus();
      copyInput?.select();
    }
  }

  function openHandoff() {
    if (!handoffDialog) return;
    handoffDialog.showModal();
    handoffOpen = true;
  }
</script>

<div class="tool-layout">
  <section class="form-panel screen-only" aria-labelledby="input-heading">
    <h2 id="input-heading">Dados para receber</h2>
    <form bind:this={form} onsubmit={generate} novalidate autocomplete="off">
      <div class="field">
        <label for="pix-key">Chave Pix</label>
        <input
          id="pix-key"
          name="key"
          type="text"
          placeholder="CPF, CNPJ, celular, e-mail ou chave aleatória"
          maxlength={keyField.maxLength}
          autocapitalize="off"
          autocorrect="off"
          spellcheck={false}
          required
          aria-invalid={invalid === 'key' ? 'true' : undefined}
          aria-describedby={invalid === 'key' ? 'pix-error' : undefined}
          bind:value={key}
          oninput={() => {
            picked = null;
            edit('key');
          }}
        />
      </div>
      {#if candidates.length > 1}
        <fieldset class="key-types">
          <legend>Tipo de chave cadastrada</legend>
          {#each candidates as candidate (candidate.type)}
            <label>
              <input
                type="radio"
                name="keyType"
                value={candidate.type}
                bind:group={picked}
                onchange={() => edit('keyType')}
              />
              {pt[`pixType.${candidate.type}`]}
            </label>
          {/each}
        </fieldset>
      {/if}
      <div class="field">
        <label for="receiver-name">Nome do recebedor</label>
        <input
          id="receiver-name"
          name="name"
          type="text"
          placeholder="Como aparece no banco"
          maxlength={nameField.maxLength}
          required
          aria-invalid={invalid === 'name' ? 'true' : undefined}
          aria-describedby={invalid === 'name' ? 'pix-error' : undefined}
          bind:value={name}
          oninput={() => edit('name')}
        />
      </div>
      <div class="field">
        <label for="receiver-city">Cidade</label>
        <input
          id="receiver-city"
          name="city"
          type="text"
          placeholder="Ex.: Recife"
          maxlength={cityField.maxLength}
          required
          aria-invalid={invalid === 'city' ? 'true' : undefined}
          aria-describedby={invalid === 'city' ? 'pix-error' : undefined}
          bind:value={city}
          oninput={() => edit('city')}
        />
      </div>
      {#if invalidMessage}
        <p id="pix-error" class="error" role="alert">{invalidMessage}</p>
      {/if}
      <button class="action primary" type="submit">Gerar QR Code Pix</button>
    </form>
    <p class="privacy-note">
      O QR Code é gerado neste aparelho. Seus dados não são enviados.
    </p>
  </section>

  <section class="result-panel" aria-labelledby="preview-heading">
    <h2
      id="preview-heading"
      class="screen-only"
      tabindex="-1"
      bind:this={resultHeading}
    >
      {result ? 'Sua placa está pronta' : 'Prévia da placa'}
    </h2>
    {#if result}
      {@const prepared = result}
      <article
        class="pix-sign"
        class:handoff-active={handoffOpen}
        aria-label="Placa Pix para imprimir"
      >
        <p class="sign-title">Pague com Pix</p>
        <div class="qr-frame">
          <Qr text={result.payload} label="QR Code para pagamento via Pix" />
        </div>
        <p class="sign-name">{result.name}</p>
        <p class="sign-domain"><a href="/pix">{domain}/pix</a></p>
      </article>
      <div class="result-actions screen-only">
        <button
          class="action primary"
          type="button"
          onclick={() => window.print()}>Imprimir placa</button
        >
        <button
          class="action secondary"
          type="button"
          onclick={() => copyPayload(prepared.payload)}
        >
          Copiar Pix copia e cola
        </button>
        {#if copyState === 'copied'}
          <p class="copy-feedback" role="status">Código copiado.</p>
        {:else if copyState === 'select'}
          <div class="field">
            <label for="pix-payload">Selecione e copie o código Pix</label>
            <textarea
              id="pix-payload"
              bind:this={copyInput}
              readonly
              value={result.payload}></textarea>
          </div>
        {/if}
      </div>
      <section
        class="wallet-panel screen-only"
        aria-labelledby="wallet-heading"
      >
        <div class="wallet-heading">
          <Smartphone size={22} />
          <h3 id="wallet-heading">Apple Wallet</h3>
        </div>
        <p id="wallet-hint">{walletHint}</p>
        {#if onIPhone}
          <a
            class="action secondary wallet-action"
            href={prepared.walletUrl}
            aria-describedby="wallet-hint"
          >
            Levar para a Carteira do iPhone
          </a>
        {:else}
          <button
            class="action secondary wallet-action"
            type="button"
            aria-haspopup="dialog"
            aria-describedby="wallet-hint"
            onclick={openHandoff}
          >
            Mostrar QR para o iPhone
          </button>
          <dialog
            class="handoff-dialog screen-only"
            aria-labelledby="handoff-title"
            aria-describedby="handoff-instructions"
            bind:this={handoffDialog}
            onclose={() => (handoffOpen = false)}
          >
            <h3 id="handoff-title">Continue no iPhone</h3>
            <p id="handoff-instructions">
              Aponte a câmera do seu iPhone para o QR. Abra o link e toque em
              Adicionar à Carteira da Apple.
            </p>
            {#if handoffOpen}
              <div class="handoff-qr">
                <Qr
                  text={prepared.walletUrl}
                  label="QR para abrir o cartão Pix no iPhone"
                />
              </div>
            {/if}
            <button
              class="action secondary"
              type="button"
              onclick={() => handoffDialog?.close()}
            >
              Fechar
            </button>
          </dialog>
        {/if}
      </section>
    {:else}
      <div class="empty-preview screen-only">
        <p>Gere o QR Code para visualizar sua placa em A4.</p>
      </div>
    {/if}
  </section>
</div>
