import nodemailer from 'nodemailer';

const { GMAIL_USER, GMAIL_APP_PASSWORD, NOTIFY_TO } = process.env;

const mailer = GMAIL_USER && GMAIL_APP_PASSWORD
  ? nodemailer.createTransport({ service: 'gmail', auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD } })
  : null;

if (!mailer) console.warn('Email alerts are off: set GMAIL_USER and GMAIL_APP_PASSWORD in .env');

export async function notifyNewOrder(order) {
  if (!mailer) return;
  await mailer.sendMail({
    from: GMAIL_USER,
    to: NOTIFY_TO || GMAIL_USER,
    subject: `New order ${order.id} (NGN ${order.total.toLocaleString('en-NG')})`,
    text: [
      `Order: ${order.id}`,
      `Name: ${order.name}`,
      `Phone: ${order.phone}`,
      `Address: ${order.address}`,
      `City: ${order.city}`,
      `State: ${order.state}`,
      `Delivery notes: ${order.notes || 'None'}`,
      `Quantity: ${order.quantity}`,
      `Regular total: NGN ${order.originalTotal.toLocaleString('en-NG')}`,
      `Total: NGN ${order.total.toLocaleString('en-NG')}`,
      `Savings: NGN ${order.savings.toLocaleString('en-NG')}`,
      `Time: ${new Date(order.createdAt).toLocaleString('en-NG', { timeZone: 'Africa/Lagos' })}`,
    ].join('\n'),
  });
}
