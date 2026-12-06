function bindDrawer(trigger, panel, closers) {
    if (!trigger || !panel) return;
    function setOpen(open) {
        panel.classList.toggle("active", open);
        trigger.setAttribute("aria-expanded", String(open));
        if (open) panel.querySelector("a, .filter-close, select")?.focus();
        else trigger.focus();
    }
    trigger.addEventListener("click", () => setOpen(!panel.classList.contains("active")));
    for (const closer of closers) closer.addEventListener("click", () => setOpen(false));
    panel.addEventListener("keydown", event => {
        if (event.key === "Escape" && panel.classList.contains("active")) setOpen(false);
    });
}

const mobileMenu = document.querySelector("#site-navigation");
if (mobileMenu) {
    bindDrawer(document.querySelector(".inner-menu-mobile"), mobileMenu, mobileMenu.querySelectorAll(".inner-overlay"));
    for (const button of mobileMenu.querySelectorAll(".submenu-toggle")) {
        button.addEventListener("click", () => {
            button.setAttribute("aria-expanded", String(button.closest("li").classList.toggle("active")));
        });
    }
    mobileMenu.querySelector('a[href="#lien-he"]')?.addEventListener("click", () => {
        if (mobileMenu.classList.contains("active")) document.querySelector(".inner-menu-mobile").click();
    });
}
const mobileFilters = document.querySelector("#catalog-filter");
if (mobileFilters) {
    bindDrawer(document.querySelector(".inner-filter-mobile"), mobileFilters,
        mobileFilters.querySelectorAll(".inner-overlay, .filter-close"));
}

// Box Address Section 1
const boxAddressSection1 = document.querySelector(".section-1 .inner-form .inner-address");
if (boxAddressSection1) {
    // Ẩn/hiện box suggest
    const input = boxAddressSection1.querySelector(".inner-input");

    const updateSuggestions = () => {
        boxAddressSection1.classList.toggle("active", input.value.trim() === "");
    };
    input.addEventListener("focus", updateSuggestions);
    input.addEventListener("input", updateSuggestions);

    boxAddressSection1.addEventListener("focusout", event => {
        if (!event.relatedTarget || !boxAddressSection1.contains(event.relatedTarget)) {
            boxAddressSection1.classList.remove("active");
        }
    })

}
// End Box Address Section 1

// Box User Section 1
const boxUserSection1 = document.querySelector(".section-1 .inner-form .inner-user");
if (boxUserSection1) {
    // Hiện box quantity
    const input = boxUserSection1.querySelector(".inner-input");

    input.addEventListener("focus", () => {
        boxUserSection1.classList.add("active");
    })

    // Ẩn box quantity
    document.addEventListener("click", (event) => {
        if (!boxUserSection1.contains(event.target)) {
            boxUserSection1.classList.remove("active");
        }
    })

    // Cập nhật số lượng trong ô input 
    const updateQuantityInput = () => {
        const listBoxNumber = boxUserSection1.querySelectorAll(".inner-quantity .inner-number");
        const listNumber = [];
        listBoxNumber.forEach(item => {
            const number = parseInt(item.value);
            listNumber.push(number);
        })
        input.value = `NL: ${listNumber[0]}, TE: ${listNumber[1]}, EB: ${listNumber[2]}`;
    }

    // Bắt sự kiện click vào nút up 
    const listButtonUp = boxUserSection1.querySelectorAll(".inner-quantity .inner-up");
    listButtonUp.forEach(button => {
        button.addEventListener("click", () => {
            const parent = button.closest(".inner-count");
            const boxNumber = parent.querySelector(".inner-number");
            const number = parseInt(boxNumber.value);
            const numberUpdate = number + 1;
            boxNumber.value = numberUpdate;
            updateQuantityInput();
        })
    })

    // Bắt sự kiện click vào nút down 
    const listButtonDown = boxUserSection1.querySelectorAll(".inner-quantity .inner-down");
    listButtonDown.forEach(button => {
        button.addEventListener("click", () => {
            const parent = button.closest(".inner-count");
            const boxNumber = parent.querySelector(".inner-number");
            const number = parseInt(boxNumber.value);
            if (number > 0) {
                const numberUpdate = number - 1;
                boxNumber.value = numberUpdate;
                updateQuantityInput();
            }
        })
    })
}
// End Box User Section 1

// Catalog filtering and sorting
const boxFilter = document.querySelector(".box-filter");
if (boxFilter) {
    const url = new URL(window.location.href);
    const fields = [...boxFilter.querySelectorAll("input[name], select[name]")];
    for (const field of fields) {
        field.value = url.searchParams.get(field.name) || field.defaultValue || "";
    }
    boxFilter.querySelector(".inner-button").addEventListener("click", () => {
        for (const field of fields) {
            if (field.value && field.value !== "0") url.searchParams.set(field.name, field.value);
            else url.searchParams.delete(field.name);
        }
        url.searchParams.delete("page");
        window.location.href = url.href;
    });
    boxFilter.querySelector(".inner-filter-reset").addEventListener("click", () => {
        for (const field of fields) url.searchParams.delete(field.name);
        url.searchParams.delete("page");
        window.location.href = url.href;
    });
}

for (const button of document.querySelectorAll("[data-catalog-sort]")) {
    button.addEventListener("click", () => {
        const url = new URL(window.location.href);
        url.searchParams.set("sort", button.dataset.catalogSort);
        url.searchParams.delete("page");
        window.location.href = url.href;
    });
}

function readCart() {
    try {
        const saved = JSON.parse(localStorage.getItem("cart") || "[]");
        return Array.isArray(saved) ? saved.filter(item => item && /^[a-f0-9]{24}$/i.test(item.tourId)) : [];
    } catch {
        return [];
    }
}

function saveCart(cart) {
    localStorage.setItem("cart", JSON.stringify(cart));
    const badge = document.querySelector("[mini-cart]");
    if (badge) badge.textContent = cart.length;
}

const groups = [
    { key: "Adult", label: "Người lớn" },
    { key: "Children", label: "Trẻ em" },
    { key: "Baby", label: "Em bé" },
];
const formatAmount = value => (Number(value) || 0).toLocaleString("vi-VN");
const objectId = /^[a-f0-9]{24}$/i;

function passengerCount(item) {
    return groups.reduce((sum, { key }) => sum + (Number(item["quantity" + key]) || 0), 0);
}

async function postJson(path, data) {
    const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.code !== "success") throw new Error(result?.message || "Yêu cầu chưa được xử lý. Vui lòng thử lại.");
    return result;
}

saveCart(readCart());

const photoMain = document.querySelector("[data-gallery-main]");
if (photoMain) {
    for (const button of document.querySelectorAll("[data-photo]")) {
        button.addEventListener("click", () => {
            photoMain.src = button.dataset.photo;
            photoMain.closest("a").href = button.dataset.photo;
            document.querySelector("[data-photo][aria-pressed='true']")?.setAttribute("aria-pressed", "false");
            button.setAttribute("aria-pressed", "true");
        });
    }
}

const tourInfo = document.querySelector(".box-tour-info");
if (tourInfo) {
    const content = tourInfo.querySelector(".inner-content");
    const readMore = tourInfo.querySelector(".inner-read-more");
    const button = readMore.querySelector("button");
    function measure() {
        readMore.hidden = !tourInfo.classList.contains("active") && content.scrollHeight <= content.clientHeight;
    }
    new ResizeObserver(measure).observe(content);
    button.addEventListener("click", () => {
        const expanded = tourInfo.classList.toggle("active");
        button.setAttribute("aria-expanded", String(expanded));
        button.textContent = expanded ? "Thu gọn" : "Xem tất cả";
        measure();
    });
}

const bookingBox = document.querySelector(".box-tour-detail");
if (bookingBox) {
    const button = bookingBox.querySelector(".inner-button-add-cart");
    const bookingLocation = bookingBox.querySelector("[name='locationFrom']");
    const inputs = [...bookingBox.querySelectorAll("[input-quantity]")];
    function updateTotal() {
        let amount = 0;
        for (const field of inputs) {
            const quantity = Math.min(Number(field.max), Math.max(0, Math.trunc(Number(field.value) || 0)));
            if (field.value) field.value = quantity;
            bookingBox.querySelector("[label-quantity='" + field.getAttribute("input-quantity") + "']").textContent = quantity;
            amount += quantity * Number(field.dataset.price);
        }
        bookingBox.querySelector("[total-price]").textContent = formatAmount(amount);
    }
    const tourId = button.getAttribute("tour-id");
    const existing = readCart().find(item => item.tourId === tourId);
    if (existing) {
        if ([...bookingLocation.options].some(option => option.value === existing.locationFrom)) bookingLocation.value = existing.locationFrom;
        for (const field of inputs) field.value = existing[field.name] || 0;
    }
    updateTotal();
    for (const field of inputs) field.addEventListener("input", updateTotal);
    button.addEventListener("click", () => {
        const item = { tourId, locationFrom: bookingLocation.value, checked: true };
        for (const field of inputs) item[field.name] = Number(field.value) || 0;
        if (!passengerCount(item)) {
            notify.error("Chọn ít nhất một hành khách.");
            inputs[0]?.focus();
            return;
        }
        const items = readCart().filter(previous => previous.tourId !== tourId);
        saveCart([item, ...items]);
        notify.success("Đã thêm tour vào giỏ hàng.");
    });
}

const newsletter = document.querySelector("#email-form");
if (newsletter) {
    newsletter.addEventListener("submit", async event => {
        event.preventDefault();
        const button = newsletter.querySelector("button");
        const status = newsletter.querySelector("[data-newsletter-status]");
        button.disabled = true;
        status.dataset.state = "pending";
        status.textContent = "Đang đăng ký…";
        try {
            await postJson("/contact/create", { email: newsletter.elements.email.value.trim() });
            status.dataset.state = "success";
            status.textContent = "Bạn đã đăng ký nhận tin.";
            newsletter.reset();
        } catch (error) {
            status.dataset.state = "error";
            status.textContent = error.message;
        } finally {
            button.disabled = false;
        }
    });
}

const pageCart = document.querySelector("[page-cart]");
if (pageCart) {
    const list = pageCart.querySelector("[cart-list]");
    const checkout = document.querySelector("[data-checkout]");
    const form = checkout.querySelector("#order-form");
    const submit = form.querySelector("button[type='submit']");
    const status = form.querySelector("[data-order-status]");
    const state = { items: [], loading: false, submitting: false };
    const paymentRoutes = { zalopay: "/order/payment-zalopay", vnpay: "/order/payment-vnpay" };
    const entity = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    const html = value => String(value ?? "").replace(/[&<>"']/g, match => entity[match]);
    const isAvailable = item => item && !item.unavailable;
    const imageUrl = value => /^\/(?!\/)|^https?:\/\//i.test(value ?? "") ? value : "";
    const selected = () => state.items.filter(item => isAvailable(item) && item.checked && passengerCount(item) > 0);

    function drawAmounts() {
        const total = selected().reduce((sum, item) => sum + groups.reduce((subtotal, { key }) =>
            subtotal + (item["quantity" + key] || 0) * (item["priceNew" + key] || 0), 0), 0);
        pageCart.querySelector("[cart-sub-total]").textContent = formatAmount(total);
        pageCart.querySelector("[cart-total]").textContent = formatAmount(total);
        submit.disabled = state.loading || state.submitting || !selected().length;
    }

    function renderItem(item) {
        const id = html(item.tourId);
        const controls = '<div class="inner-actions"><button type="button" class="inner-delete" data-remove="' + id +
            '" aria-label="Xóa tour khỏi giỏ">×</button>' +
            (item.unavailable ? "" : '<input class="inner-check" type="checkbox" data-select aria-label="Chọn tour để đặt"' +
                (item.checked ? " checked" : "") + ">") + "</div>";
        if (item.unavailable) {
            return '<article class="inner-tour-item" data-tour="' + id + '">' + controls +
                "<p>Tour này hiện không còn mở bán.</p></article>";
        }
        const tourUrl = "/tour/detail/" + encodeURIComponent(item.slug);
        const photo = imageUrl(item.avatar);
        const product = '<div class="inner-product">' + (photo ? '<div class="inner-image"><a aria-label="' +
            html(item.name) + '" href="' + tourUrl + '"><img alt="" src="' + html(photo) + '"></a></div>' : "") +
            '<div class="inner-content"><div class="inner-title"><a href="' + tourUrl + '">' + html(item.name) +
            '</a></div><div class="inner-meta"><div>Khởi hành: <b>' + html(item.departureDate) +
            "</b></div><div>Điểm đón: <b>" + html(item.cityName) + "</b></div></div></div></div>";
        const quantities = groups.map(({ key, label }) => {
            const count = item["quantity" + key];
            const max = item["stock" + key];
            const field = "quantity" + key;
            const price = formatAmount(item["priceNew" + key]);
            return '<div class="inner-item"><label for="' + id + field + '" class="inner-item-label">' + label +
                '</label><div class="inner-item-input"><input id="' + id + field + '" value="' + count + '" min="0" max="' +
                max + '" type="number" name="' + field + '"></div><div class="inner-item-price"><span data-count="' +
                field + '">' + count + '</span><span>×</span><span class="inner-hl">' + price + " đ</span></div></div>";
        }).join("");
        return '<article class="inner-tour-item" data-tour="' + id + '">' + controls + product +
            '<div class="inner-quantity"><div class="inner-label">Số lượng hành khách</div><div class="inner-list">' +
            quantities + "</div></div></article>";
    }

    function draw() {
        list.innerHTML = state.items.length ? state.items.map(renderItem).join("") :
            '<p class="inner-no-data">Giỏ hàng của bạn đang trống. <a href="/search">Xem các tour</a></p>';
        checkout.hidden = !state.items.some(isAvailable);
        drawAmounts();
    }

    const saved = readCart();
    if (saved.length) {
        state.loading = true;
        postJson("/cart/detail", saved).then(result => {
            state.items = saved.map(item => {
                const fresh = result.cart.find(tour => tour.tourId === item.tourId);
                if (!fresh) return { ...item, unavailable: true };
                for (const { key } of groups) {
                    const stock = "stock" + key;
                    const quantity = "quantity" + key;
                    fresh[stock] = Math.max(0, Math.trunc(Number(fresh[stock]) || 0));
                    fresh[quantity] = Math.min(fresh[stock], Math.max(0, Math.trunc(Number(fresh[quantity]) || 0)));
                }
                return fresh;
            });
            state.loading = false;
            draw();
        }).catch(() => {
            list.innerHTML = '<p class="inner-no-data">Chưa tải được giỏ hàng. <button type="button" data-retry>Thử lại</button></p>';
        }).finally(() => { list.setAttribute("aria-busy", "false"); });
    } else {
        list.setAttribute("aria-busy", "false");
        draw();
    }

    function updateLocal(item) {
        saveCart(readCart().map(previous => previous.tourId === item.tourId ?
            Object.assign(previous, { checked: item.checked }, Object.fromEntries(groups.map(({ key }) =>
                ["quantity" + key, item["quantity" + key]]))) : previous));
    }
    function updateSelection(event) {
        const input = event.target;
        const row = input.closest("[data-tour]");
        const item = state.items.find(candidate => candidate.tourId === row?.dataset.tour);
        if (!item || item.unavailable) return;
        if (input.matches("[data-select]")) {
            item.checked = input.checked;
        } else if (input.type === "number") {
            item[input.name] = Math.min(Number(input.max), Math.max(0, Math.trunc(Number(input.value) || 0)));
            if (event.type === "change") input.value = item[input.name];
            row.querySelector("[data-count='" + input.name + "']").textContent = input.value;
        }
        updateLocal(item);
        drawAmounts();
    }
    list.addEventListener("input", event => {
        if (event.target.type === "number") updateSelection(event);
    });
    list.addEventListener("change", updateSelection);
    list.addEventListener("click", event => {
        if (event.target.closest("[data-retry]")) window.location.reload();
        const button = event.target.closest("[data-remove]");
        if (!button || state.submitting) return;
        const id = button.dataset.remove;
        state.items = state.items.filter(item => item.tourId !== id);
        saveCart(readCart().filter(item => item.tourId !== id));
        draw();
    });

    form.addEventListener("change", () => {
        form.querySelector(".inner-info-bank")?.classList.toggle("active", form.elements.method.value === "bank");
    });
    form.addEventListener("submit", async event => {
        event.preventDefault();
        const chosen = selected();
        if (state.submitting || !chosen.length) return;
        const details = new FormData(form);
        const payload = {
            fullName: details.get("fullName").trim(), phone: details.get("phone").replace(/[\s.-]/g, ""),
            note: details.get("note").trim(), paymentMethod: details.get("method"),
            items: chosen.map(({ tourId, locationFrom, quantityAdult, quantityChildren, quantityBaby }) =>
                ({ tourId, locationFrom: objectId.test(locationFrom) ? locationFrom : "", quantityAdult, quantityChildren, quantityBaby })),
        };
        const encoded = JSON.stringify(payload);
        const previous = JSON.parse(sessionStorage.getItem("tour-checkout") || "null");
        payload.checkoutId = previous?.encoded === encoded ? previous.id : self.crypto.randomUUID?.();
        if (payload.checkoutId) sessionStorage.setItem("tour-checkout", JSON.stringify({ encoded, id: payload.checkoutId }));
        state.submitting = true;
        drawAmounts();
        submit.textContent = "Đang đặt tour…";
        status.removeAttribute("data-error");
        status.textContent = "";
        try {
            const result = await postJson("/order/create", payload);
            const booked = new Set(chosen.map(item => item.tourId));
            saveCart(readCart().filter(item => !booked.has(item.tourId)));
            sessionStorage.removeItem("tour-checkout");
            const query = new URLSearchParams({ orderCode: result.orderCode, phone: result.phone });
            window.location.assign(result.paymentUrl || (paymentRoutes[payload.paymentMethod] || "/order/success") + "?" + query);
        } catch (error) {
            status.setAttribute("data-error", "");
            status.textContent = error.message;
            state.submitting = false;
            submit.textContent = "Đặt tour";
            drawAmounts();
        }
    });
}
