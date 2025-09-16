const nodemailer = require("nodemailer");

async function sendMail() {
  try {
    // Create a transporter
    let transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587, // or 465 if you want SSL
      secure: false, // true for port 465, false for 587
      auth: {
        user: "do.not.reply.inventory.crafters@gmail.com", // your Gmail
        pass: "tkxovbfnuobrnqmm", // your app password (no spaces)
      },
    });

    // Send mail
    let info = await transporter.sendMail({
      from: '"Inventory System" <do.not.reply.inventory.crafters@gmail.com>', 
      to: "sufyan_surve@putlook.com", // change to test recipient
      subject: "Test Email from Nodemailer + Gmail",
      text: "Hello, this is a test email using Gmail SMTP and Nodemailer!",
      html: "<b>Hello,</b><br>This is a test email using <i>Gmail SMTP</i> and Nodemailer!",
    });

    console.log("✅ Message sent: %s", info.messageId);
  } catch (error) {
    console.error("❌ Error:", error);
  }
}

sendMail();
