import { describe, it, expect } from 'vitest';
import {
  buildInvoiceReceiptPdf,
  buildBlackWhiteReceiptPdf,
  downloadInvoiceReceiptPdf,
  downloadBlackWhiteReceiptPdf,
  extractInvoiceLineItems,
} from './invoiceReceiptPdf';

describe('invoiceReceiptPdf generator', () => {
  const sampleOrder = {
    _id: '6720abc123456789deadbeef',
    id: '6720abc123456789deadbeef',
    customerName: 'Maria Santos',
    user: {
      displayName: 'Maria Santos',
      email: 'maria@example.com',
    },
    bakeryName: 'AH Tinaps Bakeshop',
    designName: 'Enchanted Floral Fantasy',
    createdAt: '2026-11-05T08:00:00.000Z',
    pickupDate: '2026-11-10T10:00:00.000Z',
    totalPrice: 2850,
    downPayment: {
      amount: 1425,
      isPaid: true,
      paidAt: '2026-11-05T08:05:00.000Z',
      paymentReference: 'DEMO-DP-1425-ADBEEF',
      method: 'gcash',
    },
    finalPayment: {
      amount: 1425,
      isPaid: false,
    },
    remainingBalance: 1425,
    status: 'in_production',
    fulfillment: {
      type: 'delivery',
      address: '123 Boni Ave, Mandaluyong City',
      timeWindow: '1:00 PM - 3:00 PM',
      notes: 'Please ring the doorbell',
    },
    pricingSnapshot: {
      currency: 'PHP',
      totalMinor: 285000,
      lineItems: [
        {
          componentKey: 'size-classic-round-8',
          label: 'Tier 1: 8x6 Round Cake',
          quantity: 1,
          lineTotalMinor: 180000,
          details: ['Sponge: Vanilla Chiffon', 'Frosting Flavor: Buttercream'],
        },
        {
          componentKey: 'center-toppings',
          label: 'Center Decorations:',
          quantity: 1,
          lineTotalMinor: 105000,
          details: ['Pink Blossom Flowers x 4', 'Sugar Pearls Grid'],
        },
      ],
    },
  };

  it('extracts itemized line items cleanly from pricing snapshot', () => {
    const items = extractInvoiceLineItems(sampleOrder);
    expect(items.length).toBe(2);
    expect(items[0].label).toContain('Tier 1: 8x6 Round Cake');
    expect(items[0].total).toBe(1800);
    expect(items[1].label).toBe('Center Decorations:');
    expect(items[1].total).toBe(1050);
  });

  it('builds a valid jsPDF document for customer copy', () => {
    const doc = buildInvoiceReceiptPdf(sampleOrder, { role: 'customer' });
    expect(doc).toBeDefined();
    expect(typeof doc.save).toBe('function');
    expect(typeof doc.output).toBe('function');
  });

  it('builds a valid jsPDF document for bakery copy', () => {
    const doc = buildInvoiceReceiptPdf(sampleOrder, { role: 'bakery' });
    expect(doc).toBeDefined();
    expect(typeof doc.save).toBe('function');
  });

  it('builds an authentic black and white receipt document', () => {
    const doc = buildBlackWhiteReceiptPdf(sampleOrder, { role: 'customer' });
    expect(doc).toBeDefined();
    expect(typeof doc.save).toBe('function');
  });

  it('includes the order status in downloadInvoiceReceiptPdf filename as status changes', () => {
    const confirmedOrder = { ...sampleOrder, status: 'confirmed' };
    const inProductionOrder = { ...sampleOrder, status: 'in_production' };
    const completedOrder = { ...sampleOrder, status: 'completed' };

    const name1 = downloadInvoiceReceiptPdf(confirmedOrder, { role: 'customer', save: false });
    const name2 = downloadInvoiceReceiptPdf(inProductionOrder, { role: 'customer', save: false });
    const name3 = downloadInvoiceReceiptPdf(completedOrder, { role: 'customer', save: false });
    const bakeryName = downloadInvoiceReceiptPdf(completedOrder, { role: 'bakery', save: false });

    expect(name1).toBe('cakenmake-invoice-deadbeef-confirmed-customer.pdf');
    expect(name2).toBe('cakenmake-invoice-deadbeef-in-production-customer.pdf');
    expect(name3).toBe('cakenmake-invoice-deadbeef-completed-customer.pdf');
    expect(bakeryName).toBe('cakenmake-invoice-deadbeef-completed-bakery.pdf');
  });

  it('includes the order status in downloadBlackWhiteReceiptPdf filename', () => {
    const inProductionOrder = { ...sampleOrder, status: 'in_production' };
    const name = downloadBlackWhiteReceiptPdf(inProductionOrder, { role: 'customer', save: false });
    expect(name).toBe('cakenmake-receipt-deadbeef-in-production-customer.pdf');
  });
});
