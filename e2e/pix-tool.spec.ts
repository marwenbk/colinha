import { expect, test, type Page } from '@playwright/test';
import jsQR from 'jsqr';
import sharp from 'sharp';
import { PIX_TOOL_PATH } from '../src/config';
import { ACQUISITION_HEADER } from '../src/lib/acquisition';
import { decodeEditLink } from '../src/state/edit-link';
import { buildPixPayload } from '../src/lib/pix/brcode';
import { badge, expectEditorClosed, lastPass, pt, watchCsp } from './helpers';

const payee = { key: 'pagamentos@example.com', name: 'Loja Exemplo', city: 'São Paulo' };

async function generate(page: Page) {
  await page.goto(PIX_TOOL_PATH);
  await page.getByLabel('Chave Pix', { exact: true }).fill(payee.key);
  await page.getByLabel('Nome do recebedor', { exact: true }).fill(payee.name);
  await page.getByLabel('Cidade', { exact: true }).fill(payee.city);
  await page.getByRole('button', { name: 'Gerar QR Code Pix', exact: true }).click();
}

test('generates a scannable payment sign locally, and hides it when the form changes', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'chromium-desktop');
  const csp = await watchCsp(page);
  const requests: string[] = [];
  await page.route('**/*', (route) => {
    requests.push(route.request().url());
    return route.continue();
  });

  await generate(page);
  const qr = page.getByRole('img', { name: 'QR Code para pagamento via Pix' });
  await expect(qr).toBeVisible();
  const { data, info: png } = await sharp(await qr.screenshot())
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const payment = jsQR(new Uint8ClampedArray(data), png.width, png.height);
  expect(payment?.data).toBe(buildPixPayload(payee));

  await page.emulateMedia({ media: 'print' });
  await expect(qr).toBeVisible();
  await expect(page.getByRole('link', { name: 'colinha.xyz/pix', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Imprimir placa' })).toBeHidden();
  await expect(page.getByLabel('Chave Pix', { exact: true })).toBeHidden();

  await page.emulateMedia({ media: 'screen' });
  await page.getByLabel('Chave Pix', { exact: true }).fill('inválida');
  await expect(qr).toHaveCount(0);
  expect(csp).toEqual([]);
  expect(requests.some((url) => url.includes('example.com') || url.includes('/api/'))).toBe(false);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
});

test('desktop can scan the prepared Wallet transfer directly from the Pix tool', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'chromium-desktop');
  await generate(page);
  const transfer = page.getByRole('button', { name: 'Mostrar QR para o iPhone' });
  await transfer.focus();
  await transfer.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Continue no iPhone' });
  const qr = dialog.getByRole('img', { name: 'QR para abrir o cartão Pix no iPhone' });
  await expect(qr).toBeVisible();
  await expect(page.getByRole('img', { name: 'QR Code para pagamento via Pix' })).toHaveCount(0);
  const { data, info: png } = await sharp(await qr.screenshot())
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const encoded = jsQR(new Uint8ClampedArray(data), png.width, png.height);
  expect(encoded).not.toBeNull();
  const link = new URL(encoded!.data);
  expect(link.searchParams.get('via')).toBe('pix-tool');
  expect(decodeEditLink(link.hash)).toMatchObject({ type: 'pix', key: payee.key });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(transfer).toBeFocused();
});

test('opens the same payment data in Wallet and attributes the 32-byte signing request', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'webkit-iphone');
  const csp = await watchCsp(page);
  await generate(page);
  await page.getByRole('link', { name: 'Levar para a Carteira do iPhone' }).click();

  const editor = page.getByRole('dialog', { name: pt['card.pix'] });
  await expect(editor.getByLabel(pt['field.pixKey'], { exact: true })).toHaveValue(payee.key);
  await expect(editor.getByLabel(pt['field.name'], { exact: true })).toHaveValue(payee.name);
  await expect(editor.getByLabel(pt['field.city'], { exact: true })).toHaveValue(payee.city);
  expect(new URL(page.url()).hash).toBe('');

  const signRequest = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/api/sign'));
  await badge(page).click();
  const request = await signRequest;
  expect(request.headers()[ACQUISITION_HEADER.toLowerCase()]).toBe('pix-tool');
  expect(request.postDataBuffer()?.length).toBe(32);
  expect((await lastPass(page)).barcodes).toEqual([
    expect.objectContaining({ format: 'PKBarcodeFormatQR', message: buildPixPayload(payee) }),
  ]);
  await expectEditorClosed(page);
  expect(csp).toEqual([]);
});
