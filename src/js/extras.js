/* Cá nhân hóa thương hiệu — sửa tên ở config.js › BRAND */
(() => {
  const { name, author } = CONFIG.BRAND;
  const by = '<p class="brand-by">Design by <b>' + esc(author) + '</b></p>';
  document.querySelector('.login-card')?.insertAdjacentHTML('beforeend', by);
  const nav = $('bnav');
  if (nav) {
    nav.insertAdjacentHTML('afterbegin', '<div class="brand-head">' + esc(name) + '</div>');
    nav.insertAdjacentHTML('beforeend', '<div class="brand-foot">Design by <b>' + esc(author) + '</b></div>');
  }
  document.title = name;
})();
