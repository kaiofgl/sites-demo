// Empresas fictícias: em vez de abrir uma conversa com o número de exemplo,
// mostra a mensagem que o cliente mandaria pelo WhatsApp.
(() => {
  const isWhats = (url) => /^https?:\/\/(wa\.me|api\.whatsapp\.com)\//.test(String(url));

  function preview(url) {
    const text = new URL(url).searchParams.get('text') || 'Olá!';
    const d = document.createElement('dialog');
    d.setAttribute('aria-label', 'Prévia da mensagem de WhatsApp');
    d.style.cssText = 'max-width:min(420px,92vw);max-height:80vh;overflow:auto;padding:22px;border:0;border-radius:14px;background:#fff;color:#12201a;font:400 15px/1.5 system-ui,sans-serif;box-shadow:0 24px 70px #0007';
    const p = document.createElement('p');
    p.textContent = 'Site de demonstração. Numa loja real, o WhatsApp abriria com esta mensagem:';
    p.style.margin = '0 0 12px';
    const m = document.createElement('div');
    m.textContent = text;
    m.style.cssText = 'white-space:pre-wrap;padding:12px 14px;border-radius:10px;background:#dcf8c6;overflow-wrap:anywhere';
    const b = document.createElement('button');
    b.textContent = 'Fechar';
    b.style.cssText = 'margin-top:16px;padding:9px 18px;border:0;border-radius:9px;background:#12201a;color:#fff;font:600 14px system-ui,sans-serif;cursor:pointer';
    b.onclick = () => d.close();
    d.onclose = () => d.remove();
    d.append(p, m, b);
    document.body.append(d);
    d.showModal();
  }

  const open = window.open;
  window.open = (url, ...rest) => (isWhats(url) ? (preview(url), null) : open.call(window, url, ...rest));
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]');
    if (a && isWhats(a.href) && !e.defaultPrevented) { e.preventDefault(); preview(a.href); }
  });

  const tag = document.createElement('a');
  tag.href = '../';
  tag.textContent = 'Empresa fictícia · ver outros sites';
  tag.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483000;padding:7px 12px;border-radius:999px;background:#000c;color:#fff;font:500 12px/1.2 system-ui,sans-serif;text-decoration:none';
  document.body.append(tag);
})();
