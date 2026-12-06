// Notify
var notify = typeof Notyf === "function" ? new Notyf({
  duration: 3000,
  position: {
    x: 'right',
    y: 'top'
  },
  dismissible: true, // hiển thị thêm dấu x hay ko
}) : {
  success: message => showNotice(message, "status"),
  error: message => showNotice(message, "alert"),
};

function showNotice(message, role) {
  const notice = document.createElement("div");
  notice.setAttribute("role", role);
  notice.textContent = message;
  Object.assign(notice.style, {
    position: "fixed", right: "16px", bottom: "16px", zIndex: 2000,
    maxWidth: "min(360px, calc(100vw - 32px))", padding: "12px 16px",
    borderRadius: "8px", color: "#fff", backgroundColor: role === "alert" ? "#a31635" : "#1b613b"
  });
  document.body.append(notice);
  setTimeout(() => notice.remove(), 4500);
}

let existNotify = sessionStorage.getItem("notify");
if (existNotify) {
  existNotify = JSON.parse(existNotify);
  if (existNotify.code == "error") {
    notify.error(existNotify.message);
  }
  if (existNotify.code == "success") {
    notify.success(existNotify.message);
  }
  sessionStorage.removeItem("notify");
}

const drawNotify = (code, message) => {
  sessionStorage.setItem("notify", JSON.stringify({
    code: code,
    message: message
  }));
}
// End Notify 