import { jsPDF } from 'jspdf';

/**
 * Format amounts cleanly into Philippine Peso text (e.g. "PHP 1,250.00")
 * Uses text "PHP" instead of Unicode "₱" to ensure 100% standard font compatibility in jsPDF.
 */
function formatMoney(amount, currency = 'PHP') {
  const num = Number(amount || 0);
  return `${currency} ${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(dateValue) {
  if (!dateValue) return 'N/A';
  try {
    const d = new Date(dateValue);
    if (Number.isNaN(d.getTime())) return String(dateValue);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return String(dateValue);
  }
}

function formatDateTime(dateValue) {
  if (!dateValue) return 'N/A';
  try {
    const d = new Date(dateValue);
    if (Number.isNaN(d.getTime())) return String(dateValue);
    return `${d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })} ${d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
  } catch {
    return String(dateValue);
  }
}

/**
 * Normalizes line items from pricing snapshots or raw order items
 */
export function extractInvoiceLineItems(order = {}) {
  const rawItems = order.pricingSnapshot?.lineItems || order.lineItems || [];
  if (Array.isArray(rawItems) && rawItems.length > 0) {
    return rawItems.map((item) => {
      const quantity = item.quantity != null ? item.quantity : 1;
      const total = item.lineTotalMinor != null
        ? item.lineTotalMinor / 100
        : (item.lineTotal != null ? item.lineTotal : (item.unitPriceMinor ? (item.unitPriceMinor / 100) * quantity : 0));
      return {
        label: item.label || item.displayName || 'Custom Cake Element',
        details: Array.isArray(item.details) ? item.details : [],
        quantity,
        total,
      };
    });
  }

  // Fallback if no itemized snapshot is present
  const totalAmount = Number(order.totalPrice || 0);
  return [
    {
      label: order.designName ? `Custom Cake: ${order.designName}` : 'Custom 3D Cake Design',
      details: ['3D Studio Custom Configuration & Ingredients'],
      quantity: 1,
      total: totalAmount,
    },
  ];
}

/**
 * Builds a professional, downloadable A4 Invoice / Receipt PDF
 * Works for both Customer ("Customer Copy") and Bakery Admin ("Bakery Copy").
 */
export function buildInvoiceReceiptPdf(order = {}, { role = 'customer' } = {}) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const PAGE_W = 210;
  const PAGE_H = 297;
  const MARGIN = 15;
  const CONTENT_W = PAGE_W - (MARGIN * 2); // 180mm

  const orderId = String(order.id || order._id || 'ORDER');
  const invoiceNum = `INV-${orderId.slice(-8).toUpperCase()}`;
  const orderRef = `#${orderId.slice(-8).toUpperCase()}`;
  const statusSlug = String(order.status || 'confirmed').replace(/_/g, '-').toUpperCase();

  const customerName = order.user?.displayName || order.user?.name || order.customerName || 'Customer';
  const customerEmail = order.user?.email || 'N/A';
  const bakeryName = order.bakeryName || order.platform?.name || 'AH TINAPS BAKESHOP';
  const designName = order.designName || 'Custom Cake Design';
  const pickupDate = order.pickupDate || order.deliveryDate || null;
  const orderDate = order.createdAt || new Date();

  const totalAmount = Number(order.totalPrice || (order.pricingSnapshot?.totalMinor ? order.pricingSnapshot.totalMinor / 100 : 0));
  const downPaymentAmount = Number(order.downPayment?.amount || Math.round(totalAmount * 0.5));
  const downPaymentPaid = order.downPayment?.isPaid !== false;
  const downPaymentRef = order.downPayment?.paymentReference === 'simulated_checkout'
    ? `DEMO-DP-${downPaymentAmount}-${orderId.slice(-6).toUpperCase()}`
    : (order.downPayment?.paymentReference || 'GCash Demo');
  const downPaymentDate = order.downPayment?.paidAt || orderDate;

  const isPaidInFull = Boolean(order.finalPayment?.isPaid) || Number(order.remainingBalance) === 0 || order.status === 'completed';
  const remainingBalance = isPaidInFull
    ? 0
    : (order.remainingBalance != null
        ? Number(order.remainingBalance)
        : Math.max(0, totalAmount - downPaymentAmount));
  const finalPaymentRef = order.finalPayment?.paymentReference || (isPaidInFull ? 'Full Payment Settled' : null);

  const fulfillment = order.fulfillment || {};
  const isDelivery = fulfillment.type === 'delivery';

  // 1. Top Decorative Brand Bar
  doc.setFillColor(225, 29, 72); // Rose / Pink accent
  doc.rect(0, 0, PAGE_W, 5, 'F');

  let y = 16;

  // 2. Header Section
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(190, 24, 93); // Pink-700
  doc.text(bakeryName.toUpperCase(), MARGIN, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128); // Gray-500
  doc.text('CakeNMake 3D Studio & Bakery System · Official Order Receipt', MARGIN, y + 4.5);
  doc.text('Mandaluyong City, Metro Manila, Philippines', MARGIN, y + 8.5);

  // Right-aligned Invoice Meta Box
  const metaX = PAGE_W - MARGIN;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(31, 41, 55); // Gray-800
  doc.text('OFFICIAL INVOICE', metaX, y, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(225, 29, 72);
  doc.text(invoiceNum, metaX, y + 5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(75, 85, 99);
  doc.text(`Order Ref: ${orderRef}`, metaX, y + 9.5, { align: 'right' });
  doc.text(`Issued: ${formatDate(orderDate)}`, metaX, y + 14, { align: 'right' });

  // Role & Status pill
  const roleLabel = `${role === 'bakery' ? 'BAKERY COPY' : 'CUSTOMER COPY'} · ${statusSlug}`;
  doc.setFillColor(role === 'bakery' ? 243 : 254, role === 'bakery' ? 244 : 242, role === 'bakery' ? 246 : 242);
  doc.roundedRect(metaX - 74, y + 16, 74, 5.5, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(role === 'bakery' ? 75 : 190, role === 'bakery' ? 85 : 24, role === 'bakery' ? 99 : 93);
  doc.text(roleLabel, metaX - 37, y + 19.8, { align: 'center' });

  y += 26;

  // Divider line
  doc.setDrawColor(229, 231, 235);
  doc.setLineWidth(0.4);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);

  y += 5;

  // 3. Information Cards (Customer vs Fulfillment)
  const cardW = (CONTENT_W - 6) / 2;
  const cardH = 34;

  // Left Card: Customer & Cake Design
  doc.setFillColor(249, 250, 251);
  doc.setDrawColor(229, 231, 235);
  doc.roundedRect(MARGIN, y, cardW, cardH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(190, 24, 93);
  doc.text('CUSTOMER & ORDER DETAILS', MARGIN + 4, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(55, 65, 81);
  doc.text('Client:', MARGIN + 4, y + 11.5);
  doc.setFont('helvetica', 'bold');
  doc.text(customerName, MARGIN + 22, y + 11.5);

  doc.setFont('helvetica', 'normal');
  doc.text('Email:', MARGIN + 4, y + 16.5);
  doc.text(customerEmail, MARGIN + 22, y + 16.5);

  doc.text('Design:', MARGIN + 4, y + 21.5);
  doc.setFont('helvetica', 'bold');
  doc.text(designName.length > 32 ? `${designName.slice(0, 32)}…` : designName, MARGIN + 22, y + 21.5);

  doc.setFont('helvetica', 'normal');
  doc.text('Target Date:', MARGIN + 4, y + 26.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(225, 29, 72);
  doc.text(formatDate(pickupDate), MARGIN + 22, y + 26.5);

  // Right Card: Fulfillment & Bakery
  const rightCardX = MARGIN + cardW + 6;
  doc.setFillColor(249, 250, 251);
  doc.setDrawColor(229, 231, 235);
  doc.roundedRect(rightCardX, y, cardW, cardH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(190, 24, 93);
  doc.text('FULFILLMENT & BAKERY LOGISTICS', rightCardX + 4, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(55, 65, 81);
  doc.text('Method:', rightCardX + 4, y + 11.5);
  doc.setFont('helvetica', 'bold');
  doc.text(isDelivery ? 'Courier Delivery (Client-Booked)' : 'Store Pickup (AH Tinaps Bakeshop)', rightCardX + 22, y + 11.5);

  doc.setFont('helvetica', 'normal');
  const slotText = fulfillment.timeWindow || fulfillment.timeSlot || 'Standard bakery schedule';
  doc.text('Schedule:', rightCardX + 4, y + 16.5);
  doc.text(slotText, rightCardX + 22, y + 16.5);

  if (isDelivery && fulfillment.address) {
    doc.text('Address:', rightCardX + 4, y + 21.5);
    const addr = fulfillment.address.length > 34 ? `${fulfillment.address.slice(0, 34)}…` : fulfillment.address;
    doc.text(addr, rightCardX + 22, y + 21.5);
  } else {
    doc.text('Location:', rightCardX + 4, y + 21.5);
    doc.text('AH Tinaps Bakeshop, Mandaluyong City', rightCardX + 22, y + 21.5);
  }

  doc.text('Status:', rightCardX + 4, y + 26.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(order.status === 'completed' ? 16 : 225, order.status === 'completed' ? 185 : 29, order.status === 'completed' ? 129 : 72);
  doc.text(statusSlug, rightCardX + 22, y + 26.5);

  y += cardH + 7;

  // 4. Line Items Table
  const colDescW = 120;
  const colQtyW = 20;

  doc.setFillColor(253, 242, 248); // Pink-50
  doc.setDrawColor(244, 114, 182); // Pink-400
  doc.setLineWidth(0.3);
  doc.rect(MARGIN, y, CONTENT_W, 7, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(157, 23, 77); // Pink-800
  doc.text('ITEM & DESIGN SPECIFICATIONS', MARGIN + 4, y + 4.8);
  doc.text('QTY', MARGIN + colDescW + (colQtyW / 2), y + 4.8, { align: 'center' });
  doc.text('AMOUNT', MARGIN + CONTENT_W - 4, y + 4.8, { align: 'right' });

  y += 7;

  const lineItems = extractInvoiceLineItems(order);

  lineItems.forEach((item, index) => {
    if (y > 230) {
      doc.addPage();
      y = 16;
      doc.setFillColor(225, 29, 72);
      doc.rect(0, 0, PAGE_W, 5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(190, 24, 93);
      doc.text(`INVOICE ${invoiceNum} (Continued)`, MARGIN, y);
      y += 8;
    }

    const rowStartY = y;

    // Item Label
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(31, 41, 55);
    doc.text(item.label, MARGIN + 4, y + 4.5);

    // Quantity & Total
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(75, 85, 99);
    doc.text(String(item.quantity || 1), MARGIN + colDescW + (colQtyW / 2), y + 4.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.text(formatMoney(item.total), MARGIN + CONTENT_W - 4, y + 4.5, { align: 'right' });

    let detailY = y + 8;
    if (item.details && item.details.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(107, 114, 128);

      item.details.forEach((det) => {
        const bulletText = `• ${det}`;
        const lines = doc.splitTextToSize(bulletText, colDescW - 8);
        lines.forEach((line) => {
          doc.text(line, MARGIN + 6, detailY);
          detailY += 3.4;
        });
      });
    }

    const rowH = Math.max(7, detailY - rowStartY + 1);
    doc.setDrawColor(243, 244, 246);
    doc.line(MARGIN, rowStartY + rowH, MARGIN + CONTENT_W, rowStartY + rowH);
    y = rowStartY + rowH;
  });

  y += 4;

  // 5. Payment Summary Card
  const summaryBoxH = 46;
  if (y + summaryBoxH > 275) {
    doc.addPage();
    y = 20;
  }

  doc.setFillColor(249, 250, 251);
  doc.setDrawColor(229, 231, 235);
  doc.roundedRect(MARGIN, y, CONTENT_W, summaryBoxH, 2, 2, 'FD');

  const sumLeftX = MARGIN + 6;
  const sumValX = MARGIN + CONTENT_W - 6;

  // Total Row
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(31, 41, 55);
  doc.text('TOTAL CAKE ORDER PRICE', sumLeftX, y + 7);

  doc.setFontSize(13);
  doc.setTextColor(190, 24, 93);
  doc.text(formatMoney(totalAmount), sumValX, y + 7, { align: 'right' });

  doc.setDrawColor(229, 231, 235);
  doc.line(sumLeftX, y + 10.5, sumValX, y + 10.5);

  // Downpayment Row
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(55, 65, 81);
  doc.text('1. Down Payment (50% Reservation Deposit):', sumLeftX, y + 16.5);

  doc.setFont('helvetica', 'bold');
  if (downPaymentPaid) {
    doc.setTextColor(16, 185, 129); // Green
    doc.text(`PAID · -${formatMoney(downPaymentAmount)}`, sumValX, y + 16.5, { align: 'right' });
  } else {
    doc.setTextColor(217, 119, 6); // Amber
    doc.text(`PENDING · ${formatMoney(downPaymentAmount)}`, sumValX, y + 16.5, { align: 'right' });
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(107, 114, 128);
  doc.text(`Method: GCash Demo · Ref: ${downPaymentRef} · Paid: ${formatDateTime(downPaymentDate)}`, sumLeftX + 4, y + 20.5);

  // Remaining Balance Row
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(55, 65, 81);
  doc.text('2. Remaining Balance (50% Final Settlement):', sumLeftX, y + 27.5);

  doc.setFont('helvetica', 'bold');
  if (remainingBalance === 0 || isPaidInFull) {
    doc.setTextColor(16, 185, 129);
    doc.text(`PAID IN FULL · -${formatMoney(totalAmount - downPaymentAmount)}`, sumValX, y + 27.5, { align: 'right' });
  } else {
    doc.setTextColor(225, 29, 72);
    doc.text(`UNPAID · ${formatMoney(remainingBalance)}`, sumValX, y + 27.5, { align: 'right' });
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(107, 114, 128);
  const balNote = isPaidInFull
    ? `Settled via ${order.finalPayment?.method || 'GCash demo'} · Ref: ${finalPaymentRef || 'Full Settlement'}`
    : 'Pay 48h prior to pickup/dispatch to keep schedule; payable via CakeNMake My Orders';
  doc.text(balNote, sumLeftX + 4, y + 31.5);

  doc.setDrawColor(229, 231, 235);
  doc.line(sumLeftX, y + 34.5, sumValX, y + 34.5);

  // Outstanding Balance Due
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(31, 41, 55);
  doc.text('OUTSTANDING BALANCE DUE:', sumLeftX, y + 41);

  doc.setFontSize(10.5);
  if (remainingBalance === 0 || isPaidInFull) {
    doc.setTextColor(16, 185, 129);
    doc.text('PHP 0.00 (Fully Settled)', sumValX, y + 41, { align: 'right' });
  } else {
    doc.setTextColor(225, 29, 72);
    doc.text(formatMoney(remainingBalance), sumValX, y + 41, { align: 'right' });
  }

  y += summaryBoxH + 6;

  // 6. Policy & Customer Notice Box
  const noticeH = 20;
  doc.setFillColor(254, 242, 242); // Rose-50
  doc.setDrawColor(254, 205, 211); // Rose-200
  doc.roundedRect(MARGIN, y, CONTENT_W, noticeH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(159, 18, 57);
  doc.text('IMPORTANT ORDER & LOGISTICS NOTICE:', MARGIN + 4, y + 4.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(136, 19, 55);
  const noticeLines = [
    '• Showing this official electronic invoice receipt at the bakery or during rider pickup is optional.',
    `• Mention your Name (${customerName}) or Order Ref (${orderRef}) at AH Tinaps Bakeshop, Mandaluyong City.`,
    '• Delivery fees (if booked with couriers such as Lalamove or Grab) are settled directly with your courier.',
    '• For real-time design coordination or date adjustments, message the bakeshop directly in CakeNMake Chat.',
  ];
  let noticeLineY = y + 8;
  noticeLines.forEach((nl) => {
    doc.text(nl, MARGIN + 4, noticeLineY);
    noticeLineY += 3.2;
  });

  // 7. Footer
  const footerY = PAGE_H - 10;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(156, 163, 175);
  doc.text(`Generated by CakeNMake Studio System · Verification ID: ${orderId}`, MARGIN, footerY);
  doc.text(`Document Reference: ${invoiceNum} · Page 1 of 1`, PAGE_W - MARGIN, footerY, { align: 'right' });

  return doc;
}

/**
 * Builds an authentic 100% black-and-white POS thermal cash register receipt.
 * Uses pure black on white with standard monospaced Courier font and ASCII receipt formatting.
 */
export function buildBlackWhiteReceiptPdf(order = {}, { role = 'customer' } = {}) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const PAGE_W = 210;
  const MARGIN = 20;
  const CONTENT_W = PAGE_W - (MARGIN * 2);

  const orderId = String(order.id || order._id || 'ORDER');
  const orderRef = `#${orderId.slice(-8).toUpperCase()}`;
  const invoiceNum = `INV-${orderId.slice(-8).toUpperCase()}`;
  const statusSlug = String(order.status || 'confirmed').replace(/_/g, '-').toUpperCase();

  const customerName = order.user?.displayName || order.user?.name || order.customerName || 'Customer';
  const bakeryName = (order.bakeryName || order.platform?.name || 'AH TINAPS BAKESHOP').toUpperCase();
  const designName = order.designName || 'Custom Cake Design';
  const pickupDate = order.pickupDate || order.deliveryDate || null;
  const orderDate = order.createdAt || new Date();

  const totalAmount = Number(order.totalPrice || (order.pricingSnapshot?.totalMinor ? order.pricingSnapshot.totalMinor / 100 : 0));
  const downPaymentAmount = Number(order.downPayment?.amount || Math.round(totalAmount * 0.5));
  const downPaymentPaid = order.downPayment?.isPaid !== false;
  const downPaymentRef = order.downPayment?.paymentReference === 'simulated_checkout'
    ? `DEMO-DP-${downPaymentAmount}-${orderId.slice(-6).toUpperCase()}`
    : (order.downPayment?.paymentReference || 'GCash Demo');

  const isPaidInFull = Boolean(order.finalPayment?.isPaid) || Number(order.remainingBalance) === 0 || order.status === 'completed';
  const remainingBalance = isPaidInFull
    ? 0
    : (order.remainingBalance != null
        ? Number(order.remainingBalance)
        : Math.max(0, totalAmount - downPaymentAmount));
  const finalPaymentRef = order.finalPayment?.paymentReference || (isPaidInFull ? 'Full Payment Settled' : null);

  const fulfillment = order.fulfillment || {};
  const isDelivery = fulfillment.type === 'delivery';

  // Pure black ink
  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);
  doc.setFont('courier', 'bold');

  const boxX = MARGIN + 10;
  const boxW = CONTENT_W - 20;
  let y = 20;

  // Header
  doc.setFontSize(13);
  doc.text(bakeryName, PAGE_W / 2, y, { align: 'center' });
  y += 5;

  doc.setFont('courier', 'normal');
  doc.setFontSize(8.5);
  doc.text('MANDALUYONG CITY, METRO MANILA, PHILIPPINES', PAGE_W / 2, y, { align: 'center' });
  y += 4;
  doc.text('CAKENMAKE 3D BAKERY PLATFORM', PAGE_W / 2, y, { align: 'center' });
  y += 4;
  doc.setFont('courier', 'bold');
  doc.text('*** OFFICIAL CASH REGISTER & ORDER RECEIPT ***', PAGE_W / 2, y, { align: 'center' });
  y += 5;

  const lineDashed = '----------------------------------------------------------';
  const lineDouble = '==========================================================';

  doc.setFont('courier', 'normal');
  doc.setFontSize(8.5);
  doc.text(lineDouble, PAGE_W / 2, y, { align: 'center' });
  y += 5;

  const printPair = (left, right) => {
    doc.text(left, boxX + 4, y);
    doc.text(right, boxX + boxW - 4, y, { align: 'right' });
    y += 4.5;
  };

  printPair(`RECEIPT NO: ${invoiceNum}`, `ORDER REF: ${orderRef}`);
  printPair(`DATE ISSUED: ${formatDate(orderDate)}`, `STATUS: ${statusSlug}`);
  printPair(`CUSTOMER: ${customerName.slice(0, 24)}`, `ROLE: ${role.toUpperCase()} COPY`);
  printPair(`DESIGN: ${designName.slice(0, 24)}`, `TARGET: ${formatDate(pickupDate)}`);
  printPair(`FULFILLMENT: ${isDelivery ? 'COURIER DELIVERY' : 'STORE PICKUP'}`, `DEST: ${isDelivery ? (fulfillment.address || 'DELIVERY').slice(0, 18) : 'AH TINAPS STORE'}`);

  doc.text(lineDashed, PAGE_W / 2, y, { align: 'center' });
  y += 5;

  // Table header
  doc.setFont('courier', 'bold');
  doc.text('ITEM DESCRIPTION', boxX + 4, y);
  doc.text('QTY', boxX + boxW - 40, y, { align: 'center' });
  doc.text('AMOUNT', boxX + boxW - 4, y, { align: 'right' });
  y += 4;

  doc.setFont('courier', 'normal');
  doc.text(lineDashed, PAGE_W / 2, y, { align: 'center' });
  y += 4.5;

  // Items
  const items = extractInvoiceLineItems(order);
  items.forEach((item) => {
    doc.setFont('courier', 'bold');
    doc.text(item.label.slice(0, 32), boxX + 4, y);
    doc.setFont('courier', 'normal');
    doc.text(String(item.quantity || 1), boxX + boxW - 40, y, { align: 'center' });
    doc.text(formatMoney(item.total), boxX + boxW - 4, y, { align: 'right' });
    y += 4;

    if (item.details && item.details.length > 0) {
      item.details.forEach((det) => {
        doc.text(`  * ${det.slice(0, 42)}`, boxX + 4, y);
        y += 3.5;
      });
    }
  });

  doc.text(lineDashed, PAGE_W / 2, y, { align: 'center' });
  y += 5;

  // Totals & Payment
  doc.setFont('courier', 'bold');
  printPair('TOTAL AMOUNT:', formatMoney(totalAmount));
  doc.setFont('courier', 'normal');

  if (downPaymentPaid) {
    printPair('DOWN PAYMENT (50%):', `PAID -${formatMoney(downPaymentAmount)}`);
    doc.text(`  Ref: ${downPaymentRef.slice(0, 36)}`, boxX + 4, y);
    y += 4;
  } else {
    printPair('DOWN PAYMENT (50%):', `PENDING ${formatMoney(downPaymentAmount)}`);
  }

  if (remainingBalance === 0 || isPaidInFull) {
    printPair('REMAINING BALANCE (50%):', `PAID -${formatMoney(totalAmount - downPaymentAmount)}`);
    if (finalPaymentRef) {
      doc.text(`  Ref: ${finalPaymentRef.slice(0, 36)}`, boxX + 4, y);
      y += 4;
    }
  } else {
    printPair('REMAINING BALANCE (50%):', `UNPAID ${formatMoney(remainingBalance)}`);
  }

  doc.text(lineDashed, PAGE_W / 2, y, { align: 'center' });
  y += 5;

  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  if (remainingBalance === 0 || isPaidInFull) {
    printPair('OUTSTANDING BALANCE:', 'PHP 0.00 (SETTLED)');
  } else {
    printPair('OUTSTANDING BALANCE:', formatMoney(remainingBalance));
  }
  doc.setFontSize(8.5);
  doc.setFont('courier', 'normal');

  doc.text(lineDouble, PAGE_W / 2, y, { align: 'center' });
  y += 6;

  // Bottom Notice
  doc.setFontSize(7.5);
  doc.text('PRESENT THIS RECEIPT OR YOUR ORDER REF AT THE BAKERY', PAGE_W / 2, y, { align: 'center' });
  y += 4;
  doc.text('THANK YOU FOR YOUR ORDER WITH AH TINAPS BAKESHOP!', PAGE_W / 2, y, { align: 'center' });
  y += 4;
  doc.text(`GENERATED ON: ${formatDateTime(new Date())}`, PAGE_W / 2, y, { align: 'center' });
  y += 5;
  doc.text(lineDouble, PAGE_W / 2, y, { align: 'center' });

  return doc;
}

/**
 * Downloads the full-color formal Invoice/Receipt PDF with status included in the filename.
 */
export function downloadInvoiceReceiptPdf(order = {}, { role = 'customer', filename, save = true } = {}) {
  const doc = buildInvoiceReceiptPdf(order, { role });
  const orderId = String(order.id || order._id || 'order').slice(-8).toLowerCase();
  const statusSlug = String(order.status || 'confirmed').replace(/_/g, '-').toLowerCase();
  const safeName = filename || `cakenmake-invoice-${orderId}-${statusSlug}-${role}.pdf`;
  if (save && typeof doc.save === 'function') {
    doc.save(safeName);
  }
  return safeName;
}

/**
 * Downloads the authentic black-and-white POS thermal register receipt with status included in the filename.
 */
export function downloadBlackWhiteReceiptPdf(order = {}, { role = 'customer', filename, save = true } = {}) {
  const doc = buildBlackWhiteReceiptPdf(order, { role });
  const orderId = String(order.id || order._id || 'order').slice(-8).toLowerCase();
  const statusSlug = String(order.status || 'confirmed').replace(/_/g, '-').toLowerCase();
  const safeName = filename || `cakenmake-receipt-${orderId}-${statusSlug}-${role}.pdf`;
  if (save && typeof doc.save === 'function') {
    doc.save(safeName);
  }
  return safeName;
}
