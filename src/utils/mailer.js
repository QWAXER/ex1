const nodemailer = require('nodemailer');
const logger = require('./logger');

const transport = nodemailer.createTransport({ jsonTransport: true });

async function sendMail({ to, subject, text }) {
  const info = await transport.sendMail({
    from: 'no-reply@users-api.local',
    to,
    subject,
    text,
  });

  logger.info({ to, subject, messageId: info.messageId }, '[EMAIL] Письмо отправлено');
  return info;
}

module.exports = { sendMail, transport };
