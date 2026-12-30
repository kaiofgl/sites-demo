/* ==========================================================================
   Patas & Prosa | script único
   Site 100% estático: o agendamento é montado no navegador e finalizado no
   WhatsApp. Os serviços e preços são lidos direto do HTML (fonte única).
   ========================================================================== */

const WHATSAPP_NUMBER = "5511999999999"; // TODO: cliente troca pelo número real (DDI+DDD+número, só dígitos)

const TAXA_LEVA_TRAZ = 25;
const PASSO_MINUTOS = 30;
const ANTECEDENCIA_MINUTOS = 60;
const DIAS_NA_AGENDA = 14;
const GATOS_ATE = 11 * 60;
const CRECHE_CHEGADA = { de: 8 * 60, ate: 10 * 60 };
const CHAVE_AGENDAMENTOS = "patas:agendamentos";

/* Domingo = 0 ... Sábado = 6, minutos desde a meia-noite */
const EXPEDIENTE = {
  0: null,
  1: { abre: 8 * 60, fecha: 19 * 60 },
  2: { abre: 8 * 60, fecha: 19 * 60 },
  3: { abre: 8 * 60, fecha: 19 * 60 },
  4: { abre: 8 * 60, fecha: 19 * 60 },
  5: { abre: 8 * 60, fecha: 19 * 60 },
  6: { abre: 8 * 60, fecha: 17 * 60 }
};

const NOMES_PORTE = { p: "pequeno", m: "médio", g: "grande" };

const AVATAR = {
  "Cão": '<svg viewBox="0 0 64 64" fill="none"><ellipse cx="32" cy="36" rx="18" ry="17" fill="#d99653"/><ellipse cx="15" cy="32" rx="6" ry="12" fill="#a8612f" transform="rotate(16 15 32)"/><ellipse cx="49" cy="32" rx="6" ry="12" fill="#a8612f" transform="rotate(-16 49 32)"/><ellipse cx="32" cy="43" rx="9" ry="7" fill="#f4dcb8"/><ellipse cx="32" cy="40" rx="3.4" ry="2.4" fill="#2b2140"/><circle cx="25" cy="33" r="2.2" fill="#2b2140"/><circle cx="39" cy="33" r="2.2" fill="#2b2140"/></svg>',
  "Gato": '<svg viewBox="0 0 64 64" fill="none"><path d="M14 30 16 10 28 20ZM50 30 48 10 36 20Z" fill="#8d899f"/><circle cx="32" cy="36" r="18" fill="#9591a7"/><ellipse cx="25" cy="34" rx="2.6" ry="3.2" fill="#f2c14e"/><ellipse cx="39" cy="34" rx="2.6" ry="3.2" fill="#f2c14e"/><path d="M30 41h4l-2 2.4Z" fill="#e58aa3"/><path d="M20 42h-8M44 42h8" stroke="#ece9f1" stroke-width="1.5" stroke-linecap="round"/></svg>'
};

/* --------------------------------------------------------------------------
   Utilitários
   -------------------------------------------------------------------------- */
const fmtSemana = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });
const fmtMes = new Intl.DateTimeFormat("pt-BR", { month: "short" });
const fmtCompleto = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });
const fmtCurto = new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "numeric", month: "short" });

function prefereMenosMovimento() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function precoBR(valor) {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0 });
}

function paraISO(data) {
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${data.getFullYear()}-${mes}-${dia}`;
}

function deISO(iso) {
  const [ano, mes, dia] = iso.split("-").map(Number);
  return new Date(ano, mes - 1, dia);
}

function minutosParaHora(minutos) {
  return `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
}

function duracaoLegivel(minutos) {
  if (!minutos) return "diária";
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h && m) return `${h} h ${m} min`;
  return h ? `${h} h` : `${m} min`;
}

function linkWhatsapp(mensagem) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(mensagem)}`;
}

/* Ocupação simulada e estável: o mesmo dia sempre mostra a mesma agenda */
function hash(texto) {
  let h = 0;
  for (let i = 0; i < texto.length; i += 1) {
    h = (h << 5) - h + texto.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

function lerAgendamentos() {
  try {
    const bruto = localStorage.getItem(CHAVE_AGENDAMENTOS);
    return bruto ? JSON.parse(bruto) : [];
  } catch (e) {
    return [];
  }
}

function salvarAgendamento(registro) {
  try {
    const lista = lerAgendamentos();
    lista.push(registro);
    localStorage.setItem(CHAVE_AGENDAMENTOS, JSON.stringify(lista.slice(-60)));
  } catch (e) {
    /* sem armazenamento: o agendamento segue pelo WhatsApp do mesmo jeito */
  }
}

/* --------------------------------------------------------------------------
   Catálogo lido do HTML
   -------------------------------------------------------------------------- */
const SERVICOS = Array.from(document.querySelectorAll("[data-servico]")).map((el) => ({
  id: el.dataset.servico,
  nome: el.dataset.nome,
  minutos: Number(el.dataset.minutos) || 0,
  preco: { p: Number(el.dataset.p), m: Number(el.dataset.m), g: Number(el.dataset.g) }
}));

function servicoPorId(id) {
  return SERVICOS.find((s) => s.id === id) || SERVICOS[0];
}

/* --------------------------------------------------------------------------
   Cabeçalho, menu móvel, scroll spy
   -------------------------------------------------------------------------- */
function initHeader() {
  const header = document.querySelector("[data-header]");
  if (!header) return;
  let agendado = false;
  const aplicar = () => {
    header.classList.toggle("is-fixo", window.scrollY > 24);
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
  const menu = document.querySelector("[data-menu-movel]");
  const rotulo = document.querySelector("[data-nav-rotulo]");
  if (!toggle || !menu) return;
  let timerFechar = null;

  const abrir = () => {
    window.clearTimeout(timerFechar);
    menu.hidden = false;
    requestAnimationFrame(() => menu.classList.add("is-aberto"));
    toggle.setAttribute("aria-expanded", "true");
    if (rotulo) rotulo.textContent = "Fechar menu";
    document.body.style.overflow = "hidden";
    const primeiro = menu.querySelector("a");
    if (primeiro) primeiro.focus({ preventScroll: true });
  };

  const fechar = (devolverFoco) => {
    if (menu.hidden) return;
    menu.classList.remove("is-aberto");
    toggle.setAttribute("aria-expanded", "false");
    if (rotulo) rotulo.textContent = "Abrir menu";
    document.body.style.overflow = "";
    timerFechar = window.setTimeout(() => { menu.hidden = true; }, prefereMenosMovimento() ? 0 : 350);
    if (devolverFoco) toggle.focus();
  };

  toggle.addEventListener("click", () => (menu.hidden ? abrir() : fechar(false)));
  menu.addEventListener("click", (e) => { if (e.target.closest("a")) fechar(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fechar(true); });
  window.matchMedia("(min-width: 901px)").addEventListener("change", (e) => { if (e.matches) fechar(false); });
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
   Animações: reveal, linha do cuidado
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
    el.style.setProperty("--atraso", `${Math.min(irmaos.indexOf(el), 4) * 80}ms`);
    observador.observe(el);
  });
}

function initFluxo() {
  const fluxo = document.querySelector("[data-fluxo]");
  if (!fluxo) return;
  const passos = Array.from(fluxo.querySelectorAll(".fluxo__passo"));

  let agendado = false;
  const atualizar = () => {
    const caixa = fluxo.getBoundingClientRect();
    const alvo = window.innerHeight * 0.55;
    const progresso = Math.min(Math.max((alvo - caixa.top) / caixa.height, 0), 1);
    fluxo.style.setProperty("--progresso", progresso.toFixed(3));
    passos.forEach((passo) => {
      passo.classList.toggle("is-ativo", passo.getBoundingClientRect().top < alvo);
    });
    agendado = false;
  };

  if (prefereMenosMovimento()) {
    fluxo.style.setProperty("--progresso", "1");
    passos.forEach((p) => p.classList.add("is-ativo"));
    return;
  }
  atualizar();
  window.addEventListener("scroll", () => {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(atualizar);
  }, { passive: true });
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
   Carrossel de depoimentos
   -------------------------------------------------------------------------- */
function initCarrossel() {
  const trilho = document.querySelector("[data-carrossel]");
  const anterior = document.querySelector("[data-carrossel-anterior]");
  const proximo = document.querySelector("[data-carrossel-proximo]");
  if (!trilho || !anterior || !proximo) return;

  const passo = () => {
    const card = trilho.querySelector("li");
    return card ? card.getBoundingClientRect().width + 16 : trilho.clientWidth;
  };
  const atualizar = () => {
    anterior.disabled = trilho.scrollLeft <= 4;
    proximo.disabled = trilho.scrollLeft + trilho.clientWidth >= trilho.scrollWidth - 4;
  };

  anterior.addEventListener("click", () => trilho.scrollBy({ left: -passo() }));
  proximo.addEventListener("click", () => trilho.scrollBy({ left: passo() }));
  trilho.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); trilho.scrollBy({ left: passo() }); }
    if (e.key === "ArrowLeft") { e.preventDefault(); trilho.scrollBy({ left: -passo() }); }
  });
  trilho.addEventListener("scroll", () => requestAnimationFrame(atualizar), { passive: true });
  window.addEventListener("resize", atualizar);
  atualizar();
}

/* --------------------------------------------------------------------------
   Tabela de preços por porte
   -------------------------------------------------------------------------- */
function aplicarPorteNaTabela(porte, animar) {
  document.querySelectorAll("[data-servico]").forEach((cartao) => {
    const alvo = cartao.querySelector("[data-preco]");
    if (!alvo) return;
    const novo = precoBR(Number(cartao.dataset[porte]));
    if (alvo.textContent === novo) return;
    alvo.textContent = novo;
    if (animar && !prefereMenosMovimento()) {
      alvo.classList.remove("is-trocando");
      void alvo.offsetWidth;
      alvo.classList.add("is-trocando");
    }
  });
}

function initPortes() {
  const grupo = document.querySelector(".portes");
  if (!grupo) return;
  grupo.addEventListener("change", (e) => {
    if (e.target.name !== "porte") return;
    aplicarPorteNaTabela(e.target.value, true);
    const seletor = document.querySelector("[data-porte-form]");
    if (seletor && seletor.value !== e.target.value) {
      seletor.value = e.target.value;
      seletor.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
}

/* --------------------------------------------------------------------------
   Agendamento
   -------------------------------------------------------------------------- */
const form = document.querySelector("[data-agendamento-form]");
const estado = { dia: null, hora: null };

function valoresDoForm() {
  return {
    pet: form.querySelector("#pet-nome").value.trim(),
    especie: form.querySelector('input[name="especie"]:checked').value,
    raca: form.querySelector("#pet-raca").value.trim(),
    porte: form.querySelector("[data-porte-form]").value,
    servico: servicoPorId(form.querySelector("[data-servico-form]").value),
    tutor: form.querySelector("#tutor-nome").value.trim(),
    telefone: form.querySelector("#tutor-tel").value.trim(),
    taxi: form.querySelector("[data-taxi]").checked,
    observacao: form.querySelector("#pet-obs").value.trim()
  };
}

function totalEstimado(v) {
  return v.servico.preco[v.porte] + (v.taxi ? TAXA_LEVA_TRAZ : 0);
}

function proximosDias() {
  const hoje = new Date();
  return Array.from({ length: DIAS_NA_AGENDA }, (_, i) => {
    const data = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + i);
    return { iso: paraISO(data), data, aberto: Boolean(EXPEDIENTE[data.getDay()]) };
  });
}

function blocoOcupado(iso, minutos) {
  if (hash(`${iso}|${minutos}`) % 100 < 16) return true;
  return lerAgendamentos().some((a) => a.iso === iso && minutos >= a.inicio && minutos < a.inicio + Math.max(a.minutos, PASSO_MINUTOS));
}

function horariosDoDia(iso, servico, especie) {
  const data = deISO(iso);
  const expediente = EXPEDIENTE[data.getDay()];
  if (!expediente) return [];

  const agora = new Date();
  const limiteHoje = paraISO(agora) === iso ? agora.getHours() * 60 + agora.getMinutes() + ANTECEDENCIA_MINUTOS : -1;
  const creche = servico.minutos === 0;
  const duracao = creche ? PASSO_MINUTOS : servico.minutos;
  const inicio = creche ? CRECHE_CHEGADA.de : expediente.abre;
  let fim = creche ? CRECHE_CHEGADA.ate + PASSO_MINUTOS : expediente.fecha;
  if (especie === "Gato" && !creche && servico.id !== "veterinario") fim = Math.min(fim, GATOS_ATE);

  const lista = [];
  for (let m = inicio; m + duracao <= fim; m += PASSO_MINUTOS) {
    if (m < limiteHoje) continue;
    let livre = true;
    for (let b = m; b < m + duracao; b += PASSO_MINUTOS) {
      if (blocoOcupado(iso, b)) { livre = false; break; }
    }
    lista.push({ inicio: m, hora: minutosParaHora(m), livre });
  }
  return lista;
}

function renderServicosNoSelect() {
  const seletor = form.querySelector("[data-servico-form]");
  const porte = form.querySelector("[data-porte-form]").value;
  const atual = seletor.value || "banho-higienica";
  seletor.innerHTML = SERVICOS.map((s) => `<option value="${s.id}">${s.nome}, ${precoBR(s.preco[porte])} (${duracaoLegivel(s.minutos)})</option>`).join("");
  seletor.value = atual;
}

function renderDias() {
  const caixa = form.querySelector("[data-campo-dia]");
  const dias = proximosDias();
  const v = valoresDoForm();
  const temVaga = (d) => d.aberto && horariosDoDia(d.iso, v.servico, v.especie).some((h) => h.livre);

  if (!estado.dia || !dias.some((d) => d.iso === estado.dia && temVaga(d))) {
    const primeiro = dias.find(temVaga);
    estado.dia = primeiro ? primeiro.iso : null;
  }

  caixa.innerHTML = dias.map((d) => {
    const semana = fmtSemana.format(d.data).replace(".", "");
    if (!d.aberto) {
      return `<span class="dia dia--fechado" aria-hidden="true"><span class="dia__semana">${semana}</span><span class="dia__num">${d.data.getDate()}</span><span class="dia__mes">fechado</span></span>`;
    }
    return `<label class="dia"><input type="radio" name="dia" value="${d.iso}" ${estado.dia === d.iso ? "checked" : ""} aria-label="${fmtCompleto.format(d.data)}"><span class="dia__semana">${semana}</span><span class="dia__num">${d.data.getDate()}</span><span class="dia__mes">${fmtMes.format(d.data).replace(".", "")}</span></label>`;
  }).join("");
}

function renderHoras() {
  const caixa = form.querySelector("[data-campo-hora]");
  const contexto = form.querySelector("[data-hora-contexto]");
  const v = valoresDoForm();

  if (!estado.dia) {
    caixa.innerHTML = '<p class="horarios__vazio">Agenda cheia nos próximos dias. Chame no WhatsApp que a gente encaixa.</p>';
    return;
  }

  const lista = horariosDoDia(estado.dia, v.servico, v.especie);
  if (estado.hora !== null && !lista.some((h) => h.inicio === estado.hora && h.livre)) estado.hora = null;

  if (contexto) {
    const partes = [fmtCurto.format(deISO(estado.dia)).replace(/\./g, "")];
    if (v.servico.minutos === 0) partes.push("chegada na creche");
    else if (v.especie === "Gato" && v.servico.id !== "veterinario") partes.push("horário exclusivo de gatos");
    contexto.textContent = `(${partes.join(", ")})`;
  }

  if (!lista.some((h) => h.livre)) {
    caixa.innerHTML = '<p class="horarios__vazio">Sem horário livre neste dia. Escolha outra data.</p>';
    return;
  }

  caixa.innerHTML = lista.map((h) => (h.livre
    ? `<label class="hora"><input type="radio" name="hora" value="${h.inicio}" ${estado.hora === h.inicio ? "checked" : ""}>${h.hora}</label>`
    : `<span class="hora hora--ocupado" aria-hidden="true">${h.hora}</span>`)).join("");
}

function atualizarCarteirinha() {
  const v = valoresDoForm();
  const set = (seletor, texto) => {
    const el = document.querySelector(seletor);
    if (el) el.textContent = texto;
  };

  const nome = document.querySelector("[data-cart-nome]");
  nome.textContent = v.pet || "Nome do pet";
  nome.classList.toggle("is-vazio", !v.pet);

  const sub = [v.especie, `porte ${NOMES_PORTE[v.porte]}`];
  if (v.raca) sub.splice(1, 0, v.raca);
  set("[data-cart-sub]", sub.join(", "));
  set("[data-cart-servico]", v.servico.nome);
  set("[data-cart-tutor]", v.tutor || "Seu nome");
  set("[data-cart-taxi]", v.taxi ? `Sim, ${precoBR(TAXA_LEVA_TRAZ)}` : "Não");
  set("[data-cart-total]", precoBR(totalEstimado(v)));
  set("[data-cart-quando]", estado.dia && estado.hora !== null
    ? `${fmtCurto.format(deISO(estado.dia)).replace(/\./g, "")}, ${minutosParaHora(estado.hora)}`
    : "Escolha dia e hora");

  const avatar = document.querySelector("[data-cart-avatar]");
  if (avatar && avatar.dataset.especie !== v.especie) {
    avatar.innerHTML = AVATAR[v.especie];
    avatar.dataset.especie = v.especie;
  }
}

function marcarInvalido(campo, invalido) {
  if (campo.matches("input, select, textarea")) {
    if (invalido) campo.setAttribute("aria-invalid", "true");
    else campo.removeAttribute("aria-invalid");
  } else {
    campo.closest(".campo").classList.toggle("is-invalido", invalido);
  }
}

function mascaraTelefone(campo) {
  const d = campo.value.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) campo.value = d;
  else if (d.length <= 6) campo.value = `(${d.slice(0, 2)}) ${d.slice(2)}`;
  else if (d.length <= 10) campo.value = `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  else campo.value = `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function irParaAgendar(foco) {
  const secao = document.getElementById("agendar");
  if (!secao) return;
  secao.scrollIntoView({ behavior: prefereMenosMovimento() ? "auto" : "smooth", block: "start" });
  if (foco) window.setTimeout(() => foco.focus({ preventScroll: true }), prefereMenosMovimento() ? 0 : 600);
}

function recalcularAgenda() {
  renderDias();
  renderHoras();
  atualizarCarteirinha();
}

function initAgendamento() {
  if (!form) return;

  renderServicosNoSelect();
  recalcularAgenda();

  form.addEventListener("input", (e) => {
    if (e.target.id === "tutor-tel") mascaraTelefone(e.target);
    if (e.target.hasAttribute("aria-invalid") && e.target.value.trim()) marcarInvalido(e.target, false);
    atualizarCarteirinha();
  });

  form.addEventListener("change", (e) => {
    const alvo = e.target;
    if (alvo.matches("[data-porte-form]")) {
      renderServicosNoSelect();
      const radio = document.querySelector(`.portes input[value="${alvo.value}"]`);
      if (radio && !radio.checked) {
        radio.checked = true;
        aplicarPorteNaTabela(alvo.value, false);
      }
    }
    if (alvo.matches("[data-servico-form], [data-porte-form]") || alvo.name === "especie") {
      recalcularAgenda();
    }
    if (alvo.name === "dia") {
      estado.dia = alvo.value;
      estado.hora = null;
      renderHoras();
    }
    if (alvo.name === "hora") {
      estado.hora = Number(alvo.value);
      marcarInvalido(form.querySelector("[data-campo-hora]"), false);
    }
    atualizarCarteirinha();
  });

  document.querySelectorAll("[data-agendar-servico]").forEach((botao) => {
    botao.addEventListener("click", () => {
      form.querySelector("[data-servico-form]").value = botao.dataset.agendarServico;
      estado.hora = null;
      recalcularAgenda();
      irParaAgendar(form.querySelector("#pet-nome"));
    });
  });

  form.addEventListener("submit", enviarAgendamento);

  const novo = document.querySelector("[data-novo-agendamento]");
  if (novo) {
    novo.addEventListener("click", () => {
      form.reset();
      estado.dia = null;
      estado.hora = null;
      document.querySelector("[data-sucesso]").hidden = true;
      document.querySelector("[data-cart-carimbo]").hidden = true;
      renderServicosNoSelect();
      recalcularAgenda();
      form.querySelector("#pet-nome").focus();
    });
  }
}

function enviarAgendamento(evento) {
  evento.preventDefault();
  const v = valoresDoForm();
  const erroGeral = form.querySelector("[data-erro-agendamento]");

  const checagens = [
    { el: form.querySelector("#pet-nome"), ok: Boolean(v.pet) },
    { el: form.querySelector("[data-campo-hora]"), ok: Boolean(estado.dia) && estado.hora !== null },
    { el: form.querySelector("#tutor-nome"), ok: Boolean(v.tutor) },
    { el: form.querySelector("#tutor-tel"), ok: v.telefone.replace(/\D/g, "").length >= 10 }
  ];
  checagens.forEach((c) => marcarInvalido(c.el, !c.ok));
  const primeiroErro = checagens.find((c) => !c.ok);

  if (primeiroErro) {
    const faltam = checagens.filter((c) => !c.ok).length;
    erroGeral.textContent = faltam === 1 ? "Falta 1 informação para confirmar." : `Faltam ${faltam} informações para confirmar.`;
    erroGeral.hidden = false;
    const foco = primeiroErro.el.matches("input") ? primeiroErro.el : primeiroErro.el.querySelector("input") || primeiroErro.el;
    foco.focus();
    return;
  }

  const lista = horariosDoDia(estado.dia, v.servico, v.especie);
  if (!lista.some((h) => h.inicio === estado.hora && h.livre)) {
    estado.hora = null;
    renderHoras();
    marcarInvalido(form.querySelector("[data-campo-hora]"), true);
    erroGeral.textContent = "Esse horário acabou de ser ocupado. Escolha outro.";
    erroGeral.hidden = false;
    return;
  }
  erroGeral.hidden = true;

  const quando = `${fmtCompleto.format(deISO(estado.dia))}, às ${minutosParaHora(estado.hora)}`;
  const mensagem = [
    "Olá! Quero confirmar um agendamento na Patas & Prosa.",
    "",
    `Pet: ${v.pet} (${v.especie}${v.raca ? `, ${v.raca}` : ""}, porte ${NOMES_PORTE[v.porte]})`,
    `Serviço: ${v.servico.nome}, ${precoBR(v.servico.preco[v.porte])}`,
    `${v.servico.minutos === 0 ? "Chegada" : "Quando"}: ${quando}`,
    v.taxi ? `Leva e traz: sim (+ ${precoBR(TAXA_LEVA_TRAZ)})` : "Leva e traz: não, eu levo",
    `Total estimado: ${precoBR(totalEstimado(v))}`,
    "",
    `Tutor: ${v.tutor}`,
    `WhatsApp: ${v.telefone}`,
    v.observacao ? `Observação: ${v.observacao}` : null
  ].filter((linha) => linha !== null).join("\n");

  salvarAgendamento({ iso: estado.dia, inicio: estado.hora, minutos: v.servico.minutos || PASSO_MINUTOS, servico: v.servico.id });
  window.open(linkWhatsapp(mensagem), "_blank", "noopener");

  document.querySelector("[data-cart-carimbo]").hidden = false;
  const sucesso = document.querySelector("[data-sucesso]");
  sucesso.querySelector("[data-sucesso-texto]").textContent =
    `${v.pet} está na agenda de ${quando}. Abrimos o WhatsApp com o resumo: é só enviar a mensagem para confirmar.`;
  sucesso.hidden = false;
  sucesso.focus({ preventScroll: true });
  sucesso.scrollIntoView({ behavior: prefereMenosMovimento() ? "auto" : "smooth", block: "nearest" });
}

/* --------------------------------------------------------------------------
   Barra móvel de agendamento: aparece depois do hero, some no formulário
   -------------------------------------------------------------------------- */
function initBarraMovel() {
  const barra = document.querySelector("[data-barra-movel]");
  const hero = document.getElementById("topo");
  const agendar = document.getElementById("agendar");
  if (!barra || !hero || !agendar || !("IntersectionObserver" in window)) return;

  const visivel = { hero: true, agendar: false };
  const atualizar = () => { barra.hidden = visivel.hero || visivel.agendar; };
  const observador = new IntersectionObserver((entradas) => {
    entradas.forEach((e) => { visivel[e.target === hero ? "hero" : "agendar"] = e.isIntersecting; });
    atualizar();
  }, { threshold: 0 });
  observador.observe(hero);
  observador.observe(agendar);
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
  initFluxo();
  initFaq();
  initCarrossel();
  initPortes();
  initAgendamento();
  initBarraMovel();
  initLinksWhatsapp();
});
