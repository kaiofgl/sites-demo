/* ==========================================================================
   Forno di Pietra | script único
   Site 100% estático: a comanda é montada no navegador e enviada pelo WhatsApp.
   ========================================================================== */

const WHATSAPP_NUMBER = "5511999999999"; // TODO: cliente troca pelo número real (DDI+DDD+número, só dígitos)

const PEDIDO_MINIMO = 40;
const CHAVE_COMANDA = "pietra:comanda";
const CHAVE_PEDIDOS = "pietra:pedidos";

/* Domingo = 0 ... Sábado = 6, minutos desde a meia-noite */
const FUNCIONAMENTO = {
  0: { abre: 18 * 60, fecha: 22 * 60 + 30 },
  1: null,
  2: { abre: 18 * 60, fecha: 23 * 60 },
  3: { abre: 18 * 60, fecha: 23 * 60 },
  4: { abre: 18 * 60, fecha: 23 * 60 },
  5: { abre: 18 * 60, fecha: 24 * 60 },
  6: { abre: 18 * 60, fecha: 24 * 60 }
};

const NOMES_DIA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

let comanda = [];

/* --------------------------------------------------------------------------
   Utilitários
   -------------------------------------------------------------------------- */
function precoBR(valor) {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0 });
}

function prefereMenosMovimento() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function ehMobile() {
  return window.matchMedia("(max-width: 999px)").matches;
}

function lerLista(chave) {
  try {
    const bruto = localStorage.getItem(chave);
    return bruto ? JSON.parse(bruto) : [];
  } catch (e) {
    return [];
  }
}

function gravarLista(chave, lista) {
  try {
    localStorage.setItem(chave, JSON.stringify(lista));
  } catch (e) {
    /* navegador sem armazenamento: a comanda vive só nesta visita */
  }
}

function horaLegivel(minutos) {
  const h = Math.floor(minutos / 60) % 24;
  const m = minutos % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

/* --------------------------------------------------------------------------
   Cabeçalho, menu, scroll spy, ano
   -------------------------------------------------------------------------- */
function initHeader() {
  const header = document.querySelector("[data-header]");
  if (!header) return;
  let agendado = false;
  const aplicar = () => {
    header.classList.toggle("is-fixo", window.scrollY > 30);
    agendado = false;
  };
  aplicar();
  window.addEventListener("scroll", () => {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(aplicar);
  }, { passive: true });
}

function initMenu() {
  const toggle = document.querySelector("[data-nav-toggle]");
  const menu = document.querySelector("[data-nav-menu]");
  const rotulo = document.querySelector("[data-nav-rotulo]");
  if (!toggle || !menu) return;

  const definir = (aberto) => {
    menu.classList.toggle("is-aberto", aberto);
    toggle.setAttribute("aria-expanded", String(aberto));
    if (rotulo) rotulo.textContent = aberto ? "Fechar menu" : "Abrir menu";
    document.body.style.overflow = aberto ? "hidden" : "";
  };

  toggle.addEventListener("click", () => {
    const abrir = !menu.classList.contains("is-aberto");
    definir(abrir);
    if (abrir) {
      const primeiro = menu.querySelector("a");
      if (primeiro) primeiro.focus({ preventScroll: true });
    }
  });
  menu.addEventListener("click", (e) => { if (e.target.closest("a")) definir(false); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !menu.classList.contains("is-aberto")) return;
    definir(false);
    toggle.focus();
  });
  window.matchMedia("(min-width: 961px)").addEventListener("change", (e) => { if (e.matches) definir(false); });
}

function initScrollSpy() {
  const links = document.querySelectorAll("[data-spy]");
  if (!links.length || !("IntersectionObserver" in window)) return;
  const porId = new Map();
  links.forEach((link) => porId.set(link.getAttribute("href").slice(1), link));

  const observador = new IntersectionObserver((entradas) => {
    entradas.forEach((entrada) => {
      const link = porId.get(entrada.target.id);
      if (!link) return;
      if (entrada.isIntersecting) {
        links.forEach((l) => { l.classList.remove("is-atual"); l.removeAttribute("aria-current"); });
        link.classList.add("is-atual");
        link.setAttribute("aria-current", "true");
      } else if (link.classList.contains("is-atual")) {
        link.classList.remove("is-atual");
        link.removeAttribute("aria-current");
      }
    });
  }, { rootMargin: "-45% 0px -50% 0px" });

  porId.forEach((_, id) => {
    const secao = document.getElementById(id);
    if (secao) observador.observe(secao);
  });
}

function initAno() {
  const alvo = document.querySelector("[data-ano]");
  if (alvo) alvo.textContent = String(new Date().getFullYear());
}

/* --------------------------------------------------------------------------
   Animações: reveal e contagem dos números do forno
   -------------------------------------------------------------------------- */
function initScrollReveal() {
  const alvos = document.querySelectorAll(".reveal");
  if (!alvos.length) return;
  if (prefereMenosMovimento() || !("IntersectionObserver" in window)) {
    alvos.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  const observador = new IntersectionObserver((entradas) => {
    entradas.forEach((entrada) => {
      if (!entrada.isIntersecting) return;
      entrada.target.classList.add("is-visible");
      observador.unobserve(entrada.target);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -40px" });

  alvos.forEach((el) => {
    const irmaos = Array.from(el.parentElement.children).filter((c) => c.classList.contains("reveal"));
    el.style.setProperty("--atraso", `${Math.min(irmaos.indexOf(el), 4) * 90}ms`);
    observador.observe(el);
  });
}

function initContagem() {
  const alvos = document.querySelectorAll("[data-contar]");
  if (!alvos.length || prefereMenosMovimento() || !("IntersectionObserver" in window)) return;

  const animar = (el) => {
    const final = Number(el.dataset.contar);
    const sufixo = el.textContent.replace(/^[\d.]+/, "");
    const inicio = performance.now();
    const duracao = 1400;
    const passo = (agora) => {
      const t = Math.min((agora - inicio) / duracao, 1);
      const suave = 1 - Math.pow(1 - t, 4);
      el.textContent = `${Math.round(final * suave)}${sufixo}`;
      if (t < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  };

  const observador = new IntersectionObserver((entradas) => {
    entradas.forEach((entrada) => {
      if (!entrada.isIntersecting) return;
      animar(entrada.target);
      observador.unobserve(entrada.target);
    });
  }, { threshold: 0.6 });
  alvos.forEach((el) => observador.observe(el));
}

/* --------------------------------------------------------------------------
   FAQ: um item aberto por vez
   -------------------------------------------------------------------------- */
function initFaq() {
  const itens = document.querySelectorAll(".faq__item");
  itens.forEach((item) => {
    item.addEventListener("toggle", () => {
      if (!item.open) return;
      itens.forEach((outro) => { if (outro !== item) outro.open = false; });
    });
  });
}

/* --------------------------------------------------------------------------
   Filtros do cardápio
   -------------------------------------------------------------------------- */
function initFiltros() {
  const botoes = document.querySelectorAll("[data-filtro]");
  const grupos = document.querySelectorAll("[data-grupo]");
  const menu = document.querySelector(".cardapio__menu");
  if (!botoes.length) return;

  botoes.forEach((botao) => {
    botao.addEventListener("click", () => {
      const alvo = botao.dataset.filtro;
      botoes.forEach((b) => b.setAttribute("aria-pressed", String(b === botao)));
      grupos.forEach((grupo) => { grupo.hidden = alvo !== "todos" && grupo.dataset.grupo !== alvo; });
      if (menu && menu.getBoundingClientRect().top < 0) {
        menu.scrollIntoView({ behavior: prefereMenosMovimento() ? "auto" : "smooth", block: "start" });
      }
    });
  });
}

/* --------------------------------------------------------------------------
   Forno aceso ou apagado, com a próxima abertura
   -------------------------------------------------------------------------- */
function situacaoForno(agora = new Date()) {
  const minutos = agora.getHours() * 60 + agora.getMinutes();
  const dia = agora.getDay();
  const hoje = FUNCIONAMENTO[dia];
  const ontem = FUNCIONAMENTO[(dia + 6) % 7];

  if (hoje && minutos >= hoje.abre && minutos < hoje.fecha) {
    return { aberto: true, texto: `Forno aceso até ${horaLegivel(hoje.fecha)}` };
  }
  if (ontem && ontem.fecha > 24 * 60 && minutos < ontem.fecha - 24 * 60) {
    return { aberto: true, texto: `Forno aceso até ${horaLegivel(ontem.fecha)}` };
  }
  if (hoje && minutos < hoje.abre) {
    return { aberto: false, texto: `Abre hoje às ${horaLegivel(hoje.abre)}` };
  }
  for (let i = 1; i <= 7; i += 1) {
    const proximo = FUNCIONAMENTO[(dia + i) % 7];
    if (!proximo) continue;
    const quando = i === 1 ? "amanhã" : NOMES_DIA[(dia + i) % 7];
    return { aberto: false, texto: `Fechado, abre ${quando} às ${horaLegivel(proximo.abre)}` };
  }
  return { aberto: false, texto: "Fechado" };
}

function initStatusForno() {
  const aplicar = () => {
    const { aberto, texto } = situacaoForno();

    const header = document.querySelector("[data-status-header]");
    if (header) {
      header.classList.toggle("is-aberto", aberto);
      header.classList.toggle("is-fechado", !aberto);
      header.querySelector("[data-status-header-texto]").textContent = texto;
    }

    const cartao = document.querySelector("[data-status-forno]");
    if (cartao) {
      cartao.textContent = aberto
        ? `Agora: ${texto.toLowerCase()}, aceitando pedidos`
        : `Agora: ${texto.toLowerCase()}. Deixe o pedido no WhatsApp e respondemos na abertura`;
      cartao.classList.toggle("is-aberto", aberto);
    }

    const naComanda = document.querySelector("[data-pedido-status]");
    if (naComanda) naComanda.textContent = aberto ? "cozinha aberta" : "cozinha fechada agora";
  };
  aplicar();
  window.setInterval(aplicar, 60000);
}

/* --------------------------------------------------------------------------
   Comanda
   -------------------------------------------------------------------------- */
const formPedido = document.querySelector("[data-pedido-form]");
const painel = document.getElementById("comanda");
const barra = document.querySelector("[data-comanda-barra]");
const fundo = document.querySelector("[data-comanda-fundo]");

function taxaAtual() {
  if (!formPedido) return 0;
  if (formPedido.querySelector("[data-pedido-tipo]").value === "retirada") return 0;
  const bairro = formPedido.querySelector("[data-pedido-bairro]");
  return Number(bairro.options[bairro.selectedIndex].dataset.taxa || 0);
}

function subtotalComanda() {
  return comanda.reduce((soma, linha) => soma + linha.preco * linha.qtd, 0);
}

function quantidadeTotal() {
  return comanda.reduce((soma, linha) => soma + linha.qtd, 0);
}

function atualizarContadores() {
  document.querySelectorAll(".item[data-item]").forEach((cartao) => {
    const botao = cartao.querySelector("[data-adicionar]");
    if (!botao) return;
    const qtd = comanda.filter((l) => l.nome === cartao.dataset.item).reduce((s, l) => s + l.qtd, 0);
    let selo = botao.querySelector(".contador");
    if (!qtd) {
      if (selo) selo.remove();
      botao.removeAttribute("aria-description");
      return;
    }
    if (!selo) {
      selo = document.createElement("span");
      selo.className = "contador";
      selo.setAttribute("aria-hidden", "true");
      botao.appendChild(selo);
    }
    if (selo.textContent !== String(qtd)) selo.textContent = String(qtd);
    botao.setAttribute("aria-description", `${qtd} na comanda`);
  });
}

function atualizarMinimo(subtotal, entrega) {
  const caixa = formPedido.querySelector("[data-minimo]");
  if (!caixa) return;
  caixa.hidden = !entrega || !comanda.length;
  const falta = Math.max(PEDIDO_MINIMO - subtotal, 0);
  caixa.classList.toggle("is-ok", falta === 0);
  caixa.querySelector("[data-minimo-texto]").textContent = falta
    ? `Faltam ${precoBR(falta)} para o pedido mínimo de entrega`
    : "Pedido mínimo atingido, pode enviar";
  caixa.querySelector("[data-minimo-barra]").parentElement.style.setProperty("--progresso", Math.min(subtotal / PEDIDO_MINIMO, 1).toFixed(3));
}

function renderComanda() {
  if (!formPedido) return;
  const lista = formPedido.querySelector("[data-comanda-itens]");

  if (!comanda.length) {
    lista.innerHTML = '<li class="comanda__vazio">Comanda vazia. Escolha uma pizza para começar.</li>';
  } else {
    lista.innerHTML = comanda.map((linha, i) => `
      <li class="linha-item">
        <span class="linha-item__nome">${linha.nome}</span>
        <span class="linha-item__preco">${precoBR(linha.preco * linha.qtd)}</span>
        <span class="linha-item__var">${linha.variacao}, ${precoBR(linha.preco)} cada</span>
        <span class="qtd">
          <button type="button" data-menos="${i}" aria-label="Diminuir quantidade de ${linha.nome}">−</button>
          <span class="qtd__valor" aria-label="${linha.qtd} unidades">${linha.qtd}</span>
          <button type="button" data-mais="${i}" aria-label="Aumentar quantidade de ${linha.nome}">+</button>
          <button type="button" class="qtd__remover" data-remover="${i}" aria-label="Remover ${linha.nome} da comanda">remover</button>
        </span>
      </li>`).join("");
  }

  const entrega = formPedido.querySelector("[data-pedido-tipo]").value === "entrega";
  formPedido.querySelector("[data-campo-bairro]").hidden = !entrega;
  formPedido.querySelector("[data-campo-endereco]").hidden = !entrega;
  formPedido.querySelector("#pedido-endereco").required = entrega;

  const subtotal = subtotalComanda();
  const taxa = taxaAtual();
  const bairro = formPedido.querySelector("[data-pedido-bairro]").value;

  formPedido.querySelector("[data-subtotal]").textContent = precoBR(subtotal);
  formPedido.querySelector("[data-taxa]").textContent = entrega ? precoBR(taxa) : "grátis";
  formPedido.querySelector("[data-rotulo-taxa]").textContent = entrega ? `Entrega em ${bairro}` : "Retirada no balcão";
  formPedido.querySelector("[data-total]").textContent = precoBR(subtotal + taxa);
  atualizarMinimo(subtotal, entrega);

  if (barra) {
    barra.hidden = !comanda.length || (painel && painel.classList.contains("is-aberta"));
    barra.querySelector("[data-barra-qtd]").textContent = String(quantidadeTotal());
    barra.querySelector("[data-barra-total]").textContent = precoBR(subtotal + taxa);
  }

  atualizarContadores();
  gravarLista(CHAVE_COMANDA, comanda);
}

let timerAviso = null;
function avisar(texto) {
  const aviso = document.querySelector("[data-aviso]");
  if (!aviso) return;
  aviso.textContent = texto;
  requestAnimationFrame(() => aviso.classList.add("is-visivel"));
  window.clearTimeout(timerAviso);
  timerAviso = window.setTimeout(() => aviso.classList.remove("is-visivel"), 2200);
}

function adicionarItem(cartao) {
  const nome = cartao.dataset.item;
  const marcado = cartao.querySelector('input[type="radio"]:checked');
  const fixo = cartao.querySelector(".tamanhos--fixo");

  const variacao = marcado ? marcado.value : (fixo ? fixo.dataset.variacao : "unidade");
  const preco = Number(marcado ? marcado.dataset.preco : (fixo ? fixo.dataset.preco : 0));
  if (!preco) return;

  const existente = comanda.find((linha) => linha.nome === nome && linha.variacao === variacao);
  if (existente) existente.qtd += 1;
  else comanda.push({ nome, variacao, preco, qtd: 1 });

  renderComanda();
  avisar(`${nome} (${variacao}) na comanda. Total ${precoBR(subtotalComanda() + taxaAtual())}`);

  if (!prefereMenosMovimento()) {
    cartao.classList.remove("is-adicionado");
    void cartao.offsetWidth;
    cartao.classList.add("is-adicionado");
    if (barra && !barra.hidden) {
      barra.classList.remove("is-bump");
      void barra.offsetWidth;
      barra.classList.add("is-bump");
    }
  }
}

function abrirComanda() {
  if (!painel || !ehMobile()) return;
  painel.classList.add("is-aberta");
  painel.setAttribute("role", "dialog");
  painel.setAttribute("aria-modal", "true");
  if (fundo) fundo.hidden = false;
  if (barra) { barra.hidden = true; barra.setAttribute("aria-expanded", "true"); }
  document.body.style.overflow = "hidden";
  const fechar = painel.querySelector("[data-comanda-fechar]");
  window.setTimeout(() => { if (fechar) fechar.focus(); }, 50);
}

function fecharComanda() {
  if (!painel || !painel.classList.contains("is-aberta")) return;
  painel.classList.remove("is-aberta");
  painel.removeAttribute("role");
  painel.removeAttribute("aria-modal");
  if (fundo) fundo.hidden = true;
  document.body.style.overflow = "";
  if (barra) barra.setAttribute("aria-expanded", "false");
  renderComanda();
  if (barra && !barra.hidden) barra.focus();
}

function initComanda() {
  if (!formPedido) return;

  comanda = lerLista(CHAVE_COMANDA).filter((linha) => linha && linha.nome && linha.preco && linha.qtd > 0);

  const numero = formPedido.querySelector("[data-pedido-numero]");
  if (numero) numero.textContent = String(142 + lerLista(CHAVE_PEDIDOS).length).padStart(4, "0");

  document.querySelectorAll("[data-adicionar]").forEach((botao) => {
    botao.addEventListener("click", () => adicionarItem(botao.closest(".item")));
  });

  formPedido.querySelector("[data-comanda-itens]").addEventListener("click", (e) => {
    const botao = e.target.closest("button");
    if (!botao) return;
    const { mais, menos, remover } = botao.dataset;
    if (mais !== undefined) comanda[Number(mais)].qtd += 1;
    if (menos !== undefined) {
      const i = Number(menos);
      comanda[i].qtd -= 1;
      if (comanda[i].qtd <= 0) comanda.splice(i, 1);
    }
    if (remover !== undefined) comanda.splice(Number(remover), 1);
    renderComanda();
  });

  formPedido.addEventListener("change", (e) => {
    if (e.target.matches("[data-pedido-tipo], [data-pedido-bairro]")) renderComanda();
  });
  formPedido.addEventListener("input", (e) => {
    if (e.target.hasAttribute("aria-invalid") && e.target.value.trim()) e.target.removeAttribute("aria-invalid");
  });
  formPedido.addEventListener("submit", enviarPedido);

  if (barra) barra.addEventListener("click", abrirComanda);
  if (fundo) fundo.addEventListener("click", fecharComanda);
  const botaoFechar = formPedido.querySelector("[data-comanda-fechar]");
  if (botaoFechar) botaoFechar.addEventListener("click", fecharComanda);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fecharComanda(); });
  window.matchMedia("(min-width: 1000px)").addEventListener("change", (e) => { if (e.matches) fecharComanda(); });

  renderComanda();
}

function mostrarErroPedido(texto) {
  const alvo = formPedido.querySelector("[data-erro-pedido]");
  alvo.textContent = texto || "";
  alvo.hidden = !texto;
}

function enviarPedido(evento) {
  evento.preventDefault();

  if (!comanda.length) {
    mostrarErroPedido("Sua comanda está vazia. Escolha pelo menos uma pizza.");
    fecharComanda();
    document.getElementById("cardapio").scrollIntoView({ behavior: prefereMenosMovimento() ? "auto" : "smooth" });
    return;
  }

  const entrega = formPedido.querySelector("[data-pedido-tipo]").value === "entrega";
  const nomeCampo = formPedido.querySelector("#pedido-nome");
  const enderecoCampo = formPedido.querySelector("#pedido-endereco");
  const nome = nomeCampo.value.trim();
  const endereco = enderecoCampo.value.trim();
  const bairro = formPedido.querySelector("[data-pedido-bairro]").value;
  const pagamento = formPedido.querySelector("#pedido-pagamento").value;
  const observacao = formPedido.querySelector("#pedido-obs").value.trim();

  const checagens = [
    [enderecoCampo, !entrega || endereco.length >= 8],
    [nomeCampo, Boolean(nome)]
  ];
  checagens.forEach(([campo, ok]) => {
    if (ok) campo.removeAttribute("aria-invalid");
    else campo.setAttribute("aria-invalid", "true");
  });
  const invalido = checagens.find(([, ok]) => !ok);
  if (invalido) {
    mostrarErroPedido(entrega ? "Precisamos do seu nome e do endereço completo para entregar." : "Precisamos do seu nome para separar o pedido.");
    invalido[0].focus();
    return;
  }

  const subtotal = subtotalComanda();
  if (entrega && subtotal < PEDIDO_MINIMO) {
    mostrarErroPedido(`O pedido mínimo para entrega é ${precoBR(PEDIDO_MINIMO)}. Faltam ${precoBR(PEDIDO_MINIMO - subtotal)}.`);
    return;
  }
  mostrarErroPedido("");

  const taxa = taxaAtual();
  const linhas = comanda.map((linha) => `• ${linha.qtd}x ${linha.nome} (${linha.variacao}): ${precoBR(linha.preco * linha.qtd)}`);

  const mensagem = [
    "Olá! Pedido pelo site da Forno di Pietra:",
    "",
    ...linhas,
    "",
    `Subtotal: ${precoBR(subtotal)}`,
    entrega ? `Entrega em ${bairro}: ${precoBR(taxa)}` : "Retirada no balcão",
    `Total: ${precoBR(subtotal + taxa)}`,
    "",
    `Nome: ${nome}`,
    entrega ? `Endereço: ${endereco}, ${bairro}` : "Vou retirar no balcão",
    `Pagamento: ${pagamento}`,
    observacao ? `Observações: ${observacao}` : null
  ].filter((linha) => linha !== null).join("\n");

  const pedidos = lerLista(CHAVE_PEDIDOS);
  pedidos.push({ em: new Date().toISOString(), total: subtotal + taxa, itens: comanda.length });
  gravarLista(CHAVE_PEDIDOS, pedidos.slice(-40));

  window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(mensagem)}`, "_blank", "noopener");
  avisar("Pedido montado no WhatsApp. É só enviar a mensagem para a cozinha começar.");
}

/* --------------------------------------------------------------------------
   Links de WhatsApp: número único vindo da constante
   -------------------------------------------------------------------------- */
function initLinksWhatsapp() {
  document.querySelectorAll("a[data-wpp]").forEach((link) => {
    const url = new URL(link.href);
    url.pathname = `/${WHATSAPP_NUMBER}`;
    link.href = url.toString();
  });
}

/* --------------------------------------------------------------------------
   Inicialização
   -------------------------------------------------------------------------- */
document.documentElement.classList.add("js");

document.addEventListener("DOMContentLoaded", () => {
  initHeader();
  initMenu();
  initScrollSpy();
  initAno();
  initScrollReveal();
  initContagem();
  initFaq();
  initFiltros();
  initStatusForno();
  initComanda();
  initLinksWhatsapp();
});
