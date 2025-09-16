// utils/emailService.js

const nodemailer = require('nodemailer');

const sendEmail = async (to, subject, text) => {
  try {
    // Create an object to connect to your email provider (e.g., Gmail)
    const transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: process.env.EMAIL_PORT,
      secure: false, // Use 'true' if your provider uses SSL, typically on port 465
      auth: {
        user: process.env.EMAIL_USER,     // Your email address
        pass: process.env.EMAIL_PASSWORD, // Your email password or app-specific password
      },
    });

    // Define the email's content
    const mailOptions = {
      from: `"Inventory System" <${process.env.EMAIL_USER}>`,
      to: to,
      subject: subject,
      text: text,
    };

    // Send the email
    await transporter.sendMail(mailOptions);
    console.log('Verification email sent successfully.');

  } catch (error) {
    console.error('Error sending verification email:', error);
    throw new Error('Email could not be sent.');
  }
};

module.exports = { sendEmail };