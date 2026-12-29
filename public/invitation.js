
const API_BASE = "";

const formatPrice = (price) =>
    new Intl.NumberFormat("hy-AM").format(price) + " ֏";

let invitation = null;
let basePrice = 0;

const params = new URLSearchParams(window.location.search);
const invitationId = params.get("id");

const orderForm = document.getElementById("detailOrderForm");
const extraOptions = document.querySelectorAll(".extra-checkbox");

const basePriceElement = document.getElementById("detailBasePrice");
const extraPriceElement = document.getElementById("detailExtraPrice");
const totalPriceElement = document.getElementById("detailTotalPrice");

const messageElement = document.getElementById("detailFormMessage");
const submitButton = document.getElementById("detailSubmit");


// Գնի հաշվարկ՝ զեղչով

function calculateFinalPrice(item) {
    const price = Number(item.price) || 0;
    const discountValue = Number(item.discountValue) || 0;

    if (item.discountType === "percent") {
        return Math.max(0, Math.round(price - price * discountValue / 100));
    }

    if (item.discountType === "fixed") {
        return Math.max(0, price - discountValue);
    }

    return price;
}


// Գնի ցուցադրում

function updatePrice() {
    const selectedExtras = [...extraOptions].filter(option => option.checked);

    const extrasTotal = selectedExtras.reduce((sum, option) => {
        return sum + (Number(option.dataset.price) || 0);
    }, 0);

    const total = basePrice + extrasTotal;

    if (basePriceElement) {
        basePriceElement.textContent = formatPrice(basePrice);
    }

    if (extraPriceElement) {
        extraPriceElement.textContent = formatPrice(extrasTotal);
    }

    if (totalPriceElement) {
        totalPriceElement.textContent = formatPrice(total);
    }

    return {
        selectedExtras: selectedExtras.map(option => ({
            name: option.dataset.name,
            price: Number(option.dataset.price) || 0
        })),
        extrasTotal,
        total
    };
}


// Հրավիրատոմսի տվյալների ցուցադրում

function renderInvitation(item) {
    invitation = item;
    basePrice = calculateFinalPrice(item);

    const image = document.getElementById("productImage");
    const name = document.getElementById("productName");
    const price = document.getElementById("productPrice");
    const description = document.getElementById("productDescription");
    const characteristics = document.getElementById("productCharacteristics");

    if (image) {
        image.src = item.image || "MagicDay.png";
        image.alt = item.name || "Հրավիրատոմս";
    }

    if (name) {
        name.textContent = item.name || "Հրավիրատոմս";
    }

    if (price) {
        price.textContent = formatPrice(basePrice);
    }

    if (description) {
        description.textContent = item.description || "";
    }

    if (characteristics) {
        characteristics.replaceChildren();

        let items = item.characteristics || [];

        if (typeof items === "string") {
            items = items.split("\n").filter(Boolean);
        }

        if (Array.isArray(items)) {
            const list = document.createElement("ul");

            items.forEach(text => {
                const li = document.createElement("li");
                li.textContent = text;
                list.appendChild(li);
            });

            characteristics.appendChild(list);
        }
    }

    updatePrice();
}


// Հրավիրատոմսի բեռնում

async function loadInvitation() {
    try {
        if (!invitationId) {
            throw new Error("Հրավիրատոմսը չի գտնվել։");
        }

        const response = await fetch(`${API_BASE}/api/invitations`);

        if (!response.ok) {
            throw new Error("Չհաջողվեց բեռնել հրավիրատոմսերը։");
        }

        const invitations = await response.json();

        const item = invitations.find(
            invitation => String(invitation.id) === String(invitationId)
        );

        if (!item) {
            throw new Error("Այս հրավիրատոմսը գոյություն չունի։");
        }

        renderInvitation(item);

    } catch (error) {
        console.error(error);

        const container = document.querySelector(".product-layout");

        if (container) {
            container.innerHTML = `
                <div class="page-error">
                    <h2>Հրավիրատոմսը հասանելի չէ</h2>
                    <p>${error.message}</p>
                    <a href="catalog.html" class="btn btn-primary">
                        Վերադառնալ հրավիրատոմսերին
                    </a>
                </div>
            `;
        }
    }
}


// Լեզուների ընտրություն՝ երկուսից միայն մեկը

const languageOptions = document.querySelectorAll(
    'input[name="language"]'
);

languageOptions.forEach(input => {
    input.addEventListener("change", function () {
        if (this.checked) {
            languageOptions.forEach(other => {
                if (other !== this) {
                    other.checked = false;
                }
            });
        }

        updatePrice();
    });
});


// Հավելումների գնի թարմացում

extraOptions.forEach(option => {
    option.addEventListener("change", updatePrice);
});


// Պատվերի տվյալների հավաքում

function getOrderData() {
    const priceData = updatePrice();

    const customerName = document.getElementById("detailCustomerName").value.trim();
    const customerPhone = document.getElementById("detailCustomerPhone").value.trim();
    const customerEmail = document.getElementById("detailCustomerEmail").value.trim();
    const customerMessage = document.getElementById("detailCustomerMessage").value.trim();

    return {
        invitationId: invitation.id,
        invitationName: invitation.name,
        customerName,
        customerPhone,
        customerEmail,
        customerMessage,
        basePrice,
        extraOptions: priceData.selectedExtras,
        extraPrice: priceData.extrasTotal,
        totalPrice: priceData.total
    };
}


// Պատվերի ամփոփման էջի բացում

function openOrderSummary(order) {
    sessionStorage.setItem("magicDayPendingOrder", JSON.stringify(order));

    window.location.href = "order-summary.html";
}


// Պատվերի ձև

if (orderForm) {
    orderForm.addEventListener("submit", function (event) {
        event.preventDefault();

        if (!invitation) {
            messageElement.textContent = "Հրավիրատոմսի տվյալները դեռ չեն բեռնվել։";
            return;
        }

        const order = getOrderData();

        if (!order.customerName || !order.customerPhone) {
            messageElement.textContent = "Խնդրում ենք լրացնել պարտադիր դաշտերը։";
            return;
        }

        openOrderSummary(order);
    });
}


// Սկզբնական բեռնում

loadInvitation();

const showOrderFormButton = document.getElementById("showOrderForm");
const orderFormSection = document.getElementById("orderFormSection");

if (showOrderFormButton && orderFormSection) {
    showOrderFormButton.addEventListener("click", () => {
        orderFormSection.hidden = false;

        orderFormSection.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    });
}