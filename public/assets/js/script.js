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
    const menuToggle = document.querySelector(".site-menu-toggle");
    bindDrawer(menuToggle, mobileMenu, mobileMenu.querySelectorAll(".site-menu-overlay, .site-menu-close"));
    for (const link of mobileMenu.querySelectorAll('a[href*="#"]')) {
        link.addEventListener("click", () => {
            if (mobileMenu.classList.contains("active")) menuToggle.click();
        });
    }

    const destinations = mobileMenu.querySelector(".site-destinations");
    if (destinations) {
        const hoverMenu = window.matchMedia("(min-width: 992px) and (any-hover: hover)");
        const links = destinations.querySelector(".site-destination-list");
        const isMouseHover = event => hoverMenu.matches && event.pointerType === "mouse";

        destinations.addEventListener("pointerenter", event => {
            if (isMouseHover(event)) destinations.open = true;
        });
        destinations.addEventListener("pointerleave", event => {
            if (isMouseHover(event) && !links.contains(document.activeElement)) destinations.open = false;
        });
        destinations.addEventListener("focusout", event => {
            if (hoverMenu.matches && !destinations.contains(event.relatedTarget) && !destinations.matches(":hover")) {
                destinations.open = false;
            }
        });
        document.addEventListener("click", event => {
            if (!destinations.contains(event.target)) destinations.open = false;
        });
        destinations.addEventListener("keydown", event => {
            if (event.key !== "Escape" || !destinations.open) return;
            event.stopPropagation();
            destinations.open = false;
            destinations.querySelector("summary").focus();
        });
    }
}
const backToTop = document.querySelector(".back-to-top");
if (backToTop) {
    const updateBackToTop = () => { backToTop.hidden = window.scrollY < 260; };
    updateBackToTop();
    window.addEventListener("scroll", updateBackToTop, { passive: true });
}

function initHomeCarousel(carousel) {
    const slides = [...carousel.querySelectorAll("[data-carousel-slide]")];
    if (slides.length < 2) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let current = 0;
    let timer;
    let onScreen = !("IntersectionObserver" in window);

    function schedule() {
        window.clearTimeout(timer);
        if (reducedMotion.matches || carousel.contains(document.activeElement) || !onScreen || document.hidden) return;
        timer = window.setTimeout(() => {
            slides[current].classList.remove("is-active");
            slides[current].inert = true;
            current = (current + 1) % slides.length;
            slides[current].inert = false;
            slides[current].classList.add("is-active");
            schedule();
        }, 5000);
    }

    carousel.addEventListener("focusin", schedule);
    carousel.addEventListener("focusout", () => queueMicrotask(schedule));
    document.addEventListener("visibilitychange", schedule);
    reducedMotion.addEventListener("change", schedule);

    if (!onScreen) {
        const observer = new IntersectionObserver(([entry]) => {
            onScreen = entry.isIntersecting;
            schedule();
        });
        observer.observe(carousel);
    }
    schedule();
}

document.querySelectorAll("[data-home-carousel]").forEach(initHomeCarousel);

function enableDragScroll(track) {
    let gesture;
    let suppressClick = false;

    track.addEventListener("pointerdown", event => {
        if (event.pointerType !== "mouse" || event.button !== 0) return;
        suppressClick = false;
        if (track.scrollWidth <= track.clientWidth) return;
        gesture = { id: event.pointerId, x: event.clientX, scroll: track.scrollLeft };
    });

    track.addEventListener("pointermove", event => {
        if (!gesture || event.pointerId !== gesture.id) return;
        const distance = event.clientX - gesture.x;
        if (!suppressClick && Math.abs(distance) < 6) return;
        if (!suppressClick) {
            suppressClick = true;
            track.classList.add("is-dragging");
            track.setPointerCapture(event.pointerId);
        }
        track.scrollLeft = gesture.scroll - distance;
    });

    function finish(event) {
        if (gesture?.id !== event.pointerId) return;
        gesture = undefined;
        track.classList.remove("is-dragging");
        if (event.type === "pointercancel") suppressClick = false;
    }

    track.addEventListener("pointerup", finish);
    track.addEventListener("pointercancel", finish);
    track.addEventListener("lostpointercapture", finish);
    track.addEventListener("pointerleave", event => {
        if (!suppressClick) finish(event);
    });
    track.addEventListener("dragstart", event => event.preventDefault());
    track.addEventListener("click", event => {
        if (!suppressClick || event.detail === 0) return;
        suppressClick = false;
        event.preventDefault();
        event.stopPropagation();
    }, true);
}

document.querySelectorAll("[data-drag-scroll]").forEach(enableDragScroll);

const revealSections = document.querySelectorAll("[data-scroll-reveal]");
if (revealSections.length && "IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            entry.target.classList.add("is-revealed");
            observer.unobserve(entry.target);
        }
    }, { threshold: 0.15 });
    revealSections.forEach(section => observer.observe(section));
}

const featuredCountdown = document.querySelector("[data-featured-deadline]");
if (featuredCountdown) {
    const deadline = Number(featuredCountdown.dataset.featuredDeadline);
    const title = featuredCountdown.querySelector("[data-countdown-title]");
    const display = featuredCountdown.querySelector('[role="timer"]');
    const expired = featuredCountdown.querySelector("[data-countdown-expired]");
    const fields = Object.fromEntries([...display.querySelectorAll("[data-countdown-unit]")]
        .map(field => [field.dataset.countdownUnit, field]));

    function updateCountdown() {
        const secondsLeft = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        const ended = secondsLeft === 0;
        title.hidden = ended;
        display.hidden = ended;
        expired.hidden = !ended;
        if (ended) {
            document.querySelectorAll("[data-featured-base-price]").forEach(card => {
                const basePrice = Number(card.dataset.featuredBasePrice);
                card.querySelector(".inner-discount")?.remove();
                card.querySelector(".inner-price-old")?.remove();
                const price = card.querySelector(".inner-price-new");
                if (price) price.textContent = basePrice.toLocaleString("vi-VN") + " đ";
            });
            return false;
        }

        const values = {
            days: Math.floor(secondsLeft / 86400),
            hours: Math.floor(secondsLeft / 3600) % 24,
            minutes: Math.floor(secondsLeft / 60) % 60,
            seconds: secondsLeft % 60,
        };
        for (const [unit, value] of Object.entries(values)) {
            fields[unit].textContent = String(value).padStart(2, "0");
        }
        return true;
    }

    if (updateCountdown()) {
        const timer = window.setInterval(() => {
            if (!updateCountdown()) window.clearInterval(timer);
        }, 1000);
    }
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

function cartKey(item) {
    return item.departureId ? item.tourId + "-" + item.departureId : item.tourId;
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
    try {
        localStorage.setItem("cart", JSON.stringify(cart));
    } catch {
        return false;
    }
    const badge = document.querySelector("[mini-cart]");
    if (badge) badge.textContent = cart.length;
    return true;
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
    if (!response.ok || result?.code !== "success") {
        const error = new Error(result?.message || "Yêu cầu chưa được xử lý. Vui lòng thử lại.");
        error.reason = result?.reason;
        throw error;
    }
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
const bookingButton = bookingBox?.querySelector(".tour-add-to-cart");
if (bookingButton) {
    const bookNow = bookingBox.querySelector("[data-book-now]");
    const departureSelect = bookingBox.querySelector("#departure");
    departureSelect?.addEventListener("change", () => departureSelect.form.requestSubmit());
    const bookingLocation = bookingBox.querySelector("[name='locationFrom']");
    const inputs = [...bookingBox.querySelectorAll("[input-quantity]")];
    function updateTotal() {
        let amount = 0;
        for (const field of inputs) {
            const quantity = Math.min(Number(field.max), Math.max(0, Math.trunc(Number(field.value) || 0)));
            if (field.value) field.value = quantity;
            amount += quantity * Number(field.dataset.price);
        }
        bookingBox.querySelector("[total-price]").textContent = formatAmount(amount);
    }
    const tourId = bookingButton.getAttribute("tour-id");
    const departureId = bookingButton.dataset.departureId || undefined;
    const identity = cartKey({ tourId, departureId });
    const existing = readCart().find(item => cartKey(item) === identity);
    if (existing) {
        if ([...bookingLocation.options].some(option => option.value === existing.locationFrom)) bookingLocation.value = existing.locationFrom;
        for (const field of inputs) field.value = existing[field.name] || 0;
    }
    updateTotal();
    for (const field of inputs) field.addEventListener("input", updateTotal);
    function saveBooking(goToCheckout) {
        updateTotal();
        const item = { tourId, departureId, locationFrom: bookingLocation.value, checked: true,
            name: document.querySelector("#tour-name")?.textContent };
        for (const field of inputs) item[field.name] = Number(field.value) || 0;
        if (!passengerCount(item)) {
            notify.error("Chọn ít nhất một hành khách.");
            inputs[0]?.focus();
            return;
        }
        const items = readCart().filter(previous => cartKey(previous) !== identity);
        if (!saveCart([item, ...items])) {
            notify.error("Trình duyệt không lưu được giỏ hàng. Hãy kiểm tra cài đặt lưu trữ của trang.");
            return;
        }
        if (goToCheckout) {
            window.location.assign("/cart?" + new URLSearchParams({ buy: identity }));
        } else {
            notify.success("Đã thêm tour vào giỏ hàng.");
        }
    }
    bookingButton.addEventListener("click", () => saveBooking(false));
    bookNow.addEventListener("click", () => saveBooking(true));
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
    const directBooking = new URLSearchParams(window.location.search).get("buy");
    if (directBooking !== null) {
        pageCart.querySelector(".inner-title").textContent = "Đặt tour";
        const back = pageCart.querySelector(".inner-back");
        back.href = "/cart";
        back.textContent = "Về giỏ hàng";
    }
    const list = pageCart.querySelector("[cart-list]");
    const checkout = document.querySelector("[data-checkout]");
    const form = checkout.querySelector("#order-form");
    const submit = form.querySelector("button[type='submit']");
    const status = form.querySelector("[data-order-status]");
    const updateNotice = pageCart.querySelector("[data-cart-update]");
    const momoLimit = form.querySelector("[data-momo-limit]");
    const cashRadio = form.querySelector("#methodMoney");
    const state = { items: [], loading: false, submitting: false };
    const paymentRoutes = { zalopay: "/order/payment-zalopay", vnpay: "/order/payment-vnpay" };
    const entity = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    const html = value => String(value ?? "").replace(/[&<>"']/g, match => entity[match]);
    const isAvailable = item => item && !item.unavailable;
    const imageUrl = value => /^\/(?!\/)|^https?:\/\//i.test(value ?? "") ? value : "";
    const selected = () => state.items.filter(item => isAvailable(item) && item.checked && passengerCount(item) > 0);

    const selectionTotal = items => items.reduce((sum, item) => sum + groups.reduce((subtotal, { key }) =>
        subtotal + (item["quantity" + key] || 0) * (item["priceNew" + key] || 0), 0), 0);

    function drawAmounts() {
        const total = selectionTotal(selected());
        pageCart.querySelector("[cart-sub-total]").textContent = formatAmount(total);
        pageCart.querySelector("[cart-total]").textContent = formatAmount(total);
        if (momoLimit) {
            const momoRadio = form.querySelector("#methodMomo");
            momoRadio.disabled = total < 1000 || total > 50_000_000;
            if (momoRadio.disabled && momoRadio.checked) cashRadio.checked = true;
            momoLimit.hidden = !momoRadio.disabled;
        }
        for (const radio of form.querySelectorAll("#methodVNPay, #methodZaloPay")) {
            radio.disabled = total <= 0;
            if (radio.disabled && radio.checked) cashRadio.checked = true;
        }
        submit.disabled = state.loading || state.submitting || !selected().length;
    }

    function renderItem(item) {
        const id = html(cartKey(item));
        const controls = '<div class="inner-actions"><button type="button" class="inner-delete" data-remove="' + id +
            '" aria-label="Xóa tour khỏi giỏ">×</button>' +
            (item.unavailable || directBooking !== null ? "" : '<input class="inner-check" type="checkbox" data-select aria-label="Chọn tour để đặt"' +
                (item.checked ? " checked" : "") + ">") + "</div>";
        if (item.unavailable) {
            const name = html(item.name || "Tour trong giỏ");
            const link = item.slug ? '<a href="/tour/detail/' + encodeURIComponent(item.slug) + '">' + name + '</a>' : name;
            return '<article class="inner-tour-item cart-unavailable" data-tour="' + id + '">' + controls +
                '<div><strong>' + link + '</strong><p>' + html(item.availabilityMessage ||
                    "Tour này hiện không còn mở bán.") + '</p></div></article>';
        }
        const tourUrl = "/tour/detail/" + encodeURIComponent(item.slug) +
            (item.departureId ? "?departure=" + encodeURIComponent(item.departureId) : "");
        const photo = imageUrl(item.avatar);
        const product = '<div class="inner-product">' + (photo ? '<div class="inner-image"><a aria-label="' +
            html(item.name) + '" href="' + tourUrl + '"><img alt="" src="' + html(photo) + '"></a></div>' : "") +
            '<div class="inner-content"><div class="inner-title"><a href="' + tourUrl + '">' + html(item.name) +
            '</a></div><div class="inner-meta"><div>Khởi hành: <b>' + html(item.departureDate) +
            "</b></div><div>Điểm đón: <b>" + html(item.cityName) + "</b></div>" +
            (item.locationChanged ? "<div>Điểm khởi hành đã cập nhật. Vui lòng kiểm tra lại.</div>" : "") +
            "</div></div></div>";
        const quantities = groups.map(({ key, label }) => {
            const count = item["quantity" + key];
            const max = item["stock" + key];
            const field = "quantity" + key;
            const price = formatAmount(item["priceNew" + key]);
            return '<div class="inner-item"><label for="' + id + field + '" class="inner-item-label">' + label +
                '</label><div class="inner-item-input"><input id="' + id + field + '" value="' + count + '" min="0" max="' +
                max + '" type="number" name="' + field + '"' + (max ? "" : " disabled") + '></div><div class="inner-item-price"><span data-count="' +
                field + '">' + count + '</span><span>×</span><span class="inner-hl">' + price + " đ</span></div></div>";
        }).join("");
        return '<article class="inner-tour-item" data-tour="' + id + '">' + controls + product +
            '<div class="inner-quantity"><div class="inner-label">Số lượng hành khách</div><div class="inner-list">' +
            quantities + "</div></div></article>";
    }

    function draw() {
        list.innerHTML = state.items.length ? state.items.map(renderItem).join("") :
            directBooking !== null
                ? '<p class="inner-no-data">Chưa có tour để đặt. <a href="/cart">Về giỏ hàng</a></p>'
                : '<p class="inner-no-data">Giỏ hàng của bạn đang trống. <a href="/search">Xem các tour</a></p>';
        checkout.hidden = !state.items.some(isAvailable);
        drawAmounts();
    }

    async function refreshCart(message) {
        const saved = directBooking === null ? readCart() :
            readCart().filter(item => cartKey(item) === directBooking).map(item => ({ ...item, checked: true }));
        state.loading = true;
        list.setAttribute("aria-busy", "true");
        if (message) {
            updateNotice.textContent = message;
            updateNotice.hidden = false;
        }
        try {
            const result = saved.length ? await postJson("/cart/detail", saved) : { cart: [] };
            state.items = saved.map(item => {
                const fresh = result.cart.find(tour => cartKey(tour) === cartKey(item));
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
        } catch {
            state.items = [];
            checkout.hidden = true;
            list.innerHTML = '<p class="inner-no-data">Chưa tải được giỏ hàng. <button type="button" data-retry>Thử lại</button></p>';
        } finally {
            state.loading = false;
            list.setAttribute("aria-busy", "false");
        }
    }
    refreshCart();

    function updateLocal(item) {
        saveCart(readCart().map(previous => cartKey(previous) === cartKey(item) ?
            Object.assign(previous, { checked: item.checked, locationFrom: item.locationFrom }, Object.fromEntries(groups.map(({ key }) =>
                ["quantity" + key, item["quantity" + key]]))) : previous));
    }
    function updateSelection(event) {
        const input = event.target;
        const row = input.closest("[data-tour]");
        const item = state.items.find(candidate => cartKey(candidate) === row?.dataset.tour);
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
        if (event.target.closest("[data-retry]") && !state.loading) refreshCart();
        const button = event.target.closest("[data-remove]");
        if (!button || state.submitting) return;
        const id = button.dataset.remove;
        state.items = state.items.filter(item => cartKey(item) !== id);
        saveCart(readCart().filter(item => cartKey(item) !== id));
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
            expectedTotal: selectionTotal(chosen),
            items: chosen.map(({ tourId, departureId, locationFrom, quantityAdult, quantityChildren, quantityBaby }) =>
                ({ tourId, departureId, locationFrom: objectId.test(locationFrom) ? locationFrom : "", quantityAdult, quantityChildren, quantityBaby })),
        };
        const encoded = JSON.stringify(payload);
        let previous;
        try { previous = JSON.parse(sessionStorage.getItem("tour-checkout") || "null"); } catch {}
        payload.checkoutId = previous?.encoded === encoded ? previous.id : self.crypto.randomUUID?.();
        if (payload.checkoutId) {
            try { sessionStorage.setItem("tour-checkout", JSON.stringify({ encoded, id: payload.checkoutId })); } catch {}
        }
        state.submitting = true;
        drawAmounts();
        submit.textContent = "Đang đặt tour…";
        status.removeAttribute("data-error");
        status.textContent = "";
        try {
            const result = await postJson("/order/create", payload);
            const booked = new Set(chosen.map(cartKey));
            saveCart(readCart().filter(item => !booked.has(cartKey(item))));
            try { sessionStorage.removeItem("tour-checkout"); } catch {}
            const query = new URLSearchParams({ orderCode: result.orderCode, phone: result.phone });
            const gateway = paymentRoutes[payload.paymentMethod];
            const next = gateway ? gateway + "?" + query : result.receiptUrl || "/order/success?" + query;
            window.location.assign(result.paymentUrl || next);
        } catch (error) {
            if (error.reason === "restart-checkout") {
                try { sessionStorage.removeItem("tour-checkout"); } catch {}
                updateNotice.textContent = error.message;
                updateNotice.hidden = false;
            }
            if (error.reason === "refresh-cart") await refreshCart(error.message);
            status.setAttribute("data-error", "");
            status.textContent = error.message;
            state.submitting = false;
            submit.textContent = "Đặt tour";
            drawAmounts();
        }
    });
}


const copyOrderCode = document.querySelector("[data-copy-order-code]");
if (copyOrderCode && navigator.clipboard?.writeText) {
    copyOrderCode.hidden = false;
    copyOrderCode.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(copyOrderCode.dataset.copyOrderCode);
            notify.success("Đã sao chép mã đơn.");
        } catch {
            notify.error("Chưa sao chép được. Bạn có thể chọn và sao chép mã đơn trên trang.");
        }
    });
}
