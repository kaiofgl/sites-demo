/* ==========================================================================
   Barbearia Toscano | script único
   Site 100% estático: a reserva é montada no navegador e finalizada no WhatsApp.
   ========================================================================== */

const WHATSAPP_NUMBER = "5511999999999"; // TODO: cliente troca pelo número real (DDI+DDD+número, só dígitos)

/* --------------------------------------------------------------------------
   Dados da barbearia
   -------------------------------------------------------------------------- */
const SERVICOS = [
  { id: "corte",      nome: "Corte na tesoura",        preco: 85,  duracao: 45,  detalhe: "Lavagem, corte e finalização" },
  { id: "combo",      nome: "Corte + barba na navalha", preco: 145, duracao: 75, detalhe: "O mais pedido da casa" },
  { id: "barba",      nome: "Barba na navalha",         preco: 70,  duracao: 30, detalhe: "Vapor, óleo e balm calmante" },
  { id: "camuflagem", nome: "Camuflagem de fios brancos", preco: 120, duracao: 50, detalhe: "Tonalização discreta" },
  { id: "ritual",     nome: "Ritual Toscano",           preco: 190, duracao: 105, detalhe: "Corte, barba, tônico e limpeza de pele" },
  { id: "infantil",   nome: "Corte infantil",           preco: 60,  duracao: 40, detalhe: "A partir de 6 anos" }
];

const BARBEIROS = [
  { id: "marcelo",  nome: "Marcelo Toscano", especialidade: "Clássicos e social" },
  { id: "rafa",     nome: "Rafa Nogueira",   especialidade: "Degradê e textura" },
  { id: "bruno",    nome: "Bruno Caiado",    especialidade: "Barba e navalha" },
  { id: "qualquer", nome: "Primeiro que liberar", especialidade: "A gente encaixa com quem abrir antes" }
];

/* Domingo = 0 ... Sábado = 6 */
const EXPEDIENTE = {
  0: null,
  1: null,
  2: { abre: 9 * 60, fecha: 20 * 60 },
  3: { abre: 9 * 60, fecha: 20 * 60 },
  4: { abre: 9 * 60, fecha: 20 * 60 },
  5: { abre: 9 * 60, fecha: 20 * 60 },
  6: { abre: 9 * 60, fecha: 18 * 60 }
};

const PASSO_MINUTOS = 30;
const ANTECEDENCIA_MINUTOS = 60;
const DIAS_NA_AGENDA = 14;
const CHAVE_RESERVAS = "toscano:reservas";

const estado = { servico: null, barbeiro: null, dia: null, hora: null, passo: 1 };

/* --------------------------------------------------------------------------
   Utilitários de data e agenda
   -------------------------------------------------------------------------- */
const fmtDiaSemana = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });
const fmtMes = new Intl.DateTimeFormat("pt-BR", { month: "short" });
const fmtCompleto = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });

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
  const h = String(Math.floor(minutos / 60)).padStart(2, "0");
  const m = String(minutos % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function duracaoLegivel(minutos) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h && m) return `${h} h ${m} min`;
  if (h) return `${h} h`;
  return `${m} min`;
}

function precoBR(valor) {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0 });
}

/* Ocupação simulada e estável: o mesmo dia sempre mostra a mesma agenda. */
function embaralha(texto) {
  let h = 0;
  for (let i = 0; i < texto.length; i += 1) {
    h = (h << 5) - h + texto.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

function lerReservas() {
  try {
    const bruto = localStorage.getItem(CHAVE_RESERVAS);
    return bruto ? JSON.parse(bruto) : [];
  } catch (e) {
    return [];
  }
}

function salvarReserva(reserva) {
  try {
    const reservas = lerReservas();
    reservas.push(reserva);
    localStorage.setItem(CHAVE_RESERVAS, JSON.stringify(reservas.slice(-60)));
  } catch (e) {
    /* navegador sem armazenamento: a reserva segue pelo WhatsApp do mesmo jeito */
  }
}

function blocoOcupado(iso, barbeiroId, minutos) {
  if (embaralha(`${iso}|${barbeiroId}|${minutos}`) % 100 < 38) return true;
  return lerReservas().some((r) => (
    r.iso === iso &&
    r.barbeiro === barbeiroId &&
    minutos < r.inicio + r.duracao &&
    r.inicio < minutos + PASSO_MINUTOS
  ));
}

function barbeiroLivre(iso, barbeiroId, inicio, duracao) {
  for (let m = inicio; m < inicio + duracao; m += PASSO_MINUTOS) {
    if (blocoOcupado(iso, barbeiroId, m)) return false;
  }
  return true;
}

function reais(barbeiroId) {
  return barbeiroId === "qualquer"
    ? BARBEIROS.filter((b) => b.id !== "qualquer")
    : BARBEIROS.filter((b) => b.id === barbeiroId);
}

function horariosDoDia(iso, barbeiroId, duracao) {
  const data = deISO(iso);
  const expediente = EXPEDIENTE[data.getDay()];
  if (!expediente) return [];

  const agora = new Date();
  const ehHoje = paraISO(agora) === iso;
  const limiteHoje = agora.getHours() * 60 + agora.getMinutes() + ANTECEDENCIA_MINUTOS;
  const equipe = reais(barbeiroId);
  const lista = [];

  for (let inicio = expediente.abre; inicio + duracao <= expediente.fecha; inicio += PASSO_MINUTOS) {
    if (ehHoje && inicio < limiteHoje) continue;
    const disponivel = equipe.find((b) => barbeiroLivre(iso, b.id, inicio, duracao));
    lista.push({ inicio, hora: minutosParaHora(inicio), livre: Boolean(disponivel), barbeiro: disponivel || null });
  }
  return lista;
}

function proximosDias() {
  const dias = [];
  const hoje = new Date();
  for (let i = 0; i < DIAS_NA_AGENDA; i += 1) {
    const data = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + i);
    dias.push({ iso: paraISO(data), data, aberto: Boolean(EXPEDIENTE[data.getDay()]) });
  }
  return dias;
}

/* --------------------------------------------------------------------------
   Cabeçalho, menu e ano do rodapé
   -------------------------------------------------------------------------- */
function initHeader() {
  const header = document.querySelector("[data-header]");
  if (!header) return;

  let travado = false;
  const aplicar = () => {
    header.classList.toggle("is-fixo", window.scrollY > 40);
    travado = false;
  };
  aplicar();
  window.addEventListener("scroll", () => {
    if (travado) return;
    travado = true;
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

  menu.addEventListener("click", (e) => {
    if (e.target.closest("a")) definir(false);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !menu.classList.contains("is-aberto")) return;
    definir(false);
    toggle.focus();
  });

  window.matchMedia("(min-width: 961px)").addEventListener("change", (e) => {
    if (e.matches) definir(false);
  });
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
   Animações de entrada e parallax
   -------------------------------------------------------------------------- */
function prefereMenosMovimento() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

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
  }, { threshold: 0.15, rootMargin: "0px 0px -40px" });

  alvos.forEach((el) => {
    const irmaos = Array.from(el.parentElement.children).filter((c) => c.classList.contains("reveal"));
    el.style.setProperty("--atraso", `${Math.min(irmaos.indexOf(el), 4) * 90}ms`);
    observador.observe(el);
  });
}

function initParallax() {
  const camadas = document.querySelectorAll("[data-parallax]");
  if (!camadas.length || prefereMenosMovimento() || window.innerWidth < 768) return;

  let agendado = false;
  const mover = () => {
    const y = window.scrollY;
    camadas.forEach((camada) => {
      const fator = parseFloat(camada.dataset.parallax) || 0.1;
      camada.style.transform = `translate3d(0, ${y * fator}px, 0)`;
    });
    agendado = false;
  };

  window.addEventListener("scroll", () => {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(mover);
  }, { passive: true });
}

/* --------------------------------------------------------------------------
   FAQ: abre um item por vez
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
   Agenda do hero: próximos horários livres
   -------------------------------------------------------------------------- */
function initAgendaHero() {
  const lista = document.querySelector("[data-agenda-livres]");
  const titulo = document.querySelector("[data-agenda-title]");
  if (!lista) return;

  const duracaoPadrao = 45;
  let encontrados = [];
  let diaEncontrado = null;

  for (const dia of proximosDias()) {
    if (!dia.aberto) continue;
    const livres = horariosDoDia(dia.iso, "qualquer", duracaoPadrao).filter((h) => h.livre);
    if (livres.length) {
      encontrados = livres.slice(0, 4);
      diaEncontrado = dia;
      break;
    }
  }

  if (!diaEncontrado) {
    lista.innerHTML = '<li class="agenda-card__empty">Agenda cheia nos próximos dias. Chame no WhatsApp que a gente encaixa.</li>';
    return;
  }

  const hoje = paraISO(new Date()) === diaEncontrado.iso;
  if (titulo) {
    titulo.textContent = hoje ? "Livres ainda hoje" : `Livres ${fmtCompleto.format(diaEncontrado.data)}`;
  }

  lista.innerHTML = "";
  encontrados.forEach((slot) => {
    const li = document.createElement("li");
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "agenda-card__slot";
    botao.innerHTML = `<span class="agenda-card__hora">${slot.hora}</span>
      <span class="agenda-card__quem">com ${slot.barbeiro.nome.split(" ")[0]}</span>`;
    botao.setAttribute("aria-label", `Reservar às ${slot.hora} com ${slot.barbeiro.nome}`);
    botao.addEventListener("click", () => {
      estado.barbeiro = slot.barbeiro.id;
      estado.dia = diaEncontrado.iso;
      estado.hora = slot.inicio;
      abrirReserva();
    });
    li.appendChild(botao);
    lista.appendChild(li);
  });
}

/* --------------------------------------------------------------------------
   Reserva: livro de reservas em 4 passos
   -------------------------------------------------------------------------- */
const form = document.querySelector("[data-reserva-form]");

function servicoAtual() {
  return SERVICOS.find((s) => s.id === estado.servico) || null;
}

function barbeiroAtual() {
  return BARBEIROS.find((b) => b.id === estado.barbeiro) || null;
}

function abrirReserva() {
  const secao = document.getElementById("reservar");
  if (!secao) return;
  renderServicos();
  renderBarbeiros();
  renderDias();
  renderHoras();
  let passo = 3;
  if (!estado.servico) passo = 1;
  else if (!estado.barbeiro) passo = 2;
  else if (estado.hora !== null) passo = 4;
  irParaPasso(passo);
  secao.scrollIntoView({ behavior: prefereMenosMovimento() ? "auto" : "smooth", block: "start" });
}

function renderServicos() {
  const caixa = form.querySelector("[data-campo-servico]");
  caixa.innerHTML = SERVICOS.map((s) => `
    <label class="opcao">
      <input type="radio" name="servico" value="${s.id}" ${estado.servico === s.id ? "checked" : ""}>
      <span class="opcao__marca" aria-hidden="true"></span>
      <span class="opcao__texto">
        <span class="opcao__nome">${s.nome}</span>
        <span class="opcao__detalhe">${s.detalhe}, ${duracaoLegivel(s.duracao)}</span>
      </span>
      <span class="opcao__preco">${precoBR(s.preco)}</span>
    </label>`).join("");
}

function renderBarbeiros() {
  const caixa = form.querySelector("[data-campo-barbeiro]");
  caixa.innerHTML = BARBEIROS.map((b) => `
    <label class="opcao">
      <input type="radio" name="barbeiro" value="${b.id}" ${estado.barbeiro === b.id ? "checked" : ""}>
      <span class="opcao__marca" aria-hidden="true"></span>
      <span class="opcao__texto">
        <span class="opcao__nome">${b.nome}</span>
        <span class="opcao__detalhe">${b.especialidade}</span>
      </span>
    </label>`).join("");
}

function renderDias() {
  const caixa = form.querySelector("[data-campo-dia]");
  const dias = proximosDias();
  const servico = servicoAtual();
  const duracao = servico ? servico.duracao : 45;
  const temVaga = (d) => d.aberto && horariosDoDia(d.iso, estado.barbeiro || "qualquer", duracao).some((h) => h.livre);
  if (!estado.dia || !dias.some((d) => d.iso === estado.dia && temVaga(d))) {
    const primeiro = dias.find(temVaga);
    estado.dia = primeiro ? primeiro.iso : null;
    estado.hora = null;
  }

  caixa.innerHTML = dias.map((d) => {
    const semana = fmtDiaSemana.format(d.data).replace(".", "").toUpperCase();
    const mes = fmtMes.format(d.data).replace(".", "");
    if (!d.aberto) {
      return `<span class="dia dia--fechado" aria-disabled="true" title="Fechado">
        <span class="dia__semana">${semana}</span>
        <span class="dia__num">${d.data.getDate()}</span>
        <span class="dia__mes">fechado</span>
      </span>`;
    }
    return `<label class="dia">
      <input type="radio" name="dia" value="${d.iso}" ${estado.dia === d.iso ? "checked" : ""}>
      <span class="dia__semana">${semana}</span>
      <span class="dia__num">${d.data.getDate()}</span>
      <span class="dia__mes">${mes}</span>
    </label>`;
  }).join("");
}

function renderHoras() {
  const caixa = form.querySelector("[data-campo-hora]");
  const contexto = form.querySelector("[data-horarios-contexto]");
  const servico = servicoAtual();
  const duracao = servico ? servico.duracao : 45;

  if (!estado.dia) {
    caixa.innerHTML = '<p class="horarios__vazio">Escolha um dia para ver os horários.</p>';
    return;
  }

  const barbeiro = barbeiroAtual();
  if (contexto) {
    const dataTexto = fmtCompleto.format(deISO(estado.dia));
    contexto.textContent = barbeiro && barbeiro.id !== "qualquer"
      ? `(${dataTexto}, com ${barbeiro.nome.split(" ")[0]})`
      : `(${dataTexto})`;
  }

  const horarios = horariosDoDia(estado.dia, estado.barbeiro || "qualquer", duracao);
  if (estado.hora !== null && !horarios.some((h) => h.inicio === estado.hora && h.livre)) {
    estado.hora = null;
  }

  if (!horarios.length) {
    caixa.innerHTML = '<p class="horarios__vazio">Sem horários neste dia. Escolha outra data.</p>';
    return;
  }

  caixa.innerHTML = horarios.map((h) => {
    if (!h.livre) {
      return `<span class="hora hora--ocupado" aria-disabled="true" title="Horário já reservado">${h.hora}</span>`;
    }
    return `<label class="hora">
      <input type="radio" name="hora" value="${h.inicio}" ${estado.hora === h.inicio ? "checked" : ""}>
      ${h.hora}
    </label>`;
  }).join("");
}

function atualizarResumo() {
  const servico = servicoAtual();
  const barbeiro = barbeiroAtual();
  const set = (seletor, texto) => {
    const el = form.querySelector(seletor);
    if (el) el.textContent = texto;
  };

  set("[data-resumo-servico]", servico ? servico.nome : "-");
  set("[data-resumo-barbeiro]", barbeiro ? barbeiro.nome : "-");
  set("[data-resumo-duracao]", servico ? duracaoLegivel(servico.duracao) : "-");
  set("[data-resumo-total]", servico ? precoBR(servico.preco) : "-");
  set(
    "[data-resumo-quando]",
    estado.dia && estado.hora !== null
      ? `${fmtCompleto.format(deISO(estado.dia))}, ${minutosParaHora(estado.hora)}`
      : "-"
  );
}

function mostrarErro(chave, mostrar) {
  const el = form.querySelector(`[data-erro="${chave}"]`);
  if (el) el.hidden = !mostrar;
}

function irParaPasso(numero, focar) {
  estado.passo = numero;
  const barra = form.querySelector("[data-progresso]");
  if (barra) barra.style.transform = `scaleX(${numero / 4})`;
  form.querySelectorAll("[data-passo]").forEach((campo) => {
    const ativo = Number(campo.dataset.passo) === numero;
    campo.hidden = !ativo;
    campo.classList.toggle("is-atual", ativo);
  });
  form.querySelectorAll("[data-passo-indicador]").forEach((item) => {
    const n = Number(item.dataset.passoIndicador);
    item.classList.toggle("is-atual", n === numero);
    item.classList.toggle("is-feito", n < numero);
  });

  form.querySelector("[data-voltar]").hidden = numero === 1;
  form.querySelector("[data-avancar]").hidden = numero === 4;
  form.querySelector("[data-confirmar]").hidden = numero !== 4;

  if (numero === 3) renderHoras();
  if (numero === 4) atualizarResumo();

  if (focar) {
    const titulo = form.querySelector(`[data-passo="${numero}"] .passo__titulo`);
    if (titulo) titulo.focus({ preventScroll: true });
    if (form.getBoundingClientRect().top < 0) {
      form.scrollIntoView({ behavior: prefereMenosMovimento() ? "auto" : "smooth", block: "start" });
    }
  }
}

function validarPasso(numero) {
  if (numero === 1 && !estado.servico) { mostrarErro("servico", true); return false; }
  if (numero === 2 && !estado.barbeiro) { mostrarErro("barbeiro", true); return false; }
  if (numero === 3 && (estado.hora === null || !estado.dia)) { mostrarErro("hora", true); return false; }
  return true;
}

function numeroDaFolha() {
  return String(128 + lerReservas().length).padStart(3, "0");
}

function initReserva() {
  if (!form) return;

  renderServicos();
  renderBarbeiros();
  renderDias();
  renderHoras();
  irParaPasso(1);

  const folha = form.querySelector("[data-reserva-numero]");
  if (folha) folha.textContent = numeroDaFolha();

  form.addEventListener("change", (e) => {
    const campo = e.target;
    if (campo.name === "servico") {
      estado.servico = campo.value;
      mostrarErro("servico", false);
      renderDias();
      renderHoras();
    }
    if (campo.name === "barbeiro") {
      estado.barbeiro = campo.value;
      mostrarErro("barbeiro", false);
      renderDias();
      renderHoras();
    }
    if (campo.name === "dia") {
      estado.dia = campo.value;
      estado.hora = null;
      renderHoras();
    }
    if (campo.name === "hora") {
      estado.hora = Number(campo.value);
      mostrarErro("hora", false);
    }
  });

  form.querySelector("[data-avancar]").addEventListener("click", () => {
    if (!validarPasso(estado.passo)) return;
    irParaPasso(Math.min(estado.passo + 1, 4), true);
  });

  form.querySelector("[data-voltar]").addEventListener("click", () => {
    irParaPasso(Math.max(estado.passo - 1, 1), true);
  });

  form.querySelector("[data-nova-reserva]").addEventListener("click", () => {
    estado.servico = null;
    estado.barbeiro = null;
    estado.hora = null;
    form.reset();
    form.querySelector("[data-selo]").hidden = true;
    form.querySelectorAll("[data-ledger-bloco]").forEach((bloco) => { bloco.hidden = false; });
    const folhaAtual = form.querySelector("[data-reserva-numero]");
    if (folhaAtual) folhaAtual.textContent = numeroDaFolha();
    renderServicos();
    renderBarbeiros();
    renderDias();
    renderHoras();
    irParaPasso(1, true);
  });

  form.addEventListener("submit", enviarReserva);

  form.addEventListener("input", (e) => {
    if (e.target.hasAttribute("aria-invalid") && e.target.value.trim()) e.target.removeAttribute("aria-invalid");
  });

  const telefone = form.querySelector("#reserva-tel");
  telefone.addEventListener("input", () => {
    const digitos = telefone.value.replace(/\D/g, "").slice(0, 11);
    if (digitos.length <= 2) telefone.value = digitos;
    else if (digitos.length <= 6) telefone.value = `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
    else if (digitos.length <= 10) telefone.value = `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
    else telefone.value = `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
  });

  document.querySelectorAll("[data-reservar-servico]").forEach((botao) => {
    botao.addEventListener("click", () => {
      estado.servico = botao.dataset.reservarServico;
      estado.hora = null;
      abrirReserva();
    });
  });

  document.querySelectorAll("[data-reservar-barbeiro]").forEach((botao) => {
    botao.addEventListener("click", () => {
      estado.barbeiro = botao.dataset.reservarBarbeiro;
      estado.hora = null;
      abrirReserva();
    });
  });
}

function enviarReserva(evento) {
  evento.preventDefault();

  const nomeCampo = form.querySelector("#reserva-nome");
  const telCampo = form.querySelector("#reserva-tel");
  const nome = nomeCampo.value.trim();
  const telefone = telCampo.value.trim();
  const observacao = form.querySelector("#reserva-obs").value.trim();

  const nomeOk = Boolean(nome);
  const telOk = telefone.replace(/\D/g, "").length >= 10;
  [[nomeCampo, nomeOk], [telCampo, telOk]].forEach(([campo, ok]) => {
    if (ok) campo.removeAttribute("aria-invalid");
    else campo.setAttribute("aria-invalid", "true");
  });

  if (!nomeOk || !telOk) {
    mostrarErro("dados", true);
    (nomeOk ? telCampo : nomeCampo).focus();
    return;
  }
  mostrarErro("dados", false);

  const servico = servicoAtual();
  if (!servico || !estado.dia || estado.hora === null) {
    irParaPasso(servico ? 3 : 1);
    return;
  }

  const horarios = horariosDoDia(estado.dia, estado.barbeiro || "qualquer", servico.duracao);
  const escolhido = horarios.find((h) => h.inicio === estado.hora && h.livre);
  if (!escolhido) {
    mostrarErro("hora", true);
    irParaPasso(3);
    return;
  }

  const profissional = escolhido.barbeiro;
  const quando = `${fmtCompleto.format(deISO(estado.dia))}, às ${minutosParaHora(estado.hora)}`;

  const mensagem = [
    "Olá! Quero confirmar uma reserva na Barbearia Toscano.",
    "",
    `Nome: ${nome}`,
    `WhatsApp: ${telefone}`,
    `Serviço: ${servico.nome} (${duracaoLegivel(servico.duracao)}, ${precoBR(servico.preco)})`,
    `Barbeiro: ${profissional.nome}`,
    `Data e hora: ${quando}`,
    observacao ? `Observação: ${observacao}` : null,
    "",
    "Reserva feita pelo site."
  ].filter((linha) => linha !== null).join("\n");

  salvarReserva({
    iso: estado.dia,
    barbeiro: profissional.id,
    inicio: estado.hora,
    duracao: servico.duracao,
    servico: servico.id,
    nome
  });

  window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(mensagem)}`, "_blank", "noopener");

  const selo = form.querySelector("[data-selo]");
  const seloTexto = form.querySelector("[data-selo-texto]");
  seloTexto.textContent = `${nome}, sua cadeira está guardada com ${profissional.nome}, ${quando}. Abrimos o WhatsApp com o resumo: é só enviar a mensagem para confirmar.`;
  form.querySelectorAll("[data-ledger-bloco]").forEach((bloco) => { bloco.hidden = true; });
  selo.hidden = false;
  selo.focus({ preventScroll: true });
  selo.scrollIntoView({ behavior: prefereMenosMovimento() ? "auto" : "smooth", block: "center" });
  initProximosLivres();
  initAgendaHero();
}

/* --------------------------------------------------------------------------
   Próximo horário livre de cada barbeiro
   -------------------------------------------------------------------------- */
function proximoLivre(barbeiroId, duracao) {
  const hoje = new Date();
  const isoHoje = paraISO(hoje);
  const isoAmanha = paraISO(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1));
  for (const dia of proximosDias()) {
    if (!dia.aberto) continue;
    const livre = horariosDoDia(dia.iso, barbeiroId, duracao).find((h) => h.livre);
    if (!livre) continue;
    let rotulo = fmtDiaSemana.format(dia.data).replace(".", "");
    if (dia.iso === isoHoje) rotulo = "hoje";
    else if (dia.iso === isoAmanha) rotulo = "amanhã";
    return `${rotulo}, ${livre.hora}`;
  }
  return null;
}

function initProximosLivres() {
  document.querySelectorAll("[data-barbeiro]").forEach((linha) => {
    const alvo = linha.querySelector("[data-proximo-livre]");
    if (!alvo) return;
    alvo.textContent = proximoLivre(linha.dataset.barbeiro, 45) || "agenda cheia, chame no WhatsApp";
  });
}

/* --------------------------------------------------------------------------
   Barra móvel de reserva: aparece depois do hero, some no livro de reservas
   -------------------------------------------------------------------------- */
function initBarraMovel() {
  const barra = document.querySelector("[data-barra-movel]");
  const hero = document.getElementById("topo");
  const reserva = document.getElementById("reservar");
  if (!barra || !hero || !reserva || !("IntersectionObserver" in window)) return;

  const visivel = { hero: true, reserva: false };
  const observador = new IntersectionObserver((entradas) => {
    entradas.forEach((e) => { visivel[e.target === hero ? "hero" : "reserva"] = e.isIntersecting; });
    barra.hidden = visivel.hero || visivel.reserva;
  });
  observador.observe(hero);
  observador.observe(reserva);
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
  initParallax();
  initFaq();
  initReserva();
  initAgendaHero();
  initProximosLivres();
  initBarraMovel();
  initLinksWhatsapp();
});
