import 'server-only';
import path from 'node:path';
import { Font, Image, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { Letterhead } from '@/lib/documents';
import { formatPhone } from '@/lib/phone';
import { t } from '@/lib/strings/en';
import { brand } from '@/theme/brand';

/**
 * Parts shared by every company PDF (quotations and invoices, the site audit): the brand font,
 * the palette, the letterhead header and the footer.
 */

/**
 * The brand font (also the app's), embedded in every PDF so it looks the same on any phone, PC or
 * printer. Static TTFs from the Archivo Project, SIL Open Font License (`public/fonts/archivo/OFL.txt`).
 * Read from `public/`, which the Docker image copies, like the built-in logo.
 */
const FONT_DIR = path.join(process.cwd(), 'public', 'fonts', 'archivo');
Font.register({
  family: 'Archivo',
  fonts: [
    { src: path.join(FONT_DIR, 'Archivo-Regular.ttf'), fontWeight: 'normal' },
    { src: path.join(FONT_DIR, 'Archivo-Bold.ttf'), fontWeight: 'bold' },
  ],
});

// Never split words with a hyphen: names, addresses, emails and web addresses must stay whole.
Font.registerHyphenationCallback((word) => [word]);

/**
 * The company's own palette (measured from the logo, `src/theme/brand.ts`), laid out like its
 * quotation template NC-QT-2026-1123: slate for the type and the table head, blue for the name,
 * rule and row numbers, orange for the total. Text and tints match the app's light theme.
 */
export const C = {
  ink: '#1A1D21',
  muted: '#5F6670',
  blue: brand.blue,
  navy: brand.slate,
  orange: brand.orange,
  panel: '#EDF3F7',
  line: '#E0E6EB',
  white: '#FFFFFF',
};

export const kit = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingHorizontal: 44,
    paddingBottom: 78,
    fontFamily: 'Archivo',
    fontSize: 9.5,
    color: C.ink,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 14,
    borderBottomWidth: 2,
    borderColor: C.blue,
  },
  // The name block takes the room the type label leaves and wraps there, so a long company
  // name or address never runs under "QUOTATION".
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    paddingRight: 16,
  },
  brandText: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  logo: { width: 46, height: 46, objectFit: 'contain' },
  companyName: { fontWeight: 'bold', fontSize: 14, color: C.blue, textTransform: 'uppercase' },
  companyLine: { fontSize: 8, color: C.muted, marginTop: 1 },
  docType: { fontWeight: 'bold', fontSize: 24, letterSpacing: 4, color: C.navy, flexShrink: 0 },
  label: {
    fontWeight: 'bold',
    fontSize: 6.5,
    letterSpacing: 1.6,
    color: C.muted,
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  // Footer lines are placed from the bottom of the page up, so a long contact line wraps upwards
  // (inside the page's bottom padding) instead of running off the page or over the next line.
  footer: {
    position: 'absolute',
    left: 44,
    right: 44,
    bottom: 42,
    paddingTop: 8,
    borderTopWidth: 0.75,
    borderColor: C.line,
    fontSize: 7.5,
    color: C.muted,
    textAlign: 'center',
  },
  footerItems: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  footerItem: { flexDirection: 'row' },
  footerDot: { marginHorizontal: 7 },
  pageLine: {
    position: 'absolute',
    left: 44,
    right: 44,
    bottom: 31,
    fontSize: 7.5,
    color: C.muted,
    textAlign: 'center',
  },
  footerNote: {
    position: 'absolute',
    left: 44,
    right: 44,
    bottom: 20,
    fontSize: 7.5,
    color: C.muted,
    textAlign: 'center',
  },
  footerName: { fontWeight: 'bold', color: C.blue, textTransform: 'uppercase' },
});

export type PdfLogoData = { data: Buffer; format: 'png' | 'jpg' } | null;

const P = t.documents.pdf;

/** Logo and company name on the left, the document type in spaced capitals on the right, a blue rule. */
export function LetterheadHeader({
  letterhead,
  logo,
  docType,
}: {
  letterhead: Letterhead;
  logo: PdfLogoData;
  docType: string;
}) {
  const companyLines = [
    letterhead.addressLine,
    letterhead.vatNo ? P.vatNo(letterhead.vatNo) : null,
  ].filter(Boolean);
  return (
    <View style={kit.header}>
      <View style={kit.brand}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image, not an HTML img */}
        {logo ? <Image style={kit.logo} src={{ data: logo.data, format: logo.format }} /> : null}
        <View style={kit.brandText}>
          <Text style={kit.companyName}>{letterhead.name}</Text>
          {companyLines.map((line) => (
            <Text key={line} style={kit.companyLine}>
              {line}
            </Text>
          ))}
        </View>
      </View>
      <Text style={kit.docType}>{docType.toUpperCase()}</Text>
    </View>
  );
}

/**
 * Name, phone, web and email, the letterhead's own footer line, and "<label> | Page x of y",
 * on every page. `pageLabel` is what the document is (for example "QUOTATION QUO-0001").
 */
export function PdfFooter({
  letterhead,
  pageLabel,
  page,
}: {
  letterhead: Letterhead;
  pageLabel: string;
  page: (n: number, total: number) => string;
}) {
  const phones = letterhead.phones.map(formatPhone).join(', ');
  const footerParts = [
    phones ? P.tel(phones) : null,
    letterhead.website ? P.web(letterhead.website) : null,
    letterhead.email,
  ].filter((p): p is string => !!p);
  return (
    <>
      <View style={kit.footer} fixed>
        {/* One block per item, so a long line wraps between items, never inside one. */}
        <View style={kit.footerItems}>
          {[letterhead.name, ...footerParts].map((part, i, all) => (
            <View key={i} style={kit.footerItem}>
              <Text style={i === 0 ? kit.footerName : undefined}>{part}</Text>
              {i < all.length - 1 ? <Text style={kit.footerDot}>•</Text> : null}
            </View>
          ))}
        </View>
      </View>
      {letterhead.footer ? (
        <Text style={kit.footerNote} fixed>
          {letterhead.footer}
        </Text>
      ) : null}
      <Text
        style={kit.pageLine}
        fixed
        render={({ pageNumber, totalPages }) =>
          `${pageLabel}   |   ${page(pageNumber, totalPages)}`
        }
      />
    </>
  );
}
