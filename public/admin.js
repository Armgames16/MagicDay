
const API_BASE = "";

let adminPassword = "";
let invitations = [];
let orders = [];
let messages = [];
let editingId = null;

// DOM ELEMENTS
const loginPanel = document.getElementById("adminLogin");
const dashboard = document.getElementById("adminDashboard");
const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");
const passwordInput = document.getElementById("adminPassword");

const invitationForm = document.getElementById("invitationForm");
const invitationList = document.getElementById("adminInvitationsList");
const ordersList = document.getElementById("adminOrdersList");
const messagesList = document.getElementById("adminMessagesList");

const imageInput = document.getElementById("invCover");
const imagePreview = document.getElementById("imagePreview");
const imagePreviewImg = document.getElementById("imagePreviewImg");

const formMessage = document.getElementById("invFormMessage");
const saveButton = document.getElementById("saveInvitationBtn");
const cancelEditButton = document.getElementById("cancelEditBtn");


// HELPERS
function formatPrice(price) {
    return new Intl.NumberFormat("hy-AM").format(Number(price) || 0) + " ֏";
}

function createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) element.className = className;
    if (text !== undefined && text !== null) {
        element.textContent = String(text);
    }

    return element;
}

function formatDate(value) {
    if (!value) return "Ամսաթիվ նշված չէ";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Ամսաթիվ նշված չէ";
    }

    return date.toLocaleString("hy-AM");
}

async function adminFetch(url, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set("x-admin-password", adminPassword);

    if (options.body && !(options.body instanceof FormData)) {
        headers.set("Content-Type", "application/json");
    }

    const response = await fetch(`${API_BASE}${url}`, {
        ...options,
        headers
    });

    if (response.status === 401 || response.status === 403) {
        throw new Error("Գաղտնաբառը սխալ է կամ մուտքի իրավունքը բացակայում է։");
    }

    return response;
}

async function getJson(response, defaultMessage) {
    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error(defaultMessage);
    }

    if (!response.ok) {
        throw new Error(result.message || defaultMessage);
    }

    return result;
}


// LOGIN
if (loginForm) {
    loginForm.addEventListener("submit", async event => {
        event.preventDefault();

        adminPassword = passwordInput.value;

        const button = loginForm.querySelector("button");

        if (button) {
            button.disabled = true;
            button.textContent = "Ստուգվում է...";
        }

        loginMessage.textContent = "";

        try {
            const response = await adminFetch("/api/orders");

            await getJson(response, "Մուտքը չհաջողվեց։");

            loginPanel.style.display = "none";
            dashboard.style.display = "block";

            await Promise.all([
                loadInvitations(),
                loadOrders(),
                loadMessages()
            ]);

        } catch (error) {
            adminPassword = "";

            loginMessage.textContent = error.message || "Մուտքը չհաջողվեց։";

        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = "Մուտք գործել";
            }
        }
    });
}


// LOGOUT
const logoutButton = document.getElementById("logoutBtn");

if (logoutButton) {
    logoutButton.addEventListener("click", () => {
        adminPassword = "";
        invitations = [];
        orders = [];
        messages = [];
        editingId = null;

        dashboard.style.display = "none";
        loginPanel.style.display = "block";

        passwordInput.value = "";
        loginMessage.textContent = "";

        resetInvitationForm();
    });
}


// IMAGE PREVIEW
if (imageInput) {
    imageInput.addEventListener("change", () => {
        const file = imageInput.files[0];

        if (!file) {
            imagePreview.style.display = "none";
            return;
        }

        if (!file.type.startsWith("image/")) {
            showFormMessage("Ընտրեք նկարային ֆայլ։", true);
            imageInput.value = "";
            imagePreview.style.display = "none";
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            showFormMessage("Նկարի չափը չպետք է գերազանցի 5 MB-ը։", true);
            imageInput.value = "";
            imagePreview.style.display = "none";
            return;
        }

        const reader = new FileReader();

        reader.onload = () => {
            imagePreviewImg.src = reader.result;
            imagePreview.style.display = "flex";
        };

        reader.readAsDataURL(file);
    });
}


// PRICE PREVIEW
function calculateFinalPrice(item) {
    const price = Math.max(0, Number(item.price) || 0);
    const discount = Math.max(0, Number(item.discountValue) || 0);

    if (item.discountType === "percent") {
        return Math.max(0, Math.round(price - price * Math.min(discount, 100) / 100));
    }

    if (item.discountType === "fixed") {
        return Math.max(0, price - discount);
    }

    return price;
}

function updatePricePreview() {
    const price = Number(document.getElementById("invPrice")?.value) || 0;
    const type = document.getElementById("invDiscountType")?.value || "none";
    const discount = Number(document.getElementById("invDiscountValue")?.value) || 0;

    const finalPrice = calculateFinalPrice({
        price,
        discountType: type,
        discountValue: discount
    });

    document.getElementById("previewOriginalPrice").textContent = formatPrice(price);
    document.getElementById("previewFinalPrice").textContent = formatPrice(finalPrice);
}

["invPrice", "invDiscountType", "invDiscountValue"].forEach(id => {
    document.getElementById(id)?.addEventListener("input", updatePricePreview);
    document.getElementById(id)?.addEventListener("change", updatePricePreview);
});


// FORM MESSAGE
function showFormMessage(message, isError = false) {
    if (!formMessage) return;

    formMessage.textContent = message;
    formMessage.style.color = isError ? "#A34B42" : "#557A5B";
}


// RESET INVITATION FORM
function resetInvitationForm() {
    invitationForm.reset();
    editingId = null;

    document.getElementById("invFormTitle").textContent = "Ավելացնել հրավիրատոմս";
    saveButton.textContent = "Պահպանել";
    cancelEditButton.style.display = "none";

    imagePreview.style.display = "none";
    imagePreviewImg.src = "";

    showFormMessage("");
    updatePricePreview();
}


// EDIT INVITATION
function editInvitation(item) {
    editingId = item.id;

    document.getElementById("invName").value = item.name || "";
    document.getElementById("invCategory").value = item.category || "other";
    document.getElementById("invProjectUrl").value = item.projectUrl || "";
    document.getElementById("invDescription").value = item.description || "";

    const characteristics = Array.isArray(item.characteristics)
        ? item.characteristics.join("\n")
        : "";

    document.getElementById("invCharacteristics").value = characteristics;
    document.getElementById("invPrice").value = item.price || 0;
    document.getElementById("invDiscountType").value = item.discountType || "none";
    document.getElementById("invDiscountValue").value = item.discountValue || 0;

    imageInput.value = "";

    if (item.image) {
        imagePreviewImg.src = item.image;
        imagePreview.style.display = "flex";
    } else {
        imagePreviewImg.src = "";
        imagePreview.style.display = "none";
    }

    document.getElementById("invFormTitle").textContent = "Խմբագրել հրավիրատոմսը";
    saveButton.textContent = "Պահպանել փոփոխությունները";
    cancelEditButton.style.display = "inline-flex";

    showFormMessage("Խմբագրման ռեժիմ։");
    updatePricePreview();

    invitationForm.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}


// SAVE INVITATION
if (invitationForm) {
    invitationForm.addEventListener("submit", async event => {
        event.preventDefault();

        const name = document.getElementById("invName").value.trim();
        const projectUrl = document.getElementById("invProjectUrl").value.trim();

        if (!name || !projectUrl) {
            showFormMessage("Լրացրեք անունը և նախագծի հղումը։", true);
            return;
        }

        try {
            const parsedUrl = new URL(projectUrl);

            if (!["http:", "https:"].includes(parsedUrl.protocol)) {
                throw new Error();
            }
        } catch {
            showFormMessage("Մուտքագրեք ճիշտ http կամ https հղում։", true);
            return;
        }

        const formData = new FormData();

        formData.append("name", name);
        formData.append("category", document.getElementById("invCategory").value);
        formData.append("projectUrl", projectUrl);
        formData.append("description", document.getElementById("invDescription").value);
        formData.append("characteristics", document.getElementById("invCharacteristics").value);
        formData.append("price", document.getElementById("invPrice").value || "0");
        formData.append("discountType", document.getElementById("invDiscountType").value);
        formData.append("discountValue", document.getElementById("invDiscountValue").value || "0");

        if (imageInput.files[0]) {
            formData.append("cover", imageInput.files[0]);
        }

        const isEditing = Boolean(editingId);

        const endpoint = isEditing
            ? `/api/invitations/${encodeURIComponent(editingId)}`
            : "/api/invitations";

        const method = isEditing ? "PUT" : "POST";

        saveButton.disabled = true;
        saveButton.textContent = "Պահպանվում է...";

        try {
            const response = await adminFetch(endpoint, {
                method,
                body: formData
            });

            await getJson(response, "Չհաջողվեց պահպանել հրավիրատոմսը։");

            resetInvitationForm();

            showFormMessage(
                isEditing
                    ? "Փոփոխությունները հաջողությամբ պահպանվեցին։"
                    : "Նոր հրավիրատոմսը հաջողությամբ ավելացվեց։"
            );

            await loadInvitations();

        } catch (error) {
            showFormMessage(error.message || "Սերվերի սխալ։", true);

        } finally {
            saveButton.disabled = false;

            if (!editingId) {
                saveButton.textContent = "Պահպանել";
            } else {
                saveButton.textContent = "Պահպանել փոփոխությունները";
            }
        }
    });
}


// CANCEL EDIT
cancelEditButton.addEventListener("click", resetInvitationForm);


// LOAD INVITATIONS
async function loadInvitations() {
    invitationList.textContent = "Բեռնվում են հրավիրատոմսերը...";

    try {
        const response = await adminFetch("/api/invitations");
        invitations = await getJson(response, "Չհաջողվեց բեռնել հրավիրատոմսերը։");

        if (!Array.isArray(invitations)) {
            throw new Error("Հրավիրատոմսերի տվյալները սխալ են։");
        }

        renderInvitations();

    } catch (error) {
        invitationList.textContent = error.message;
    }
}


// CATEGORY NAME
function getCategoryName(category) {
    const names = {
        wedding: "Հարսանիք",
        baptism: "Մկրտություն",
        engagement: "Նշանադրություն",
        birthday: "Ծնունդ",
        commercial: "Գործնական",
        other: "Այլ"
    };

    return names[category] || "Այլ";
}


// RENDER INVITATIONS
function renderInvitations() {
    invitationList.replaceChildren();

    if (!invitations.length) {
        invitationList.appendChild(
            createElement("p", "admin-empty", "Դեռ հրավիրատոմսեր չկան։")
        );
        return;
    }

    invitations.forEach(item => {
        const card = createElement("div", "admin-item-card");

        const image = document.createElement("img");
        image.src = item.image || "MagicDay.png";
        image.alt = item.name || "Հրավիրատոմս";

        image.onerror = () => {
            image.src = "MagicDay.png";
        };

        const info = createElement("div", "admin-item-info");

        info.appendChild(createElement("h3", "", item.name || "Անվերնագիր"));
        info.appendChild(createElement("p", "", getCategoryName(item.category)));
        info.appendChild(
            createElement("p", "", `Գին՝ ${formatPrice(item.finalPrice ?? calculateFinalPrice(item))}`)
        );

        const actions = createElement("div", "admin-item-actions");

        const editButton = createElement("button", "btn btn-outline", "Խմբագրել");
        editButton.type = "button";
        editButton.addEventListener("click", () => editInvitation(item));

        const deleteButton = createElement("button", "btn btn-danger", "Ջնջել");
        deleteButton.type = "button";
        deleteButton.addEventListener("click", () => deleteInvitation(item.id));

        actions.append(editButton, deleteButton);
        info.appendChild(actions);

        card.append(image, info);
        invitationList.appendChild(card);
    });
}


// DELETE INVITATION
async function deleteInvitation(id) {
    if (!confirm("Վստա՞հ եք, որ ցանկանում եք ջնջել այս հրավիրատոմսը։")) {
        return;
    }

    try {
        const response = await adminFetch(
            `/api/invitations/${encodeURIComponent(id)}`,
            { method: "DELETE" }
        );

        await getJson(response, "Չհաջողվեց ջնջել հրավիրատոմսը։");

        if (String(editingId) === String(id)) {
            resetInvitationForm();
        }

        await loadInvitations();

    } catch (error) {
        alert(error.message);
    }
}


// LOAD ORDERS
async function loadOrders() {
    ordersList.textContent = "Բեռնվում են պատվերները...";

    try {
        const response = await adminFetch("/api/orders");
        orders = await getJson(response, "Չհաջողվեց բեռնել պատվերները։");

        if (!Array.isArray(orders)) {
            throw new Error("Պատվերների տվյալները սխալ են։");
        }

        renderOrders();

    } catch (error) {
        ordersList.textContent = error.message;
    }
}


// RENDER ORDERS
function renderOrders() {
    ordersList.replaceChildren();

    if (!orders.length) {
        ordersList.appendChild(
            createElement("p", "admin-empty", "Դեռ պատվերներ չկան։")
        );
        return;
    }

    orders.forEach(order => {
        const card = createElement("div", "admin-order-card");

        const heading = createElement("div", "admin-order-heading");

        heading.appendChild(
            createElement("h3", "", order.name || "Անանուն հաճախորդ")
        );

        heading.appendChild(
            createElement("span", "admin-order-date", formatDate(order.createdAt))
        );

        const details = createElement("div", "admin-order-details");

        details.appendChild(createElement("p", "", `Հեռախոս՝ ${order.phone || "—"}`));
        details.appendChild(createElement("p", "", `Էլ․ փոստ՝ ${order.email || "—"}`));
        details.appendChild(createElement("p", "", `Հրավիրատոմս՝ ${order.invitation || "—"}`));

        if (Array.isArray(order.extraOptions) && order.extraOptions.length) {
            const extras = order.extraOptions
                .map(extra => `${extra.name} (${formatPrice(extra.price)})`)
                .join(", ");

            details.appendChild(
                createElement("p", "", `Հավելումներ՝ ${extras}`)
            );
        }

        details.appendChild(
            createElement("p", "", `Հիմնական գին՝ ${formatPrice(order.basePrice)}`)
        );

        details.appendChild(
            createElement("p", "", `Հավելումների գին՝ ${formatPrice(order.extraPrice)}`)
        );

        details.appendChild(
            createElement("p", "admin-order-total", `Ընդհանուր՝ ${formatPrice(order.totalPrice)}`)
        );

        if (order.message) {
            details.appendChild(
                createElement("p", "", `Նշումներ՝ ${order.message}`)
            );
        }

        const deleteButton = createElement(
            "button",
            "admin-danger-button",
            "Ջնջել պատվերը"
        );

        deleteButton.type = "button";
        deleteButton.addEventListener("click", () => deleteOrder(order.id));

        card.append(heading, details, deleteButton);
        ordersList.appendChild(card);
    });
}


// DELETE ORDER
async function deleteOrder(id) {
    if (!confirm("Ջնջե՞լ այս պատվերը։")) return;

    try {
        const response = await adminFetch(
            `/api/orders/${encodeURIComponent(id)}`,
            { method: "DELETE" }
        );

        await getJson(response, "Չհաջողվեց ջնջել պատվերը։");

        await loadOrders();

    } catch (error) {
        alert(error.message);
    }
}


// LOAD MESSAGES
async function loadMessages() {
    messagesList.textContent = "Բեռնվում են հաղորդագրությունները...";

    try {
        const response = await adminFetch("/api/messages");
        messages = await getJson(response, "Չհաջողվեց բեռնել հաղորդագրությունները։");

        if (!Array.isArray(messages)) {
            throw new Error("Հաղորդագրությունների տվյալները սխալ են։");
        }

        renderMessages();

    } catch (error) {
        messagesList.textContent = error.message;
    }
}


// RENDER MESSAGES
function renderMessages() {
    messagesList.replaceChildren();

    if (!messages.length) {
        messagesList.appendChild(
            createElement("p", "admin-empty", "Դեռ հաղորդագրություններ չկան։")
        );
        return;
    }

    messages.forEach(item => {
        const card = createElement("div", "admin-order-card");

        const heading = createElement("div", "admin-order-heading");

        const fullName = `${item.firstName || ""} ${item.lastName || ""}`.trim();

        heading.appendChild(
            createElement("h3", "", fullName || "Անանուն հաճախորդ")
        );

        heading.appendChild(
            createElement("span", "admin-order-date", formatDate(item.createdAt))
        );

        const details = createElement("div", "admin-order-details");

        details.appendChild(
            createElement("p", "", `Հեռախոս՝ ${item.phone || "—"}`)
        );

        details.appendChild(
            createElement("p", "", `Էլ․ փոստ՝ ${item.email || "—"}`)
        );

        details.appendChild(
            createElement("p", "", `Միջոցառում՝ ${item.eventType || "—"}`)
        );

        details.appendChild(
            createElement("p", "", `Հաղորդագրություն՝ ${item.message || "—"}`)
        );

        const deleteButton = createElement(
            "button",
            "admin-danger-button",
            "Ջնջել հաղորդագրությունը"
        );

        deleteButton.type = "button";
        deleteButton.addEventListener("click", () => deleteMessage(item.id));

        card.append(heading, details, deleteButton);
        messagesList.appendChild(card);
    });
}


// DELETE MESSAGE
async function deleteMessage(id) {
    if (!confirm("Վստա՞հ եք, որ ցանկանում եք ջնջել հաղորդագրությունը։")) {
        return;
    }

    try {
        const response = await adminFetch(
            `/api/messages/${encodeURIComponent(id)}`,
            { method: "DELETE" }
        );

        await getJson(response, "Չհաջողվեց ջնջել հաղորդագրությունը։");

        await loadMessages();

    } catch (error) {
        alert(error.message);
    }
}


// TAB SWITCHING
document.querySelectorAll(".admin-tab[data-tab]").forEach(tab => {
    tab.addEventListener("click", async () => {
        const target = tab.dataset.tab;

        document.querySelectorAll(".admin-tab").forEach(item => {
            item.classList.toggle("active", item === tab);
        });

        document.querySelectorAll(".admin-panel").forEach(panel => {
            panel.classList.toggle(
                "active",
                panel.id === `${target}Panel`
            );
        });

        if (target === "orders") {
            await loadOrders();
        }

        if (target === "messages") {
            await loadMessages();
        }
    });
});


// REFRESH BUTTONS
document.getElementById("refreshOrdersBtn")
    ?.addEventListener("click", loadOrders);

document.getElementById("refreshMessagesBtn")
    ?.addEventListener("click", loadMessages);


// INITIAL PRICE
updatePricePreview();
