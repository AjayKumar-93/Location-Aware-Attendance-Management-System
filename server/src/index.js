
// Send absent reminder emails
app.post("/api/admin/reminders", auth, adminOnly, async (req, res) => {
  const date = String(req.body?.date || dateKey());

  try {
    // Find students who have not marked attendance
    const absent = db.prepare(`
      SELECT u.name, u.email
      FROM users u
      LEFT JOIN attendance a
        ON a.user_id = u.id AND a.attendance_date = ?
      WHERE u.role = 'student' AND a.id IS NULL
    `).all(date);

    if (absent.length === 0) {
      return res.json({
        message: "No absent students for this date",
        sent: 0,
        failed: 0,
        total: 0
      });
    }

    // Check Gmail configuration
    if (
      !process.env.SMTP_HOST ||
      !process.env.SMTP_USER ||
      !process.env.SMTP_PASS
    ) {
      return res.status(503).json({
        error: "SMTP is not configured. Check Render environment variables.",
        sent: 0,
        failed: absent.length,
        total: absent.length
      });
    }

    // Create Gmail transporter with connection timeouts
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 465),
      secure: String(process.env.SMTP_SECURE) === "true",
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000
    });

    console.log(
      `Starting reminder emails for ${absent.length} absent students...`
    );

    let sent = 0;
    let failed = 0;

    // Send reminders to absent students
    for (const student of absent) {
      try {
        if (!student.email) {
          throw new Error("Student email address is missing");
        }

        await transporter.sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER,
          to: student.email,
          subject: "Attendance Reminder - Laboratory Session",
          text: `Dear ${student.name},

Our attendance records indicate that you were absent from the laboratory session on ${date}.

Please contact your faculty coordinator if you have any concerns.

Regards,
Laboratory Administration`
        });

        sent++;

        console.log(
          `Reminder sent successfully to ${student.email}`
        );

      } catch (error) {
        failed++;

        console.error(
          `Email failed for ${student.email}:`,
          error.message
        );
      }
    }

    // Close SMTP connection
    transporter.close();

    // Record reminder activity
    log(
      req.user.id,
      "ABSENCE_REMINDERS_SENT",
      `date=${date}; sent=${sent}; failed=${failed}`
    );

    console.log(
      `Reminder process completed. Sent: ${sent}, Failed: ${failed}`
    );

    return res.json({
      message: "Reminder email process completed",
      sent,
      failed,
      total: absent.length
    });

  } catch (error) {
    console.error("Reminder process error:", error.message);

    return res.status(500).json({
      error: "Unable to process reminder emails.",
      details: error.message
    });
  }
});
