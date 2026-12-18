// A light "please don't" on the page: no right-click menu, no copying text, no dragging pictures out.
// (It only discourages casual copying: it can't stop anyone who really wants a page's text or images.)
// Typing, selecting and copying still work inside input fields (the chat, the password gate, the admin editor).
(function () {
  "use strict";
  var MESSAGE = "The design is under NDA with itself \uD83D\uDE42";
  var toast = null, timer = 0;

  function editable(t) {
    return !!(t && t.closest && t.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']"));
  }

  function say() {
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "nda-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      toast.textContent = MESSAGE;
      document.body.appendChild(toast);
    }
    // restart the fade if it is already showing
    toast.classList.remove("is-on");
    void toast.offsetWidth;
    toast.classList.add("is-on");
    clearTimeout(timer);
    timer = setTimeout(function () { toast.classList.remove("is-on"); }, 2600);
  }

  document.addEventListener("contextmenu", function (e) {
    if (editable(e.target)) return;
    e.preventDefault();
    say();
  });
  ["copy", "cut"].forEach(function (type) {
    document.addEventListener(type, function (e) {
      if (editable(e.target)) return;
      e.preventDefault();
      if (e.clipboardData) e.clipboardData.setData("text/plain", "");
      say();
    });
  });
  document.addEventListener("dragstart", function (e) {
    if (editable(e.target)) return;
    e.preventDefault();
  });
})();
