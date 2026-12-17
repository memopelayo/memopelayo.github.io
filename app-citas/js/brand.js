/** Rutas de la marca Temporu. En /admin/ suben un nivel. */

export function brandSrc(file) {
  const admin = /\/admin\//.test(location.pathname);
  return (admin ? '../' : '') + 'assets/brand/' + file;
}

export function mascotHtml(size, testid, file, cls) {
  const h = size || 68;
  const src = brandSrc(file || 'mascot-temporu-verde.webp');
  return '<img class="' + (cls || 'mascot') + '" data-testid="' + (testid || 'mascot') + '" alt="" src="' + src + '" height="' + h + '" style="height:' + h + 'px">';
}

export function sealHtml() {
  return '<footer class="temporu-seal" data-testid="temporu-seal"><img src="' + brandSrc('app-icon-temporu-192.png') + '" alt="" width="16" height="16"><span>Hecho con Temporu</span></footer>';
}
