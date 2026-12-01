// Free WhatsApp sharing via wa.me click-to-chat links.
// No paid WhatsApp Business API provider needed: staff tap the button,
// WhatsApp opens with the message pre-filled, and they press send.

/** Build a wa.me link for an Indian mobile number, or null if unusable. */
export function whatsAppLink(mobile?: string | null, message?: string): string | null {
  if (!mobile) return null;
  let digits = mobile.replace(/\D/g, '');
  if (digits.length === 10) digits = '91' + digits;
  if (digits.length < 11) return null;
  const text = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${digits}${text}`;
}

function money(amount?: number): string {
  return `Rs. ${(amount || 0).toFixed(2)}`;
}

/** Patient-facing bill summary message for WhatsApp. */
export function billWhatsAppMessage(bill: any): string {
  const name = `${bill.patient?.firstName || ''} ${bill.patient?.lastName || ''}`.trim();
  const lines = [
    `Hello ${name},`,
    `Your hospital bill ${bill.billNumber} is ready.`,
    `Total: ${money(bill.grossTotal)}`,
  ];
  if ((bill.outstandingAmount || 0) > 0) {
    lines.push(`Balance to pay: ${money(bill.outstandingAmount)}`);
    lines.push('Please pay at the billing counter or reply here for help.');
  } else {
    lines.push('Status: PAID. Thank you!');
  }
  return lines.join('\n');
}

/** Patient-facing prescription summary message for WhatsApp. */
export function prescriptionWhatsAppMessage(patientName: string, items: any[]): string {
  const lines = [`Hello ${patientName},`, 'Your prescription:'];
  items.forEach((item, idx) => {
    const parts = [item.medicationName];
    if (item.dosage) parts.push(item.dosage);
    if (item.frequency) parts.push(item.frequency);
    if (item.duration) parts.push(item.duration);
    if (item.timing === 'BEFORE_FOOD') parts.push('(before food)');
    if (item.timing === 'AFTER_FOOD') parts.push('(after food)');
    if (item.timing === 'WITH_FOOD') parts.push('(with food)');
    lines.push(`${idx + 1}. ${parts.join(' - ')}`);
  });
  lines.push('Please take the medicines as advised. Get well soon!');
  return lines.join('\n');
}

/** Feedback request message with the patient's personal feedback link. */
export function feedbackWhatsAppMessage(
  patientName: string,
  hospitalName: string,
  feedbackLink: string
): string {
  return [
    `Hello ${patientName},`,
    `Thank you for visiting ${hospitalName}.`,
    'Please take 30 seconds to rate your experience:',
    feedbackLink,
    'Your feedback helps us serve you better.',
  ].join('\n');
}

/** Lab report ready message with the public report link. */
export function reportWhatsAppMessage(
  patientName: string,
  testName: string,
  reportLink: string,
  hospitalName: string
): string {
  return [
    `Hello ${patientName},`,
    `Your ${testName} report from ${hospitalName} is ready.`,
    'View your report here:',
    reportLink,
    'Please consult your doctor for interpretation.',
  ].join('\n');
}

/** Appointment reminder message for WhatsApp. */
export function appointmentWhatsAppMessage(
  patientName: string,
  doctorName: string,
  dateTimeText: string
): string {
  return [
    `Hello ${patientName},`,
    `Reminder: your appointment with Dr. ${doctorName} is on ${dateTimeText}.`,
    'Please arrive 10 minutes early. Reply here if you need to reschedule.',
  ].join('\n');
}
