
require("dotenv").config();

const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const crypto = require("crypto");
const nodemailer = require("nodemailer");

const app = express();
const PORT = process.env.PORT || 3000;

// ===============================
// PATHS
// ===============================

const PUBLIC_DIR = path.join(__dirname, "public");
const UPLOADS_DIR = path.join(PUBLIC_DIR, "uploads");

const ORDERS_FILE = path.join(__dirname, "orders.json");
const INVITATIONS_FILE = path.join(__dirname, "invitations.json");
const MESSAGES_FILE = path.join(__dirname, "messages.json");

// ===============================
// INITIAL SETUP
// ===============================

if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function initializeFile(filePath) {
    if (!fs.existsSync(filePath)) {
        fs.writeFileSync(filePath, "[]", "utf8");
    }
}

initializeFile(ORDERS_FILE);
initializeFile(INVITATIONS_FILE);
initializeFile(MESSAGES_FILE);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(PUBLIC_DIR));

// ===============================
// JSON HELPERS
// ===============================

function readFile(filePath) {
    try {
        const data = fs.readFileSync(filePath, "utf8");
        return JSON.parse(data || "[]");
    } catch (error) {
        console.error(`File read error (${path.basename(filePath)}):`, error);
        return [];
    }
}

function saveFile(filePath, data) {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
}

function readOrders() {
    return readFile(ORDERS_FILE);
}

function saveOrders(data) {
    saveFile(ORDERS_FILE, data);
}

function readInvitations() {
    return readFile(INVITATIONS_FILE);
}

function saveInvitations(data) {
    saveFile(INVITATIONS_FILE, data);
}

function readMessages() {
    return readFile(MESSAGES_FILE);
}

function saveMessages(data) {
    saveFile(MESSAGES_FILE, data);
}

// ===============================
// HTML ESCAPE
// ===============================

function escapeHTML(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// ===============================
// ADMIN AUTHENTICATION
// ===============================

function requireAdmin(req, res, next) {
    const password = req.headers["x-admin-password"];

    if (!process.env.ADMIN_PASSWORD) {
        return res.status(500).json({
            success: false,
            message: "ADMIN_PASSWORD-ը կարգավորված չէ։"
        });
    }

    if (password !== process.env.ADMIN_PASSWORD) {
        return res.status(401).json({
            success: false,
            message: "Մուտքն արգելված է։ Սխալ գաղտնաբառ։"
        });
    }

    next();
}

// ===============================
// IMAGE UPLOAD
// ===============================

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, UPLOADS_DIR);
    },

    filename: function (req, file, cb) {
        const extension = path.extname(file.originalname).toLowerCase();
        const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${extension}`;

        cb(null, uniqueName);
    }
});

const upload = multer({
    storage,

    limits: {
        fileSize: 5 * 1024 * 1024
    },

    fileFilter: function (req, file, cb) {
        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif"
        ];

        if (!allowedTypes.includes(file.mimetype)) {
            return cb(new Error("Թույլատրվում են միայն JPG, PNG, WEBP և GIF նկարներ։"));
        }

        cb(null, true);
    }
});

// ===============================
// IMAGE HELPERS
// ===============================

function deleteUploadedImage(imagePath) {
    if (!imagePath || typeof imagePath !== "string") return;

    const filename = path.basename(imagePath);
    const fullPath = path.join(UPLOADS_DIR, filename);

    if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
    }
}

// ===============================
// PRICE CALCULATION
// ===============================

function calculateFinalPrice(price, discount, discountType) {
    const originalPrice = Number(price) || 0;
    const discountValue = Number(discount) || 0;

    if (!discountValue || discountValue <= 0) {
        return originalPrice;
    }

    let finalPrice = originalPrice;

    if (discountType === "percent") {
        finalPrice = originalPrice - (originalPrice * discountValue / 100);
    } else {
        finalPrice = originalPrice - discountValue;
    }

    return Math.max(0, Math.round(finalPrice));
}

// ===============================
// TELEGRAM OWNER NOTIFICATION
// ===============================

async function sendTelegramMessage(message) {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (!token || !chatId) {
        console.error("Telegram owner notification is not configured.");
        return false;
    }

    try {
        const response = await fetch(
            `https://api.telegram.org/bot${token}/sendMessage`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    chat_id: chatId,
                    text: message,
                    parse_mode: "HTML"
                })
            }
        );

        const result = await response.json();

        if (!response.ok || !result.ok) {
            console.error("Telegram notification error:", result);
            return false;
        }

        return true;

    } catch (error) {
        console.error("Telegram notification error:", error);
        return false;
    }
}

// ===============================
// CUSTOMER AUTO-REPLY
// ===============================

const AUTO_REPLY_TEXT = `Շնորհակալություն Magic Day-ի հետ կապ հաստատելու համար։ ✨

Ձեր հաղորդագրությունը հաջողությամբ ստացվել է։

Մեր մասնագետը շուտով կուսումնասիրի Ձեր հարցումը և կապ կհաստատի Ձեզ հետ։

Սիրով՝ Magic Day թիմ 💛`;

// Gmail auto-reply

async function sendEmailAutoReply(email, firstName) {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_APP_PASSWORD) {
        throw new Error("Gmail-ը դեռ կարգավորված չէ։");
    }

    if (!email) {
        throw new Error("Էլեկտրոնային հասցեն նշված չէ։");
    }

    const transporter = nodemailer.createTransport({
        host: process.env.EMAIL_HOST || "smtp.gmail.com",
        port: Number(process.env.EMAIL_PORT || 465),
        secure: process.env.EMAIL_SECURE !== "false",

        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_APP_PASSWORD
        }
    });

    await transporter.sendMail({
        from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
        to: email,
        subject: "Magic Day — Ձեր հաղորդագրությունը ստացվել է",

        text: `Բարև${firstName ? " " + firstName : ""}։\n\n${AUTO_REPLY_TEXT}`
    });
}

// WhatsApp auto-reply

async function sendWhatsAppAutoReply(phone) {
    const token = process.env.WHATSAPP_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const version = process.env.WHATSAPP_API_VERSION;

    if (!token || !phoneNumberId || !version) {
        throw new Error("WhatsApp Business API-ն դեռ կարգավորված չէ։");
    }

    if (!phone) {
        throw new Error("Հեռախոսահամարը նշված չէ։");
    }

    const cleanPhone = String(phone).replace(/\D/g, "");

    const response = await fetch(
        `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
        {
            method: "POST",

            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                messaging_product: "whatsapp",
                recipient_type: "individual",
                to: cleanPhone,
                type: "text",
                text: {
                    body: AUTO_REPLY_TEXT
                }
            })
        }
    );

    const result = await response.json();

    if (!response.ok) {
        console.error("WhatsApp API error:", result);
        throw new Error("WhatsApp հաղորդագրությունը չուղարկվեց։");
    }

    return result;
}

// ===============================
// CUSTOMER AUTO-REPLY ROUTER
// ===============================

async function sendCustomerAutoReply(item) {
    try {
        if (item.preferredChannel === "email") {
            await sendEmailAutoReply(item.email, item.firstName);

            return {
                status: "sent",
                message: "Ավտոմատ պատասխանը ուղարկվել է Gmail-ով։",
                sentAt: new Date().toISOString()
            };
        }

        if (item.preferredChannel === "whatsapp") {
            await sendWhatsAppAutoReply(item.whatsappPhone || item.phone);

            return {
                status: "sent",
                message: "Ավտոմատ պատասխանը ուղարկվել է WhatsApp-ով։",
                sentAt: new Date().toISOString()
            };
        }

        if (item.preferredChannel === "telegram") {
            return {
                status: "pending",
                message: "Սպասում ենք, որ հաճախորդը միանա Telegram բոտին։"
            };
        }

        return {
            status: "not_selected",
            message: "Պատասխանի եղանակը նշված չէ։"
        };

    } catch (error) {
        console.error("Customer auto-reply error:", error);

        return {
            status: "failed",
            message: error.message
        };
    }
}

// ===============================
// INVITATIONS API
// ===============================

// Get all invitations

app.get("/api/invitations", (req, res) => {
    const invitations = readInvitations();

    const result = invitations.map(item => ({
        ...item,
        finalPrice: calculateFinalPrice(
            item.price,
            item.discount,
            item.discountType
        )
    }));

    res.json(result);
});

// Add invitation

app.post(
    "/api/invitations",
    requireAdmin,
    upload.single("image"),
    (req, res) => {
        try {
            const invitations = readInvitations();

            const invitation = {
                id: Date.now().toString(),

                title: req.body.title || "",
                price: Number(req.body.price) || 0,
                discount: Number(req.body.discount) || 0,
                discountType: req.body.discountType || "percent",

                description: req.body.description || "",
                category: req.body.category || "",
                previewLink: req.body.previewLink || "",

                image: req.file
                    ? `/uploads/${req.file.filename}`
                    : "",

                createdAt: new Date().toISOString()
            };

            invitation.finalPrice = calculateFinalPrice(
                invitation.price,
                invitation.discount,
                invitation.discountType
            );

            invitations.unshift(invitation);
            saveInvitations(invitations);

            res.status(201).json({
                success: true,
                invitation
            });

        } catch (error) {
            console.error("Add invitation error:", error);

            res.status(500).json({
                success: false,
                message: "Չհաջողվեց ավելացնել հրավիրատոմսը։"
            });
        }
    }
);

// Update invitation

app.put(
    "/api/invitations/:id",
    requireAdmin,
    upload.single("image"),
    (req, res) => {
        try {
            const invitations = readInvitations();

            const index = invitations.findIndex(
                item => String(item.id) === String(req.params.id)
            );

            if (index === -1) {
                return res.status(404).json({
                    success: false,
                    message: "Հրավիրատոմսը չի գտնվել։"
                });
            }

            const oldInvitation = invitations[index];

            const updatedInvitation = {
                ...oldInvitation,

                title: req.body.title ?? oldInvitation.title,
                price: req.body.price !== undefined
                    ? Number(req.body.price) || 0
                    : oldInvitation.price,

                discount: req.body.discount !== undefined
                    ? Number(req.body.discount) || 0
                    : oldInvitation.discount,

                discountType: req.body.discountType || oldInvitation.discountType || "percent",

                description: req.body.description ?? oldInvitation.description,
                category: req.body.category ?? oldInvitation.category,
                previewLink: req.body.previewLink ?? oldInvitation.previewLink,

                image: req.file
                    ? `/uploads/${req.file.filename}`
                    : oldInvitation.image,

                updatedAt: new Date().toISOString()
            };

            updatedInvitation.finalPrice = calculateFinalPrice(
                updatedInvitation.price,
                updatedInvitation.discount,
                updatedInvitation.discountType
            );

            if (req.file && oldInvitation.image) {
                deleteUploadedImage(oldInvitation.image);
            }

            invitations[index] = updatedInvitation;
            saveInvitations(invitations);

            res.json({
                success: true,
                invitation: updatedInvitation
            });

        } catch (error) {
            console.error("Update invitation error:", error);

            res.status(500).json({
                success: false,
                message: "Չհաջողվեց թարմացնել հրավիրատոմսը։"
            });
        }
    }
);

// Delete invitation

app.delete("/api/invitations/:id", requireAdmin, (req, res) => {
    try {
        const invitations = readInvitations();

        const invitation = invitations.find(
            item => String(item.id) === String(req.params.id)
        );

        if (!invitation) {
            return res.status(404).json({
                success: false,
                message: "Հրավիրատոմսը չի գտնվել։"
            });
        }

        if (invitation.image) {
            deleteUploadedImage(invitation.image);
        }

        const updated = invitations.filter(
            item => String(item.id) !== String(req.params.id)
        );

        saveInvitations(updated);

        res.json({
            success: true,
            message: "Հրավիրատոմսը հեռացվեց։"
        });

    } catch (error) {
        console.error("Delete invitation error:", error);

        res.status(500).json({
            success: false,
            message: "Չհաջողվեց հեռացնել հրավիրատոմսը։"
        });
    }
});

// ===============================
// ORDERS API
// ===============================

// Create order

app.post("/api/orders", async (req, res) => {
    try {
        const orderData = req.body || {};

        // Customer name
        const customerName = String(
            orderData.name ||
            [orderData.firstName, orderData.lastName]
                .filter(Boolean)
                .join(" ") ||
            ""
        ).trim();

        // Customer information
        const phone = String(orderData.phone || "").trim();
        const email = String(orderData.email || "").trim();
        const customerMessage = String(
            orderData.message || orderData.customerMessage || ""
        ).trim();

        // Invitation information
        const invitationName = String(
            orderData.invitation ||
            orderData.invitationName ||
            orderData.invitationTitle ||
            orderData.title ||
            ""
        ).trim();

        // Price
        const totalPrice =
            orderData.totalPrice ??
            orderData.finalPrice ??
            orderData.price ??
            orderData.basePrice ??
            0;

        const order = {
            ...orderData,

            name: customerName,
            phone,
            email,
            message: customerMessage,

            invitation: invitationName,
            totalPrice: Number(totalPrice) || 0,

            id: Date.now().toString(),
            status: "Նոր",
            createdAt: new Date().toISOString()
        };

        // Save order
        const orders = readOrders();

        orders.unshift(order);
        saveOrders(orders);

        // Format price
        const formattedPrice =
            new Intl.NumberFormat("hy-AM").format(order.totalPrice) + " ֏";

        // Telegram notification
        const telegramMessage =
            `🛍️ <b>Նոր պատվեր — Magic Day</b>\n\n` +
            `👤 Անուն՝ ${escapeHTML(customerName || "Նշված չէ")}\n` +
            `📞 Հեռախոս՝ ${escapeHTML(phone || "Նշված չէ")}\n` +
            `📧 Email՝ ${escapeHTML(email || "Նշված չէ")}\n` +
            `💌 Հրավիրատոմս՝ ${escapeHTML(invitationName || "Նշված չէ")}\n` +
            `💰 Գին՝ ${escapeHTML(formattedPrice)}` +
            (customerMessage
                ? `\n\n📝 <b>Հաճախորդի հաղորդագրությունը</b>\n${escapeHTML(customerMessage)}`
                : "");

        await sendTelegramMessage(telegramMessage);

        res.status(201).json({
            success: true,
            message: "Պատվերը հաջողությամբ ուղարկվեց։",
            order
        });

    } catch (error) {
        console.error("Create order error:", error);

        res.status(500).json({
            success: false,
            message: "Պատվերը ուղարկել չհաջողվեց։"
        });
    }
});

// Get orders

app.get("/api/orders", requireAdmin, (req, res) => {
    res.json(readOrders());
});

// Delete order

app.delete("/api/orders/:id", requireAdmin, (req, res) => {
    try {
        const orders = readOrders();

        const updated = orders.filter(
            item => String(item.id) !== String(req.params.id)
        );

        if (updated.length === orders.length) {
            return res.status(404).json({
                success: false,
                message: "Պատվերը չի գտնվել։"
            });
        }

        saveOrders(updated);

        res.json({
            success: true,
            message: "Պատվերը հեռացվեց։"
        });

    } catch (error) {
        console.error("Delete order error:", error);

        res.status(500).json({
            success: false,
            message: "Չհաջողվեց հեռացնել պատվերը։"
        });
    }
});

// ===============================
// CONTACT MESSAGES API
// ===============================

// Create contact message

app.post("/api/messages", async (req, res) => {
    try {
        const {
            firstName,
            lastName,
            phone,
            email,
            eventType,
            message,
            responseMethod
        } = req.body;

        if (!firstName || !phone || !message) {
            return res.status(400).json({
                success: false,
                message: "Լրացրու անունը, հեռախոսահամարը և հաղորդագրությունը։"
            });
        }

        const allowedMethods = [
            "WhatsApp",
            "Telegram",
            "Հեռախոսազանգ",
            "Էլեկտրոնային փոստ",
            "Ցանկացած հարմար եղանակ"
        ];

        if (!allowedMethods.includes(responseMethod)) {
            return res.status(400).json({
                success: false,
                message: "Ընտրիր պատասխանի ստացման եղանակը։"
            });
        }

        if (responseMethod === "Էլեկտրոնային փոստ" && !email) {
            return res.status(400).json({
                success: false,
                message: "Էլեկտրոնային փոստով պատասխան ստանալու համար նշիր հասցեն։"
            });
        }

        const contactMessage = {
            id: Date.now().toString(),

            firstName: String(firstName).trim(),
            lastName: String(lastName || "").trim(),
            phone: String(phone).trim(),
            email: String(email || "").trim(),

            eventType: eventType || "",
            message: String(message).trim(),

            responseMethod,

            status: "Նոր",

            createdAt: new Date().toISOString()
        };

        const messages = readMessages();

        messages.unshift(contactMessage);
        saveMessages(messages);

        const customerName = [
            contactMessage.firstName,
            contactMessage.lastName
        ].filter(Boolean).join(" ");

        await sendTelegramMessage(
            `📩 <b>Նոր հաղորդագրություն — Magic Day</b>\n\n` +
            `👤 Անուն՝ ${escapeHTML(customerName)}\n` +
            `📞 Հեռախոս՝ ${escapeHTML(contactMessage.phone)}\n` +
            `📧 Email՝ ${escapeHTML(contactMessage.email || "Նշված չէ")}\n` +
            `🎉 Միջոցառում՝ ${escapeHTML(contactMessage.eventType || "Նշված չէ")}\n` +
            `💬 Պատասխանի եղանակ՝ ${escapeHTML(responseMethod)}\n\n` +
            `📝 Հաղորդագրություն՝ ${escapeHTML(contactMessage.message)}`
        );

        res.status(201).json({
            success: true,
            message: "Հաղորդագրությունը հաջողությամբ ուղարկվեց։"
        });

    } catch (error) {
        console.error("Contact message error:", error);

        res.status(500).json({
            success: false,
            message: "Հաղորդագրությունը ուղարկել չհաջողվեց։"
        });
    }
});

// ===============================
// ADMIN MESSAGES API
// ===============================

// Get messages

app.get("/api/messages", requireAdmin, (req, res) => {
    res.json(readMessages());
});

// Delete message

app.delete("/api/messages/:id", requireAdmin, (req, res) => {
    try {
        const messages = readMessages();

        const updated = messages.filter(
            item => String(item.id) !== String(req.params.id)
        );

        if (updated.length === messages.length) {
            return res.status(404).json({
                success: false,
                message: "Հաղորդագրությունը չի գտնվել։"
            });
        }

        saveMessages(updated);

        res.json({
            success: true,
            message: "Հաղորդագրությունը հեռացվեց։"
        });

    } catch (error) {
        console.error("Delete message error:", error);

        res.status(500).json({
            success: false,
            message: "Չհաջողվեց հեռացնել հաղորդագրությունը։"
        });
    }
});

// ===============================
// TELEGRAM CUSTOMER CONNECTION
// ===============================

// Telegram webhook

app.post("/api/telegram/webhook", async (req, res) => {
    try {
        const secret = process.env.TELEGRAM_WEBHOOK_SECRET;

        if (
            secret &&
            req.headers["x-telegram-bot-api-secret-token"] !== secret
        ) {
            return res.sendStatus(403);
        }

        const update = req.body;
        const telegramMessage = update.message;

        if (!telegramMessage || !telegramMessage.text) {
            return res.sendStatus(200);
        }

        const text = telegramMessage.text.trim();
        const chatId = telegramMessage.chat.id;

        if (!text.startsWith("/start")) {
            return res.sendStatus(200);
        }

        const parts = text.split(/\s+/);
        const token = parts[1];

        if (!token) {
            await sendTelegramMessageToChat(
                chatId,
                "Բարի գալուստ Magic Day։ ✨\n\nԿայքում ընտրեք Telegram-ը՝ որպես կապի նախընտրելի եղանակ, և լրացրեք մեր կապի ձևը։"
            );

            return res.sendStatus(200);
        }

        const messages = readMessages();

        const contact = messages.find(item =>
            item.telegramConnectToken === token &&
            item.preferredChannel === "telegram"
        );

        if (!contact) {
            await sendTelegramMessageToChat(
                chatId,
                "Այս հղումը վավեր չէ կամ արդեն օգտագործվել է։ Խնդրում ենք նորից լրացնել Magic Day-ի կապի ձևը։"
            );

            return res.sendStatus(200);
        }

        if (
            !contact.telegramTokenExpiresAt ||
            Date.now() > contact.telegramTokenExpiresAt
        ) {
            await sendTelegramMessageToChat(
                chatId,
                "Հղման վավերականության ժամկետն ավարտվել է։ Խնդրում ենք նորից լրացնել կապի ձևը։"
            );

            return res.sendStatus(200);
        }

        contact.telegramChatId = String(chatId);
        contact.telegramConnectToken = "";
        contact.telegramTokenExpiresAt = null;

        contact.autoReply = {
            status: "sent",
            message: "Ավտոմատ պատասխանը ուղարկվել է Telegram-ով։",
            sentAt: new Date().toISOString()
        };

        saveMessages(messages);

        await sendTelegramMessageToChat(
            chatId,
            AUTO_REPLY_TEXT
        );

        return res.sendStatus(200);

    } catch (error) {
        console.error("Telegram webhook error:", error);
        return res.sendStatus(200);
    }
});

// Send message directly to Telegram chat

async function sendTelegramMessageToChat(chatId, message) {
    const token = process.env.TELEGRAM_BOT_TOKEN;

    if (!token) {
        throw new Error("TELEGRAM_BOT_TOKEN-ը կարգավորված չէ։");
    }

    const response = await fetch(
        `https://api.telegram.org/bot${token}/sendMessage`,
        {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                chat_id: chatId,
                text: message
            })
        }
    );

    const result = await response.json();

    if (!response.ok || !result.ok) {
        console.error("Telegram customer reply error:", result);
        throw new Error("Telegram հաղորդագրությունը չուղարկվեց։");
    }

    return result;
}

// ===============================
// ERROR HANDLER
// ===============================

app.use((error, req, res, next) => {
    console.error("Server error:", error);

    if (error instanceof multer.MulterError) {
        return res.status(400).json({
            success: false,
            message: error.code === "LIMIT_FILE_SIZE"
                ? "Նկարի չափը չի կարող գերազանցել 5MB-ը։"
                : error.message
        });
    }

    res.status(500).json({
        success: false,
        message: error.message || "Սերվերի սխալ։"
    });
});

// ===============================
// START SERVER
// ===============================

app.listen(PORT, () => {
    console.log(`Magic Day server is running on port ${PORT}`);
});
