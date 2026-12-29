
const API_BASE = "";

const STORAGE_KEY = "magicDayPendingOrder";

const formatPrice = (price) =>
    new Intl.NumberFormat("hy-AM").format(Number(price) || 0) + " ֏";

const order = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "null");

const $ = (id) => document.getElementById(id);

function showError(message) {
    const card = $("summaryCard");

    card.replaceChildren();

    const heading = document.createElement("h2");
    heading.textContent = "Պատվերը հասանելի չէ";

    const paragraph = document.createElement("p");
    paragraph.textContent = message;

    const link = document.createElement("a");
    link.href = "catalog.html";
    link.className = "btn btn-primary";
    link.textContent = "Վերադառնալ հրավիրատոմսերին";

    card.append(heading, paragraph, link);
}

function renderSummary() {
    if (!order) {
        showError("Պատվերի տվյալները չեն գտնվել։ Խնդրում ենք նորից լրացնել պատվերի ձևը։");
        return;
    }

    $("summaryInvitation").textContent = order.invitationName || "—";
    $("summaryBasePrice").textContent = formatPrice(order.basePrice);

    $("summaryName").textContent = order.customerName || "—";
    $("summaryPhone").textContent = order.customerPhone || "—";
    $("summaryEmail").textContent = order.customerEmail || "—";
    $("summaryMessage").textContent = order.customerMessage || "—";

    const extrasContainer = $("summaryExtras");
    extrasContainer.replaceChildren();

    if (Array.isArray(order.extraOptions) && order.extraOptions.length) {
        order.extraOptions.forEach(extra => {
            const row = document.createElement("div");
            row.className = "summary-row";

            const name = document.createElement("span");
            name.textContent = extra.name;

            const price = document.createElement("strong");
            price.textContent = formatPrice(extra.price);

            row.append(name, price);
            extrasContainer.appendChild(row);
        });
    } else {
        const empty = document.createElement("p");
        empty.textContent = "Հավելումներ չեն ընտրվել։";
        extrasContainer.appendChild(empty);
    }

    $("summaryTotal").textContent = formatPrice(order.totalPrice);
}


// Պատվերի վերջնական հաստատում

async function confirmOrder() {
    if (!order) return;

    const button = $("confirmOrderBtn");

    button.disabled = true;
    button.textContent = "Ուղարկվում է...";

    try {
        const response = await fetch(`${API_BASE}/api/orders`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                name: order.customerName,
                phone: order.customerPhone,
                email: order.customerEmail,
                message: order.customerMessage,
                invitation: order.invitationName,
                invitationId: order.invitationId,
                basePrice: order.basePrice,
                extraOptions: order.extraOptions,
                extraPrice: order.extraPrice,
                totalPrice: order.totalPrice
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || result.message || "Պատվերը չհաջողվեց ուղարկել։");
        }

        sessionStorage.removeItem(STORAGE_KEY);

        const card = $("summaryCard");

        card.replaceChildren();

        const content = document.createElement("div");
        content.className = "summary-heading";

        const label = document.createElement("span");
        label.className = "section-label";
        label.textContent = "MAGIC DAY";

        const title = document.createElement("h1");
        title.textContent = "Շնորհակալություն պատվերի համար։";

        const description = document.createElement("p");
        description.textContent = "Ձեր պատվերը հաջողությամբ ընդունվել է։ Մեր թիմը շուտով կկապվի ձեզ հետ։";

        const homeLink = document.createElement("a");
        homeLink.href = "index.html";
        homeLink.className = "btn btn-primary";
        homeLink.textContent = "Վերադառնալ գլխավոր էջ";

        content.append(label, title, description, homeLink);
        card.appendChild(content);

    } catch (error) {
        console.error(error);

        button.disabled = false;
        button.textContent = "Կրկին փորձել";

        alert(error.message || "Սխալ տեղի ունեցավ։ Խնդրում ենք կրկին փորձել։");
    }
}


// Կոճակի իրադարձություն

const confirmButton = $("confirmOrderBtn");

if (confirmButton) {
    confirmButton.addEventListener("click", confirmOrder);
}


// Սկզբնական ցուցադրում

renderSummary();
