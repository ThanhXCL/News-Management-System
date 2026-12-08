const tourChat = document.querySelector("[data-tour-chat]");
if (tourChat) {
    const toggle = tourChat.querySelector("[data-chat-toggle]");
    const panel = tourChat.querySelector("#tour-chat-panel");
    const close = tourChat.querySelector("[data-chat-close]");
    const form = tourChat.querySelector("[data-chat-form]");
    const input = tourChat.querySelector("#tour-chat-input");
    const submit = form.querySelector("button[type='submit']");
    const transcript = tourChat.querySelector("[data-chat-log]");
    const quick = tourChat.querySelector("[data-chat-quick]");
    const previous = [];
    const slug = location.pathname.match(/^\/tour\/detail\/([a-z0-9-]+)\/?$/)?.[1];

    function setOpen(open) {
        panel.hidden = !open;
        toggle.setAttribute("aria-expanded", String(open));
        if (open) {
            panel.scrollIntoView({ block: "nearest" });
            input.focus({ preventScroll: true });
        } else {
            toggle.focus({ preventScroll: true });
        }
    }

    function bubble(text, kind = "") {
        const paragraph = document.createElement("p");
        paragraph.className = "tour-chat-bubble" + (kind ? " tour-chat-" + kind : "");
        paragraph.textContent = text;
        transcript.append(paragraph);
        return paragraph;
    }

    function link(label, path, className) {
        if (typeof path !== "string" || !/^\/(?!\/)[a-z0-9/?=%&-]+$/i.test(path)) return null;
        const anchor = document.createElement("a");
        anchor.className = className;
        anchor.href = path;
        anchor.textContent = label;
        return anchor;
    }

    function showResults(data) {
        bubble(data.reply);
        for (const tour of data.tours || []) {
            const card = link(tour.name, tour.path, "tour-chat-card");
            if (!card) continue;
            const detail = document.createElement("small");
            detail.textContent = [
                tour.price,
                tour.departure && "Khởi hành gần nhất " + tour.departure,
                tour.remaining > 0 ? "Còn " + tour.remaining + " chỗ người lớn" : "Hết chỗ người lớn",
            ].filter(Boolean).join(" · ");
            card.append(detail);
            transcript.append(card);
        }
        if (data.links?.length) {
            const links = document.createElement("div");
            links.className = "tour-chat-links";
            for (const item of data.links) {
                const anchor = link(item.label, item.path, "");
                if (anchor) links.append(anchor);
            }
            transcript.append(links);
        }
        transcript.scrollTop = transcript.scrollHeight;
    }

    async function ask(message) {
        const value = message.trim();
        if (!value || submit.disabled) return;
        bubble(value, "user");
        input.value = "";
        submit.disabled = true;
        quick.hidden = true;
        const pending = bubble("Đang tìm thông tin…");
        transcript.scrollTop = transcript.scrollHeight;
        try {
            const response = await fetch("/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: value, earlier: previous.slice(-2), tourSlug: slug }),
            });
            const data = await response.json();
            if (!response.ok || typeof data.reply !== "string") {
                throw new Error(data.message || "Chưa nhận được câu trả lời. Vui lòng thử lại.");
            }
            previous.push(value);
            if (previous.length > 2) previous.shift();
            pending.remove();
            showResults(data);
        } catch (error) {
            pending.textContent = error.message === "Failed to fetch"
                ? "Chưa kết nối được. Bạn thử lại sau hoặc mở trang Liên hệ." : error.message;
            input.value ||= value;
        } finally {
            submit.disabled = false;
            if (!panel.hidden && document.activeElement === submit) input.focus();
        }
    }

    toggle.addEventListener("click", () => setOpen(panel.hidden));
    close.addEventListener("click", () => setOpen(false));
    tourChat.addEventListener("keydown", event => {
        if (event.key === "Escape" && !panel.hidden) setOpen(false);
    });
    form.addEventListener("submit", event => {
        event.preventDefault();
        ask(input.value);
    });
    quick.addEventListener("click", event => {
        const button = event.target.closest("button");
        if (button) {
            input.focus();
            ask(button.textContent);
        }
    });
}
