import { describe, expect, it } from 'vitest';
import { toLayout } from '../../../src/cards/layout';
import type { PassLayout } from '../../../src/cards/types';
import { ORG_NAME, PASS_TYPE_ID, TEAM_ID } from '../../../src/config';
import { createT } from '../../../src/i18n';
import { buildPassJson } from '../../../src/pass/pass-json';
import { encodeEditLink } from '../../../src/state/edit-link';
import { SERIAL, addressCard, docsCard, pixCard } from './fixtures';

const t = createT('pt');
const ORIGIN = 'https://colinha.xyz';
type Field = Record<string, unknown>;
type Generic = Record<'primaryFields' | 'secondaryFields' | 'auxiliaryFields' | 'backFields', Field[]>;

describe('buildPassJson', () => {
  for (const card of [docsCard, addressCard, pixCard]) {
    it(`matches the ${card.type} snapshot`, () => {
      const json = buildPassJson(toLayout(card, t, encodeEditLink(card, ORIGIN)), SERIAL);
      expect(json).toMatchSnapshot();
    });
  }

  it('sets identity, text and colors', () => {
    const json = buildPassJson(toLayout(docsCard, t, 'https://x.test/'), SERIAL);
    expect(json).toMatchObject({
      formatVersion: 1,
      passTypeIdentifier: PASS_TYPE_ID,
      teamIdentifier: TEAM_ID,
      organizationName: ORG_NAME,
      serialNumber: SERIAL,
      description: t('pass.description.docs'),
      foregroundColor: 'rgb(255,255,255)',
    });
    expect(json.backgroundColor).toMatch(/^rgb\(\d+,\d+,\d+\)$/);
    expect(json.labelColor).toMatch(/^rgb\(\d+,\d+,\d+\)$/);
    expect(json).not.toHaveProperty('generic');
    expect(json).toHaveProperty('eventTicket.headerFields', [
      { key: 'cardType', value: 'Documentos' },
    ]);
  });

  it('uses Wallet features: Colinha wordmark, no sharing, barcode alt text, tappable address', () => {
    const docs = buildPassJson(toLayout(docsCard, t, 'https://x.test/'), SERIAL);
    expect(docs.logoText).toBe(ORG_NAME);
    expect(docs.sharingProhibited).toBe(true);
    expect(docs.barcodes).toEqual([
      expect.objectContaining({ format: 'PKBarcodeFormatCode128', altText: '529.982.247-25' }),
      expect.objectContaining({ format: 'PKBarcodeFormatQR', altText: '529.982.247-25' }),
    ]);
    const pix = buildPassJson(toLayout(pixCard, t, 'https://x.test/'), SERIAL);
    expect((pix.barcodes as Field[])[0].altText).toBe('ana@example.com');
    const addr = buildPassJson(toLayout(addressCard, t, 'https://x.test/'), SERIAL)
      .eventTicket as Generic;
    expect(addr.backFields.find((f) => f.key === 'back_address')!.dataDetectorTypes).toEqual([
      'PKDataDetectorTypeAddress',
    ]);
  });

  it('uses the English card type and accessible description on an English pass', () => {
    const json = buildPassJson(toLayout(pixCard, createT('en'), 'https://x.test/'), SERIAL);
    expect(json).toMatchObject({
      description: 'Colinha Pix payment card',
      eventTicket: { headerFields: [{ key: 'cardType', value: 'Pix' }] },
    });
  });

  it('turns off data detectors on back fields only', () => {
    const g = buildPassJson(toLayout(docsCard, t, 'https://x.test/'), SERIAL).eventTicket as Generic;
    expect(g.primaryFields[0]).toEqual({ key: 'cpf', label: 'CPF', value: '529.982.247-25' });
    const cpf = g.backFields.find((f) => f.key === 'back_cpf')!;
    expect(cpf.dataDetectorTypes).toEqual([]);
    expect(cpf).not.toHaveProperty('detect');
  });

  it('renders the edit link as a link field', () => {
    const url = encodeEditLink(docsCard, ORIGIN);
    const g = buildPassJson(toLayout(docsCard, t, url), SERIAL).eventTicket as Generic;
    const edit = g.backFields.find((f) => f.key === 'edit')!;
    expect(edit).toEqual({
      key: 'edit',
      label: '',
      value: 'Editar este cartão',
      attributedValue: `<a href='${url}'>Editar este cartão</a>`,
      dataDetectorTypes: ['PKDataDetectorTypeLink'],
    });
  });

  it("escapes ' and < in attributedValue", () => {
    const layout: PassLayout = {
      ...toLayout(docsCard, t, 'x'),
      back: [{ key: 'edit', label: '', value: '', link: { href: "https://x.test/?a='b'<c>&d", text: 'Go <now> & \'then\'' } }],
    };
    const g = buildPassJson(layout, SERIAL).eventTicket as Generic;
    expect(g.backFields[0].attributedValue).toBe(
      "<a href='https://x.test/?a=&#39;b&#39;&lt;c&gt;&amp;d'>Go &lt;now&gt; &amp; &#39;then&#39;</a>",
    );
    expect(g.backFields[0].value).toBe('Go <now> & \'then\'');
  });

  it('adds iso-8859-1 barcodes, and none when the layout has none', () => {
    const json = buildPassJson(toLayout(docsCard, t, 'x'), SERIAL);
    expect(json.barcodes).toEqual([
      { format: 'PKBarcodeFormatCode128', message: '52998224725', messageEncoding: 'iso-8859-1', altText: '529.982.247-25' },
      { format: 'PKBarcodeFormatQR', message: '52998224725', messageEncoding: 'iso-8859-1', altText: '529.982.247-25' },
    ]);
    const none = buildPassJson(toLayout({ ...docsCard, barcode: false }, t, 'x'), SERIAL);
    expect(none).not.toHaveProperty('barcodes');
  });
});
