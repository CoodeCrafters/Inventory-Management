// send_test_email.js
const nodemailer = require("nodemailer");
require("dotenv").config();

const transporter = nodemailer.createTransport({
  service: 'hotmail', // works with outlook.com / office365
  auth: {
    type: 'OAuth2',
    user: process.env.EMAIL_USER,
    clientId: process.env.OAUTH_CLIENT_ID,
    clientSecret: process.env.OAUTH_CLIENT_SECRET,
    refreshToken: process.env.OAUTH_REFRESH_TOKEN,
    accessToken: process.env.OAUTH_ACCESS_TOKEN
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
