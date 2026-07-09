import ejs from "ejs";
import path from "path";
import { fileURLToPath } from "url";
import { emailQueue, bulkEmailQueue } from "../queues/messaging.queue.js";
import { ENV } from "../config/env.js";
import type { SendMailOptions } from "../types/mails.types.js";
import logger from "../utils/logger.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FULL_YEAR = new Date().getFullYear();

async function sendMail({
    template,
    subject,
    email,
    data,
}: SendMailOptions): Promise<boolean> {
    try {
        const templatePath = path.join(__dirname, `./templates/${template}`);

        const html: string = await ejs.renderFile(templatePath, data);

        await emailQueue.add(subject, {
            email,
            subject,
            html,
        });

        return true;
    } catch (err) {
        logger.error(err);
        return false;
    }
}

export function subscriptions(email: string) {
    return sendMail({
        template: "subscription-welcome.ejs",
        subject: `Welcome to the ${ENV.APP_NAME} Newsletter! 🎉`,
        email,
        data: {
            appName: ENV.APP_NAME,
            logoUrl: ENV.LOGO_URL,
            year: FULL_YEAR,
            email,
            appUrl: ENV.APP_URL,
            unsubscribeUrl: `${ENV.BACKEND_URL}/api/v1/subscription/unsubscribe?email=${encodeURIComponent(email)}`,
            supportEmail: ENV.SUPPORT_EMAIL,
            services: {
                development: ["Web Development", "App Development", "Backend Development"],
                marketing: ["SEO", "Digital Marketing", "Social Media Marketing"],
                uiux: ["UI Design", "UX Research"],
                modeling: ["Product Visualization", "Architectural Visualization", "Character Modeling"]
            }
        },
    });
}

export function contactThanks(email: string, name: string, subject: string) {
    return sendMail({
        template: "contact-thanks.ejs",
        subject: `We've received your message, ${name}!`,
        email,
        data: {
            appName: ENV.APP_NAME,
            logoUrl: ENV.LOGO_URL,
            year: FULL_YEAR,
            appUrl: ENV.APP_URL,
            supportEmail: ENV.SUPPORT_EMAIL,
            name,
            email,
            subject: subject || "No Subject"
        },
    });
}

export function sendAdminLoginOtp({ email, otp }: { email: string; otp: string }) {
    return sendMail({
        template: "admin-otp.ejs",
        subject: `Your Admin Login OTP - ${ENV.APP_NAME}`,
        email,
        data: {
            appName: ENV.APP_NAME,
            logoUrl: ENV.LOGO_URL,
            year: FULL_YEAR,
            otp,
        },
    });
}

export function contactReply(email: string, name: string, subject: string, message: string) {
    return sendMail({
        template: "contact-reply.ejs",
        subject: `Update regarding your inquiry: ${subject}`,
        email,
        data: {
            appName: ENV.APP_NAME,
            logoUrl: ENV.LOGO_URL,
            year: FULL_YEAR,
            appUrl: ENV.APP_URL,
            name,
            subject,
            message
        },
    });
}

export function sendProposalEmail(email: string, name: string, title: string, content: string, amount: number | null, validUntil: Date | null) {
    return sendMail({
        template: "proposal.ejs",
        subject: `Project Proposal: ${title} - ${ENV.APP_NAME}`,
        email,
        data: {
            appName: ENV.APP_NAME,
            logoUrl: ENV.LOGO_URL,
            year: FULL_YEAR,
            appUrl: ENV.APP_URL,
            name,
            title,
            content,
            amount: amount ? amount.toLocaleString('en-IN', { style: 'currency', currency: 'INR' }) : null,
            validUntil: validUntil ? validUntil.toLocaleDateString() : null
        },
    });
}

export function sendAdminInvitation({
    email,
    username,
    fullName,
    password,
    role
}: {
    email: string;
    username: string;
    fullName: string;
    password: string;
    role: string;
}) {
    return sendMail({
        template: "admin-invitation.ejs",
        subject: `Welcome to ${ENV.APP_NAME} - Admin Invitation`,
        email,
        data: {
            appName: ENV.APP_NAME,
            logoUrl: ENV.LOGO_URL,
            year: FULL_YEAR,
            dashboardUrl: `${ENV.ADMIN_APP_URL}/dashboard`,
            fullName,
            username,
            email,
            password,
            role
        },
    });
}

export async function sendBlogNotification({
    postTitle,
    excerpt,
    coverImage,
    authorName,
    publishedDate,
    postSlug,
    categories,
    subscribers,
}: {
    postTitle: string;
    excerpt?: string | null;
    coverImage?: string | null;
    authorName: string;
    publishedDate: string;
    postSlug: string;
    categories?: string[];
    subscribers: string[];
}): Promise<void> {
    try {
        const templatePath = path.join(__dirname, "./templates/blog-notification.ejs");
        const postUrl = `${ENV.APP_URL}/blog/${postSlug}`;

        const jobs = await Promise.all(
            subscribers.map(async (email) => {
                const unsubscribeUrl = `${ENV.BACKEND_URL}/api/v1/subscription/unsubscribe?email=${encodeURIComponent(email)}`;

                const html: string = await ejs.renderFile(templatePath, {
                    appName: ENV.APP_NAME,
                    logoUrl: ENV.LOGO_URL,
                    appUrl: ENV.APP_URL,
                    supportEmail: ENV.SUPPORT_EMAIL,
                    year: FULL_YEAR,
                    postTitle,
                    excerpt: excerpt || null,
                    coverImage: coverImage || null,
                    authorName,
                    publishedDate,
                    postUrl,
                    categories: categories || [],
                    email,
                    unsubscribeUrl,
                });

                return {
                    name: `blog-notification:${postSlug}`,
                    data: {
                        email,
                        subject: `New Blog Post: ${postTitle} — ${ENV.APP_NAME}`,
                        html,
                    },
                };
            })
        );

        await bulkEmailQueue.addBulk(jobs);

        logger.info(`[BlogNotification] Queued ${jobs.length} emails for post: "${postTitle}"`);
    } catch (err) {
        logger.error(`[BlogNotification] Failed to queue emails: ${err}`);
    }
}