require("dotenv").config();

const express = require("express");
const cors = require("cors");
const nodemailer = require("nodemailer");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ───────────────────────────────────────────────────────────────

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
  cors({
    origin: process.env.ALLOWED_ORIGIN || "*",
    methods: ["GET", "POST"],
  })
);

// Serve static frontend files from /public
app.use(express.static(path.join(__dirname, "public")));

// ─── Rate Limiters ────────────────────────────────────────────────────────────

// Max 5 contact form submissions per 15 minutes per IP
const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { success: false, message: "Too many requests. Please try again later." },
});

// Max 20 download track requests per 15 minutes per IP
const downloadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, message: "Too many requests. Please try again later." },
});

// ─── Nodemailer Transporter ───────────────────────────────────────────────────

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// ─── Routes ───────────────────────────────────────────────────────────────────

/**
 * POST /api/contact
 * Body: { name, email, message }
 * Validates input and sends email notification.
 */
app.post("/api/contact", contactLimiter, async (req, res) => {
  const { name, email, message } = req.body;

  // Validation
  if (!name || !email || !message) {
    return res.status(400).json({ success: false, message: "All fields are required." });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, message: "Invalid email address." });
  }
  if (name.trim().length < 2) {
    return res.status(400).json({ success: false, message: "Name must be at least 2 characters." });
  }
  if (message.trim().length < 10) {
    return res.status(400).json({ success: false, message: "Message must be at least 10 characters." });
  }

  // Send email notification
  try {
    await transporter.sendMail({
      from: `"Portfolio Contact" <${process.env.EMAIL_USER}>`,
      to: process.env.EMAIL_TO,
      replyTo: email,
      subject: `New message from ${name} — Portfolio`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
          <div style="background: #02aab0; padding: 24px; text-align: center;">
            <h2 style="color: #fff; margin: 0;">New Portfolio Message</h2>
          </div>
          <div style="padding: 28px;">
            <p style="margin: 0 0 12px;"><strong>Name:</strong> ${name}</p>
            <p style="margin: 0 0 12px;"><strong>Email:</strong> <a href="mailto:${email}">${email}</a></p>
            <p style="margin: 0 0 8px;"><strong>Message:</strong></p>
            <div style="background: #f5f5f5; border-left: 4px solid #02aab0; padding: 14px 18px; border-radius: 4px; white-space: pre-wrap;">${message}</div>
            <p style="margin-top: 24px; font-size: 12px; color: #999;">Sent from your portfolio contact form</p>
          </div>
        </div>
      `,
    });

    return res.status(200).json({ success: true, message: "Message sent successfully!" });

  } catch (err) {
    console.error("Email send error:", err.message);
    return res.status(500).json({ success: false, message: "Failed to send email. Please try again." });
  }
});

/**
 * POST /api/resume/download
 * Logs resume download to the console.
 */
app.post("/api/resume/download", downloadLimiter, (req, res) => {
  const timestamp = new Date().toISOString();
  const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim()
    || req.socket.remoteAddress
    || "unknown";

  console.log(`📄 Resume downloaded — IP: ${ip} | Time: ${timestamp}`);

  return res.status(200).json({ success: true, message: "Download tracked." });
});

/**
 * GET /api/health
 * Simple health check.
 */
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// ─── Start Server ─────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n🚀 Portfolio backend running at http://localhost:${PORT}`);
  console.log(`   Contact form   → POST /api/contact`);
  console.log(`   Track download → POST /api/resume/download`);
  console.log(`   Health check   → GET  /api/health\n`);
});
