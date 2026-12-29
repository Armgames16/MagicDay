
document.addEventListener("DOMContentLoaded", () => {
    const productsGrid = document.getElementById("productsGrid");
    const catalogEmpty = document.getElementById("catalogEmpty");
    const resultsCount = document.getElementById("resultsCount");

    const priceFilter = document.getElementById("priceFilter");
    const sortFilter = document.getElementById("sortFilter");
    const resetFilters = document.getElementById("resetFilters");

    const previewModal = document.getElementById("previewModal");
    const previewFrame = document.getElementById("previewFrame");
    const closePreview = document.getElementById("closePreview");

    if (!productsGrid) return;

    let invitations = [];
    let selectedCategory = "all";

    const categoryNames = {
        wedding: "Հարսանիք",
        baptism: "Մկրտություն",
        engagement: "Նշանադրություն",
        birthday: "Ծննդյան տարեդարձ",
        commercial: "Կորպորատիվ",
        other: "Այլ"
    };

    // Անվտանգ HTML տեքստ
    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    // Անվտանգ հղումներ
    function safeURL(value) {
        if (!value) return "";

        try {
            const url = new URL(value, window.location.origin);

            if (
                url.protocol !== "http:" &&
                url.protocol !== "https:"
            ) {
                return "";
            }

            return url.href;
        } catch {
            return "";
        }
    }

    // Գնի ձևավորում
    function formatPrice(price) {
        return Number(price || 0).toLocaleString("hy-AM") + " ֏";
    }

    // Զեղչված գնի հաշվարկ
    function getFinalPrice(invitation) {
        const price = Number(invitation.price) || 0;
        const discountValue = Number(invitation.discountValue) || 0;

        if (invitation.discountType === "percent") {
            return Math.max(
                0,
                Math.round(price - price * discountValue / 100)
            );
        }

        if (invitation.discountType === "fixed") {
            return Math.max(0, price - discountValue);
        }

        return price;
    }

    // Կատեգորիայի համեմատություն
    function normalizeCategory(category) {
        return String(category || "")
            .trim()
            .toLowerCase();
    }

    function getCategoryName(category) {
        const normalized = normalizeCategory(category);

        return categoryNames[normalized] || category || "Այլ";
    }

    // URL-ից ստանալ կատեգորիան
    function readCategoryFromURL() {
        const params = new URLSearchParams(window.location.search);
        const category = params.get("category");

        if (
            category &&
            Object.prototype.hasOwnProperty.call(categoryNames, category)
        ) {
            selectedCategory = category;
        }
    }

    function updateCategoryButtons() {
        document.querySelectorAll(".category-filter").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.category === selectedCategory
            );
        });
    }

    // Հրավիրատոմսի քարտ
    function createProductCard(invitation) {
        const id = invitation.id;
        const name = invitation.name || "Թվային հրավիրատոմս";
        const category = getCategoryName(invitation.category);

        const originalPrice = Number(invitation.price) || 0;
        const finalPrice = getFinalPrice(invitation);

        const image = safeURL(invitation.image);
        const projectUrl = safeURL(invitation.projectUrl);

        const hasDiscount = finalPrice < originalPrice;

        const detailURL =
            "invitation.html?id=" + encodeURIComponent(id);

        const imageHTML = image
            ? `<img src="${escapeHTML(image)}"
                    alt="${escapeHTML(name)}"
                    loading="lazy"
                    onerror="this.style.display='none'">`
            : `<div class="product-image-placeholder">
                    Magic Day
               </div>`;

        const discountHTML = hasDiscount
            ? `<span class="product-discount">Զեղչ</span>`
            : "";

        const priceHTML = hasDiscount
            ? `<div class="product-price">
                    <span class="old-price">${formatPrice(originalPrice)}</span>
                    <strong>${formatPrice(finalPrice)}</strong>
               </div>`
            : `<div class="product-price">
                    ${formatPrice(finalPrice)}
               </div>`;

        const previewButton = projectUrl
            ? `<button type="button"
                       class="preview-product"
                       data-preview="${escapeHTML(projectUrl)}">
                    Դիտել
               </button>`
            : "";

        return `
            <article class="product-card">

                <div class="product-image">
                    ${imageHTML}
                    ${discountHTML}
                </div>

                <div class="product-info">

                    <div class="product-category">
                        ${escapeHTML(category)}
                    </div>

                    <h3>${escapeHTML(name)}</h3>

                    ${priceHTML}

                    <div class="product-actions">

                        ${previewButton}

                        <a href="${detailURL}">
                            Ավելին
                        </a>

                    </div>

                </div>

            </article>
        `;
    }

    // Գնի ֆիլտր
    function matchesPrice(price) {
        if (!priceFilter || priceFilter.value === "all") {
            return true;
        }

        const [min, max] = priceFilter.value.split("-").map(Number);

        return price >= min && price <= max;
    }

    // Կատեգորիայի ֆիլտր
    function matchesCategory(invitation) {
        if (selectedCategory === "all") {
            return true;
        }

        return normalizeCategory(invitation.category) === selectedCategory;
    }

    // Տեսակավորում
    function sortInvitations(items) {
        const sortValue = sortFilter?.value || "default";

        const sorted = [...items];

        switch (sortValue) {
            case "price-low":
                sorted.sort(
                    (a, b) => getFinalPrice(a) - getFinalPrice(b)
                );
                break;

            case "price-high":
                sorted.sort(
                    (a, b) => getFinalPrice(b) - getFinalPrice(a)
                );
                break;

            case "name":
                sorted.sort((a, b) =>
                    String(a.name || "").localeCompare(
                        String(b.name || ""),
                        "hy"
                    )
                );
                break;
        }

        return sorted;
    }

    // Ցուցադրել հրավիրատոմսերը
    function renderInvitations() {
        let filtered = invitations.filter(invitation => {
            return (
                matchesCategory(invitation) &&
                matchesPrice(getFinalPrice(invitation))
            );
        });

        filtered = sortInvitations(filtered);

        productsGrid.innerHTML = filtered
            .map(createProductCard)
            .join("");

        if (resultsCount) {
            resultsCount.textContent =
                `${filtered.length} հրավիրատոմս`;
        }

        if (catalogEmpty) {
            catalogEmpty.hidden = filtered.length !== 0;
        }

        productsGrid.hidden = filtered.length === 0;
    }

    // Բեռնել հրավիրատոմսերը սերվերից
    async function loadInvitations() {
        productsGrid.innerHTML = `
            <div class="catalog-loading">
                Հրավիրատոմսերը բեռնվում են...
            </div>
        `;

        try {
            const response = await fetch("/api/invitations", {
                method: "GET",
                headers: {
                    "Accept": "application/json"
                }
            });

            if (!response.ok) {
                throw new Error("Չհաջողվեց բեռնել հրավիրատոմսերը։");
            }

            const data = await response.json();

            invitations = Array.isArray(data)
                ? data
                : Array.isArray(data.invitations)
                    ? data.invitations
                    : [];

            renderInvitations();

        } catch (error) {
            console.error("Magic Day catalog error:", error);

            productsGrid.innerHTML = `
                <div class="catalog-error">
                    <h3>Տեղի ունեցավ սխալ</h3>
                    <p>
                        Չհաջողվեց բեռնել հրավիրատոմսերը։
                        Խնդրում ենք թարմացնել էջը։
                    </p>
                    <button type="button" id="retryCatalog" class="btn">
                        Կրկին փորձել
                    </button>
                </div>
            `;

            if (resultsCount) {
                resultsCount.textContent = "";
            }

            if (catalogEmpty) {
                catalogEmpty.hidden = true;
            }

            document.getElementById("retryCatalog")
                ?.addEventListener("click", loadInvitations);
        }
    }

    // Կատեգորիաների կոճակներ
    document.querySelectorAll(".category-filter").forEach(button => {
        button.addEventListener("click", () => {
            selectedCategory = button.dataset.category;

            document.querySelectorAll(".category-filter").forEach(item => {
                item.classList.remove("active");
            });

            button.classList.add("active");

            renderInvitations();
        });
    });

    // Գնի ֆիլտր
    priceFilter?.addEventListener("change", renderInvitations);

    // Տեսակավորում
    sortFilter?.addEventListener("change", renderInvitations);

    // Մաքրել ֆիլտրերը
    resetFilters?.addEventListener("click", () => {
        selectedCategory = "all";

        if (priceFilter) {
            priceFilter.value = "all";
        }

        if (sortFilter) {
            sortFilter.value = "default";
        }

        history.replaceState(
            {},
            "",
            window.location.pathname
        );

        updateCategoryButtons();
        renderInvitations();
    });

    // Բացել նախադիտումը
    function openPreview(url) {
        if (!previewModal || !previewFrame || !url) return;

        previewFrame.src = url;

        previewModal.classList.add("active");
        previewModal.setAttribute("aria-hidden", "false");

        document.body.style.overflow = "hidden";
    }

    // Փակել նախադիտումը
    function closePreviewModal() {
        if (!previewModal || !previewFrame) return;

        previewModal.classList.remove("active");
        previewModal.setAttribute("aria-hidden", "true");

        previewFrame.src = "about:blank";

        document.body.style.overflow = "";
    }

    // Նախադիտման կոճակների իրադարձություններ
    productsGrid.addEventListener("click", event => {
        const button = event.target.closest("[data-preview]");

        if (!button) return;

        const url = safeURL(button.dataset.preview);

        if (url) {
            openPreview(url);
        }
    });

    closePreview?.addEventListener("click", closePreviewModal);

    previewModal?.addEventListener("click", event => {
        if (event.target === previewModal) {
            closePreviewModal();
        }
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closePreviewModal();
        }
    });

    // Սկզբնական գործարկում
    readCategoryFromURL();
    updateCategoryButtons();
    loadInvitations();
});
