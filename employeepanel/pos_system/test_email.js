// send_test_email.js
const nodemailer = require("nodemailer");
require("dotenv").config();

// Create transporter
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || "smtp.office365.com",
  port: process.env.EMAIL_PORT || 587,
  secure: false, // TLS
  auth: {
    user: process.env.EMAIL_USER,       // your outlook email
    pass: process.env.EMAIL_PASSWORD,   // your App Password
  },
  tls: {
    rejectUnauthorized: false
  }
});

// Email options
const mailOptions = {
  from: process.env.EMAIL_USER,
  to: "sufyansurve113@gmail.com",
  subject: "Test Email from Node.js",
  text: "Hello Sufyan! This is a test email sent from Node.js using Nodemailer."
};

// Send the email
transporter.sendMail(mailOptions, (err, info) => {
  if (err) {
    console.error("Error sending email:", err.message);
  } else {
    console.log("Email sent successfully!");
    console.log("Message ID:", info.messageId);
  }
});
