// Server-side schemas still validate every submission when the optional browser library is absent.
function createFormValidator(selector) {
  if (typeof window.JustValidate === "function") return new window.JustValidate(selector);
  const form = document.querySelector(selector);
  return {
    addField(field, rules) {
      const input = form.querySelector(field);
      if (input && rules.some(rule => rule.rule === "required")) input.required = true;
      return this;
    },
    onSuccess(callback) {
      form.addEventListener("submit", event => {
        event.preventDefault();
        if (form.reportValidity()) callback(event);
      });
      return this;
    },
  };
}
