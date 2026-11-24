import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/prisma";
import { generateOtp, hashOtp, buildVerifyToken } from "@/lib/auth/otp";
import { sendOtpEmail } from "@/lib/email";
import { logger } from "@/lib/logger";
import { checkIpRateLimitAsync, extractClientIp, getRateLimitHeaders, rateLimitStatus, rateLimitMessage } from "@/lib/rate-limit";

const schema = z.object({ email: z.string().email() });

export async function POST(request: NextRequest) {
  try {
    const ip = extractClientIp(request);
    const rl = await checkIpRateLimitAsync(`resendotp:${ip}`, 5, 3600000);
    if (!rl.allowed) {
      return NextResponse.json({ error: rateLimitMessage(rl) }, { status: rateLimitStatus(rl), headers: getRateLimitHeaders(rl) });
    }
    const body = await request.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

    const { email } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();

    const emailRl = await checkIpRateLimitAsync(`resendotp_email:${normalizedEmail}`, 3, 3600000);
    if (!emailRl.allowed) {
      return NextResponse.json({ error: rateLimitMessage(emailRl) }, { status: rateLimitStatus(emailRl), headers: getRateLimitHeaders(emailRl) });
    }

    const user = await getDb().user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, emailVerified: true },
    });
    if (!user || user.emailVerified) {
      return NextResponse.json({ message: "If the account exists, a code has been sent." });
    }

    const otp = generateOtp();
    const otpHash = hashOtp(otp);
    const expiry = new Date(Date.now() + 600000);

    await getDb().user.update({
      where: { id: user.id },
      data: { resetToken: buildVerifyToken(otpHash), resetTokenExpiry: expiry },
    });

    const result = await sendOtpEmail(email, otp, "Verify your Prompt+ email", "Here's your new verification code.");
    if (!result.sent) logger.error("Resend OTP failed", { email, error: result.error });

    return NextResponse.json({ message: "If the account exists, a code has been sent." });
  } catch {
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}
