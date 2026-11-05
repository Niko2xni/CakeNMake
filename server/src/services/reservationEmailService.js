const { randomUUID } = require('node:crypto');
const { jsPDF } = require('jspdf');
const { createAuthEmailDelivery } = require('./authEmailDelivery');
const User = require('../models/User');
const Platform = require('../models/Platform');
const Reservation = require('../models/Reservation');

const DELIVERY_LEASE_MS = 2 * 60 * 1000;
const RETRY_BASE_MS = 60 * 1000;
const RETRY_MAX_MS = 6 * 60 * 60 * 1000;

function formatPesos(amount) {
  const num = Number(amount || 0);
  return Number.isFinite(num)
    ? num.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '0.00';
}

function formatDate(date) {
  if (!date) return 'Scheduled Date';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return String(date);
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Manila' });
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character]));
}

function safeHeader(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
}

/**
 * Builds an authentic 100% black-and-white POS thermal cash register receipt PDF buffer.
 * Uses monospaced Courier font, ASCII line borders, and pure black-and-white formatting.
 */
function generateBlackWhiteReceiptPdfBuffer(reservation = {}, {
  role = 'customer',
  user = null,
  platform = null,
  status = null,
} = {}) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const PAGE_W = 210;
  const MARGIN = 20;
  const CONTENT_W = PAGE_W - (MARGIN * 2);

  const resId = String(reservation._id || reservation.id || 'ORDER');
  const orderRef = resId.slice(-8).toUpperCase();
  const invoiceNum = `INV-${orderRef}`;
  const statusSlug = String(status || reservation.status || 'confirmed')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'confirmed';
  const effectiveStatus = statusSlug.replace(/-/g, ' ').toUpperCase();

  const customerUser = user || reservation.user || {};
  const customerName = customerUser.displayName || customerUser.name || (customerUser.email ? customerUser.email.split('@')[0] : 'Customer');

  const bakeryPlatform = platform || reservation.platform || {};
  const bakeryName = ((bakeryPlatform.name && bakeryPlatform.name !== 'Mamshie Bakery') ? bakeryPlatform.name : 'AH TINAPS BAKESHOP').toUpperCase();

  const designName = reservation.designName || 'Custom Cake Design';
  const pickupDate = reservation.pickupDate ? formatDate(reservation.pickupDate) : 'Scheduled Date';
  const orderDate = reservation.createdAt ? formatDate(reservation.createdAt) : formatDate(new Date());

  const totalNum = Number(reservation.totalPrice || 0);
  const downPaymentAmount = Number(reservation.downPayment?.amount || Math.ceil(totalNum / 2));
  const downPaymentPaid = reservation.downPayment?.isPaid !== false;
  const rawDownRef = reservation.downPayment?.paymentReference;
  const downPaymentRef = (rawDownRef && rawDownRef !== 'simulated_checkout')
    ? rawDownRef
    : (downPaymentPaid ? `DEMO-DP-${downPaymentAmount}-${orderRef.slice(-6)}` : 'Pending');

  const isPaidInFull = Boolean(reservation.finalPayment?.isPaid)
    || reservation.status === 'completed'
    || statusSlug === 'completed'
    || (totalNum > 0 && totalNum <= downPaymentAmount && downPaymentPaid);
  const balancePaidAmount = Number(reservation.finalPayment?.amount || Math.max(0, totalNum - downPaymentAmount));
  const remainingBalance = isPaidInFull ? 0 : Math.max(0, totalNum - downPaymentAmount);
  const finalPaymentRef = reservation.finalPayment?.paymentReference || (isPaidInFull ? 'Full Payment Settled' : null);

  const fulfillment = reservation.fulfillment || {};
  const isDelivery = fulfillment.type === 'delivery';

  // Pure black ink & monospaced styling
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

  printPair(`RECEIPT NO: ${invoiceNum}`, `ORDER REF: #${orderRef}`);
  printPair(`DATE ISSUED: ${orderDate}`, `STATUS: ${effectiveStatus}`);
  printPair(`CUSTOMER: ${customerName.slice(0, 24)}`, `ROLE: ${role.toUpperCase()} COPY`);
  printPair(`DESIGN: ${designName.slice(0, 24)}`, `TARGET: ${pickupDate}`);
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

  // Extract items from snapshot if present
  const lineItems = Array.isArray(reservation.pricingSnapshot?.lineItems) && reservation.pricingSnapshot.lineItems.length > 0
    ? reservation.pricingSnapshot.lineItems.map((li) => ({
        label: li.label || 'Custom Cake Specification',
        quantity: li.quantity || 1,
        total: Number(li.lineTotalMinor ? li.lineTotalMinor / 100 : 0),
        details: Array.isArray(li.details) ? li.details : [],
      }))
    : [{
        label: `${designName} (3D Custom Cake)`,
        quantity: 1,
        total: totalNum,
        details: [`Scheduled Date: ${pickupDate}`, `Fulfillment: ${isDelivery ? 'Courier Delivery' : 'Bakery Pickup'}`],
      }];

  lineItems.forEach((item) => {
    doc.setFont('courier', 'bold');
    doc.text(item.label.slice(0, 32), boxX + 4, y);
    doc.setFont('courier', 'normal');
    doc.text(String(item.quantity || 1), boxX + boxW - 40, y, { align: 'center' });
    doc.text(`PHP ${formatPesos(item.total)}`, boxX + boxW - 4, y, { align: 'right' });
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
  printPair('TOTAL AMOUNT:', `PHP ${formatPesos(totalNum)}`);
  doc.setFont('courier', 'normal');

  if (downPaymentPaid) {
    printPair('DOWN PAYMENT (50%):', `PAID -PHP ${formatPesos(downPaymentAmount)}`);
    doc.text(`  Ref: ${downPaymentRef.slice(0, 36)}`, boxX + 4, y);
    y += 4;
  } else {
    printPair('DOWN PAYMENT (50%):', `PENDING PHP ${formatPesos(downPaymentAmount)}`);
  }

  if (isPaidInFull || remainingBalance === 0) {
    printPair('REMAINING BALANCE (50%):', `PAID -PHP ${formatPesos(balancePaidAmount)}`);
    if (finalPaymentRef) {
      doc.text(`  Ref: ${finalPaymentRef.slice(0, 36)}`, boxX + 4, y);
      y += 4;
    }
  } else {
    printPair('REMAINING BALANCE (50%):', `UNPAID PHP ${formatPesos(remainingBalance)}`);
  }

  doc.text(lineDashed, PAGE_W / 2, y, { align: 'center' });
  y += 5;

  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  if (isPaidInFull || remainingBalance === 0) {
    printPair('OUTSTANDING BALANCE:', 'PHP 0.00 (SETTLED)');
  } else {
    printPair('OUTSTANDING BALANCE:', `PHP ${formatPesos(remainingBalance)}`);
  }
  doc.setFontSize(8.5);
  doc.setFont('courier', 'normal');

  doc.text(lineDouble, PAGE_W / 2, y, { align: 'center' });
  y += 6;

  // Bottom Notice
  doc.setFontSize(7.5);
  doc.text('PRESENT THIS RECEIPT OR YOUR ORDER REF AT THE BAKERY', PAGE_W / 2, y, { align: 'center' });
  y += 4;
  doc.text(`THANK YOU FOR YOUR ORDER WITH ${bakeryName}!`, PAGE_W / 2, y, { align: 'center' });
  y += 4;
  doc.text(`GENERATED ON: ${formatDate(new Date())}`, PAGE_W / 2, y, { align: 'center' });
  y += 5;
  doc.text(lineDouble, PAGE_W / 2, y, { align: 'center' });

  const filename = `cakenmake-receipt-${orderRef.toLowerCase()}-${statusSlug}-${role}.pdf`;
  const buffer = Buffer.from(doc.output('arraybuffer'));
  return { filename, buffer };
}

function buildEmailContent({
  orderRef = 'CONFIRMED',
  customerName,
  designName,
  bakeryName = 'AH TINAPS BAKESHOP',
  deliveryDate,
  totalPrice,
  downPayment,
  remainingBalance,
  paymentReference,
  isDownPaymentPaid = true,
  status = 'Confirmed',
  receiptFilename,
}) {
  const displayBakeryName = (!bakeryName || bakeryName === 'Mamshie Bakery')
    ? 'AH TINAPS BAKESHOP'
    : bakeryName;
  const subject = `Reservation Confirmation: ${safeHeader(designName)} - CakeNMake`;
  const downPaymentNote = isDownPaymentPaid ? '(Paid)' : '(Pending verification)';
  const balanceNote = '(Pay 48h ahead to keep schedule; later payment may delay schedule)';
  const statusDisplay = isDownPaymentPaid ? 'Confirmed' : (status || 'Pending Down Payment');

  const cleanOrderRef = String(orderRef || 'confirmed').slice(-8).toLowerCase();
  const statusSlug = String(status || 'confirmed').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'confirmed';
  const resolvedReceiptFilename = receiptFilename || `cakenmake-receipt-${cleanOrderRef}-${statusSlug}-customer.pdf`;

  const text = `Hello ${customerName},

Thank you for sending your cake design to ${displayBakeryName}! We have received your reservation request and recorded your order specifications.

Reservation Details:
• Order Reference: #${orderRef}
• Design: "${designName}"
• Bakery: ${displayBakeryName}
• Delivery/Pickup Date: ${deliveryDate}
• Total Estimated Price: ₱${totalPrice}
• ${isDownPaymentPaid ? 'Down Payment (50%):' : 'Required Down Payment:'} ₱${downPayment} ${downPaymentNote}
${paymentReference ? `• Payment Reference: ${paymentReference}\n` : ''}• Remaining Balance: ₱${remainingBalance} ${balanceNote}
• Status: ${statusDisplay}

----------------------------------------------------
🧾 OFFICIAL BLACK & WHITE RECEIPT (Attached)
Receipt No: INV-${orderRef}
Order Reference: #${orderRef}
Cake: "${designName}"
Bakery Store: ${displayBakeryName}
Scheduled Date: ${deliveryDate}
Status: ${statusDisplay}
Total Amount: ₱${totalPrice}
Down Payment: ₱${downPayment} ${downPaymentNote}
Remaining Balance on Pickup: ₱${remainingBalance}
Attachment: ${resolvedReceiptFilename}
(An authentic black & white PDF receipt is attached to this email. Showing this receipt or stating your order reference is completely optional when claiming your cake.)
----------------------------------------------------

Important Note:
Please note that while your reservation is confirmed, cake production will only begin once the whole payment for the cake is done.

${isDownPaymentPaid
    ? 'Your reservation has been confirmed with your 50% down payment. You can chat directly with the bakery staff in your CakeNMake dashboard to discuss custom cake details, settle the remaining balance prior to baking, and coordinate fulfillment.'
    : 'Your reservation has been created in CakeNMake. You can chat directly with the bakery staff in your dashboard to arrange payment, discuss details, and coordinate delivery.'}

Thank you,
The CakeNMake Team`;

  const values = Object.fromEntries(Object.entries({
    subject, orderRef, customerName, designName, bakeryName: displayBakeryName, deliveryDate, totalPrice, downPayment, remainingBalance, paymentReference: paymentReference || '', statusDisplay, downPaymentNote, balanceNote, receiptFilename: resolvedReceiptFilename,
  }).map(([key, value]) => [key, escapeHtml(value)]));

  const statusColor = isDownPaymentPaid ? '#16a34a' : '#ea580c';
  const downPaymentColor = isDownPaymentPaid ? '#16a34a' : '#e11d48';

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${values.subject}</title></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #fdf8f9; color: #1f2937; margin: 0; padding: 24px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #fee2e2;">
    <tr><td style="background: linear-gradient(135deg, #ec4899, #f43f5e, #fb923c); padding: 28px 32px; text-align: center;"><h1 style="color: #ffffff; margin: 0; font-size: 24px;">🎂 CakeNMake</h1><p style="color: #ffffff; margin: 6px 0 0; font-size: 14px;">Reservation Confirmation</p></td></tr>
    <tr><td style="padding: 32px;">
      <p style="font-size: 16px; margin: 0 0 16px; color: #374151;">Hello <strong>${values.customerName}</strong>,</p>
      <p style="font-size: 14px; line-height: 1.6; margin: 0 0 24px; color: #4b5563;">Thank you for sending your cake design to <strong>${values.bakeryName}</strong>! We have received your reservation request and recorded your order specifications.</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #fff1f2; border: 1px solid #ffe4e6; border-radius: 12px; margin-bottom: 24px;"><tr><td style="padding: 20px;">
        <h2 style="font-size: 15px; margin: 0 0 14px; color: #9f1239;">Reservation Summary</h2>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size: 14px; line-height: 1.8;">
          <tr><td style="color: #6b7280; width: 45%;">Order Reference:</td><td style="color: #111827; font-weight: 600; font-family: monospace;">#${values.orderRef}</td></tr>
          <tr><td style="color: #6b7280;">Cake Design:</td><td style="color: #111827; font-weight: 600;">${values.designName}</td></tr>
          <tr><td style="color: #6b7280;">Bakery:</td><td style="color: #111827; font-weight: 600;">${values.bakeryName}</td></tr>
          <tr><td style="color: #6b7280;">Delivery / Pickup:</td><td style="color: #111827; font-weight: 600;">${values.deliveryDate}</td></tr>
          <tr><td style="color: #6b7280;">Total Estimated Price:</td><td style="color: #111827; font-weight: 600;">₱${values.totalPrice}</td></tr>
          <tr><td style="color: #6b7280;">${isDownPaymentPaid ? 'Down Payment (50%):' : 'Required Down Payment:'}</td><td style="color: ${downPaymentColor}; font-weight: 700;">₱${values.downPayment} <span style="font-size: 11px; font-weight: normal; color: ${isDownPaymentPaid ? '#16a34a' : '#6b7280'};">${values.downPaymentNote}</span></td></tr>
          ${values.paymentReference ? `<tr><td style="color: #6b7280;">Payment Reference:</td><td style="color: #4b5563; font-family: monospace; font-size: 12px;">${values.paymentReference}</td></tr>` : ''}
          <tr><td style="color: #6b7280;">Remaining Balance:</td><td style="color: #111827; font-weight: 600;">₱${values.remainingBalance} <span style="font-size: 11px; font-weight: normal; color: #6b7280;">${values.balanceNote}</span></td></tr>
          <tr><td style="color: #6b7280;">Status:</td><td style="color: ${statusColor}; font-weight: 600;">${values.statusDisplay}</td></tr>
        </table>
      </td></tr></table>

      <!-- Authentic Black & White Cash Register Receipt Card -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 2px dashed #000000; border-radius: 6px; margin-bottom: 24px; font-family: 'Courier New', Courier, monospace; color: #000000;">
        <tr><td style="padding: 20px 22px;">
          <div style="text-align: center; border-bottom: 2px dashed #000000; padding-bottom: 10px; margin-bottom: 12px;">
            <div style="font-size: 14px; font-weight: bold; letter-spacing: 1px;">${values.bakeryName}</div>
            <div style="font-size: 10px; margin-top: 2px;">MANDALUYONG CITY, METRO MANILA, PHILIPPINES</div>
            <div style="font-size: 10px; margin-top: 2px;">CAKENMAKE 3D BAKERY PLATFORM</div>
            <div style="font-size: 11px; font-weight: bold; margin-top: 6px;">*** OFFICIAL CASH REGISTER &amp; ORDER RECEIPT ***</div>
          </div>

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family: 'Courier New', Courier, monospace; font-size: 11px; line-height: 1.6; margin-bottom: 8px;">
            <tr><td style="color: #000000; width: 45%;">RECEIPT NO:</td><td style="text-align: right; font-weight: bold; color: #000000;">INV-${values.orderRef}</td></tr>
            <tr><td style="color: #000000;">ORDER REF:</td><td style="text-align: right; font-weight: bold; color: #000000;">#${values.orderRef}</td></tr>
            <tr><td style="color: #000000;">DATE ISSUED:</td><td style="text-align: right; color: #000000;">${values.deliveryDate}</td></tr>
            <tr><td style="color: #000000;">CUSTOMER:</td><td style="text-align: right; color: #000000;">${values.customerName}</td></tr>
            <tr><td style="color: #000000;">CAKE DESIGN:</td><td style="text-align: right; font-weight: bold; color: #000000;">${values.designName}</td></tr>
            <tr><td style="color: #000000;">ORDER STATUS:</td><td style="text-align: right; font-weight: bold; color: #000000;">${values.statusDisplay}</td></tr>
          </table>

          <div style="border-top: 1px dashed #000000; margin: 8px 0 10px;"></div>

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family: 'Courier New', Courier, monospace; font-size: 11px; line-height: 1.8;">
            <tr><td style="color: #000000;">TOTAL ESTIMATED PRICE:</td><td style="text-align: right; font-weight: bold; color: #000000;">PHP ${values.totalPrice}</td></tr>
            <tr><td style="color: #000000;">DOWN PAYMENT (50%):</td><td style="text-align: right; font-weight: bold; color: #000000;">PHP ${values.downPayment} ${values.downPaymentNote}</td></tr>
            ${values.paymentReference ? `<tr><td style="color: #444444; font-size: 10px; padding-left: 10px;">Payment Ref:</td><td style="text-align: right; font-size: 10px; color: #444444;">${values.paymentReference}</td></tr>` : ''}
            <tr><td style="color: #000000;">REMAINING BALANCE:</td><td style="text-align: right; font-weight: bold; color: #000000;">PHP ${values.remainingBalance}</td></tr>
          </table>

          <div style="border-top: 2px dashed #000000; margin: 12px 0 10px;"></div>

          <div style="background-color: #000000; color: #ffffff; padding: 10px 12px; text-align: center; border-radius: 4px; font-size: 11px; font-weight: bold; letter-spacing: 0.5px;">
            📎 DOWNLOADABLE BLACK &amp; WHITE PDF RECEIPT ATTACHED
          </div>
          <p style="font-size: 10px; color: #555555; margin: 8px 0 0; text-align: center; line-height: 1.4;">
            File: <code>${values.receiptFilename}</code> &bull; Showing this receipt is completely optional when claiming your cake.
          </p>
        </td></tr>
      </table>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #fffbeb; border: 1px solid #fef3c7; border-left: 4px solid #f59e0b; border-radius: 8px; margin-bottom: 24px;">
        <tr><td style="padding: 14px 16px;">
          <p style="margin: 0 0 4px; font-size: 13px; font-weight: 700; color: #92400e;">
            ⚠️ Important Production Policy
          </p>
          <p style="margin: 0; font-size: 13px; line-height: 1.5; color: #78350f;">
            While your reservation is confirmed, please note that <strong>cake production will only begin once the whole payment for your cake is done</strong>.
          </p>
        </td></tr>
      </table>
      <div style="background-color: #f9fafb; border-radius: 12px; padding: 18px 20px; margin-bottom: 24px; border: 1px solid #f3f4f6;">
        <h3 style="font-size: 13px; color: #374151; margin: 0 0 8px;">Next Steps</h3>
        <p style="font-size: 13px; color: #6b7280; line-height: 1.5; margin: 0;">
          ${isDownPaymentPaid
    ? 'The bakery staff will review your 3D cake design specifications. Remember that cake production will begin once full payment is completed. You can message the bakery directly through your <strong>CakeNMake Chats</strong> to coordinate remaining balance details and finalize fulfillment arrangements.'
    : 'The bakery staff will review your 3D cake design specifications. You can message the bakery directly through your <strong>CakeNMake Chats</strong> to coordinate down payment options and finalize delivery arrangements.'}
        </p>
      </div>
      <p style="font-size: 13px; color: #9ca3af; line-height: 1.5; margin: 0;">If you have any questions, please reach out directly through the CakeNMake chat.</p>
    </td></tr>
    <tr><td style="background-color: #f9fafb; padding: 20px 32px; text-align: center; border-top: 1px solid #f3f4f6; font-size: 12px; color: #9ca3af;"><p style="margin: 0;">CakeNMake &bull; Your 3D Custom Cake Design Platform</p></td></tr>
  </table>
</body>
</html>`.trim();
  return { subject, text, html };
}

function buildBalancePaidEmailContent({
  orderRef = 'CONFIRMED',
  customerName,
  designName,
  bakeryName = 'AH TINAPS BAKESHOP',
  deliveryDate,
  totalPrice,
  amountPaid,
  paymentReference,
  status = 'In Production',
  receiptFilename,
}) {
  const displayBakeryName = (!bakeryName || bakeryName === 'Mamshie Bakery')
    ? 'AH TINAPS BAKESHOP'
    : bakeryName;
  const subject = `Balance Payment Received: ${safeHeader(designName)} (In Production) - CakeNMake`;

  const cleanOrderRef = String(orderRef || 'confirmed').slice(-8).toLowerCase();
  const statusSlug = String(status || 'in-production').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'in-production';
  const resolvedReceiptFilename = receiptFilename || `cakenmake-receipt-${cleanOrderRef}-${statusSlug}-customer.pdf`;

  const text = `Hello ${customerName},

Great news! We have received your remaining balance payment of ₱${amountPaid} for your cake design "${designName}".

Payment & Order Details:
• Order Reference: #${orderRef}
• Design: "${designName}"
• Bakery: ${displayBakeryName}
• Delivery/Pickup Date: ${deliveryDate}
• Payment Reference: ${paymentReference || 'N/A'}
• Balance Paid: ₱${amountPaid}
• Total Price: ₱${totalPrice} (Fully Paid)
• Order Status: ${status}

Production Update:
Your cake is now officially IN PRODUCTION! Our bakers at ${displayBakeryName} have commenced preparation for your order. We will keep you posted as your cake is baked, decorated, and prepared for pickup.

----------------------------------------------------
🧾 OFFICIAL BLACK & WHITE RECEIPT (Attached)
Receipt No: INV-${orderRef}
Order Reference: #${orderRef}
Cake: "${designName}"
Bakery Store: ${displayBakeryName}
Scheduled Date: ${deliveryDate}
Total Paid: ₱${totalPrice} (Fully Paid)
Status: ${status}
Attachment: ${resolvedReceiptFilename}
(An authentic black & white PDF receipt is attached to this email. Showing this receipt or stating your order reference is completely optional when claiming your cake.)
----------------------------------------------------

Thank you for choosing CakeNMake!

Warm regards,
The CakeNMake Team & ${displayBakeryName}`;

  const values = Object.fromEntries(Object.entries({
    subject, orderRef, customerName, designName, bakeryName: displayBakeryName, deliveryDate, totalPrice, amountPaid, paymentReference: paymentReference || 'N/A', status, receiptFilename: resolvedReceiptFilename,
  }).map(([key, value]) => [key, escapeHtml(value)]));

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${values.subject}</title></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #fdf8f9; color: #1f2937; margin: 0; padding: 24px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #fee2e2;">
    <tr><td style="background: linear-gradient(135deg, #10b981, #059669, #0d9488); padding: 28px 32px; text-align: center;"><h1 style="color: #ffffff; margin: 0; font-size: 24px;">🎂 CakeNMake</h1><p style="color: #ffffff; margin: 6px 0 0; font-size: 14px;">Balance Paid &bull; Order In Production!</p></td></tr>
    <tr><td style="padding: 32px;">
      <p style="font-size: 16px; margin: 0 0 16px; color: #374151;">Hello <strong>${values.customerName}</strong>,</p>
      <p style="font-size: 14px; line-height: 1.6; margin: 0 0 24px; color: #4b5563;">Great news! We have received your remaining balance payment of <strong style="color: #059669;">₱${values.amountPaid}</strong> for <strong>"${values.designName}"</strong>. Your order is now fully settled and officially in production!</p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; margin-bottom: 24px;"><tr><td style="padding: 20px;">
        <h2 style="font-size: 15px; margin: 0 0 14px; color: #065f46;">Payment Receipt & Status</h2>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size: 14px; line-height: 1.8;">
          <tr><td style="color: #6b7280; width: 45%;">Order Reference:</td><td style="color: #111827; font-weight: 600; font-family: monospace;">#${values.orderRef}</td></tr>
          <tr><td style="color: #6b7280;">Cake Design:</td><td style="color: #111827; font-weight: 600;">${values.designName}</td></tr>
          <tr><td style="color: #6b7280;">Bakery:</td><td style="color: #111827; font-weight: 600;">${values.bakeryName}</td></tr>
          <tr><td style="color: #6b7280;">Pickup / Delivery:</td><td style="color: #111827; font-weight: 600;">${values.deliveryDate}</td></tr>
          <tr><td style="color: #6b7280;">Balance Paid Now:</td><td style="color: #059669; font-weight: 700;">₱${values.amountPaid}</td></tr>
          <tr><td style="color: #6b7280;">Payment Reference:</td><td style="color: #4b5563; font-family: monospace; font-size: 12px;">${values.paymentReference}</td></tr>
          <tr><td style="color: #6b7280;">Total Price:</td><td style="color: #111827; font-weight: 600;">₱${values.totalPrice} <span style="color: #059669; font-size: 12px; font-weight: bold;">(100% Paid)</span></td></tr>
          <tr><td style="color: #6b7280;">Current Status:</td><td style="color: #059669; font-weight: 700;">${values.status}</td></tr>
        </table>
      </td></tr></table>

      <!-- Authentic Black & White Cash Register Receipt Card -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 2px dashed #000000; border-radius: 6px; margin-bottom: 24px; font-family: 'Courier New', Courier, monospace; color: #000000;">
        <tr><td style="padding: 20px 22px;">
          <div style="text-align: center; border-bottom: 2px dashed #000000; padding-bottom: 10px; margin-bottom: 12px;">
            <div style="font-size: 14px; font-weight: bold; letter-spacing: 1px;">${values.bakeryName}</div>
            <div style="font-size: 10px; margin-top: 2px;">MANDALUYONG CITY, METRO MANILA, PHILIPPINES</div>
            <div style="font-size: 10px; margin-top: 2px;">CAKENMAKE 3D BAKERY PLATFORM</div>
            <div style="font-size: 11px; font-weight: bold; margin-top: 6px;">*** OFFICIAL CASH REGISTER &amp; ORDER RECEIPT ***</div>
          </div>

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family: 'Courier New', Courier, monospace; font-size: 11px; line-height: 1.6; margin-bottom: 8px;">
            <tr><td style="color: #000000; width: 45%;">RECEIPT NO:</td><td style="text-align: right; font-weight: bold; color: #000000;">INV-${values.orderRef}</td></tr>
            <tr><td style="color: #000000;">ORDER REF:</td><td style="text-align: right; font-weight: bold; color: #000000;">#${values.orderRef}</td></tr>
            <tr><td style="color: #000000;">DATE ISSUED:</td><td style="text-align: right; color: #000000;">${values.deliveryDate}</td></tr>
            <tr><td style="color: #000000;">CUSTOMER:</td><td style="text-align: right; color: #000000;">${values.customerName}</td></tr>
            <tr><td style="color: #000000;">CAKE DESIGN:</td><td style="text-align: right; font-weight: bold; color: #000000;">${values.designName}</td></tr>
            <tr><td style="color: #000000;">ORDER STATUS:</td><td style="text-align: right; font-weight: bold; color: #000000;">${values.status}</td></tr>
          </table>

          <div style="border-top: 1px dashed #000000; margin: 8px 0 10px;"></div>

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family: 'Courier New', Courier, monospace; font-size: 11px; line-height: 1.8;">
            <tr><td style="color: #000000;">TOTAL AMOUNT:</td><td style="text-align: right; font-weight: bold; color: #000000;">PHP ${values.totalPrice} (Fully Paid)</td></tr>
            <tr><td style="color: #000000;">FINAL PAYMENT SETTLED:</td><td style="text-align: right; font-weight: bold; color: #000000;">PHP ${values.amountPaid}</td></tr>
            <tr><td style="color: #444444; font-size: 10px; padding-left: 10px;">Payment Ref:</td><td style="text-align: right; font-size: 10px; color: #444444;">${values.paymentReference}</td></tr>
            <tr><td style="color: #000000;">OUTSTANDING BALANCE:</td><td style="text-align: right; font-weight: bold; color: #000000;">PHP 0.00 (SETTLED)</td></tr>
          </table>

          <div style="border-top: 2px dashed #000000; margin: 12px 0 10px;"></div>

          <div style="background-color: #000000; color: #ffffff; padding: 10px 12px; text-align: center; border-radius: 4px; font-size: 11px; font-weight: bold; letter-spacing: 0.5px;">
            📎 DOWNLOADABLE BLACK &amp; WHITE PDF RECEIPT ATTACHED
          </div>
          <p style="font-size: 10px; color: #555555; margin: 8px 0 0; text-align: center; line-height: 1.4;">
            File: <code>${values.receiptFilename}</code> &bull; Showing this receipt is completely optional when claiming your cake.
          </p>
        </td></tr>
      </table>

      <div style="background-color: #f9fafb; border-radius: 12px; padding: 18px 20px; margin-bottom: 24px; border: 1px solid #f3f4f6;">
        <h3 style="font-size: 13px; color: #374151; margin: 0 0 8px;">What's next?</h3>
        <p style="font-size: 13px; color: #6b7280; line-height: 1.5; margin: 0;">
          Our baking team is now preparing and decorating your cake according to your 3D specifications. You can message the bakery staff directly anytime through your <strong>CakeNMake Chats</strong>.
        </p>
      </div>
      <p style="font-size: 13px; color: #9ca3af; line-height: 1.5; margin: 0;">If you have any questions, feel free to chat with us directly via the app.</p>
    </td></tr>
    <tr><td style="background-color: #f9fafb; padding: 20px 32px; text-align: center; border-top: 1px solid #f3f4f6; font-size: 12px; color: #9ca3af;"><p style="margin: 0;">CakeNMake &bull; Your 3D Custom Cake Design Platform</p></td></tr>
  </table>
</body>
</html>`.trim();
  return { subject, text, html };
}

function buildOrderCompletedEmailContent({
  orderRef = 'COMPLETED',
  customerName,
  designName,
  bakeryName = 'AH TINAPS BAKESHOP',
  deliveryDate,
  totalPrice,
  fulfillmentType = 'pickup',
  receiptFilename,
}) {
  const displayBakeryName = (!bakeryName || bakeryName === 'Mamshie Bakery')
    ? 'AH TINAPS BAKESHOP'
    : bakeryName;
  const subject = `Order Completed: ${safeHeader(designName)} - CakeNMake`;
  const fulfillmentLabel = fulfillmentType === 'delivery' ? 'Delivered' : 'Claimed / Picked Up';

  const cleanOrderRef = String(orderRef || 'completed').slice(-8).toLowerCase();
  const statusSlug = 'completed';
  const resolvedReceiptFilename = receiptFilename || `cakenmake-receipt-${cleanOrderRef}-${statusSlug}-customer.pdf`;

  const text = `Hello ${customerName},

Wonderful news! Your custom cake order for "${designName}" has been successfully completed by ${displayBakeryName}!

Order Summary:
• Order Reference: #${orderRef}
• Cake Design: "${designName}"
• Bakery Store: ${displayBakeryName}
• Scheduled Date: ${deliveryDate}
• Total Amount: ₱${totalPrice} (Fully Paid)
• Status: Completed (${fulfillmentLabel})

----------------------------------------------------
🧾 OFFICIAL BLACK & WHITE RECEIPT (Attached)
Receipt No: INV-${orderRef}
Order Reference: #${orderRef}
Cake: "${designName}"
Bakery Store: ${displayBakeryName}
Completion Date: ${deliveryDate}
Total Paid: ₱${totalPrice} (Fully Paid)
Status: Completed (${fulfillmentLabel})
Attachment: ${resolvedReceiptFilename}
(An authentic black & white PDF receipt is attached to this email for your personal tax and purchase records.)
----------------------------------------------------

Thank you so much for choosing ${displayBakeryName} and CakeNMake to be part of your celebration!

Your official payment receipts and order history remain permanently saved in your CakeNMake account under My Orders.

We hope you and your guests enjoy your cake! Whenever you have another celebration coming up, we look forward to baking for you again.

Warm regards,
The CakeNMake Team & ${displayBakeryName}`.trim();

  const values = Object.fromEntries(Object.entries({
    subject, orderRef, customerName, designName, bakeryName: displayBakeryName, deliveryDate, totalPrice, fulfillmentLabel, receiptFilename: resolvedReceiptFilename,
  }).map(([key, value]) => [key, escapeHtml(value)]));

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${values.subject}</title></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #fdf8f9; color: #1f2937; margin: 0; padding: 24px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #d1fae5; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
    <tr><td style="background: linear-gradient(135deg, #059669, #10b981, #34d399); padding: 32px; text-align: center;"><h1 style="color: #ffffff; margin: 0; font-size: 24px;">🎂 CakeNMake</h1><p style="color: #ffffff; margin: 6px 0 0; font-size: 15px; font-weight: 500;">Your Cake Order is Completed!</p></td></tr>
    <tr><td style="padding: 32px;">
      <p style="font-size: 16px; margin: 0 0 16px; color: #374151;">Hello <strong>${values.customerName}</strong>,</p>
      <p style="font-size: 14px; line-height: 1.6; margin: 0 0 24px; color: #4b5563;">Wonderful news! Your custom cake order for <strong>"${values.designName}"</strong> has been completed by <strong>${values.bakeryName}</strong>. We hope it brings sweetness and joy to your special celebration!</p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; margin-bottom: 24px;"><tr><td style="padding: 20px;">
        <h2 style="font-size: 15px; margin: 0 0 14px; color: #166534;">Order Summary</h2>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size: 14px; line-height: 1.8;">
          <tr><td style="color: #6b7280; width: 45%;">Order Reference:</td><td style="color: #111827; font-weight: 600; font-family: monospace;">#${values.orderRef}</td></tr>
          <tr><td style="color: #6b7280;">Cake Design:</td><td style="color: #111827; font-weight: 600;">${values.designName}</td></tr>
          <tr><td style="color: #6b7280;">Bakery:</td><td style="color: #111827; font-weight: 600;">${values.bakeryName}</td></tr>
          <tr><td style="color: #6b7280;">Completion Date:</td><td style="color: #111827; font-weight: 600;">${values.deliveryDate}</td></tr>
          <tr><td style="color: #6b7280;">Total Paid:</td><td style="color: #059669; font-weight: 700;">₱${values.totalPrice} <span style="font-size: 12px; font-weight: bold;">(100% Paid)</span></td></tr>
          <tr><td style="color: #6b7280;">Status:</td><td style="color: #059669; font-weight: 700;">Completed (${values.fulfillmentLabel})</td></tr>
        </table>
      </td></tr></table>

      <!-- Authentic Black & White Cash Register Receipt Card -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 2px dashed #000000; border-radius: 6px; margin-bottom: 24px; font-family: 'Courier New', Courier, monospace; color: #000000;">
        <tr><td style="padding: 20px 22px;">
          <div style="text-align: center; border-bottom: 2px dashed #000000; padding-bottom: 10px; margin-bottom: 12px;">
            <div style="font-size: 14px; font-weight: bold; letter-spacing: 1px;">${values.bakeryName}</div>
            <div style="font-size: 10px; margin-top: 2px;">MANDALUYONG CITY, METRO MANILA, PHILIPPINES</div>
            <div style="font-size: 10px; margin-top: 2px;">CAKENMAKE 3D BAKERY PLATFORM</div>
            <div style="font-size: 11px; font-weight: bold; margin-top: 6px;">*** OFFICIAL CASH REGISTER &amp; ORDER RECEIPT ***</div>
          </div>

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family: 'Courier New', Courier, monospace; font-size: 11px; line-height: 1.6; margin-bottom: 8px;">
            <tr><td style="color: #000000; width: 45%;">RECEIPT NO:</td><td style="text-align: right; font-weight: bold; color: #000000;">INV-${values.orderRef}</td></tr>
            <tr><td style="color: #000000;">ORDER REF:</td><td style="text-align: right; font-weight: bold; color: #000000;">#${values.orderRef}</td></tr>
            <tr><td style="color: #000000;">DATE ISSUED:</td><td style="text-align: right; color: #000000;">${values.deliveryDate}</td></tr>
            <tr><td style="color: #000000;">CUSTOMER:</td><td style="text-align: right; color: #000000;">${values.customerName}</td></tr>
            <tr><td style="color: #000000;">CAKE DESIGN:</td><td style="text-align: right; font-weight: bold; color: #000000;">${values.designName}</td></tr>
            <tr><td style="color: #000000;">ORDER STATUS:</td><td style="text-align: right; font-weight: bold; color: #000000;">Completed (${values.fulfillmentLabel})</td></tr>
          </table>

          <div style="border-top: 1px dashed #000000; margin: 8px 0 10px;"></div>

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family: 'Courier New', Courier, monospace; font-size: 11px; line-height: 1.8;">
            <tr><td style="color: #000000;">TOTAL AMOUNT PAID:</td><td style="text-align: right; font-weight: bold; color: #000000;">PHP ${values.totalPrice} (Fully Paid)</td></tr>
            <tr><td style="color: #000000;">FULFILLMENT:</td><td style="text-align: right; font-weight: bold; color: #000000;">${values.fulfillmentLabel}</td></tr>
            <tr><td style="color: #000000;">OUTSTANDING BALANCE:</td><td style="text-align: right; font-weight: bold; color: #000000;">PHP 0.00 (SETTLED)</td></tr>
          </table>

          <div style="border-top: 2px dashed #000000; margin: 12px 0 10px;"></div>

          <div style="background-color: #000000; color: #ffffff; padding: 10px 12px; text-align: center; border-radius: 4px; font-size: 11px; font-weight: bold; letter-spacing: 0.5px;">
            📎 DOWNLOADABLE BLACK &amp; WHITE PDF RECEIPT ATTACHED
          </div>
          <p style="font-size: 10px; color: #555555; margin: 8px 0 0; text-align: center; line-height: 1.4;">
            File: <code>${values.receiptFilename}</code> &bull; Attached for your permanent order and payment records.
          </p>
        </td></tr>
      </table>

      <div style="background-color: #f9fafb; border-radius: 12px; padding: 18px 20px; margin-bottom: 24px; border: 1px solid #f3f4f6;">
        <h3 style="font-size: 13px; color: #374151; margin: 0 0 8px;">Order history & receipts</h3>
        <p style="font-size: 13px; color: #6b7280; line-height: 1.5; margin: 0;">
          Your official payment receipts and order history remain permanently saved in your CakeNMake account under <strong>My Orders</strong> for your personal records.
        </p>
      </div>

      <p style="font-size: 14px; color: #4b5563; line-height: 1.6; margin: 0 0 8px;">
        Thank you for trusting <strong>${values.bakeryName}</strong> and <strong>CakeNMake</strong>! Whenever you have another celebration coming up, we look forward to bringing your next cake vision to life.
      </p>
    </td></tr>
    <tr><td style="background-color: #f9fafb; padding: 20px 32px; text-align: center; border-top: 1px solid #f3f4f6; font-size: 12px; color: #9ca3af;"><p style="margin: 0;">CakeNMake &bull; Your 3D Custom Cake Design Platform</p></td></tr>
  </table>
</body>
</html>`.trim();
  return { subject, text, html };
}

function retryDelay(attempts) {
  return Math.min(RETRY_BASE_MS * (2 ** Math.max(0, attempts - 1)), RETRY_MAX_MS);
}

function createReservationEmailService({
  mailDelivery = createAuthEmailDelivery(),
  userModel = User,
  platformModel = Platform,
  reservationModel = Reservation,
  clock = () => new Date(),
  createToken = randomUUID,
} = {}) {
  async function sendReservationConfirmationEmail(reservation) {
    if (!reservation) return { sent: false, reason: 'NO_RESERVATION' };
    let user = reservation.user;
    try {
      if (!user || typeof user !== 'object' || !user.email) user = user ? await userModel.findById(user._id || user).lean() : null;
    } catch {
      return { sent: false, error: 'Customer account lookup failed.' };
    }
    if (!user?.email) return { sent: false, reason: 'NO_EMAIL', error: 'Customer account has no email address.' };

    let platform = reservation.platform;
    try {
      if (!platform || typeof platform !== 'object' || !platform.name) platform = platform ? await platformModel.findById(platform._id || platform).lean() : null;
    } catch {
      return { sent: false, error: 'Bakery lookup failed.' };
    }
    const resolvedBakeryName = (platform?.name && platform.name !== 'Mamshie Bakery')
      ? platform.name
      : 'AH TINAPS BAKESHOP';

    const totalNum = Number(reservation.totalPrice || 0);
    const downNum = Number(reservation.downPayment?.amount || Math.ceil(totalNum / 2));
    const isPaid = reservation.downPayment?.isPaid !== false;
    const resId = reservation._id ? String(reservation._id) : '';
    const orderRef = resId ? resId.slice(-8).toUpperCase() : 'CONFIRMED';
    const rawDownRef = reservation.downPayment?.paymentReference;
    const paymentReference = (rawDownRef && rawDownRef !== 'simulated_checkout')
      ? rawDownRef
      : (isPaid && resId ? `DEMO-DP-${downNum}-${resId.slice(-6).toUpperCase()}` : null);
    const statusText = isPaid ? 'Confirmed' : (reservation.status === 'confirmed' ? 'Confirmed' : 'Pending Down Payment');

    const receipt = generateBlackWhiteReceiptPdfBuffer(reservation, {
      role: 'customer',
      user,
      platform: { name: resolvedBakeryName },
      status: statusText,
    });

    const message = buildEmailContent({
      orderRef,
      customerName: user.displayName || user.email.split('@')[0] || 'Valued Customer',
      designName: reservation.designName || 'Custom Cake',
      bakeryName: resolvedBakeryName,
      deliveryDate: formatDate(reservation.pickupDate),
      totalPrice: formatPesos(totalNum),
      downPayment: formatPesos(downNum),
      remainingBalance: formatPesos(Math.max(0, totalNum - downNum)),
      paymentReference,
      isDownPaymentPaid: isPaid,
      status: statusText,
      receiptFilename: receipt.filename,
    });

    if (!mailDelivery.configured) return { sent: false, reason: 'NOT_CONFIGURED', error: 'Email delivery is not configured.' };
    try {
      return {
        sent: true,
        result: await mailDelivery.send({
          to: user.email,
          ...message,
          attachments: [
            {
              filename: receipt.filename,
              content: receipt.buffer,
              contentType: 'application/pdf',
            },
          ],
        }),
      };
    } catch (error) {
      return { sent: false, error: error.message || 'Email provider rejected delivery.' };
    }
  }

  async function sendBalancePaymentEmail(reservation) {
    if (!reservation) return { sent: false, reason: 'NO_RESERVATION' };
    let user = reservation.user;
    try {
      if (!user || typeof user !== 'object' || !user.email) user = user ? await userModel.findById(user._id || user).lean() : null;
    } catch {
      return { sent: false, error: 'Customer account lookup failed.' };
    }
    if (!user?.email) return { sent: false, reason: 'NO_EMAIL', error: 'Customer account has no email address.' };

    let platform = reservation.platform;
    try {
      if (!platform || typeof platform !== 'object' || !platform.name) platform = platform ? await platformModel.findById(platform._id || platform).lean() : null;
    } catch {
      return { sent: false, error: 'Bakery lookup failed.' };
    }
    const resolvedBakeryName = (platform?.name && platform.name !== 'Mamshie Bakery')
      ? platform.name
      : 'AH TINAPS BAKESHOP';

    const totalNum = Number(reservation.totalPrice || 0);
    const balancePaidNum = Number(reservation.finalPayment?.amount || (totalNum - Number(reservation.downPayment?.amount || 0)));
    const resId = reservation._id ? String(reservation._id) : '';
    const orderRef = resId ? resId.slice(-8).toUpperCase() : 'CONFIRMED';
    const statusText = 'In Production';

    const receipt = generateBlackWhiteReceiptPdfBuffer(reservation, {
      role: 'customer',
      user,
      platform: { name: resolvedBakeryName },
      status: statusText,
    });

    const message = buildBalancePaidEmailContent({
      orderRef,
      customerName: user.displayName || user.email.split('@')[0] || 'Valued Customer',
      designName: reservation.designName || 'Custom Cake',
      bakeryName: resolvedBakeryName,
      deliveryDate: formatDate(reservation.pickupDate),
      totalPrice: formatPesos(totalNum),
      amountPaid: formatPesos(balancePaidNum),
      paymentReference: reservation.finalPayment?.paymentReference || 'N/A',
      status: statusText,
      receiptFilename: receipt.filename,
    });

    if (!mailDelivery.configured) return { sent: false, reason: 'NOT_CONFIGURED', error: 'Email delivery is not configured.' };
    try {
      return {
        sent: true,
        result: await mailDelivery.send({
          to: user.email,
          ...message,
          attachments: [
            {
              filename: receipt.filename,
              content: receipt.buffer,
              contentType: 'application/pdf',
            },
          ],
        }),
      };
    } catch (error) {
      return { sent: false, error: error.message || 'Email provider rejected delivery.' };
    }
  }

  async function sendOrderCompletedEmail(reservation) {
    if (!reservation) return { sent: false, reason: 'NO_RESERVATION' };
    let user = reservation.user;
    try {
      if (!user || typeof user !== 'object' || !user.email) user = user ? await userModel.findById(user._id || user).lean() : null;
    } catch {
      return { sent: false, error: 'Customer account lookup failed.' };
    }
    if (!user?.email) return { sent: false, reason: 'NO_EMAIL', error: 'Customer account has no email address.' };

    let platform = reservation.platform;
    try {
      if (!platform || typeof platform !== 'object' || !platform.name) platform = platform ? await platformModel.findById(platform._id || platform).lean() : null;
    } catch {
      return { sent: false, error: 'Bakery lookup failed.' };
    }
    const resolvedBakeryName = (platform?.name && platform.name !== 'Mamshie Bakery')
      ? platform.name
      : 'AH TINAPS BAKESHOP';

    const totalNum = Number(reservation.totalPrice || 0);
    const resId = reservation._id ? String(reservation._id) : '';
    const orderRef = resId ? resId.slice(-8).toUpperCase() : 'COMPLETED';
    const statusText = 'Completed';

    const receipt = generateBlackWhiteReceiptPdfBuffer(reservation, {
      role: 'customer',
      user,
      platform: { name: resolvedBakeryName },
      status: statusText,
    });

    const message = buildOrderCompletedEmailContent({
      orderRef,
      customerName: user.displayName || user.email.split('@')[0] || 'Valued Customer',
      designName: reservation.designName || 'Custom Cake',
      bakeryName: resolvedBakeryName,
      deliveryDate: formatDate(reservation.pickupDate),
      totalPrice: formatPesos(totalNum),
      fulfillmentType: reservation.fulfillment?.type || 'pickup',
      receiptFilename: receipt.filename,
    });

    if (!mailDelivery.configured) return { sent: false, reason: 'NOT_CONFIGURED', error: 'Email delivery is not configured.' };
    try {
      return {
        sent: true,
        result: await mailDelivery.send({
          to: user.email,
          ...message,
          attachments: [
            {
              filename: receipt.filename,
              content: receipt.buffer,
              contentType: 'application/pdf',
            },
          ],
        }),
      };
    } catch (error) {
      return { sent: false, error: error.message || 'Email provider rejected delivery.' };
    }
  }

  async function processReservationConfirmationEmail(reservation) {
    if (!reservation?._id) return { sent: false, reason: 'NO_RESERVATION_ID' };
    const now = clock();
    const token = createToken();
    const lockExpiresAt = new Date(now.getTime() + DELIVERY_LEASE_MS);
    let claimed;
    try {
      claimed = await reservationModel.findOneAndUpdate({
        _id: reservation._id,
        $or: [
          { 'confirmationEmail.status': 'pending', 'confirmationEmail.nextAttemptAt': { $lte: now } },
          { 'confirmationEmail.status': 'failed', 'confirmationEmail.nextAttemptAt': { $lte: now } },
          { 'confirmationEmail.status': 'sending', 'confirmationEmail.lockExpiresAt': { $lte: now } },
        ],
      }, {
        $set: {
          'confirmationEmail.status': 'sending',
          'confirmationEmail.lockToken': token,
          'confirmationEmail.lockExpiresAt': lockExpiresAt,
          'confirmationEmail.lastError': null,
        },
        $inc: { 'confirmationEmail.attempts': 1 },
      }, { new: true });
    } catch (error) {
      console.error('[ReservationEmail] Could not claim confirmation delivery:', error.message);
      return { sent: false, error: 'Could not claim confirmation delivery.' };
    }
    if (!claimed) return { sent: false, reason: 'NOT_DUE_OR_ALREADY_SENT' };

    const delivery = await sendReservationConfirmationEmail(claimed);
    const filter = { _id: claimed._id, 'confirmationEmail.status': 'sending', 'confirmationEmail.lockToken': token };
    if (delivery.sent) {
      await reservationModel.updateOne(filter, { $set: {
        'confirmationEmail.status': 'sent', 'confirmationEmail.sentAt': clock(),
        'confirmationEmail.lockToken': null, 'confirmationEmail.lockExpiresAt': null, 'confirmationEmail.lastError': null,
      } }).catch((error) => console.error('[ReservationEmail] Could not record delivered confirmation:', error.message));
      return delivery;
    }

    const attempts = Number(claimed.confirmationEmail?.attempts || 1);
    const errorMessage = String(delivery.error || delivery.reason || 'Email delivery failed.').slice(0, 500);
    await reservationModel.updateOne(filter, { $set: {
      'confirmationEmail.status': 'failed',
      'confirmationEmail.nextAttemptAt': new Date(clock().getTime() + retryDelay(attempts)),
      'confirmationEmail.lockToken': null, 'confirmationEmail.lockExpiresAt': null, 'confirmationEmail.lastError': errorMessage,
    } }).catch((error) => console.error('[ReservationEmail] Could not record deferred confirmation:', error.message));
    console.error(`[ReservationEmail] Confirmation delivery deferred for reservation ${claimed._id}: ${errorMessage}`);
    return delivery;
  }

  async function processPendingReservationConfirmations({ limit = 25 } = {}) {
    const now = clock();
    const pending = await reservationModel.find({ $or: [
      { 'confirmationEmail.status': 'pending', 'confirmationEmail.nextAttemptAt': { $lte: now } },
      { 'confirmationEmail.status': 'failed', 'confirmationEmail.nextAttemptAt': { $lte: now } },
      { 'confirmationEmail.status': 'sending', 'confirmationEmail.lockExpiresAt': { $lte: now } },
    ] }).select('_id').sort({ 'confirmationEmail.nextAttemptAt': 1 }).limit(limit).lean();
    return Promise.allSettled(pending.map((entry) => processReservationConfirmationEmail(entry)));
  }

  return {
    sendReservationConfirmationEmail,
    sendBalancePaymentEmail,
    sendOrderCompletedEmail,
    processReservationConfirmationEmail,
    processPendingReservationConfirmations,
  };
}

const defaultReservationEmailService = createReservationEmailService();

module.exports = {
  createReservationEmailService,
  sendReservationConfirmationEmail: (reservation) => defaultReservationEmailService.sendReservationConfirmationEmail(reservation),
  sendBalancePaymentEmail: (reservation) => defaultReservationEmailService.sendBalancePaymentEmail(reservation),
  sendOrderCompletedEmail: (reservation) => defaultReservationEmailService.sendOrderCompletedEmail(reservation),
  processReservationConfirmationEmail: (reservation) => defaultReservationEmailService.processReservationConfirmationEmail(reservation),
  processPendingReservationConfirmations: (options) => defaultReservationEmailService.processPendingReservationConfirmations(options),
  generateBlackWhiteReceiptPdfBuffer,
  buildEmailContent,
  buildBalancePaidEmailContent,
  buildOrderCompletedEmailContent,
  formatPesos,
  formatDate,
  escapeHtml,
};
