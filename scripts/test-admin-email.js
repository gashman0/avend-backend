import "dotenv/config";
import { sendEmail } from "../services/mail/mail-service.js";


const result = await sendEmail({
  to: "gashman878@gmail.com",
  subject: "AvendCrest Admin Email Test",
  html: "<h2>Admin email test successful</h2>",
  text: "Admin email test successful",
});

console.log("TEST RESULT:", result);