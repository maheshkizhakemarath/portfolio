// Google Analytics setup (the gtag.js library itself is loaded from googletagmanager.com).
window.dataLayer = window.dataLayer || [];
function gtag() {
  dataLayer.push(arguments);
}
(function () {
  var ID = "G-J6GTJ2YS2T";
  // Count real visits only: nothing is sent from local previews or from automated browsers (the tests).
  window["ga-disable-" + ID] = !/^(www\.)?maheshmarath\.com$/.test(location.hostname) || navigator.webdriver === true;
  gtag("js", new Date());

  function countView() {
    gtag("config", ID);
  }
  // A project page gets its title from data/site.json, so it is counted once that is in (see case-init.js).
  if (/\/case-studies\/view(\.html)?$/.test(location.pathname)) window.MKM_countView = countView;
  else countView();
})();
